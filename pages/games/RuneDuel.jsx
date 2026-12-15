const RUNE_LIST = ['flame', 'gale', 'stone', 'shadow'];
const RUNE_NAMES = { flame: 'Flame', gale: 'Gale', stone: 'Stone', shadow: 'Shadow' };
// Each rune beats exactly one other. Every remaining pairing is a tie.
const RUNE_BEATS = {
  stone: { target: 'gale', verb: 'grounds' },
  gale: { target: 'flame', verb: 'snuffs out' },
  flame: { target: 'shadow', verb: 'banishes' },
  shadow: { target: 'stone', verb: 'hollows out' }
};
const RUNE_CALLS = [
  "Let's d-d-duel!",
  'Choose your rune carefully!',
  'The runes await your choice…',
  'May the sharpest mind prevail!',
  'Every rune has a rival.',
  'Trust your instinct, then lock it in!'
];
// How long each step of a round reveal lasts, in milliseconds.
const RUNE_PHASES = [['charge', 900], ['flip', 800], ['clash', 1000], ['verdict', 3400]];

// Resolve a round between two runes using the same rules as the database
// function. Returns 'a', 'b', or 'draw'.
function resolveRuneRound(pickA, pickB) {
  if (!pickA || !pickB) return null;
  if (RUNE_BEATS[pickA].target === pickB) return 'a';
  if (RUNE_BEATS[pickB].target === pickA) return 'b';
  return 'draw';
}

function RuneArt({ pick }) {
  return <img className="rd-art" src={`assets/rune-duel/${RUNE_NAMES[pick] ? pick : 'sealed'}.png`} alt="" aria-hidden="true" />;
}

// Plays the reveal when a new round result arrives. Results that already
// existed when the duel was opened are not replayed.
function useRuneReveal(result) {
  const key = result ? result.round : 0;
  const seenKey = React.useRef(key);
  const [phase, setPhase] = React.useState('idle');
  // A layout effect, so the new score is never painted before the reveal starts.
  React.useLayoutEffect(() => {
    if (seenKey.current === key) return undefined;
    seenKey.current = key;
    if (!key) {
      setPhase('idle');
      return undefined;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const steps = reduced ? RUNE_PHASES.slice(-1) : RUNE_PHASES;
    let elapsed = 0;
    setPhase(steps[0][0]);
    const timers = steps.map(([, duration], index) => {
      elapsed += duration;
      return setTimeout(() => setPhase(steps[index + 1]?.[0] || 'idle'), elapsed);
    });
    return () => timers.forEach(clearTimeout);
  }, [key]);
  return [phase, () => setPhase('idle')];
}

function RuneHud({ side, score, align }) {
  return (
    <div className={`rd-hud rd-${align} house-${side.house}`}>
      <img className="rd-crest" src={`assets/house-${side.house}.png`} alt="" aria-hidden="true" />
      <div className="rd-hud-copy">
        <strong>{side.name}</strong>
        <span>House {side.house}{side.note ? <em className={side.online ? 'online' : ''}>{side.note}</em> : null}</span>
        <div className="rd-pips" role="img" aria-label={`${score} of 3 round wins`}>
          {[1, 2, 3].map(pip => <i key={pip} className={pip <= score ? 'won' : ''} />)}
        </div>
      </div>
    </div>
  );
}

function RuneDisc({ pick, faceUp, align, outcome, empty, revealing }) {
  return (
    <div className={`rd-fighter rd-${align} ${outcome ? `is-${outcome}` : ''} ${revealing ? '' : 'entering'}`} data-rune={faceUp && pick ? pick : undefined}>
      {empty ? (
        <div className="rd-slot"><span>Your rune</span></div>
      ) : (
        <div className="rd-disc">
          <span className="rd-aura" />
          <div className={`rd-flip ${faceUp ? 'up' : ''}`}>
            <RuneArt />
            <RuneArt pick={pick} />
          </div>
          <svg className="rd-crack" viewBox="0 0 100 100" aria-hidden="true">
            <path pathLength="1" d="M52 4 L44 27 L57 41 L41 58 L55 74 L47 96" />
            <path pathLength="1" d="M57 41 L78 33 L92 42" />
            <path pathLength="1" d="M41 58 L22 63 L9 56" />
          </svg>
        </div>
      )}
      <span className="rd-fighter-name">{empty ? 'Choose below' : faceUp && pick ? RUNE_NAMES[pick] : 'Sealed'}</span>
    </div>
  );
}

// The shared stage for players, spectators and test mode. `sides` and `picks`
// are ordered left then right, and `result.winner` is 0, 1 or null for a draw.
function RuneArena({ sides, scores, round, result, history, picks, selfIndex, finished, winner, onReplay, children }) {
  const [phase, skip] = useRuneReveal(result);
  const revealing = phase !== 'idle';
  const struck = phase === 'clash' || phase === 'verdict';
  const settled = !revealing || phase === 'verdict';
  // Hold the point back until the verdict so the score cannot spoil the reveal.
  const shownScores = scores.map((score, index) => score - (!settled && result.winner === index ? 1 : 0));
  const shownHistory = settled ? history : history.filter(entry => entry.round !== result.round);
  const shownPicks = revealing ? result.picks : picks;
  const winningPick = result && result.winner !== null ? result.picks[result.winner] : null;
  const finale = finished && !revealing;

  React.useEffect(() => {
    RUNE_LIST.forEach(rune => { new Image().src = `assets/rune-duel/${rune}.png`; });
  }, []);

  let title = RUNE_CALLS[round % RUNE_CALLS.length];
  let detail = `Round ${round}`;
  if (phase === 'verdict') {
    if (winningPick) {
      title = `${RUNE_NAMES[winningPick]} ${RUNE_BEATS[winningPick].verb} ${RUNE_NAMES[RUNE_BEATS[winningPick].target]}`;
      detail = result.winner === selfIndex ? `You win round ${result.round}` : `${sides[result.winner].name} wins round ${result.round}`;
    } else {
      title = result.picks[0] === result.picks[1]
        ? `${RUNE_NAMES[result.picks[0]]} meets ${RUNE_NAMES[result.picks[1]]}`
        : `${RUNE_NAMES[result.picks[0]]} and ${RUNE_NAMES[result.picks[1]]} cancel out`;
      detail = 'Draw. Choose again.';
    }
  } else if (revealing) {
    title = phase === 'charge' ? 'Both runes are locked' : 'Reveal!';
    detail = `Round ${result.round}`;
  }

  return (
    <div className={`rd-arena phase-${phase}`}>
      <div className="rd-scorebar">
        <RuneHud side={sides[0]} score={shownScores[0]} align="left" />
        <div className="rd-versus">
          <strong>{shownScores[0]}<i>:</i>{shownScores[1]}</strong>
          <span>First to 3</span>
        </div>
        <RuneHud side={sides[1]} score={shownScores[1]} align="right" />
      </div>

      <div
        className={`rd-stage ${struck && !winningPick ? 'is-draw' : ''}`}
        data-rune={struck && winningPick ? winningPick : undefined}
      >
        <div className="rd-circle" aria-hidden="true" />
        <div className="rd-motes" aria-hidden="true">
          {Array.from({ length: 14 }, (_, index) => (
            <i key={index} style={{ '--x': `${(index * 37 + 9) % 100}%`, '--delay': `${-(index * 1.7) % 11}s`, '--time': `${8 + (index % 5) * 1.6}s` }} />
          ))}
        </div>
        {finale ? (
          <div className={`rd-finale house-${winner ? winner.house : ''}`} role="status">
            <div className="rd-rays" aria-hidden="true" />
            {winner ? <img src={`assets/house-${winner.house}.png`} alt="" aria-hidden="true" /> : null}
            <span>{selfIndex === undefined || !winner ? 'The duel is decided' : winner === sides[selfIndex] ? 'Victory' : 'Defeat'}</span>
            <strong>{winner ? <>House <em>{winner.house}</em> wins</> : 'Duel finished'}</strong>
            <small>{winner ? `${winner.name}, ` : ''}{Math.max(...scores)} rounds to {Math.min(...scores)}</small>
            {onReplay ? <button className="btn btn-sm" type="button" onClick={onReplay}>Duel again</button> : null}
          </div>
        ) : (
          <>
            <div className="rd-call" role="status" key={`${phase}-${round}`}>
              <small>{detail}</small>
              <strong>{title}</strong>
            </div>
            <div className="rd-fighters">
              {[0, 1].map(index => (
                <RuneDisc
                  key={`${index}-${revealing ? `reveal-${result.round}` : `${round}-${shownPicks[index] || 'none'}`}`}
                  align={index ? 'right' : 'left'}
                  pick={shownPicks[index]}
                  revealing={revealing}
                  faceUp={revealing ? phase !== 'charge' || selfIndex === index : selfIndex === index}
                  empty={!revealing && selfIndex === index && !shownPicks[index]}
                  outcome={struck ? (!winningPick ? 'draw' : result.winner === index ? 'winner' : 'loser') : null}
                />
              ))}
              {struck ? (
                <div className="rd-impact" aria-hidden="true">
                  <b /><u /><u />
                  {Array.from({ length: 22 }, (_, index) => (
                    <i key={index} style={{ '--angle': `${index * 16.4 + (index % 3) * 7}deg`, '--far': `${60 + (index * 29) % 75}%`, '--size': `${5 + (index * 5) % 9}px` }} />
                  ))}
                </div>
              ) : null}
            </div>
            <div className="rd-stage-foot">
              {phase === 'verdict' ? <button className="rd-skip" type="button" onClick={skip}>Continue</button> : null}
            </div>
          </>
        )}
      </div>

      {shownHistory.length ? (
        <ol className="rd-history" aria-label="Rounds played">
          {shownHistory.map((entry, index) => (
            <li key={`${entry.round}-${index}`} aria-label={`Round ${entry.round}: ${sides[0].name} played ${entry.picks[0]}, ${sides[1].name} played ${entry.picks[1]}. ${entry.winner === null ? 'Draw' : `${sides[entry.winner].name} won`}.`}>
              <small>{entry.winner === null ? 'Draw' : `R${entry.round}`}</small>
              {entry.picks.map((pick, side) => (
                <span key={side} className={entry.winner === side ? 'won' : ''}><RuneArt pick={pick} /></span>
              ))}
            </li>
          ))}
        </ol>
      ) : null}
      {finale ? null : children && children(revealing)}
    </div>
  );
}

function RuneHand({ label, selected, disabled, locked, onPick }) {
  return (
    <div className={`rd-hand ${locked ? 'locked' : ''}`} role="group" aria-label={label}>
      {RUNE_LIST.map(rune => (
        <button
          className={`rd-card ${selected === rune ? 'selected' : ''}`}
          data-rune={rune}
          type="button"
          key={rune}
          aria-pressed={selected === rune}
          disabled={disabled}
          onClick={() => onPick(rune)}
        >
          <RuneArt pick={rune} />
          <strong>{RUNE_NAMES[rune]}</strong>
          <small>Beats {RUNE_NAMES[RUNE_BEATS[rune].target]}</small>
        </button>
      ))}
    </div>
  );
}

window.RuneDuelRules = function RuneDuelRules() {
  const dialog = React.useRef(null);
  return (
    <>
      <button className="btn btn-secondary rd-rules-open" type="button" aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>
        <span aria-hidden="true">?</span> How to play
      </button>
      <dialog
        className="rd-rules"
        ref={dialog}
        aria-labelledby="runeRulesTitle"
        onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}
      >
        <div className="rd-rules-body">
          <button className="rd-rules-close" type="button" aria-label="Close" onClick={() => dialog.current.close()}>×</button>
          <h3 id="runeRulesTitle">How to play Rune Duel</h3>
          <ol>
            <li>Create a challenge, or join one from a rival house.</li>
            <li>Each round, choose one rune. Your choice locks in right away and stays hidden until your opponent chooses.</li>
            <li>Both runes are revealed and the stronger one wins the round.</li>
            <li>The first to win 3 rounds wins the duel and earns 1 house point.</li>
          </ol>
          <ul className="rd-rules-matchups">
            {RUNE_LIST.map(rune => (
              <li key={rune} data-rune={rune}>
                <RuneArt pick={rune} />
                <span><strong>{RUNE_NAMES[rune]}</strong> {RUNE_BEATS[rune].verb} {RUNE_NAMES[RUNE_BEATS[rune].target]}</span>
              </li>
            ))}
          </ul>
          <p>Matching runes tie. So do Gale and Shadow, and Stone and Flame. A tie scores nothing and you choose again.</p>
          <img
            className="rd-rules-chart"
            src="assets/rune-duel/rune-duel-matchups_UPDATED.png"
            alt="Matchup chart showing which rune beats which, as listed above."
          />
        </div>
      </dialog>
    </>
  );
};

window.RuneDuelTestMode = function RuneDuelTestMode() {
  const [picks, setPicks] = React.useState([null, null]);
  const [history, setHistory] = React.useState([]);
  const sides = [{ name: 'Player A', house: 'phoenix' }, { name: 'Player B', house: 'fox' }];
  const scores = [0, 1].map(side => history.filter(entry => entry.winner === side).length);
  const winnerIndex = scores.indexOf(3);

  function choose(side, rune) {
    setPicks(previous => previous.map((pick, index) => (index === side ? rune : pick)));
  }

  function reveal() {
    const outcome = resolveRuneRound(picks[0], picks[1]);
    if (!outcome) return;
    setHistory(previous => [...previous, {
      round: previous.length + 1,
      picks,
      winner: outcome === 'draw' ? null : outcome === 'a' ? 0 : 1
    }]);
    setPicks([null, null]);
  }

  function reset() {
    setPicks([null, null]);
    setHistory([]);
  }

  return (
    <section className="rd-panel" aria-label="Rune Duel test mode">
      <div className="rd-panel-heading">
        <div>
          <h3>Test mode</h3>
          <p>Play both sides to try the runes. Nothing is saved and no points are awarded.</p>
        </div>
        <button className="btn btn-sm btn-secondary" type="button" onClick={reset}>Reset</button>
      </div>
      <RuneArena
        sides={sides}
        scores={scores}
        round={history.length + 1}
        result={history[history.length - 1]}
        history={history}
        picks={picks}
        finished={winnerIndex >= 0}
        winner={sides[winnerIndex]}
        onReplay={reset}
      >
        {revealing => (
          <div className="rd-test-hands">
            {sides.map((side, index) => (
              <div key={side.name}>
                <p className="rd-prompt">{side.name}</p>
                <RuneHand label={`${side.name} runes`} selected={picks[index]} disabled={revealing} onPick={rune => choose(index, rune)} />
              </div>
            ))}
            <button className="btn" type="button" disabled={revealing || !picks[0] || !picks[1]} onClick={reveal}>Reveal round</button>
          </div>
        )}
      </RuneArena>
    </section>
  );
};

window.RuneDuel = function RuneDuel({ match, spectating = false, players = [] }) {
  const [myPick, setMyPick] = React.useState(null);
  const [picksLoading, setPicksLoading] = React.useState(!spectating);
  const [pickError, setPickError] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [opponentOnline, setOpponentOnline] = React.useState(false);
  const [presenceConnection, setPresenceConnection] = React.useState('connecting');
  const finishedMatchRef = React.useRef(null);
  const userHouse = window.currentHouse || '';
  const houseKey = userHouse === match.house_a ? 'house_a' : 'house_b';
  const opponentHouse = houseKey === 'house_a' ? match.house_b : match.house_a;
  const round = Number(match.state?.round) || 1;
  const roundRef = React.useRef(round);
  roundRef.current = round;

  React.useEffect(() => {
    if (spectating) {
      setOpponentOnline(false);
      setPresenceConnection('disconnected');
      return undefined;
    }
    let active = true;
    const channel = sb.channel(`rune-duel-presence-${match.id}`, {
      config: { private: true, presence: { key: window.currentUserId } }
    });
    channel
      .on('presence', { event: 'sync' }, () => {
        if (!active) return;
        const present = Object.values(channel.presenceState()).flat();
        setOpponentOnline(present.some(player => (
          player.user_id !== window.currentUserId && player.house === opponentHouse
        )));
      })
      .subscribe(async status => {
        if (!active) return;
        if (status === 'SUBSCRIBED') {
          setPresenceConnection('connected');
          await channel.track({
            user_id: window.currentUserId,
            house: userHouse,
            name: window.currentPlayerName || 'Player'
          });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setPresenceConnection('disconnected');
        }
      });
    return () => {
      active = false;
      sb.removeChannel(channel);
    };
  }, [match.id, opponentHouse, userHouse, spectating]);

  // Spectators have nothing to load: a round moves on as soon as both runes
  // are in, so they see the picks through the round result.
  React.useEffect(() => {
    setMyPick(null);
    if (spectating) {
      setPicksLoading(false);
      return undefined;
    }
    let active = true;
    setPicksLoading(true);
    sb.from('rune_duel_picks')
      .select('pick')
      .eq('match_id', match.id)
      .eq('round', round)
      .eq('user_id', window.currentUserId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setPickError(error.message);
        setMyPick(data?.pick || null);
        setPicksLoading(false);
      });
    return () => { active = false; };
  }, [match.id, round, spectating]);

  React.useEffect(() => {
    if (spectating || match.status !== 'finished' || finishedMatchRef.current === match.id) return;
    finishedMatchRef.current = match.id;
    sb.rpc('finish_match', { match_id: match.id }).then(({ error }) => {
      if (error) setPickError(`The match ended, but its points could not be recorded: ${error.message}`);
      else window.dispatchEvent(new CustomEvent('nocturne-games-refresh'));
    });
  }, [match.id, match.status, spectating]);

  async function submitPick(pick) {
    const pickedRound = round;
    setSubmitting(true);
    setPickError('');
    const { error } = await sb.rpc('submit_rune_pick', { match_id: match.id, pick });
    if (error) setPickError(error.message);
    // The live update can arrive first and start the next round. Keeping this
    // pick then would wrongly lock the player out of it.
    else if (roundRef.current === pickedRound) setMyPick(pick);
    setSubmitting(false);
  }

  // Players always see themselves on the left.
  const keys = !spectating && houseKey === 'house_b' ? ['house_b', 'house_a'] : ['house_a', 'house_b'];
  const sides = keys.map((key, index) => {
    const house = match[key];
    const isOpponent = !spectating && index === 1;
    return {
      house,
      name: players.find(player => player.house === house)?.name || `House ${house}`,
      online: isOpponent && opponentOnline,
      note: isOpponent && match.status === 'active' && presenceConnection === 'connected' ? (opponentOnline ? 'Here' : 'Away') : ''
    };
  });
  const toEntry = entry => ({
    round: Number(entry.round),
    picks: keys.map(key => entry[`${key}_pick`]),
    winner: entry.winner_house ? keys.findIndex(key => match[key] === entry.winner_house) : null
  });
  const lastResult = match.state?.last_result;
  const finished = match.status === 'finished';

  return (
    <article className="rd-panel" aria-label="Rune Duel">
      <div className="rd-panel-heading">
        <h3>{sides[0].name} vs {sides[1].name}</h3>
        <span className={`rd-live ${finished ? '' : 'on'}`}>{finished ? 'Finished' : spectating ? 'Watching live' : 'Live'}</span>
      </div>
      {!spectating && !finished && presenceConnection === 'disconnected' ? <p className="games-disconnected">Can't tell whether your opponent is here. You can still play.</p> : null}
      <RuneArena
        sides={sides}
        scores={keys.map(key => Number(match.state?.scores?.[key]) || 0)}
        round={round}
        result={lastResult ? toEntry(lastResult) : null}
        history={(match.state?.history || []).map(toEntry)}
        picks={[myPick, null]}
        selfIndex={spectating ? undefined : 0}
        finished={finished}
        winner={sides.find(side => side.house === match.winner_house)}
      >
        {revealing => spectating ? (
          <p className="rd-prompt">Runes are revealed here once both players have chosen.</p>
        ) : (
          <>
            <p className="rd-prompt" role="status">
              {myPick
                ? `${RUNE_NAMES[myPick]} is locked in. ${opponentOnline ? `Waiting for ${sides[1].name}.` : `${sides[1].name} can return and choose at any time.`}`
                : 'Choose your rune. It locks in right away.'}
            </p>
            <RuneHand
              label="Your runes"
              selected={myPick}
              locked={Boolean(myPick)}
              disabled={Boolean(myPick) || submitting || picksLoading || revealing}
              onPick={submitPick}
            />
          </>
        )}
      </RuneArena>
      {pickError ? <p className="games-error" role="alert">{pickError}</p> : null}
    </article>
  );
};

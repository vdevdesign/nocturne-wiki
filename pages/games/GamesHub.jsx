window.GamesHub = function GamesHub() {
  const [refreshVersion, setRefreshVersion] = React.useState(0);
  const [house, setHouse] = React.useState(window.currentHouse || '');
  const [isDM, setIsDM] = React.useState(window.currentUserIsDM === true);
  const [selectedScene, setSelectedScene] = React.useState(null);
  const [openedFrom, setOpenedFrom] = React.useState(null);
  const [waitingMatches, setWaitingMatches] = React.useState([]);
  const [ownWaitingMatch, setOwnWaitingMatch] = React.useState(null);
  const [tournamentSessions, setTournamentSessions] = React.useState([]);
  const [points, setPoints] = React.useState([]);
  const [showAllCompleted, setShowAllCompleted] = React.useState(false);
  const [selectedMatchId, setSelectedMatchId] = React.useState(null);
  const [spectating, setSpectating] = React.useState(false);
  const [pendingDeleteId, setPendingDeleteId] = React.useState(null);
  const [deletingMatchId, setDeletingMatchId] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [connection, setConnection] = React.useState('connecting');
  const seenRequestIds = React.useRef(new Set());
  const selectedMatch = window.useMatch(selectedMatchId);
  const hasOpenCreatedDuel = tournamentSessions.some(session => (
    session.game === 'rune_duel'
    && session.created_by === window.currentUserId
    && ['waiting', 'active'].includes(session.status)
  ));
  const leaderboard = ['phoenix', 'fox', 'selkie']
    .map(name => ({
      house: name,
      points: Number(points.find(row => row.house === name)?.points || 0)
    }))
    .sort((a, b) => b.points - a.points || a.house.localeCompare(b.house));

  // Lets another page open a game here, and offers the way back to that page.
  React.useEffect(() => {
    function openGame(event) {
      setSelectedScene(event.detail.scene);
      setOpenedFrom(event.detail.from || null);
    }
    window.addEventListener('nocturne-open-game', openGame);
    return () => window.removeEventListener('nocturne-open-game', openGame);
  }, []);

  function leaveScene() {
    setSelectedScene(null);
    setOpenedFrom(null);
  }

  React.useEffect(() => {
    function refresh() {
      setHouse(window.currentHouse || '');
      setIsDM(window.currentUserIsDM === true);
      setRefreshVersion(version => version + 1);
    }
    window.refreshGames = refresh;
    window.addEventListener('nocturne-games-refresh', refresh);
    window.addEventListener('nocturne-auth-changed', refresh);
    return () => {
      window.refreshGames = undefined;
      window.removeEventListener('nocturne-games-refresh', refresh);
      window.removeEventListener('nocturne-auth-changed', refresh);
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    if (!window.currentUserId) {
      setHouse('');
      setWaitingMatches([]);
      setOwnWaitingMatch(null);
      setTournamentSessions([]);
      setPoints([]);
      setSelectedMatchId(null);
      setConnection('disconnected');
      setLoading(false);
      return undefined;
    }

    setError('');
    const userHouse = (window.currentHouse || '').toLowerCase();

    async function loadHub() {
      const [sessionsResult, pointsResult] = await Promise.all([
        sb.rpc('get_game_sessions'),
        sb.from('house_points').select('house, points').order('house')
      ]);
      if (!active) return;
      const missingSessionsRpc = sessionsResult.error?.code === 'PGRST202'
        || sessionsResult.error?.message?.includes('get_game_sessions');
      if (sessionsResult.error) {
        setConnection('disconnected');
        setError(previous => previous || (missingSessionsRpc
          ? 'Tournament spectator sessions are not set up yet. Run the latest supabase-house-games.sql in the Supabase SQL editor, then refresh the API schema cache.'
          : sessionsResult.error.message));
      } else {
        const sessions = (sessionsResult.data || []).filter(session => (
          session.mode === 'tournament' && session.game === 'rune_duel'
        ));
        setTournamentSessions(sessions);
        setWaitingMatches(sessions.filter(match => (
          match.status === 'waiting' && match.house_a !== userHouse
        )));
        setOwnWaitingMatch(sessions.find(match => (
          match.created_by === window.currentUserId
          && match.status === 'waiting'
        )) || null);
        const myActiveMatch = sessions.find(match => (
          match.status === 'active'
          && match.players?.some(player => player.user_id === window.currentUserId)
        ));
        if (myActiveMatch && !selectedMatchId) {
          setSelectedMatchId(myActiveMatch.id);
          setSpectating(false);
        }
        setConnection('connected');
      }
      if (pointsResult.error) {
        setError(previous => previous || pointsResult.error.message);
      } else {
        setPoints(pointsResult.data || []);
      }

      setLoading(false);
    }

    loadHub();
    const channel = sb.channel('house-points-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'house_points' }, async () => {
        const { data, error: pointsError } = await sb.from('house_points').select('house, points').order('house');
        if (!active) return;
        if (pointsError) setError(pointsError.message);
        else setPoints(data || []);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, payload => {
        if (active && payload.eventType !== 'INSERT') setRefreshVersion(version => version + 1);
      })
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'matches'
      }, async payload => {
        const request = payload.new;
        if (
          !active
          || request.mode !== 'tournament'
          || !['rune_duel', 'dragonchess'].includes(request.game)
          || request.status !== 'waiting'
          || seenRequestIds.current.has(request.id)
        ) return;

        seenRequestIds.current.add(request.id);
        const { data: sessions, error: sessionError } = await sb.rpc('get_game_sessions');
        if (!active) return;
        if (sessionError) {
          setError(sessionError.message);
        }
        const session = (sessions || []).find(item => item.id === request.id);
        window.dispatchEvent(new CustomEvent('nocturne-rune-duel-request', {
          detail: {
            id: request.id,
            gameName: request.game === 'dragonchess' ? 'Dragonchess match' : 'Rune Duel',
            creatorName: session?.creator_name || 'A player',
            house: request.house_a
          }
        }));
        setRefreshVersion(version => version + 1);
      })
      .subscribe(status => {
        if (!active) return;
        if (status === 'SUBSCRIBED') setConnection('connected');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnection('disconnected');
        }
      });

    return () => {
      active = false;
      sb.removeChannel(channel);
    };
  }, [refreshVersion, selectedMatchId]);

  async function createMatch() {
    setBusy(true);
    setError('');
    const { data, error: createError } = await sb.rpc('create_tournament_match', { game: 'rune_duel' });
    if (createError) setError(createError.message);
    else if (data?.id) {
      setSelectedMatchId(data.id);
      setSpectating(false);
      setRefreshVersion(version => version + 1);
    } else setError('The tournament match was created without an ID. Refresh and check the lobby.');
    setBusy(false);
  }

  async function joinMatch(matchId) {
    setBusy(true);
    setError('');
    const { data, error: joinError } = await sb.rpc('join_tournament_match', { match_id: matchId });
    if (joinError) setError(joinError.message);
    else if (data?.id) {
      setSelectedMatchId(data.id);
      setSpectating(false);
      setRefreshVersion(version => version + 1);
    } else setError('The match was joined, but its details could not be loaded.');
    setBusy(false);
  }

  async function deleteRequest(matchId) {
    setDeletingMatchId(matchId);
    setError('');
    const { error: deleteError } = await sb.rpc('delete_tournament_request', { match_id: matchId });
    if (deleteError) {
      setError(deleteError.message);
    } else {
      setPendingDeleteId(null);
      setRefreshVersion(version => version + 1);
    }
    setDeletingMatchId(null);
  }

  const ongoingSessions = tournamentSessions.filter(session => session.status !== 'finished');
  const completedSessions = tournamentSessions.filter(session => session.status === 'finished');
  const activeDuelSessions = tournamentSessions.filter(session => session.status === 'active');
  const waitingDuelSessions = tournamentSessions.filter(session => session.status === 'waiting');
  const visibleCompletedSessions = showAllCompleted
    ? completedSessions
    : completedSessions.slice(0, 3);

  function renderSession(session) {
    const isWatchable = session.status === 'active' || session.status === 'finished';
    const playerSummary = (session.players || []).map(player => (
      `${player.name} · House ${player.house}`
    )).join(' vs ');
    const creatorLabel = session.creator_name
      ? `Created by ${session.creator_name}`
      : 'Creator unknown';
    const statusText = session.status === 'waiting'
      ? 'Waiting for a rival house'
      : session.status === 'finished'
        ? `Winner: House ${session.winner_house || 'unknown'}`
        : `Round ${Number(session.state?.round) || 1}`;
    const winnerCrest = session.status === 'finished'
      && ['phoenix', 'fox', 'selkie'].includes(session.winner_house)
      ? `assets/house-${session.winner_house}.png`
      : null;

    return (
      <div className={`games-match-row${winnerCrest ? ' completed' : ''}`} key={session.id}>
        {winnerCrest ? <img className="games-session-winner-crest" src={winnerCrest} alt="" aria-hidden="true" /> : null}
        <div className="games-session-summary">
          <strong>Rune Duel <span className={`games-session-status ${session.status}`}>{session.status}</span></strong>
          <span>{creatorLabel}</span>
          <span>{playerSummary || `House ${session.house_a} is seeking an opponent`}</span>
          <small className={winnerCrest ? 'games-session-winner' : ''}>{statusText}</small>
        </div>
        {isWatchable ? (
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => {
              setSelectedMatchId(session.id);
              setSpectating(true);
            }}
          >Watch</button>
        ) : isDM ? (
          pendingDeleteId === session.id ? (
            <span className="games-delete-actions">
              <button
                className="btn btn-danger btn-sm"
                type="button"
                disabled={deletingMatchId === session.id}
                onClick={() => deleteRequest(session.id)}
              >{deletingMatchId === session.id ? 'Deleting...' : 'Confirm delete'}</button>
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => setPendingDeleteId(null)}>Cancel</button>
            </span>
          ) : (
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => setPendingDeleteId(session.id)}>Delete request</button>
          )
        ) : <span className="games-status">Lobby</span>}
      </div>
    );
  }

  if (loading) {
    return (
      <PageSection id="games" title="House Games" subtitle="Choose a game to enter its scene.">
        <p className="empty-note">Opening the house games...</p>
      </PageSection>
    );
  }

  if (!selectedScene) {
    const activeDuelSummary = activeDuelSessions.slice(0, 2).map(session => {
      const players = (session.players || []).map(player => `House ${player.house}`).join(' vs ');
      return `Round ${Number(session.state?.round) || 1} · ${players || `House ${session.house_a} vs House ${session.house_b || '?'}`}`;
    });
    const runeStatus = activeDuelSessions.length
      ? `${activeDuelSessions.length} duel${activeDuelSessions.length === 1 ? '' : 's'} in progress`
      : waitingDuelSessions.length
        ? `${waitingDuelSessions.length} open challenge${waitingDuelSessions.length === 1 ? '' : 's'}`
        : 'No active challenges';

    return (
      <PageSection id="games" title="House Games" subtitle="Pick a scene to enter. Tournament activity updates live.">
        {error ? <p className="games-error" role="alert">{error}</p> : null}
        {connection === 'disconnected' ? <p className="games-disconnected" role="status">Live updates are disconnected. Reload this page to reconnect.</p> : null}
        {!house && !isDM ? <p className="games-note">Choose your house in Common Rooms before joining tournament games.</p> : null}

        <div className="games-hub-grid">
          <article className="game-launch-card rune-launch-card">
            <div className="game-launch-topline"><span className="games-kicker">Cross-house tournament</span><span className={`games-session-status ${activeDuelSessions.length ? 'active' : waitingDuelSessions.length ? 'waiting' : ''}`}>{runeStatus}</span></div>
            <h3>Rune Duel</h3>
            <p>Choose an elemental rune each round. First to three wins the duel for your house.</p>
            <div className="game-launch-activity">
              {activeDuelSummary.length ? activeDuelSummary.map((summary, index) => <span key={index}>{summary}</span>) : null}
              {waitingDuelSessions.length ? <span>{waitingDuelSessions.map(session => `House ${session.house_a}`).join(', ')} seeking rivals</span> : null}
              {!activeDuelSessions.length && !waitingDuelSessions.length ? <span>Be the first house to open a challenge.</span> : null}
            </div>
            <button className="btn game-launch-action" type="button" onClick={() => setSelectedScene('rune_duel')}>Enter tournament</button>
          </article>

          <article className="game-launch-card ashborn-launch-card">
            <div className="game-launch-topline"><span className="games-kicker">Pixel-art escape</span><span className="games-session-status">Solo game</span></div>
            <h3>Five Nights at Ashborn's</h3>
            <p>Sneak through a pitch-dark manor, hunt for keys, and get out before the dragonborn family catches you.</p>
            <div className="game-launch-activity"><span>Five nights · Three scrying scrolls a night · Jumpscares</span><span>Escape for 10 gold once per day</span></div>
            <button className="btn game-launch-action" type="button" onClick={() => setSelectedScene('ashborn')}>Enter mansion</button>
          </article>

          <article className="game-launch-card coin-launch-card">
            <div className="game-launch-topline"><span className="games-kicker">A wager of chance</span><span className="games-session-status">Gold game</span></div>
            <h3>Fortune's Coin</h3>
            <p>Call heads or tails and wager gold from your house wallet.</p>
            <div className="game-launch-activity"><span>Correct calls return your stake plus an equal prize.</span><span>Wagers from 1 to 100 gold</span></div>
            <button className="btn game-launch-action" type="button" onClick={() => setSelectedScene('fortune')}>Enter Fortune's Coin</button>
          </article>

          <article className="game-launch-card potion-launch-card">
            <div className="game-launch-topline"><span className="games-kicker">Mix and discover</span><span className="games-session-status">Solo game</span></div>
            <h3>Potion Workshop</h3>
            <p>Work out the base, ingredients and flame behind each potion in your notebook. Every third badly timed pour costs you what is in the cauldron.</p>
            <div className="game-launch-activity"><span>79 potions to discover</span><span>Craft one real potion per long rest</span></div>
            <button className="btn game-launch-action" type="button" onClick={() => setSelectedScene('potions')}>Enter workshop</button>
          </article>

          <article className="game-launch-card">
            <div className="game-launch-topline"><span className="games-kicker">Three-world strategy</span><span className="games-session-status">Solo or house match</span></div>
            <h3>Dragonchess</h3>
            <p>Command fifteen kinds of pieces across the Sky, Ground, and Underworld.</p>
            <div className="game-launch-activity"><span>Challenge another house, the computer, or a friend beside you</span><span>Saved matches · Hands-on tutorial · Three difficulty levels</span></div>
            <button className="btn game-launch-action" type="button" onClick={() => setSelectedScene('dragonchess')}>Enter Dragonchess</button>
          </article>
        </div>

        <div className="games-section leaderboard-section">
          <div className="games-section-heading">
            <div><span className="games-kicker">Points earned together</span><h3>House Leaderboard</h3></div>
            <span className={`games-connection ${connection}`}>{connection}</span>
          </div>
          <div className="games-leaderboard">
            {leaderboard.map(({ house: name, points: score }, index) => (
              <div className={`games-leaderboard-row house-${name}`} key={name}>
                <span className="games-rank">0{index + 1}</span>
                <span>House {name}</span>
                <strong>{score}</strong>
              </div>
            ))}
          </div>
        </div>
      </PageSection>
    );
  }

  return (
    <PageSection id="games" title="House Games" subtitle="Choose a game to enter its scene.">
      <div className="rd-toolbar">
        {openedFrom === 'common-rooms' ? (
          <button className="btn btn-secondary game-scene-back" type="button" onClick={() => { leaveScene(); window.navigateTo('common-rooms'); }}>← Back to the common room</button>
        ) : (
          <button className="btn btn-secondary game-scene-back" type="button" onClick={leaveScene}>← All games</button>
        )}
        {selectedScene === 'rune_duel' && window.RuneDuelRules ? <window.RuneDuelRules /> : null}
      </div>
      {error ? <p className="games-error" role="alert">{error}</p> : null}
      {connection === 'disconnected' ? <p className="games-disconnected" role="status">Live updates are disconnected. Reload this page to reconnect.</p> : null}
      {!house && !isDM && selectedScene !== 'potions' ? <p className="games-note">Choose your house in Common Rooms before joining games.</p> : null}

      {selectedScene === 'ashborn' && window.FiveNightsAtAshborns ? <window.FiveNightsAtAshborns /> : null}
      {selectedScene === 'dragonchess' && window.DragonchessScene ? <window.DragonchessScene house={house} isDM={isDM} /> : null}
      {selectedScene === 'potions' && window.PotionBrewing ? (
        window.currentUserId
          ? <window.PotionBrewing key={window.currentUserId} />
          : <p className="games-note">Sign in to open your potion-notebook.</p>
      ) : null}
      {selectedScene === 'fortune' ? (
        window.currentUserId && window.GoldGambling
          ? <window.GoldGambling />
          : <p className="games-note">Sign in to use your gold wallet and play Fortune's Coin.</p>
      ) : null}

      {selectedScene === 'rune_duel' ? <>
      {isDM && window.RuneDuelTestMode ? <window.RuneDuelTestMode /> : null}
      <div className="games-section">
        <div className="games-section-heading">
          <div>
            <span className="games-kicker">{isDM ? 'Spectator mode' : 'Cross-house competition'}</span>
            <h3>{isDM ? 'Tournament Spectating' : 'The Tournament'}</h3>
          </div>
        </div>
        {!isDM && !selectedMatchId ? (
          hasOpenCreatedDuel ? (
            <div className="rd-lobby waiting" role="status">
              <div className="rd-lobby-copy">
                <h4>{ownWaitingMatch ? 'Your challenge is waiting' : 'Your duel is open'}</h4>
                <p>{ownWaitingMatch ? 'The duel starts here as soon as a rival house joins.' : 'Finish it before you create another.'}</p>
              </div>
              <img className="rd-seeking" src="assets/rune-duel/sealed.png" alt="" aria-hidden="true" />
            </div>
          ) : (
            <div className="rd-lobby">
              <div className="rd-lobby-copy">
                <h4>Challenge a rival house</h4>
                <p>Choose an elemental rune each round. The first to win three rounds earns a point for their house.</p>
                <button className="btn" type="button" disabled={busy || !house} onClick={createMatch}>{busy ? 'One moment...' : 'Create a Rune Duel'}</button>
              </div>
              <div className="rd-orbit" aria-hidden="true">
                {['gale', 'flame', 'shadow', 'stone'].map(rune => <img className="rd-art" src={`assets/rune-duel/${rune}.png`} alt="" key={rune} />)}
              </div>
            </div>
          )
        ) : null}
        {selectedMatchId && selectedMatch.match ? (
          <div className="games-active-match">
            {selectedMatch.connection === 'disconnected' ? <p className="games-disconnected">Match updates are disconnected.</p> : null}
            {selectedMatch.match.game === 'rune_duel' ? (
              <window.RuneDuel
                match={selectedMatch.match}
                spectating={spectating}
                players={tournamentSessions.find(session => session.id === selectedMatchId)?.players || []}
              />
            ) : null}
            {spectating || selectedMatch.match.status === 'finished' ? (
              <button className="btn btn-secondary" type="button" onClick={() => {
                setSelectedMatchId(null);
                setSpectating(false);
              }}>{spectating ? 'Stop watching' : 'Back to the tournament'}</button>
            ) : null}
          </div>
        ) : null}
        {selectedMatchId && selectedMatch.loading ? <p className="empty-note">Loading your duel...</p> : null}
        {selectedMatchId && selectedMatch.error ? <p className="games-error" role="alert">{selectedMatch.error}</p> : null}
        {!isDM && !selectedMatchId && waitingMatches.length ? (
          <div className="rd-challenges">
            <h4>Open challenges</h4>
            {waitingMatches.map(match => (
              <div className={`rd-challenge house-${match.house_a}`} key={match.id}>
                <img className="rd-crest" src={`assets/house-${match.house_a}.png`} alt="" aria-hidden="true" />
                <div><strong>{match.creator_name || `House ${match.house_a}`}</strong><span>House {match.house_a}</span></div>
                <button className="btn" type="button" disabled={busy || !house} onClick={() => joinMatch(match.id)}>Accept challenge</button>
              </div>
            ))}
          </div>
        ) : null}
        {!isDM && !ownWaitingMatch && !selectedMatchId && !waitingMatches.length ? <p className="empty-note">No rival house is waiting. Create a challenge to begin.</p> : null}
        <div className="games-session-monitor">
          <div className="games-session-monitor-heading">
            <h4>{isDM ? 'Tournament sessions' : 'Your tournament sessions'}</h4>
            <span>{tournamentSessions.length} listed</span>
          </div>
          {ongoingSessions.length ? (
            <div className="games-match-list">
              {ongoingSessions.map(renderSession)}
            </div>
          ) : <p className="empty-note">No open tournament sessions.</p>}
          {completedSessions.length ? (
            <div className="games-completed">
              <div className="games-completed-heading">
                <h5>Completed games</h5>
                <span>{completedSessions.length} finished</span>
              </div>
              <div className="games-match-list">
                {visibleCompletedSessions.map(renderSession)}
              </div>
              {completedSessions.length > 3 ? (
                <button
                  className="btn btn-secondary btn-sm games-view-more"
                  type="button"
                  aria-expanded={showAllCompleted}
                  onClick={() => setShowAllCompleted(expanded => !expanded)}
                >{showAllCompleted ? 'View fewer' : `View more (${completedSessions.length - 3})`}</button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      </> : null}
    </PageSection>
  );
};

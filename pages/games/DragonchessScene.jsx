// Hosts the Dragonchess iframe and connects its online mode to Supabase.
// The saved match is the source of truth: the board sends moves up, and this page
// sends down whatever the board is missing. See the notes at the top of Dragonchess.html.
window.DragonchessScene = function DragonchessScene({ house, isDM }) {
  const userId = window.currentUserId;
  const [height, setHeight] = React.useState(720);
  const [sessions, setSessions] = React.useState([]);
  const [loaded, setLoaded] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState(null);
  const [boardReady, setBoardReady] = React.useState(false);
  const [opponentOnline, setOpponentOnline] = React.useState(false);
  const [confirmingId, setConfirmingId] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const frame = React.useRef(null);
  const lobby = React.useRef(null);
  // What the iframe is showing now: which saved match, how many moves, and any resignation.
  const board = React.useRef({ matchId: null, plies: 0, resigned: false });
  const playingLocally = React.useRef(false);
  const queue = React.useRef(Promise.resolve());
  const { match, setMatch, loading: matchLoading, error: matchError, connection } = window.useMatch(selectedId);

  const session = sessions.find(item => item.id === selectedId);
  const isMine = item => (item.players || []).some(player => player.user_id === userId);
  const myHouse = session?.players?.find(player => player.user_id === userId)?.house;
  const spectating = Boolean(session) && !myHouse;
  const mySide = myHouse === session?.house_a ? 0 : 1;
  const active = sessions.filter(item => item.status === 'active');
  const waiting = sessions.filter(item => item.status === 'waiting');
  const finished = sessions.filter(item => item.status === 'finished');
  const hasOwnOpenMatch = sessions.some(item => item.created_by === userId && item.status !== 'finished');

  const live = React.useRef({});
  live.current = { match, selectedId, spectating };

  function isMyTurn(item) {
    const seat = item.players.find(player => player.user_id === userId)?.house;
    return seat === (item.moves % 2 === 0 ? item.house_a : item.house_b);
  }

  function post(data) {
    frame.current?.contentWindow?.postMessage({ dragonchess: 1, ...data }, window.location.origin);
  }

  const loadSessions = React.useCallback(async () => {
    if (!window.currentUserId) return;
    const { data, error: sessionsError } = await sb.rpc('get_dragonchess_sessions');
    if (sessionsError) {
      setError(sessionsError.code === 'PGRST202'
        ? 'House matches are not set up yet. A DM needs to run supabase-dragonchess.sql in the Supabase SQL editor. Solo and same-device games still work.'
        : sessionsError.message);
    } else {
      setSessions(data || []);
    }
    setLoaded(true);
  }, []);

  // Reads the saved match again. With rebuild, the board is reloaded from it as well.
  async function refetch(rebuild = false) {
    const id = live.current.selectedId;
    if (!id) return;
    if (rebuild) board.current.matchId = null;
    const { data } = await sb.from('matches').select('*').eq('id', id).maybeSingle();
    if (data && live.current.selectedId === id) setMatch(data);
  }

  React.useEffect(() => {
    if (!userId) return undefined;
    loadSessions();
    const channel = sb.channel('dragonchess-lobby')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, loadSessions)
      .subscribe();
    return () => { sb.removeChannel(channel); };
  }, [userId, loadSessions]);

  // Return to a match in progress, unless the player has chosen a solo or local game.
  React.useEffect(() => {
    if (selectedId || playingLocally.current) return;
    const mine = active.filter(isMine);
    const next = mine.find(isMyTurn) || mine[0];
    if (next) setSelectedId(next.id);
  }, [sessions, selectedId]);

  // Catch up on moves missed while the connection was down or the tab was asleep.
  React.useEffect(() => {
    if (!selectedId) return undefined;
    const catchUp = () => refetch();
    if (connection === 'connected') catchUp();
    window.addEventListener('focus', catchUp);
    window.addEventListener('online', catchUp);
    return () => {
      window.removeEventListener('focus', catchUp);
      window.removeEventListener('online', catchUp);
    };
  }, [selectedId, connection]);

  // Send the board whatever it does not have yet.
  React.useEffect(() => {
    if (!boardReady || !session || !match || match.id !== selectedId) return;
    const plies = (match.state?.moves || []).map(move => {
      const [from, to] = move.split('-');
      return { from, to };
    });
    const shown = board.current;
    if (shown.matchId !== match.id) {
      board.current = { matchId: match.id, plies: plies.length, resigned: false };
      post({ kind: 'net', msg: { v: 1, type: 'sync', hostSide: 1 - mySide, spectate: spectating, plies } });
    } else {
      while (shown.plies < plies.length) {
        const ply = plies[shown.plies];
        shown.plies += 1;
        post({ kind: 'net', msg: { v: 1, type: 'move', ...ply, ply: shown.plies } });
      }
    }
    if (match.state?.resigned && !board.current.resigned) {
      board.current.resigned = true;
      post({ kind: 'net', msg: { v: 1, type: 'resign', side: match.state.resigned } });
    }
  }, [boardReady, match, selectedId, Boolean(session), spectating, mySide]);

  // Same private presence topic as Rune Duel: its access rules cover the players of any match.
  React.useEffect(() => {
    setOpponentOnline(false);
    if (!selectedId || !myHouse || session.status !== 'active') return undefined;
    let mounted = true;
    const channel = sb.channel(`rune-duel-presence-${selectedId}`, {
      config: { private: true, presence: { key: userId } }
    });
    channel
      .on('presence', { event: 'sync' }, () => {
        if (!mounted) return;
        setOpponentOnline(Object.values(channel.presenceState()).flat()
          .some(player => player.user_id !== userId));
      })
      .subscribe(status => {
        if (mounted && status === 'SUBSCRIBED') channel.track({ user_id: userId, house: myHouse });
      });
    return () => {
      mounted = false;
      sb.removeChannel(channel);
    };
  }, [selectedId, myHouse, session?.status, userId]);

  // Saves run one at a time and in order, so a result never arrives before its move.
  function save(rpc, args, failure) {
    const id = board.current.matchId;
    if (!id || live.current.spectating) return;
    queue.current = queue.current.then(async () => {
      if (board.current.matchId !== id) return;
      let result;
      try {
        result = await sb.rpc(rpc, { p_match_id: id, ...args });
      } catch (saveError) {
        result = { error: saveError };
      }
      if (result.error) {
        setError(`${failure} ${result.error.message}`);
        if (live.current.selectedId === id) await refetch(true);
      } else {
        setError('');
        if (live.current.selectedId === id) setMatch(result.data);
      }
    }).catch(() => {});
  }

  const handleMessage = React.useRef(null);
  handleMessage.current = event => {
    if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
    const data = event.data;
    if (data?.type === 'dragonchess:resize') {
      const next = Number(data.height);
      if (Number.isFinite(next)) setHeight(Math.max(560, Math.min(next, 10000)));
      return;
    }
    if (data?.dragonchess !== 1) return;

    if (data.kind === 'event' && data.event === 'ready') {
      board.current = { matchId: null, plies: 0, resigned: false };
      setBoardReady(true);
    } else if (data.kind === 'event' && data.event === 'start' && boardReady && data.data?.mode !== 'online') {
      playingLocally.current = true;
      board.current.matchId = null;
      setSelectedId(null);
    } else if (data.kind === 'event' && data.event === 'lobby') {
      lobby.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (data.kind === 'event' && data.event === 'gameover') {
      if (data.data?.reason === 'resignation' || live.current.match?.status === 'finished') return;
      save('report_dragonchess_result', {
        p_ply: board.current.plies,
        p_result: data.data?.winner ? data.data.winner.toLowerCase() : 'draw'
      }, 'The result could not be saved.');
    } else if (data.kind === 'net' && data.msg?.type === 'move') {
      if (!board.current.matchId) return;
      board.current.plies = data.msg.ply;
      save('submit_dragonchess_move', {
        p_ply: data.msg.ply, p_from: data.msg.from, p_to: data.msg.to
      }, 'Your move was not saved.');
    } else if (data.kind === 'net' && data.msg?.type === 'resign') {
      board.current.resigned = true;
      save('resign_dragonchess', {}, 'Your resignation was not saved.');
    } else if (data.kind === 'net' && data.msg?.type === 'sync-request') {
      refetch(true);
    }
  };
  React.useEffect(() => {
    const listener = event => handleMessage.current(event);
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, []);

  function openMatch(id) {
    playingLocally.current = false;
    setError('');
    setSelectedId(id);
    frame.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function leaveMatch() {
    playingLocally.current = true;
    board.current.matchId = null;
    setSelectedId(null);
    post({ kind: 'cmd', cmd: 'menu' });
  }

  async function runLobbyAction(rpc, args, after) {
    setBusy(true);
    setError('');
    const { data, error: actionError } = await sb.rpc(rpc, args);
    if (actionError) {
      setError(actionError.code === '23505'
        ? 'Finish your current Dragonchess challenge before creating another.'
        : actionError.message);
    }
    await loadSessions();
    if (!actionError && after) after(data);
    setBusy(false);
  }

  function createChallenge() {
    // Open the match as soon as a rival accepts.
    runLobbyAction('create_tournament_match', { game: 'dragonchess' }, () => { playingLocally.current = false; });
  }

  function removeMatch(id) {
    setConfirmingId(null);
    runLobbyAction('remove_dragonchess_match', { p_match_id: id }, () => {
      if (live.current.selectedId === id) leaveMatch();
    });
  }

  // A DM may have removed the match that is open here.
  React.useEffect(() => {
    if (loaded && selectedId && !session && match?.status !== 'finished') leaveMatch();
  }, [sessions]);

  function playerName(item, seatHouse) {
    const player = item.players.find(entry => entry.house === seatHouse);
    return `${player?.name || 'Player'} (House ${seatHouse})`;
  }

  function describe(item) {
    if (item.status === 'waiting') return 'Waiting for a rival house';
    if (item.status === 'finished') {
      if (!item.winner_house) return `Draw after ${item.moves} moves`;
      return `House ${item.winner_house} won${item.resigned ? ' by resignation' : ''} after ${item.moves} moves`;
    }
    const turn = isMine(item) && isMyTurn(item)
      ? 'Your turn'
      : `${item.moves % 2 === 0 ? 'Gold' : 'Shadow'} to move`;
    return `Move ${Math.floor(item.moves / 2) + 1} · ${turn}`;
  }

  function renderRow(item) {
    const mine = isMine(item);
    const canRemove = item.status !== 'finished'
      && (isDM || (item.status === 'waiting' && item.created_by === userId));
    const removeLabel = isDM ? 'Remove match' : 'Withdraw';
    return (
      <div className="games-match-row" key={item.id}>
        <div className="games-session-summary">
          <strong>
            {playerName(item, item.house_a)}{item.house_b ? ` vs ${playerName(item, item.house_b)}` : ''}
            {' '}<span className={`games-session-status ${item.status}`}>{item.status}</span>
          </strong>
          <small>{describe(item)}</small>
        </div>
        <span className="games-delete-actions">
          {item.status === 'waiting' && !mine && !isDM ? (
            <button
              className="btn btn-sm" type="button"
              disabled={busy || !house || item.house_a === house.toLowerCase()}
              onClick={() => runLobbyAction('join_tournament_match', { match_id: item.id }, () => openMatch(item.id))}
            >{item.house_a === house.toLowerCase() ? 'Your own house' : 'Accept challenge'}</button>
          ) : null}
          {item.status !== 'waiting' ? (
            <button
              className="btn btn-secondary btn-sm" type="button" disabled={selectedId === item.id}
              onClick={() => openMatch(item.id)}
            >{selectedId === item.id ? 'On the board' : mine && item.status === 'active' ? 'Play' : 'Watch'}</button>
          ) : null}
          {canRemove && confirmingId !== item.id ? (
            <button className="btn btn-secondary btn-sm" type="button" disabled={busy} onClick={() => setConfirmingId(item.id)}>{removeLabel}</button>
          ) : null}
          {canRemove && confirmingId === item.id ? <>
            <button className="btn btn-danger btn-sm" type="button" disabled={busy} onClick={() => removeMatch(item.id)}>Confirm</button>
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => setConfirmingId(null)}>Cancel</button>
          </> : null}
        </span>
      </div>
    );
  }

  const awaitingAgreement = session?.status === 'active' && Object.keys(match?.state?.reports || {}).length > 0;

  return (
    <>
      <div className="games-section" ref={lobby}>
        <div className="games-section-heading">
          <div><span className="games-kicker">Cross-house competition</span><h3>House matches</h3></div>
          {userId && !isDM && !hasOwnOpenMatch ? (
            <button className="btn" type="button" disabled={busy || !house || !loaded} onClick={createChallenge}>Challenge the other houses</button>
          ) : null}
        </div>
        <p className="games-note">
          {!userId
            ? 'Sign in to play against another house. Solo and same-device games are open to everyone.'
            : isDM
              ? 'Watch any match, or remove one that has been abandoned.'
              : 'The challenger plays Gold and moves first. Every move is saved, so you can leave and come back. A win earns your house 1 point.'}
        </p>
        {error ? <p className="games-error" role="alert">{error}</p> : null}
        {matchError ? <p className="games-error" role="alert">{matchError}</p> : null}
        {active.length || waiting.length ? (
          <div className="games-match-list">{[...active, ...waiting].map(renderRow)}</div>
        ) : userId && loaded ? <p className="empty-note">No open matches.</p> : null}
        {finished.length ? (
          <details className="games-completed">
            <summary className="games-note">Finished matches ({finished.length})</summary>
            <div className="games-match-list">{finished.map(renderRow)}</div>
          </details>
        ) : null}
      </div>

      {selectedId ? (
        <div className="games-match-row" role="status">
          <div>
            <strong>{session ? `${playerName(session, session.house_a)} as Gold vs ${playerName(session, session.house_b)} as Shadow` : 'Opening the match...'}</strong>
            <span>
              {matchLoading || !session ? 'Loading the board...'
                : session.status === 'finished' ? describe(session)
                  : awaitingAgreement ? 'The game has ended. The result counts once both players have seen the final board.'
                    : spectating ? 'You are watching. Moves appear as they are played.'
                      : connection === 'disconnected' ? 'Live updates are disconnected. Return to this tab to refresh the board.'
                        : opponentOnline ? 'Your opponent is at the board.'
                          : 'Your opponent is away. You can still move, and they will see it when they return.'}
            </span>
          </div>
          <button className="btn btn-secondary btn-sm" type="button" onClick={leaveMatch}>{spectating ? 'Stop watching' : 'Leave the board'}</button>
        </div>
      ) : null}

      <iframe
        ref={frame}
        title="Dragonchess: a Nocturne minigame"
        src="pages/games/Dragonchess.html?v=20261215-online"
        style={{ width: '100%', height: `${height}px`, marginTop: 16, border: 0, background: '#0b0612' }}
      />
    </>
  );
};

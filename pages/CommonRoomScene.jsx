// The illustrated common room: clickable scene, noticeboard, weekly event, room growth.
// Data comes from supabase-common-rooms.sql. Edit the numbers below to change how fast rooms grow.
const commonRoomLevels = [
  { level: 1, points: 0, name: 'A Humble Hearth' },
  { level: 2, points: 40, name: 'A Lived-in Hall' },
  { level: 3, points: 120, name: 'The Pride of the House' }
];

// Hotspots are percentages of the painting: [left, top, width, height]. Pets appear from level 2.
// `shelf` lists where each earned trophy stands: [centre, base, height]. The shelves are painted empty.
const commonRoomScenes = {
  Phoenix: {
    prop: { label: 'Ember Brazier', game: 'phoenix' },
    pet: { 2: ['Phoenix Chick', [21, 76, 11, 14]], 3: ['Young Phoenix', [19, 63, 15, 27]] },
    spots: {
      fire: [4, 36, 15, 31], board: [23, 42, 11, 24], window: [38, 7, 24, 47], table: [35, 63, 29.5, 21],
      shelf: [77, 11, 11, 54], globe: [88.5, 31, 11.5, 31], prop: [0, 65, 11, 32]
    },
    shelf: [[81.9, 31.0, 5.7], [85.1, 29.9, 5.7], [81.9, 40.6, 6.3], [85.1, 39.7, 6.3], [81.9, 51.0, 6.7], [85.1, 51.0, 6.7], [81.9, 59.3, 5.6], [85.1, 59.9, 5.6]],
    unlocks: {
      1: ['A roaring hearth, good chairs, and a game table'],
      2: ['Feather garlands with ember lights', 'A sleepy phoenix chick by the fire'],
      3: ['A chandelier of living fire', 'Gold-embroidered banners', 'The chick grows into a young phoenix']
    },
    lines: {
      window: ['The sky burns gold over the rooftops. Every ending here looks a little like a beginning.', 'Embers drift past the glass and refuse to go out.'],
      pet: ['It opens one bright eye, decides you are warm enough, and goes back to sleep.', 'A tiny puff of smoke. You think it likes you.']
    }
  },
  Fox: {
    prop: { label: 'Riddle Lantern', game: 'fox' },
    pet: { 2: ['Fox Cub', [11, 69, 11, 11]], 3: ['Fox Cub', [11, 69, 11, 11]] },
    spots: {
      fire: [0, 47, 14, 26], board: [23, 36, 10.5, 24], window: [37, 18, 28, 43], table: [39, 65, 25, 21],
      shelf: [75.5, 23, 13, 48], globe: [88.5, 31, 11.5, 48], prop: [0, 70, 11, 30]
    },
    shelf: [[78.8, 39.4, 6.3], [81.7, 39.4, 6.3], [84.6, 39.4, 6.3], [78.8, 47.8, 6.3], [81.7, 47.8, 6.3], [84.6, 47.8, 6.3], [78.8, 56.1, 6.3], [81.7, 56.1, 6.3], [84.6, 56.1, 6.3]],
    unlocks: {
      1: ['Lantern light, deep chairs, and a game table'],
      2: ['Garlands of leaves, acorns, and berries', 'A fox cub asleep by the fire'],
      3: ['A chandelier of woven branches and lanterns', 'Gold-leaf embroidered banners']
    },
    lines: {
      window: ['Fireflies blink between the trees. If it is a code, nobody has admitted to solving it.', 'Something russet slips between the trunks, and is gone before you can point.'],
      pet: ['One ear twitches. You are being judged, but kindly.', 'The little fox steals your bootlace and looks extremely innocent.']
    }
  },
  Selkie: {
    prop: { label: 'Tidepool', game: 'selkie' },
    pet: { 2: ['Seal Pup', [31, 74, 12, 15]], 3: ['Seal Pups', [31, 74, 18, 18]] },
    spots: {
      fire: [3, 44, 13, 22], board: [24, 39, 10.5, 24], window: [37, 3, 26, 51], table: [39, 63, 28, 21],
      shelf: [80, 12, 10, 57], globe: [90, 29, 10, 30], prop: [0, 74, 30, 26]
    },
    shelf: [[84.2, 32.8, 5.9], [87.2, 32.6, 5.9], [84.1, 42.6, 6.9], [87.3, 42.5, 6.9], [84.1, 52.1, 6.9], [87.3, 52.1, 6.9], [84.1, 61.9, 7.0], [87.3, 62.0, 7.0]],
    unlocks: {
      1: ['A sea-blue hearth, a tidepool, and a game table'],
      2: ['Garlands of shells and pearl lights', 'A seal pup asleep by the fire'],
      3: ['A chandelier of coral and crystal', 'Silver-wave banners and glowing jellyfish', 'A second seal pup joins the first']
    },
    lines: {
      window: ['Light falls through the water in long, slow ribbons. Something large and gentle swims by.', 'The kelp sways as if the whole sea were breathing.'],
      pet: ['It makes a small, wet, contented noise.', 'The pup rolls over. This is clearly an invitation.']
    }
  }
};

const commonRoomGames = [
  { id: 'phoenix', house: 'Phoenix', note: 'Memory' },
  { id: 'fox', house: 'Fox', note: 'Riddles' },
  { id: 'selkie', house: 'Selkie', note: 'Matching' }
];

const commonRoomTrophyKinds = {
  event: 'House event won',
  star: 'Constellation',
  cup: 'Tournament cup'
};

const commonRoomHouseKeys = ['phoenix', 'fox', 'selkie'];
const commonRoomTitle = key => key ? `House ${key[0].toUpperCase()}${key.slice(1)}` : '';

function commonRoomLevelFor(points) {
  return commonRoomLevels.filter(entry => points >= entry.points).pop() || commonRoomLevels[0];
}

function commonRoomSample(houseKey) {
  const ago = hours => new Date(Date.now() - hours * 3600000).toISOString();
  return {
    notes: [
      { id: 'sample-1', house: houseKey, body: 'Sample rumour: the kitchens leave one lantern lit on purpose. Find out why.', pinned: true, author_id: 'dev-user', author_name: 'The Academy', created_at: ago(20) },
      { id: 'sample-2', house: houseKey, body: 'Sample note: whoever borrowed my good quill, I am not angry, only disappointed.', pinned: false, author_id: 'someone', author_name: 'A housemate', created_at: ago(3) }
    ],
    events: [{ id: 'sample-event', title: 'Sample event: The Locked Music Box', prompt: 'It plays only when nobody is listening. How does your house hear the song?', points: 10, status: 'open', winner_house: null, created_at: ago(30) }],
    entries: [{ event_id: 'sample-event', author_id: 'someone', house: houseKey, author_name: 'A housemate', body: 'We ask the one person in the room who never listens.', updated_at: ago(2) }],
    trophies: [
      { kind: 'cup', title: 'Sample: First tournament win', earned_at: ago(400) },
      { kind: 'star', title: 'Sample: Constellation completed', earned_at: ago(200) },
      { kind: 'event', title: 'Sample: An older event', earned_at: ago(90) }
    ],
    points: 52
  };
}

function useCommonRoomData(house, offline) {
  const houseKey = house.toLowerCase();
  const [data, setData] = React.useState({ notes: [], events: [], entries: [], trophies: [], points: 0, ready: false });
  const [problem, setProblem] = React.useState('');
  const request = React.useRef(0);

  const reload = React.useCallback(async () => {
    const current = ++request.current;
    if (offline) {
      setData(previous => previous.ready ? previous : { ...commonRoomSample(houseKey), ready: true });
      return;
    }
    const [notes, events, points, trophies] = await Promise.all([
      sb.from('common_room_notes').select('*').eq('house', houseKey).order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(100),
      sb.from('house_events').select('*').order('created_at', { ascending: false }).limit(6),
      sb.from('house_points').select('points').eq('house', houseKey).maybeSingle(),
      sb.rpc('house_trophies', { p_house: houseKey })
    ]);
    const open = (events.data || []).find(event => event.status === 'open');
    const entries = open
      ? await sb.from('house_event_entries').select('*').eq('event_id', open.id).order('updated_at')
      : { data: [] };
    if (current !== request.current) return;
    const error = notes.error || events.error || entries.error || trophies.error;
    if (error) {
      setProblem(['42P01', 'PGRST205', 'PGRST202'].includes(error.code)
        ? 'The noticeboard has not been set up yet. The DM needs to run supabase-common-rooms.sql in the Supabase SQL editor.'
        : `The noticeboard could not be loaded: ${error.message}`);
    } else {
      setProblem('');
    }
    setData({
      notes: notes.data || [],
      events: events.data || [],
      entries: entries.data || [],
      trophies: trophies.data || [],
      points: points.data?.points || 0,
      ready: true
    });
  }, [houseKey, offline]);

  React.useEffect(() => {
    setData({ notes: [], events: [], entries: [], trophies: [], points: 0, ready: false });
    setProblem('');
    reload();
    if (offline) return undefined;
    let timer;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(reload, 250);
    };
    const channel = sb.channel(`common-room-${houseKey}`);
    ['common_room_notes', 'house_events', 'house_event_entries', 'house_points'].forEach(table => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
    });
    channel.subscribe();
    window.addEventListener('nocturne-games-refresh', refresh);
    return () => {
      request.current += 1;
      window.clearTimeout(timer);
      window.removeEventListener('nocturne-games-refresh', refresh);
      sb.removeChannel(channel);
    };
  }, [houseKey, offline, reload]);

  return { data, setData, problem, reload };
}

function CommonRoomNotices({ houseKey, dm, offline, store }) {
  const [body, setBody] = React.useState('');
  const [pinned, setPinned] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const { data, setData, problem, reload } = store;

  async function run(action, changeOffline) {
    if (busy) return false;
    setError('');
    if (offline) { setData(changeOffline); return true; }
    setBusy(true);
    const { error: failure } = await action();
    setBusy(false);
    if (failure) { setError(failure.message); return false; }
    await reload();
    return true;
  }

  async function post(event) {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    const done = await run(
      () => sb.from('common_room_notes').insert({ house: houseKey, body: text, pinned: dm && pinned }),
      previous => ({ ...previous, notes: [{ id: `dev-${Date.now()}`, house: houseKey, body: text, pinned: dm && pinned, author_id: 'dev-user', author_name: 'The Academy', created_at: new Date().toISOString() }, ...previous.notes] })
    );
    if (done) { setBody(''); setPinned(false); }
  }

  const notes = [...data.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return (
    <div>
      <p className="cr-hint">Only {commonRoomTitle(houseKey)} and the DM can read this board.</p>
      {problem ? <p className="cr-error" role="alert">{problem}</p> : null}
      {error ? <p className="cr-error" role="alert">{error}</p> : null}
      <div className="cr-corkboard">
        {notes.map(note => (
          <article className={`cr-note${note.pinned ? ' pinned' : ''}`} key={note.id}>
            {note.pinned ? <span className="cr-note-seal">Pinned</span> : null}
            <p>{note.body}</p>
            <footer>
              <span>{note.author_name || 'A housemate'}<small>{new Date(note.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span>
              <span className="cr-note-actions">
                {dm ? <button type="button" disabled={busy} onClick={() => run(
                  () => sb.from('common_room_notes').update({ pinned: !note.pinned }).eq('id', note.id),
                  previous => ({ ...previous, notes: previous.notes.map(item => item.id === note.id ? { ...item, pinned: !item.pinned } : item) })
                )}>{note.pinned ? 'Unpin' : 'Pin'}</button> : null}
                {dm || note.author_id === window.currentUserId ? <button type="button" disabled={busy} onClick={() => {
                  if (!window.confirm('Take this note down? This cannot be undone.')) return;
                  run(
                    () => sb.from('common_room_notes').delete().eq('id', note.id),
                    previous => ({ ...previous, notes: previous.notes.filter(item => item.id !== note.id) })
                  );
                }}>Take down</button> : null}
              </span>
            </footer>
          </article>
        ))}
        {!notes.length && !problem ? <p className="cr-empty">{data.ready ? 'The board is bare. Leave the first note.' : 'Reading the board...'}</p> : null}
      </div>
      {!problem ? (
        <form className="cr-form" onSubmit={post}>
          <label htmlFor="cr-note-body">{dm ? 'Post a rumour or secret for this house' : 'Leave a note, in character'}</label>
          <textarea id="cr-note-body" rows="3" maxLength="400" value={body} onChange={event => setBody(event.target.value)} />
          <div className="cr-form-row">
            {dm ? <label className="cr-check"><input type="checkbox" checked={pinned} onChange={event => setPinned(event.target.checked)} /> Pin to the top</label> : <span className="cr-hint">Signed with your character’s name</span>}
            <span className="cr-hint">{body.length}/400</span>
            <button className="cr-button" type="submit" disabled={busy || !body.trim()}>{busy ? 'Working...' : 'Post note'}</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function CommonRoomEvent({ houseKey, dm, offline, store }) {
  const { data, setData, problem, reload } = store;
  const open = data.events.find(event => event.status === 'open');
  const past = data.events.filter(event => event.status !== 'open');
  const mine = data.entries.find(entry => entry.author_id === window.currentUserId);
  const [answer, setAnswer] = React.useState('');
  const [draft, setDraft] = React.useState({ title: '', prompt: '', points: 10 });
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');
  const answeredEvent = React.useRef(null);

  // Fill the box with a saved answer once per event, without overwriting typing.
  React.useEffect(() => {
    if (!open) { answeredEvent.current = null; setAnswer(''); return; }
    const marker = `${open.id}:${mine ? 'saved' : 'new'}`;
    if (answeredEvent.current === marker) return;
    const switched = !answeredEvent.current?.startsWith(open.id);
    answeredEvent.current = marker;
    if (mine) setAnswer(previous => switched || !previous ? mine.body : previous);
    else if (switched) setAnswer('');
  }, [open?.id, mine?.body]);

  async function run(action, changeOffline, success) {
    if (busy) return false;
    setError('');
    setMessage('');
    if (offline) setData(changeOffline);
    else {
      setBusy(true);
      const { error: failure } = await action();
      setBusy(false);
      if (failure) { setError(failure.message); return false; }
      await reload();
    }
    setMessage(success);
    return true;
  }

  function closeEvent(winner) {
    const result = winner ? `give ${commonRoomTitle(winner)} ${open.points} points` : 'award no points';
    if (!window.confirm(`Close this event and ${result}? This cannot be undone.`)) return;
    run(
      () => sb.rpc('close_house_event', { p_event_id: open.id, p_winner: winner }),
      previous => ({
        ...previous,
        points: previous.points + (winner === houseKey ? open.points : 0),
        entries: [],
        trophies: winner === houseKey ? [...previous.trophies, { kind: 'event', title: open.title, earned_at: new Date().toISOString() }] : previous.trophies,
        events: previous.events.map(event => event.id === open.id ? { ...event, status: 'closed', winner_house: winner } : event)
      }),
      winner ? `${commonRoomTitle(winner)} wins ${open.points} points.` : 'The event is closed. No points were awarded.'
    );
  }

  if (problem) return <p className="cr-error" role="alert">{problem}</p>;
  const houses = dm ? commonRoomHouseKeys : [houseKey];
  return (
    <div>
      {error ? <p className="cr-error" role="alert">{error}</p> : null}
      <p className="cr-message" aria-live="polite">{message}</p>
      {open ? (
        <>
          <article className="cr-event">
            <span className="cr-event-points">{open.points} house points</span>
            <h4>{open.title}</h4>
            <p>{open.prompt}</p>
          </article>
          {houses.map(key => {
            const entries = data.entries.filter(entry => entry.house === key);
            return (
              <div className="cr-answers" key={key}>
                <h5>{dm ? commonRoomTitle(key) : 'What your house has so far'}</h5>
                {entries.map(entry => <p key={entry.author_id}><strong>{entry.author_name}</strong>{entry.body}</p>)}
                {!entries.length ? <p className="cr-empty">No answers yet.</p> : null}
                {dm ? <button className="cr-button" type="button" disabled={busy} onClick={() => closeEvent(key)}>Name {commonRoomTitle(key)} the winner</button> : null}
              </div>
            );
          })}
          {dm ? (
            <div className="cr-form-row">
              <button className="cr-button quiet" type="button" disabled={busy} onClick={() => closeEvent(null)}>Close with no winner</button>
            </div>
          ) : (
            <form className="cr-form" onSubmit={event => {
              event.preventDefault();
              if (!answer.trim()) return;
              run(
                () => sb.rpc('answer_house_event', { p_event_id: open.id, p_body: answer.trim() }),
                previous => previous,
                'Your answer is in. You can change it until the event closes.'
              );
            }}>
              <label htmlFor="cr-answer">{mine ? 'Change your answer' : 'Add your answer'}</label>
              <textarea id="cr-answer" rows="4" maxLength="1000" value={answer} onChange={event => setAnswer(event.target.value)} />
              <div className="cr-form-row">
                <span className="cr-hint">Only your house and the DM can see this. {answer.length}/1000</span>
                <button className="cr-button" type="submit" disabled={busy || !answer.trim()}>{busy ? 'Saving...' : 'Save answer'}</button>
              </div>
            </form>
          )}
        </>
      ) : dm ? (
        <form className="cr-form" onSubmit={async event => {
          event.preventDefault();
          const values = { title: draft.title.trim(), prompt: draft.prompt.trim(), points: Number(draft.points) };
          if (!values.title || !values.prompt) return;
          const done = await run(
            () => sb.from('house_events').insert(values),
            previous => ({ ...previous, entries: [], events: [{ ...values, id: `dev-${Date.now()}`, status: 'open', winner_house: null, created_at: new Date().toISOString() }, ...previous.events] }),
            'The event is posted in all three common rooms.'
          );
          if (done) setDraft({ title: '', prompt: '', points: 10 });
        }}>
          <p className="cr-hint">Post one prompt or mystery for all three houses. Each house answers in private, and you choose the winner.</p>
          <label htmlFor="cr-event-title">Event title</label>
          <input id="cr-event-title" type="text" maxLength="120" required value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} />
          <label htmlFor="cr-event-prompt">Prompt or mystery</label>
          <textarea id="cr-event-prompt" rows="5" maxLength="2000" required value={draft.prompt} onChange={event => setDraft({ ...draft, prompt: event.target.value })} />
          <label htmlFor="cr-event-points">Points for the winning house (1 to 50)</label>
          <input id="cr-event-points" type="number" min="1" max="50" required value={draft.points} onChange={event => setDraft({ ...draft, points: event.target.value })} />
          <div className="cr-form-row"><button className="cr-button" type="submit" disabled={busy}>{busy ? 'Posting...' : 'Post the event'}</button></div>
        </form>
      ) : <p className="cr-empty">{data.ready ? 'No event is running. Watch this board for the next one.' : 'Reading the board...'}</p>}
      {past.length ? (
        <div className="cr-past">
          <h5>Past events</h5>
          {past.map(event => <p key={event.id}><span>{event.title}</span><strong>{event.winner_house ? `${commonRoomTitle(event.winner_house)} +${event.points}` : 'No winner'}</strong></p>)}
        </div>
      ) : null}
    </div>
  );
}

function CommonRoomTrophies({ house, data, problem }) {
  const { points, trophies } = data;
  const current = commonRoomLevelFor(points);
  const next = commonRoomLevels.find(entry => entry.points > points);
  const progress = next ? (points - current.points) / (next.points - current.points) * 100 : 100;
  return (
    <div>
      {problem ? <p className="cr-error" role="alert">{problem}</p> : null}
      {trophies.length ? (
        <ul className="cr-trophies">
          {[...trophies].reverse().map((trophy, index) => (
            <li key={`${trophy.kind}-${trophy.earned_at}-${index}`}>
              <img src={`assets/common-rooms/trophy-${trophy.kind}.png`} alt="" />
              <span><strong>{trophy.title}</strong><small>{commonRoomTrophyKinds[trophy.kind]} · {new Date(trophy.earned_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></span>
            </li>
          ))}
        </ul>
      ) : !problem ? <p className="cr-empty">{data.ready ? 'The shelf is empty. Your first trophy will stand here for everyone in the house to see.' : 'Dusting the shelf...'}</p> : null}
      <p className="cr-hint">Earn a star by completing the weekly constellation, a laurel by winning a house event, and a cup for the first tournament win and every fifth win.</p>
      <h4 className="cr-subheading">How your room grows</h4>
      <div className="cr-growth">
        <strong>{points} house points</strong>
        <span>{next ? `${next.points - points} more to reach level ${next.level}` : 'Your room is fully grown'}</span>
        <div className="cr-bar" role="progressbar" aria-label="Progress to the next room level" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)}><i style={{ width: `${progress}%` }} /></div>
      </div>
      {commonRoomLevels.map(entry => {
        const unlocked = points >= entry.points;
        return (
          <div className={`cr-level${unlocked ? ' unlocked' : ''}`} key={entry.level}>
            <span className="cr-level-mark" aria-hidden="true"><b>{entry.level}</b></span>
            <div>
              <h5>{entry.name} <small>{unlocked ? 'Unlocked' : `Unlocks at ${entry.points} points`}</small></h5>
              <ul>{commonRoomScenes[house].unlocks[entry.level].map(item => <li key={item}>{item}</li>)}</ul>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// `games` maps a game id to its element; `constellation` stays mounted so its live stars are kept.
function CommonRoomScene({ house, details, dm, offline, playerName, games, gameNames, constellation }) {
  const houseKey = house.toLowerCase();
  const scene = commonRoomScenes[house];
  const store = useCommonRoomData(house, offline);
  const { data } = store;
  const [panel, setPanel] = React.useState(null);
  const [tab, setTab] = React.useState('notices');
  const [levelPreview, setLevelPreview] = React.useState(0);
  const [line, setLine] = React.useState(null);
  const [hint, setHint] = React.useState(null);
  const dialogRef = React.useRef(null);
  const visits = React.useRef(0);
  const level = levelPreview || commonRoomLevelFor(data.points).level;
  const openEvent = data.events.find(event => event.status === 'open');
  const seenKey = `nocturne-common-room-seen-${houseKey}-${window.currentUserId}`;
  const [seen, setSeen] = React.useState(() => window.localStorage.getItem(seenKey) || '');

  const fresh = item => !seen || new Date(item.created_at) > new Date(seen);
  const unread = data.notes.filter(note => note.author_id !== window.currentUserId && fresh(note)).length + (!dm && openEvent && fresh(openEvent) ? 1 : 0);

  // Reading the board marks everything currently on it as seen.
  React.useEffect(() => {
    if (panel !== 'board' || !data.ready) return;
    const newest = [...data.notes, ...(openEvent ? [openEvent] : [])].map(item => item.created_at).sort((a, b) => new Date(b) - new Date(a))[0];
    if (!newest || newest === seen) return;
    window.localStorage.setItem(seenKey, newest);
    setSeen(newest);
  }, [panel, data]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (panel && !dialog.open) dialog.showModal();
    if (!panel && dialog.open) dialog.close();
    if (panel) dialog.querySelector('.cr-window-body').scrollTop = 0;
    // The constellation canvas measures itself, so it must redraw once visible.
    if (panel === 'stars') window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }, [panel]);

  React.useEffect(() => {
    const close = () => setPanel(null);
    window.addEventListener('popstate', close);
    return () => window.removeEventListener('popstate', close);
  }, []);

  function openBoard(nextTab) {
    setTab(nextTab);
    setPanel('board');
  }

  function say(speaker, lines) {
    visits.current += 1;
    setLine({ speaker, text: lines[visits.current % lines.length], key: visits.current });
  }

  // Pointing at a place describes it in the dialogue box until you move away.
  const preview = place => ({ onMouseEnter: () => setHint(place), onMouseLeave: () => setHint(null), onFocus: () => setHint(place), onBlur: () => setHint(null) });
  const [petName, petSpot] = scene.pet[level] || [];
  const places = [
    { id: 'board', label: 'Noticeboard', hint: 'house notes and the weekly event', badge: unread, act: () => openBoard('notices') },
    { id: 'table', label: 'Game Table', hint: 'play any of the three house games', act: () => setPanel('games') },
    { id: 'globe', label: 'Star Globe', hint: 'the Shared Constellation', act: () => setPanel('stars') },
    { id: 'shelf', label: 'Trophy Shelf', hint: 'your trophies and how the room grows', act: () => setPanel('trophies') },
    { id: 'prop', label: scene.prop.label, hint: `play ${gameNames[scene.prop.game]}`, act: () => setPanel(scene.prop.game) },
    { id: 'fire', label: 'Hearth', hint: 'warm your hands and recall the house motto', act: () => say('The Hearth', [`“${details.motto}.” ${details.translation}.`, details.virtue]) },
    { id: 'window', label: 'Window', hint: 'look outside', act: () => say('The Window', scene.lines.window) },
    ...(petName ? [{ id: 'pet', label: petName, hint: 'say hello', act: () => say(petName, scene.lines.pet) }] : [])
  ];

  const titles = { board: 'The Noticeboard', games: 'The Game Table', stars: 'Shared Constellation', trophies: 'The Trophy Shelf', ...gameNames };
  const welcome = dm ? 'You are visiting as the DM. Choose a place in the room.' : `Welcome back${playerName ? `, ${playerName}` : ''}. Where would you like to go?`;

  return (
    <div className={`cr-root cr-${houseKey}`}>
      <div className="cr-stage">
          <div className="cr-scene">
            <img key={`${houseKey}-${level}`} className="cr-painting" src={`assets/common-rooms/${houseKey}-${level}.jpg`} alt={`${details.room}, the common room of House ${house}`} />
            {data.trophies.slice(-scene.shelf.length).map((trophy, index) => {
              const [left, bottom, height] = scene.shelf[index];
              return <img key={index} className="cr-trophy" src={`assets/common-rooms/trophy-${trophy.kind}.png`} alt="" style={{ left: `${left}%`, bottom: `${100 - bottom}%`, height: `${height}%` }} />;
            })}
            <span className="cr-firelight" aria-hidden="true" style={{ left: `${scene.spots.fire[0] - 8}%`, top: `${scene.spots.fire[1] - 12}%` }} />
            <span className="cr-motes" aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} style={{ left: `${(index * 37) % 97}%`, animationDelay: `${-(index * 1.7)}s`, animationDuration: `${11 + (index % 5) * 2}s` }} />)}</span>
            {places.map(place => {
              const [left, top, width, height] = place.id === 'pet' ? petSpot : scene.spots[place.id];
              const centre = left + width / 2;
              const edge = centre > 84 ? ' label-left' : centre < 16 ? ' label-right' : '';
              return (
                <button key={place.id} type="button" className={`cr-spot cr-spot-${place.id}${edge}`} style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} aria-label={place.badge ? `${place.label}, ${place.badge} new` : place.label} onClick={place.act} {...preview(place)}>
                  <span className="cr-marker" aria-hidden="true">{place.badge ? <b>{place.badge > 9 ? '9+' : place.badge}</b> : null}</span>
                  <span className="cr-spot-label" aria-hidden="true">{place.label}</span>
                </button>
              );
            })}
          </div>
        <div className="cr-nameplate">
          <img src={details.crest} alt="" />
          <span><strong>{details.room}</strong><small>House {house} · Room level {level}</small></span>
        </div>
        {openEvent ? <button className="cr-plaque" type="button" onClick={() => openBoard('event')}><small>House event · {openEvent.points} points</small><strong>{openEvent.title}</strong></button> : null}
      </div>

      <div className="cr-console">
        <div className="cr-dialogue">
          <div aria-live="polite">
            <span className="cr-speaker">{line ? line.speaker : details.room}</span>
            <p key={line ? line.key : 'welcome'}>{line ? line.text : welcome}</p>
          </div>
          <p className="cr-dialogue-hint" aria-hidden="true">{hint ? `${hint.label}: ${hint.hint}` : ''}</p>
        </div>
        <nav className="cr-menu" aria-label="Places in the common room">
          {places.map(place => (
            <button type="button" key={place.id} onClick={place.act} {...preview(place)}>
              <span>{place.label}</span>{place.badge ? <small>{place.badge} new</small> : null}
            </button>
          ))}
        </nav>
      </div>

      {dm ? (
        <label className="cr-level-preview">Preview room level
          <select className="input-field" value={levelPreview} onChange={event => setLevelPreview(Number(event.target.value))}>
            <option value="0">Current ({data.points} points)</option>
            {commonRoomLevels.map(entry => <option key={entry.level} value={entry.level}>Level {entry.level} ({entry.points} points)</option>)}
          </select>
        </label>
      ) : null}

      <dialog className="cr-window" ref={dialogRef} aria-labelledby="cr-window-title" onClose={() => setPanel(null)} onMouseDown={event => { if (event.target === event.currentTarget) setPanel(null); }}>
        <div className="cr-window-frame">
          <header>
            {gameNames[panel] ? <button className="cr-back" type="button" onClick={() => setPanel('games')}>All games</button> : null}
            <h3 id="cr-window-title">{titles[panel] || details.room}</h3>
            <button className="cr-close" type="button" aria-label="Close" onClick={() => setPanel(null)}>×</button>
          </header>
          <div className="cr-window-body">
            <div hidden={panel !== 'board'}>
              <div className="cr-tabs" role="group" aria-label="Noticeboard sections">
                <button type="button" aria-pressed={tab === 'notices'} onClick={() => setTab('notices')}>Notices</button>
                <button type="button" aria-pressed={tab === 'event'} onClick={() => setTab('event')}>House Event{openEvent ? ' ◆' : ''}</button>
              </div>
              <div hidden={tab !== 'notices'}><CommonRoomNotices houseKey={houseKey} dm={dm} offline={offline} store={store} /></div>
              <div hidden={tab !== 'event'}><CommonRoomEvent houseKey={houseKey} dm={dm} offline={offline} store={store} /></div>
            </div>
            <div hidden={panel !== 'games'} className="cr-games">
              {commonRoomGames.map(game => (
                <button type="button" key={game.id} className={`cr-${game.id}`} onClick={() => setPanel(game.id)}>
                  <img src={`assets/house-${game.id}.png`} alt="" />
                  <span><strong>{gameNames[game.id]}</strong><small>{game.note}</small></span>
                </button>
              ))}
              <button type="button" className={`cr-${houseKey}`} onClick={() => setPanel('stars')}>
                <i className="cr-star" aria-hidden="true">✦</i>
                <span><strong>Shared Constellation</strong><small>House {house}, together</small></span>
              </button>
            </div>
            {commonRoomGames.map(game => <div key={game.id} hidden={panel !== game.id}>{games[game.id]}</div>)}
            <div hidden={panel !== 'stars'}>{constellation}</div>
            <div hidden={panel !== 'trophies'}><CommonRoomTrophies house={house} data={data} problem={store.problem} /></div>
          </div>
        </div>
      </dialog>
    </div>
  );
}

window.CommonRoomScene = CommonRoomScene;

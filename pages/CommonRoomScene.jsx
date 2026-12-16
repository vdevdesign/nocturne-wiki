// The illustrated common room: clickable scene, noticeboard, weekly event, room growth.
// Data comes from supabase-common-rooms.sql. Edit the numbers below to change how fast rooms grow.
const commonRoomLevels = [
  { level: 1, points: 0, name: 'A Humble Hearth' },
  { level: 2, points: 40, name: 'A Lived-in Hall' },
  { level: 3, points: 120, name: 'The Pride of the House' }
];

// `projects` places what the house has paid for: garden [left, top, width], cat as a hotspot, and each
// candle as [centre, top, height].
// Hotspots are percentages of the painting: [left, top, width, height]. Pets appear from level 2.
// `props` are pictures laid over the painting: [centre, base, width]. Phoenix's table is painted with cards and coins.
// `shelf` lists where each earned trophy stands: [centre, base, height]. The shelves are painted empty.
const commonRoomScenes = {
  Phoenix: {
    prop: { label: 'Ember Brazier', game: 'phoenix' },
    pet: { 2: ['Phoenix Chick', [21, 76, 11, 14]], 3: ['Young Phoenix', [19, 63, 15, 27]] },
    spots: {
      fire: [4, 36, 15, 31], board: [23, 42, 11, 24], window: [38, 7, 24, 47], table: [41, 63.5, 17.5, 8.5], cards: [37.5, 70, 9, 7], coins: [51.5, 70, 9, 6], book: [60, 55, 6, 11],
      shelf: [77, 11, 11, 54], globe: [88.5, 31, 11.5, 31], prop: [0, 65, 11, 32], cauldron: [86.5, 72, 13.5, 26]
    },
    projects: {
      garden: [41, 38.5, 18], cat: [42, 79, 8.6, 18],
      candles: [[30, 23, 11], [34.5, 12, 9], [64.5, 14, 10], [69.5, 45, 11], [23, 8, 9], [75, 3, 9], [50, 32, 8]]
    },
    props: { 'cursed-storybook': [63, 65.2, 4.2] },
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
      fire: [0, 47, 14, 26], board: [23, 36, 10.5, 24], window: [37, 18, 28, 43], table: [45, 64, 13, 7.5], cards: [41, 69, 8, 7], coins: [50, 71.5, 7, 5], book: [59.5, 56, 6, 11],
      shelf: [75.5, 23, 13, 48], globe: [88.5, 31, 11.5, 48], prop: [0, 70, 11, 30], cauldron: [84.5, 72, 13.5, 26]
    },
    projects: {
      garden: [42.5, 44, 17], cat: [46, 79.5, 8.6, 18],
      candles: [[29, 26, 11], [33.5, 39, 10], [66.5, 37, 11], [72.5, 31, 10], [19.5, 39, 9], [85.5, 27, 10], [50, 31, 8]]
    },
    props: { 'cursed-storybook': [62.4, 66.8, 4.2], 'rune-cards': [45, 74.4, 6.2], coins: [53.6, 75.6, 4.8] },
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
      fire: [3, 44, 13, 22], board: [24, 39, 10.5, 24], window: [37, 3, 26, 51], table: [45, 62.5, 14, 8.5], cards: [41, 69.5, 8, 6], coins: [51.5, 71, 7, 5], book: [66.5, 55, 6, 11],
      shelf: [80, 12, 10, 57], globe: [90, 29, 10, 30], prop: [0, 74, 30, 26], cauldron: [86, 72, 13.5, 26]
    },
    projects: {
      garden: [41, 37.5, 18], cat: [78, 74, 8.6, 18],
      candles: [[21, 11, 10], [35, 29, 9], [64.5, 32, 10], [66.5, 47, 10], [77, 10, 9], [88.5, 12, 11], [50, 29, 8]]
    },
    props: { 'cursed-storybook': [69.4, 65.4, 4.2], 'rune-cards': [45.4, 74, 6.2], coins: [55, 74.6, 4.8] },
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

const commonRoomTrophyKinds = {
  event: 'House event won',
  star: 'Constellation',
  cup: 'Tournament cup'
};

const commonRoomHouseKeys = ['phoenix', 'fox', 'selkie'];
const commonRoomTitle = key => key ? `House ${key[0].toUpperCase()}${key.slice(1)}` : '';

const commonRoomTrophyCount = trophies => trophies.length ? `${trophies.length} ${trophies.length === 1 ? 'trophy' : 'trophies'}` : 'No trophies yet';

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
  const [signature, setSignature] = React.useState('');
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
    // Only sent when a DM fills it in; the database signs every other note itself.
    const name = dm ? signature.trim() : '';
    const done = await run(
      async () => {
        const result = await sb.from('common_room_notes').insert({ house: houseKey, body: text, pinned: dm && pinned, ...(name ? { author_name: name } : {}) });
        return name && result.error?.code === '42501'
          ? { error: { message: 'Signing as a character is not set up yet. Run the latest supabase-common-rooms.sql in the Supabase SQL editor, or clear the name to post as The Academy.' } }
          : result;
      },
      previous => ({ ...previous, notes: [{ id: `dev-${Date.now()}`, house: houseKey, body: text, pinned: dm && pinned, author_id: 'dev-user', author_name: name || 'The Academy', created_at: new Date().toISOString() }, ...previous.notes] })
    );
    if (done) { setBody(''); setSignature(''); setPinned(false); }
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
            <Markdown text={note.body} />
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
          <RichText compact id="cr-note-body" rows={3} maxLength={400} label="Note" value={body} onChange={setBody} />
          {dm ? <label htmlFor="cr-note-signature">Character name (optional)</label> : null}
          {dm ? <input id="cr-note-signature" type="text" maxLength="60" autoComplete="off" placeholder="Leave blank to sign as The Academy" value={signature} onChange={event => setSignature(event.target.value)} /> : null}
          <div className="cr-form-row">
            {dm ? <label className="cr-check"><input type="checkbox" checked={pinned} onChange={event => setPinned(event.target.checked)} /> Pin to the top</label> : <span className="cr-hint">Signed with your character’s name</span>}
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
            <Markdown text={open.prompt} />
          </article>
          {houses.map(key => {
            const entries = data.entries.filter(entry => entry.house === key);
            return (
              <div className="cr-answers" key={key}>
                <h5>{dm ? commonRoomTitle(key) : 'What your house has so far'}</h5>
                {entries.map(entry => <div className="cr-answer" key={entry.author_id}><strong>{entry.author_name}</strong><Markdown text={entry.body} /></div>)}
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
              <RichText compact id="cr-answer" rows={4} maxLength={1000} label="Your answer" value={answer} onChange={setAnswer} />
              <div className="cr-form-row">
                <span className="cr-hint">Only your house and the DM can see this.</span>
                <button className="cr-button" type="submit" disabled={busy || !answer.trim() || answer.length > 1000}>{busy ? 'Saving...' : 'Save answer'}</button>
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
          <input id="cr-event-title" type="text" maxLength="120" required value={draft.title} onChange={event => { const title = event.target.value; setDraft(now => ({ ...now, title })); }} />
          <label htmlFor="cr-event-prompt">Prompt or mystery</label>
          <RichText compact id="cr-event-prompt" rows={5} maxLength={2000} label="Prompt or mystery" value={draft.prompt} onChange={prompt => setDraft(now => ({ ...now, prompt }))} />
          <label htmlFor="cr-event-points">Points for the winning house (1 to 50)</label>
          <input id="cr-event-points" type="number" min="1" max="50" required value={draft.points} onChange={event => { const points = event.target.value; setDraft(now => ({ ...now, points })); }} />
          <div className="cr-form-row"><button className="cr-button" type="submit" disabled={busy || !draft.prompt.trim() || draft.prompt.length > 2000}>{busy ? 'Posting...' : 'Post the event'}</button></div>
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

function CommonRoomTrophies({ house, data, problem, visiting }) {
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
      ) : !problem ? <p className="cr-empty">{data.ready ? visiting ? `House ${house} has no trophies on show yet.` : 'The shelf is empty. Your first trophy will stand here for every house to admire.' : 'Dusting the shelf...'}</p> : null}
      <p className="cr-hint">Earn a star by completing the weekly constellation, a laurel by winning a house event, and a cup for the first tournament win and every fifth win.</p>
      <h4 className="cr-subheading">{visiting ? `How House ${house}’s room grows` : 'How your room grows'}</h4>
      <div className="cr-growth">
        <strong>{points} house points</strong>
        <span>{next ? `${next.points - points} more to reach level ${next.level}` : visiting ? 'This room is fully grown' : 'Your room is fully grown'}</span>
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

// The doors to the other houses: how grown each room is, what it has won, and the game only it keeps.
function CommonRoomDoors({ house, houses, homeHouse, offline, onVisit }) {
  const [rooms, setRooms] = React.useState({});
  const [problem, setProblem] = React.useState('');
  const others = Object.keys(houses).filter(name => name !== house);

  React.useEffect(() => {
    let active = true;
    if (offline) {
      setRooms(Object.fromEntries(others.map(name => [name, commonRoomSample(name.toLowerCase())])));
      return undefined;
    }
    Promise.all([
      sb.from('house_points').select('house, points'),
      ...others.map(name => sb.rpc('house_trophies', { p_house: name.toLowerCase() }))
    ]).then(([points, ...trophies]) => {
      if (!active) return;
      const error = points.error || trophies.find(result => result.error)?.error;
      if (error) setProblem(`The other rooms could not be checked: ${error.message}`);
      else setRooms(Object.fromEntries(others.map((name, index) => [name, {
        points: points.data.find(row => row.house === name.toLowerCase())?.points || 0,
        trophies: trophies[index].data || []
      }])));
    });
    return () => { active = false; };
  }, [house, offline]);

  return (
    <div>
      <p className="cr-hint">Each house keeps one game of its own. Visit a room to play it, see how far the room has grown, and admire its trophies.</p>
      {problem ? <p className="cr-error" role="alert">{problem}</p> : null}
      <div className="cr-doors">
        {others.map(name => {
          const room = rooms[name];
          const level = commonRoomLevelFor(room?.points || 0);
          const key = name.toLowerCase();
          return (
            <article className={`cr-door cr-door-${key}`} key={name}>
              {room ? <img className="cr-door-view" src={`assets/common-rooms/${key}-${level.level}.jpg`} alt="" /> : <div className="cr-door-view" />}
              <div className="cr-door-text">
                <h4>{houses[name].room}</h4>
                <p>{room ? `House ${name}, room level ${level.level}, ${room.points} points` : problem ? `House ${name}` : 'Peeking through the door...'}</p>
                {room ? (
                  <p className="cr-door-trophies">
                    {room.trophies.slice(-6).map((trophy, index) => <img key={index} src={`assets/common-rooms/trophy-${trophy.kind}.png`} alt="" title={trophy.title} />)}
                    <span>{commonRoomTrophyCount(room.trophies)}</span>
                  </p>
                ) : null}
                <p><strong>{houses[name].game}</strong>{houses[name].gameDescription}</p>
                <button className="cr-button" type="button" onClick={() => onVisit(name)}>{name === homeHouse ? 'Return to your room' : `Visit House ${name}`}</button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// `homeHouse` is the player's own house (null for a DM, who is at home everywhere). In any other room they are
// a guest: they can look around, see the trophies and play, but the notes, stars and gold stay private.
// `game` is this house's own minigame; `constellation` stays mounted so its live stars are kept.
function CommonRoomScene({ house, houses, homeHouse, onVisit, details, dm, offline, playerName, game, gameName, constellation }) {
  const houseKey = house.toLowerCase();
  const scene = commonRoomScenes[house];
  const visiting = !dm && homeHouse !== house;
  const store = useCommonRoomData(house, offline);
  const projects = window.useHouseProjects(houseKey, offline);
  const [guestProjects, setGuestProjects] = React.useState([]);
  const built = id => visiting ? guestProjects.includes(id) : projects.projects.some(project => project.id === id && project.done);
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
  const unread = visiting ? 0 : data.notes.filter(note => note.author_id !== window.currentUserId && fresh(note)).length + (!dm && openEvent && fresh(openEvent) ? 1 : 0);

  // Guests may only learn which projects are finished, not who paid for them.
  React.useEffect(() => {
    if (!visiting || offline) return undefined;
    let active = true;
    sb.rpc('finished_house_projects', { p_house: houseKey }).then(({ data: finished }) => {
      if (active) setGuestProjects(finished || []);
    });
    return () => { active = false; };
  }, [visiting, offline, houseKey]);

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

  // These games live on the House Games page, so a saved match is only ever open in one place.
  function openHouseGame(game) {
    window.dispatchEvent(new CustomEvent('nocturne-open-game', { detail: { scene: game, from: 'common-rooms' } }));
    window.navigateTo('games');
  }

  function say(speaker, lines) {
    visits.current += 1;
    setLine({ speaker, text: lines[visits.current % lines.length], key: visits.current });
  }

  // Pointing at a place describes it in the dialogue box until you move away.
  const preview = place => ({ onMouseEnter: () => setHint(place), onMouseLeave: () => setHint(null), onFocus: () => setHint(place), onBlur: () => setHint(null) });
  const [petName, petSpot] = scene.pet[level] || [];
  const places = [
    { id: 'board', label: 'Noticeboard', hint: visiting ? 'private to this house' : 'house notes and the weekly event', badge: unread, act: () => visiting
      ? say('The Noticeboard', [`Every note turns itself over as you lean in. Only House ${house} may read these.`])
      : openBoard('notices') },
    { id: 'table', label: 'Dragonchess', hint: 'sit down at the game table', act: () => openHouseGame('dragonchess') },
    { id: 'cards', label: 'Rune Duel', hint: 'pick up the rune cards and challenge a rival house', act: () => openHouseGame('rune_duel') },
    { id: 'coins', label: 'Fortune’s Coin', hint: 'wager some gold on heads or tails', act: () => openHouseGame('fortune') },
    { id: 'book', label: 'Cursed Storybook', hint: 'open Five Nights at Ashborn’s, if you dare', act: () => openHouseGame('ashborn') },
    { id: 'cauldron', label: 'Cauldron', hint: 'mix something in the Potion Workshop', act: () => openHouseGame('potions') },
    { id: 'globe', label: 'Star Globe', hint: visiting ? 'watch this house’s stars turn' : 'the Shared Constellation', act: () => visiting
      ? say('The Star Globe', [`The stars drift away from your fingers. Only House ${house} can add to this constellation.`])
      : setPanel('stars') },
    { id: 'shelf', label: 'Trophy Shelf', hint: visiting ? `what House ${house} has won, and how the room grows` : 'your trophies and how the room grows', act: () => setPanel('trophies') },
    { id: 'prop', label: scene.prop.label, hint: `play ${gameName}`, act: () => setPanel(scene.prop.game) },
    { id: 'fire', label: 'Hearth', hint: 'warm your hands and recall the house motto', act: () => say('The Hearth', [`“${details.motto}.” ${details.translation}.`, details.virtue]) },
    { id: 'window', label: 'Window', hint: 'look outside', act: () => say('The Window', scene.lines.window) },
    ...(petName ? [{ id: 'pet', label: petName, hint: 'say hello', act: () => say(petName, scene.lines.pet) }] : []),
    ...(built('cat') ? [{ id: 'cat', label: 'House Cat', hint: 'risk a hand', act: () => say('The House Cat', ['It considers you for a long moment, then pushes a quill off the table.', 'A slow blink. This is the highest honour available.', 'It has already had dinner. It would like you to know that it has not.']) }] : []),
    ...(visiting ? [] : [{ id: 'projects', label: 'House Projects', hint: 'pool gold for something new in this room', act: () => setPanel('projects') }])
  ];

  const titles = { board: 'The Noticeboard', stars: 'Shared Constellation', trophies: 'The Trophy Shelf', projects: 'House Projects', doors: 'Visit Another Common Room', [scene.prop.game]: gameName };
  const welcome = visiting ? `You are a guest of House ${house}. Admire the trophy shelf, or try ${gameName}.` : dm ? 'You are visiting as the DM. Choose a place in the room.' : `Welcome back${playerName ? `, ${playerName}` : ''}. Where would you like to go?`;

  return (
    <div className={`cr-root cr-${houseKey}`}>
      <div className="cr-stage">
          <div className="cr-scene">
            <img key={`${houseKey}-${level}`} className="cr-painting" src={`assets/common-rooms/${houseKey}-${level}.jpg`} alt={`${details.room}, the common room of House ${house}`} />
            {data.trophies.slice(-scene.shelf.length).map((trophy, index) => {
              const [left, bottom, height] = scene.shelf[index];
              return <img key={index} className="cr-trophy" src={`assets/common-rooms/trophy-${trophy.kind}.png`} alt="" style={{ left: `${left}%`, bottom: `${100 - bottom}%`, height: `${height}%` }} />;
            })}
            {built('garden') ? <img className="cr-project" src={`assets/common-rooms/project-garden-${houseKey}.png`} alt="" style={{ left: `${scene.projects.garden[0]}%`, top: `${scene.projects.garden[1]}%`, width: `${scene.projects.garden[2]}%` }} /> : null}
            {built('cat') ? <img className="cr-project" src={`assets/common-rooms/project-cat-${houseKey}.png`} alt="" style={{ left: `${scene.projects.cat[0]}%`, top: `${scene.projects.cat[1]}%`, width: `${scene.projects.cat[2]}%` }} /> : null}
            {built('candles') ? scene.projects.candles.map(([left, top, height], index) => <img key={index} className="cr-project cr-candle" src={`assets/common-rooms/project-candles-${houseKey}.png`} alt="" style={{ left: `${left}%`, top: `${top}%`, height: `${height}%`, animationDelay: `${-index * 1.3}s` }} />) : null}
            {Object.entries(scene.props).map(([name, [centre, base, width]]) => (
              <img key={name} className="cr-prop" src={`assets/common-rooms/${name}.svg`} alt="" style={{ left: `${centre}%`, bottom: `${100 - base}%`, width: `${width}%` }} />
            ))}
            {/* The cauldron is its own picture laid over the painting, standing inside its hotspot. */}
            <img className="cr-cauldron" src={`assets/common-rooms/cauldron-${houseKey}.png`} alt="" style={{ left: `${scene.spots.cauldron[0]}%`, top: `${scene.spots.cauldron[1]}%`, width: `${scene.spots.cauldron[2]}%` }} />
            <span className="cr-firelight" aria-hidden="true" style={{ left: `${scene.spots.fire[0] - 8}%`, top: `${scene.spots.fire[1] - 12}%` }} />
            <span className="cr-motes" aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} style={{ left: `${(index * 37) % 97}%`, animationDelay: `${-(index * 1.7)}s`, animationDuration: `${11 + (index % 5) * 2}s` }} />)}</span>
            {places.filter(place => place.id !== 'projects').map(place => {
              const [left, top, width, height] = place.id === 'pet' ? petSpot : place.id === 'cat' ? scene.projects.cat : scene.spots[place.id];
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
          <span><strong>{details.room}</strong><small>House {house} · Room level {level}{visiting && data.ready ? ` · ${commonRoomTrophyCount(data.trophies)}` : ''}</small></span>
        </div>
        {openEvent && !visiting ? <button className="cr-plaque" type="button" onClick={() => openBoard('event')}><small>House event · {openEvent.points} points</small><strong>{openEvent.title}</strong></button> : null}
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
          <div className="cr-menu-doors">
            {visiting ? <button type="button" onClick={() => onVisit(homeHouse)}>Return to your common room</button> : null}
            <button className={visiting ? 'quiet' : ''} type="button" onClick={() => setPanel('doors')}>Visit another common room</button>
          </div>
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
            <h3 id="cr-window-title">{titles[panel] || details.room}</h3>
            <button className="cr-close" type="button" aria-label="Close" onClick={() => setPanel(null)}>×</button>
          </header>
          <div className="cr-window-body">
            {panel === 'doors' ? <CommonRoomDoors house={house} houses={houses} homeHouse={homeHouse} offline={offline} onVisit={onVisit} /> : null}
            <div hidden={panel !== 'board'}>
              <div className="cr-tabs" role="group" aria-label="Noticeboard sections">
                <button type="button" aria-pressed={tab === 'notices'} onClick={() => setTab('notices')}>Notices</button>
                <button type="button" aria-pressed={tab === 'event'} onClick={() => setTab('event')}>House Event{openEvent ? ' ◆' : ''}</button>
              </div>
              <div hidden={tab !== 'notices'}><CommonRoomNotices houseKey={houseKey} dm={dm} offline={offline} store={store} /></div>
              <div hidden={tab !== 'event'}><CommonRoomEvent houseKey={houseKey} dm={dm} offline={offline} store={store} /></div>
            </div>
            <div hidden={panel !== scene.prop.game}>{game}</div>
            <div hidden={panel !== 'stars'}>{constellation}</div>
            <div hidden={panel !== 'projects'}><HouseProjects houseKey={houseKey} dm={dm} store={projects} /></div>
            <div hidden={panel !== 'trophies'}><CommonRoomTrophies house={house} data={data} problem={store.problem} visiting={visiting} /></div>
          </div>
        </div>
      </dialog>
    </div>
  );
}

window.CommonRoomScene = CommonRoomScene;

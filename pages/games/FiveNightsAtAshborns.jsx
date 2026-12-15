// Rules live in AshbornEngine.js, drawing and sound in AshbornRenderer.js.
// This file is the screen around them: menus, controls, HUD and rewards.
window.FiveNightsAtAshborns = function FiveNightsAtAshborns() {
  const engine = window.AshbornEngine;
  const art = window.AshbornRenderer;
  const SAVE_KEY = 'nocturne-ashborn-nights';
  const FAMILY_TIPS = [
    ['steward', 'Walks the halls by candlelight. Your light stops him for a couple of seconds, then he shrugs it off for a while.'],
    ['lady', 'Cannot move while your light is on her. Back away and do not let the oil run out.'],
    ['little', 'Fast, and giggles when close. A quick shine of your light sends her running.'],
    ['lord', 'Ignores your light and breaks through doors quickly. Stand still with your light off and he walks right by.']
  ];

  const readUnlocked = () => {
    try { return Math.max(1, Math.min(5, Number(localStorage.getItem(SAVE_KEY)) || 1)); } catch (_) { return 1; }
  };
  const canvasRef = React.useRef(null);
  const stageRef = React.useRef(null);
  const gameRef = React.useRef(null);
  const audioRef = React.useRef(null);
  const keysRef = React.useRef(new Set());
  const touchRef = React.useRef({ mx: 0, my: 0, run: false, light: false });
  const queueRef = React.useRef({ interact: false, ability: false });
  const pausedRef = React.useRef(false);
  const calmRef = React.useRef(false);
  const claimRef = React.useRef(false);
  const aliveRef = React.useRef(true);
  const [unlocked, setUnlocked] = React.useState(readUnlocked);
  const [night, setNight] = React.useState(readUnlocked);
  const [pickedClass, setPickedClass] = React.useState('rogue');
  const [phase, setPhase] = React.useState('menu');
  const [runId, setRunId] = React.useState(0);
  const [hud, setHud] = React.useState(null);
  const [message, setMessage] = React.useState('');
  const [reward, setReward] = React.useState('');
  const [caughtBy, setCaughtBy] = React.useState(null);
  const [paused, setPaused] = React.useState(false);
  const [picking, setPicking] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const [loadError, setLoadError] = React.useState('');
  const [calm, setCalm] = React.useState(() => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  const pickingRef = React.useRef(false);
  const hero = engine.CLASSES[pickedClass];
  const rules = engine.NIGHTS[night - 1];

  function togglePause(value) {
    pausedRef.current = value;
    setPaused(value);
    if (audioRef.current) audioRef.current[value ? 'pause' : 'resume']();
  }

  function showPicker(value) {
    pickingRef.current = value;
    setPicking(value);
  }

  function openPicker() {
    const g = gameRef.current;
    if (!g || g.phase !== 'playing') return;
    if (pickingRef.current) { showPicker(false); return; }
    if (g.canScry()) showPicker(true);
    else if (g.scrolls <= 0) setMessage('You have no scrying scrolls left tonight.');
    else if (!g.scry) setMessage('Stand still to read a scrying scroll.');
  }

  function scryRoom(roomId) {
    const g = gameRef.current;
    if (g && g.castScry(roomId)) {
      showPicker(false);
      setMessage(`You read the scroll. The ${engine.ROOMS[roomId].name.replace(/^The /, '')} swims into view.`);
    }
  }

  function startNight(which) {
    if (!audioRef.current) audioRef.current = art.createAudio();
    audioRef.current.setMuted(muted);
    audioRef.current.start();
    calmRef.current = calm;
    claimRef.current = false;
    keysRef.current.clear();
    touchRef.current = { mx: 0, my: 0, run: false, light: false };
    queueRef.current = { interact: false, ability: false };
    gameRef.current = engine.createGame({ night: which, classId: pickedClass });
    setNight(which);
    setReward('');
    setCaughtBy(null);
    showPicker(false);
    togglePause(false);
    setHud(null);
    setMessage(engine.NIGHTS[which - 1].intro);
    setPhase('playing');
    setRunId(id => id + 1);
  }

  async function claimGold() {
    if (claimRef.current) return;
    claimRef.current = true;
    if (!window.currentUserId || typeof sb === 'undefined') {
      setReward('Sign in to earn gold for escaping.');
      return;
    }
    setReward('Claiming your gold...');
    try {
      const { data, error } = await sb.rpc('claim_ashborn_gold');
      if (error) throw error;
      const awarded = Number(data?.awarded) || 0;
      const balance = Number(data?.balance) || 0;
      if (aliveRef.current) setReward(awarded ? `+${awarded} gold. Wallet: ${balance}.` : `You have already had today's gold. Wallet: ${balance}.`);
      window.dispatchEvent(new CustomEvent('nocturne-games-refresh'));
    } catch (error) {
      if (aliveRef.current) setReward(`The gold could not be claimed: ${error.message}`);
    }
  }

  React.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (audioRef.current) audioRef.current.close();
      audioRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    if (!runId) return undefined;
    const g = gameRef.current;
    const audio = audioRef.current;
    const keys = keysRef.current;
    let frame = 0;
    let renderer = null;
    let stopped = false;
    let last = performance.now();
    let hudAt = 0;
    let shake = 0;
    let scareAt = 0;

    function input() {
      const t = touchRef.current;
      const q = queueRef.current;
      const down = (...names) => names.some(name => keys.has(name));
      const frozen = pickingRef.current;
      const result = {
        mx: frozen ? 0 : t.mx + (down('d', 'arrowright') ? 1 : 0) - (down('a', 'arrowleft') ? 1 : 0),
        my: frozen ? 0 : t.my + (down('s', 'arrowdown') ? 1 : 0) - (down('w', 'arrowup') ? 1 : 0),
        run: t.run || keys.has('shift'),
        light: t.light || keys.has('f'),
        interact: q.interact,
        ability: q.ability
      };
      queueRef.current = { interact: false, ability: false };
      return result;
    }

    function updateHud() {
      const p = g.player;
      const target = g.target();
      setHud({
        hour: g.hour, suspicion: Math.round(g.suspicion), hunting: g.hunting, keys: g.keys, scrolls: g.scrolls,
        oil: Math.round(p.oil * 100), stamina: Math.round(p.stamina * 100), breath: Math.round(p.breath * 100),
        hidden: p.hidden, cooldown: Math.ceil(p.cooldown), room: p.room, action: target ? target.label : '',
        canScry: g.canScry(), scrying: Boolean(g.scry), freed: g.freed,
        listen: g.listen ? `You hear ${g.listen.text}${g.listen.near ? ', very close,' : ''} to the ${g.listen.dir}.` : '',
        hints: g.hints.map(h => ({ rooms: h.rooms, found: h.found })),
        opened: g.chests.filter(chest => chest.opened).map(chest => chest.room)
      });
    }

    function handleEvents() {
      g.events.splice(0).forEach(event => {
        if (event.type === 'message') setMessage(event.text);
        else if (event.type === 'sound') audio.play(event, g.player);
        else if (event.type === 'grab') { shake = 26; audio.play({ name: 'grab' }); showPicker(false); }
        else if (event.type === 'hunt') { shake = 14; audio.play({ name: 'hunt' }); showPicker(false); }
        else if (event.type === 'freed') shake = 30;
        else if (event.type === 'caught') { showPicker(false); audio.play({ name: 'scare', calm: calmRef.current }); }
      });
    }

    function loop(nowMs) {
      if (stopped) return;
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      if (pausedRef.current) return;
      if (g.phase === 'playing') {
        g.step(dt, input());
        handleEvents();
        audio.ambience(g);
        shake = Math.max(0, shake - dt * 40);
        renderer.draw(g, nowMs / 1000, shake);
        if (nowMs - hudAt > 110) { hudAt = nowMs; updateHud(); }
      } else if (g.phase === 'caught') {
        scareAt += dt;
        renderer.drawScare(g.caughtBy, scareAt);
        if (scareAt > 2.3) {
          stopped = true;
          setCaughtBy(g.caughtBy);
          setPhase('caught');
        }
      } else {
        stopped = true;
        const next = Math.min(5, g.night + 1);
        if (next > readUnlocked()) { try { localStorage.setItem(SAVE_KEY, String(next)); } catch (_) { /* Progress just will not be saved. */ } }
        setUnlocked(value => Math.max(value, next));
        setPhase('won');
        claimGold();
      }
    }

    function onKeyDown(event) {
      if (event.target && (/^(input|textarea|select)$/i.test(event.target.tagName) || event.target.isContentEditable)) return;
      if (event.ctrlKey || event.metaKey || event.altKey || g.phase !== 'playing') return;
      const key = event.key.toLowerCase();
      const onButton = event.target && event.target.tagName === 'BUTTON';
      if (key === 'escape' && pickingRef.current) { showPicker(false); return; }
      if (key === 'p' || key === 'escape') { if (!event.repeat) togglePause(!pausedRef.current); return; }
      if (pausedRef.current) return;
      // The scroll's room list is ordinary buttons: let the keyboard use them.
      if (pickingRef.current && key !== 'q') return;
      if (key.startsWith('arrow') || key === ' ') event.preventDefault();
      if (onButton) event.target.blur();
      keys.add(key);
      if (event.repeat) return;
      if (key === 'e') queueRef.current.interact = true;
      if (key === ' ') queueRef.current.ability = true;
      if (key === 'q') openPicker();
    }
    function onKeyUp(event) { keys.delete(event.key.toLowerCase()); }
    function onBlur() {
      keys.clear();
      touchRef.current = { mx: 0, my: 0, run: false, light: false };
      if (g.phase === 'playing') togglePause(true);
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    setLoadError('');
    art.loadSprites().then(images => {
      if (stopped) return;
      renderer = art.createRenderer(canvasRef.current, images, { calm: calmRef.current });
      if (stageRef.current) stageRef.current.scrollIntoView({ block: 'nearest' });
      last = performance.now();
      updateHud();
      frame = requestAnimationFrame(loop);
    }).catch(error => {
      if (stopped) return;
      setLoadError(`The manor would not load. ${error.message}. Check your connection and try again.`);
      setPhase('menu');
    });

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [runId]);

  React.useEffect(() => {
    if (picking && stageRef.current) stageRef.current.querySelector('.ashborn-picker .ashborn-room:not(:disabled)')?.focus();
  }, [picking]);

  function hold(set, clear) {
    return {
      onPointerDown: event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); set(touchRef.current); },
      onPointerUp: () => clear(touchRef.current),
      onPointerCancel: () => clear(touchRef.current),
      onContextMenu: event => event.preventDefault()
    };
  }

  function steer(event) {
    const pad = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - pad.left - pad.width / 2) / (pad.width / 2);
    const y = (event.clientY - pad.top - pad.height / 2) / (pad.height / 2);
    const far = Math.hypot(x, y);
    const t = touchRef.current;
    if (far < 0.2) { t.mx = 0; t.my = 0; t.run = false; return; }
    t.mx = x / far;
    t.my = y / far;
    t.run = far > 0.95;
  }
  function stopSteer() { Object.assign(touchRef.current, { mx: 0, my: 0, run: false }); }

  const playing = phase === 'playing';
  const hintRooms = new Set();
  if (hud) hud.hints.forEach(h => { if (!h.found) h.rooms.forEach(room => hintRooms.add(room)); });
  const hourLabel = hud ? `${hud.hour === 0 ? 12 : hud.hour} AM` : '12 AM';

  function floorPlan(pickable) {
    return (
      <div className="ashborn-plan" role="group" aria-label={pickable ? 'Choose a room to scry' : 'Floor plan of the manor'}>
        {Object.entries(engine.ROOMS).map(([id, room]) => {
          const here = hud && hud.room === id;
          const done = hud && hud.opened.includes(id);
          const maybe = hintRooms.has(id) && !done;
          const className = `ashborn-room${here ? ' here' : ''}${maybe ? ' maybe' : ''}${done ? ' done' : ''}`;
          const style = {
            left: `${room.x / engine.W * 100}%`, top: `${room.y / engine.H * 100}%`,
            width: `${room.w / engine.W * 100}%`, height: `${room.h / engine.H * 100}%`
          };
          const text = <><span>{room.name}</span>{here ? <b>YOU</b> : maybe ? <b>KEY?</b> : done ? <b>SEARCHED</b> : null}</>;
          return pickable
            ? <button type="button" key={id} className={className} style={style} disabled={here} onClick={() => scryRoom(id)}>{text}</button>
            : <div key={id} className={className} style={style}>{text}</div>;
        })}
      </div>
    );
  }

  const nightButtons = (
    <div className="ashborn-nights" role="group" aria-label="Choose a night">
      {engine.NIGHTS.map((entry, index) => {
        const number = index + 1;
        const locked = number > unlocked;
        return (
          <button type="button" key={number} disabled={locked} aria-pressed={night === number} className={night === number ? 'selected' : ''} onClick={() => setNight(number)}>
            <b>Night {number}</b><span>{locked ? 'Locked' : entry.title}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="games-section ashborn-game" role="region" aria-label="Five Nights at Ashborn's">
      <header className="ashborn-heading">
        <div>
          <h3>Five Nights at Ashborn's</h3>
          <p>Find the keys. Stay out of sight. Reach the front door.</p>
        </div>
        <div className="ashborn-options">
          <button type="button" aria-pressed={muted} onClick={() => { const next = !muted; setMuted(next); if (audioRef.current) audioRef.current.setMuted(next); }}>{muted ? 'Sound off' : 'Sound on'}</button>
          <button type="button" aria-pressed={calm} disabled={playing} title="No shaking or flashing, and quieter scares" onClick={() => setCalm(!calm)}>{calm ? 'Gentle scares on' : 'Gentle scares off'}</button>
          {playing ? <button type="button" onClick={() => togglePause(!paused)}>{paused ? 'Resume' : 'Pause'}</button> : null}
        </div>
      </header>

      <div className="ashborn-stage-wrap" ref={stageRef}>
        <canvas ref={canvasRef} className="ashborn-stage" width={art.VIEW_W} height={art.VIEW_H} aria-label="The dark halls of the Ashborn manor" />

        {playing && hud ? (
          <>
            <div className="ashborn-topbar">
              <span><b>{hourLabel}</b> Night {night}</span>
              <span>{engine.ROOMS[hud.room]?.name}</span>
              <span>Keys <b>{hud.keys}/{rules.keys}</b></span>
            </div>
            <div className="ashborn-bottombar">
              {hud.listen && !hud.scrying ? <p className="ashborn-listen">{hud.listen}</p> : null}
              {hud.action && !hud.scrying ? <p className="ashborn-prompt"><kbd>E</kbd> {hud.action}</p> : null}
            </div>
          </>
        ) : null}

        {picking ? (
          <div className="ashborn-overlay ashborn-picker">
            <h4>Scrying scroll</h4>
            <p>Choose a dark room to look into. The house is still moving, and any step breaks the vision.</p>
            {floorPlan(true)}
            <button type="button" className="ashborn-quiet" onClick={() => showPicker(false)}>Put the scroll away</button>
          </div>
        ) : null}

        {paused && playing ? (
          <div className="ashborn-overlay">
            <h4>Paused</h4>
            <button type="button" className="ashborn-start" onClick={() => togglePause(false)}>Keep going</button>
            <button type="button" className="ashborn-quiet" onClick={() => { togglePause(false); gameRef.current = null; setRunId(0); setPhase('menu'); }}>Leave the manor</button>
          </div>
        ) : null}

        {!playing ? (
          <div className="ashborn-overlay ashborn-menu">
            {phase === 'caught' ? <><h4>{engine.FAMILY[caughtBy]?.name} caught you</h4><p>You were in the {engine.ROOMS[hud?.room]?.name.replace(/^The /, '') || 'dark'} with {hud?.keys || 0} of {rules.keys} keys.</p></> : null}
            {phase === 'won' ? <><h4>{night === 5 ? 'The strings are cut' : `You survived night ${night}`}</h4><p>{night === 5 ? 'The two of you run until the manor is out of sight. Behind you, the green lights go out one by one.' : 'The door slams behind you. Tomorrow, the house will remember.'}</p>{reward ? <p className="ashborn-reward" role="status">{reward}</p> : null}</> : null}
            {loadError ? <p className="ashborn-error" role="alert">{loadError}</p> : null}
            {nightButtons}
            <div className="ashborn-classes" role="group" aria-label="Choose your adventurer">
              {Object.entries(engine.CLASSES).map(([id, entry]) => (
                <button type="button" key={id} className={`ashborn-class${pickedClass === id ? ' selected' : ''}`} aria-pressed={pickedClass === id} onClick={() => setPickedClass(id)}>
                  <img src={art.spriteUrl(id)} alt="" />
                  <span><strong>{entry.name}</strong><small>{entry.ability}</small></span>
                </button>
              ))}
            </div>
            <div className="ashborn-menu-actions">
              {phase === 'won' && night < 5 ? <button type="button" className="ashborn-start" onClick={() => startNight(night + 1)}>Begin night {night + 1}</button> : null}
              <button type="button" className={phase === 'won' && night < 5 ? 'ashborn-quiet' : 'ashborn-start'} onClick={() => startNight(night)}>{phase === 'caught' ? 'Try again' : phase === 'won' ? `Replay night ${night}` : `Enter on night ${night}`}</button>
            </div>
          </div>
        ) : null}
      </div>

      {playing && hud ? (
        <>
          <div className="ashborn-meters">
            <div className={`ashborn-meter suspicion${hud.hunting ? ' hunting' : ''}`}>
              <span>{hud.hunting ? 'HUNTED' : 'Suspicion'}</span>
              <div role="meter" aria-label="Suspicion" aria-valuemin="0" aria-valuemax="100" aria-valuenow={hud.suspicion}><i style={{ width: `${hud.suspicion}%` }} /></div>
            </div>
            <div className="ashborn-meter oil"><span>Lamp oil</span><div><i style={{ width: `${hud.oil}%` }} /></div></div>
            <div className="ashborn-meter stamina"><span>{hud.hidden ? 'Breath' : 'Stamina'}</span><div><i style={{ width: `${hud.hidden ? hud.breath : hud.stamina}%` }} /></div></div>
          </div>
          <p className="ashborn-message" aria-live="polite">{message}</p>

          <div className="ashborn-touch" aria-label="Touch controls">
            <div className="ashborn-stick" aria-label="Drag to move, drag to the edge to run"
              onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); steer(event); }}
              onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) steer(event); }}
              onPointerUp={stopSteer} onPointerCancel={stopSteer}><i /></div>
            <div className="ashborn-touch-buttons">
              <button type="button" {...hold(t => { t.light = true; }, t => { t.light = false; })}>Hold for light</button>
              <button type="button" disabled={!hud.action} onClick={() => { queueRef.current.interact = true; }}>{hud.action || 'Nothing near'}</button>
            </div>
          </div>

          <div className="ashborn-console">
            <div>
              <div className="ashborn-tools">
                <button type="button" className="ashborn-scry" onClick={openPicker} disabled={hud.scrolls === 0}>
                  <span className="ashborn-scrolls" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} className={i < hud.scrolls ? '' : 'spent'} />)}</span>
                  <span><strong>Scry ({hud.scrolls} left)</strong><small>{hud.scrolls === 0 ? 'No scrolls left' : hud.canScry ? 'Ready. Press Q' : hud.scrying ? 'Vision open' : 'Stand still first'}</small></span>
                </button>
                <button type="button" className="ashborn-scry" disabled={hud.cooldown > 0 || hud.hidden} onClick={() => { queueRef.current.ability = true; }}>
                  <span><strong>{hero.ability}</strong><small>{hud.cooldown > 0 ? `Ready in ${hud.cooldown}s` : 'Ready. Press Space'}</small></span>
                </button>
              </div>
              <h4>Whispers about the keys</h4>
              <ul className="ashborn-hints">
                {hud.hints.map((h, index) => <li key={index} className={h.found ? 'found' : ''}>{h.found ? 'Key found' : `A key is in the ${engine.ROOMS[h.rooms[0]].name} or the ${engine.ROOMS[h.rooms[1]].name}.`}</li>)}
                {night === 5 ? <li className={hud.freed ? 'found' : ''}>{hud.freed ? 'The chains are broken. Get to the Grand Foyer.' : 'Someone is chained in the Cellar. The gate needs every key.'}</li> : <li>The front door is in the Grand Foyer.</li>}
              </ul>
            </div>
            {floorPlan(false)}
          </div>
        </>
      ) : null}

      <div className="ashborn-guide" role="region" aria-label="How to play">
        <h4>How to play</h4>
        <ol>
          <li>You only see what is in front of you. Turn often, and watch for the red mark that shows someone is watching from the dark.</li>
          <li>Search chests for the night's keys. Each whisper names two rooms, and only one is right.</li>
          <li>Stand still and read one of your three scrying scrolls to light up any room for {engine.CLASSES.rogue.scry} seconds. A glowing chest holds a key.</li>
          <li>Being watched raises suspicion. A grab raises it a lot. At full suspicion they hunt you, and the next touch ends the night.</li>
          <li>Break their line of sight, shut doors behind you, or hide in a wardrobe until your breath runs low.</li>
          <li>Stand still to listen. You will hear who is near and which way they are.</li>
        </ol>

        <h4>Your adventurer's special skill</h4>
        <div className="ashborn-cards">
          {Object.entries(engine.CLASSES).map(([id, entry]) => (
            <article key={id} className={pickedClass === id ? 'selected' : ''}>
              <img src={art.spriteUrl(id)} alt="" />
              <div><strong>{entry.name}: {entry.ability}</strong><p>{entry.help}</p><small>Space to use. Ready again after {entry.cooldown} seconds.{pickedClass === id ? ' Your pick.' : ''}</small></div>
            </article>
          ))}
        </div>

        <h4>The family</h4>
        <div className="ashborn-cards family">
          {FAMILY_TIPS.map(([id, tip]) => {
            const first = engine.NIGHTS.findIndex(entry => entry.family.includes(id)) + 1;
            return (
              <article key={id}>
                <img src={art.spriteUrl(id)} alt="" />
                <div><strong>{engine.FAMILY[id].name}</strong><p>{tip}</p><small>From night {first}</small></div>
              </article>
            );
          })}
        </div>

        <h4>Controls</h4>
        <div className="ashborn-keyguide">
          <span><kbd>WASD</kbd> Move</span><span><kbd>Shift</kbd> Run (loud)</span><span><kbd>F</kbd> Hold for light</span><span><kbd>E</kbd> Search, hide, doors</span><span><kbd>Q</kbd> Scry</span><span><kbd>Space</kbd> Special skill</span><span><kbd>P</kbd> Pause</span>
        </div>
      </div>
    </div>
  );
};

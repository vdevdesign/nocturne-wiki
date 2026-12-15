// Five Nights at Ashborn's: game rules only. No drawing, no sound, no React,
// so the same code can be run by a bot to check the difficulty of each night.
(function (root) {
  const W = 43;
  const H = 31;

  // x, y, w, h describe the walkable interior of each room in tiles.
  const ROOMS = {
    library: { name: 'Library', x: 1, y: 1, w: 9, h: 7 },
    music: { name: 'Music Room', x: 11, y: 1, w: 8, h: 7 },
    guest: { name: 'Guest Room', x: 20, y: 1, w: 6, h: 7 },
    nursery: { name: 'Nursery', x: 27, y: 1, w: 7, h: 7 },
    study: { name: 'Lord’s Study', x: 35, y: 1, w: 7, h: 7 },
    northHall: { name: 'North Hall', x: 1, y: 9, w: 41, h: 2 },
    dining: { name: 'Dining Hall', x: 1, y: 12, w: 12, h: 7 },
    gallery: { name: 'Portrait Gallery', x: 14, y: 12, w: 14, h: 7 },
    chamber: { name: 'Lady’s Chamber', x: 29, y: 12, w: 7, h: 7 },
    chapel: { name: 'Chapel', x: 37, y: 12, w: 5, h: 7 },
    southHall: { name: 'South Hall', x: 1, y: 20, w: 41, h: 2 },
    kitchen: { name: 'Kitchen', x: 1, y: 23, w: 8, h: 7 },
    servants: { name: 'Servants’ Quarters', x: 10, y: 23, w: 6, h: 7 },
    foyer: { name: 'Grand Foyer', x: 17, y: 23, w: 9, h: 7 },
    conservatory: { name: 'Conservatory', x: 27, y: 23, w: 7, h: 7 },
    cellar: { name: 'The Cellar', x: 35, y: 23, w: 7, h: 7 }
  };

  const DOORS = [
    [5, 8], [14, 8], [22, 8], [30, 8], [38, 8], [10, 4], [34, 4],
    [4, 11], [16, 11], [25, 11], [32, 11], [39, 11], [13, 15], [28, 15],
    [9, 19], [20, 19], [32, 19], [39, 19],
    [4, 22], [12, 22], [30, 22], [38, 22], [9, 26], [26, 26]
  ];
  const ARCHES = [[20, 22], [21, 22], [22, 22]];
  const GATE = { x: 38, y: 22 };
  const EXIT = { x: 21, y: 29 };
  const START = { x: 22.5, y: 5.5 };
  const PRISONER = { x: 38.5, y: 27.4 };

  // type, x, y, w, h. Tall pieces block sight as well as movement.
  const FURNITURE = [
    ['shelf', 2, 3, 2, 1], ['shelf', 6, 3, 2, 1], ['shelf', 2, 5, 2, 1], ['shelf', 6, 5, 2, 1],
    ['piano', 14, 3, 2, 2], ['bed', 20, 1, 2, 2], ['bed', 29, 2, 1, 2], ['toys', 33, 6, 1, 1],
    ['desk', 37, 3, 3, 1], ['shelf', 36, 1, 4, 1],
    ['plant', 8, 9, 1, 1], ['plant', 19, 9, 1, 1], ['plant', 35, 9, 1, 1],
    ['table', 3, 14, 7, 2], ['statue', 18, 14, 1, 1], ['statue', 23, 14, 1, 1],
    ['statue', 16, 16, 1, 1], ['statue', 25, 16, 1, 1], ['bed', 29, 13, 2, 2],
    ['pew', 37, 14, 2, 1], ['pew', 40, 14, 2, 1], ['pew', 37, 16, 2, 1], ['pew', 40, 16, 2, 1],
    ['plant', 6, 20, 1, 1], ['plant', 28, 20, 1, 1],
    ['stove', 1, 23, 2, 1], ['table', 3, 26, 3, 1], ['bed', 10, 24, 1, 2], ['bed', 15, 24, 1, 2],
    ['plant', 17, 23, 1, 1], ['plant', 25, 23, 1, 1], ['statue', 18, 27, 1, 1], ['statue', 24, 27, 1, 1],
    ['plant', 28, 25, 1, 1], ['plant', 30, 27, 1, 1], ['plant', 32, 25, 1, 1],
    ['crate', 35, 29, 2, 1], ['crate', 41, 23, 1, 2]
  ];
  const CHESTS = [
    ['library', 1, 1], ['music', 18, 1], ['nursery', 33, 1], ['study', 41, 7], ['dining', 12, 12],
    ['gallery', 27, 18], ['chamber', 35, 12], ['chapel', 41, 12], ['kitchen', 8, 29],
    ['servants', 15, 29], ['conservatory', 33, 29]
  ];
  const WARDROBES = [
    [9, 1], [11, 7], [25, 1], [27, 7], [41, 1], [1, 9], [41, 9], [1, 18], [14, 18], [29, 18],
    [37, 12], [41, 20], [15, 20], [1, 29], [10, 29], [17, 29], [33, 23]
  ];

  const CLASSES = {
    fighter: { name: 'Fighter', role: 'Takes longer to rattle', ability: 'Shield Bash', help: 'Stun one family member within arm’s reach for 2 seconds. Suspicion builds 20% slower.', cooldown: 24, noise: 1, nerve: 0.8, scry: 7 },
    rogue: { name: 'Rogue', role: 'Barely makes a sound', ability: 'Shadowstep', help: 'Blink three paces ahead and shed some suspicion. Your footsteps carry half as far.', cooldown: 18, noise: 0.5, nerve: 1, scry: 7 },
    wizard: { name: 'Wizard', role: 'Sees further through scrolls', ability: 'Glamour', help: 'Turn invisible for 3.5 seconds. Scrying lasts longer.', cooldown: 21, noise: 1, nerve: 1, scry: 10 }
  };

  const FAMILY = {
    steward: { name: 'The Steward', sound: 'a hissing candle', patrol: 1.4, chase: 2.1, hunt: 3.2, range: 6, cone: 0.3, hold: 3.5, beat: ['northHall', 'dining', 'southHall', 'foyer', 'southHall', 'gallery'], at: [4.5, 17.5] },
    lady: { name: 'The Lady', sound: 'rustling silk', patrol: 1.55, chase: 2.25, hunt: 3.35, range: 6, cone: 0.35, hold: 3, beat: ['chamber', 'music', 'gallery', 'chapel', 'conservatory', 'library'], at: [32.5, 16.5] },
    little: { name: 'The Little One', sound: 'giggling', patrol: 2, chase: 2.7, hunt: 3.6, range: 5, cone: 0.2, hold: 4.5, beat: ['nursery', 'servants', 'kitchen', 'music', 'northHall', 'conservatory'], at: [12.5, 27.5] },
    lord: { name: 'The Lord', sound: 'heavy boots', patrol: 1.3, chase: 2.35, hunt: 3.45, range: 6, cone: 0.35, hold: 2.5, beat: ['study', 'southHall', 'library', 'chapel', 'dining', 'foyer'], at: [38.5, 14.8] }
  };

  const NIGHTS = [
    { title: 'The Candle in the Hall', family: ['steward'], keys: 1, gain: 0.6, speed: 0.9, pull: 0.06, intro: 'Only the Steward walks tonight. Your light makes him stop.' },
    { title: 'Silk on the Stairs', family: ['steward', 'lady'], keys: 1, gain: 0.7, speed: 0.93, pull: 0.08, intro: 'The Lady is up. She cannot move while your light is on her.' },
    { title: 'Hide and Seek', family: ['steward', 'lady', 'little'], keys: 2, gain: 0.78, speed: 0.95, pull: 0.07, intro: 'The Little One wants to play. Shine a light and she runs away.' },
    { title: 'The Master Wakes', family: ['steward', 'lady', 'little', 'lord'], keys: 2, gain: 0.7, speed: 0.93, pull: 0.07, intro: 'The Lord ignores light and breaks doors fast. He loses you when you stand still.' },
    { title: 'Cut the Strings', family: ['steward', 'lady', 'little', 'lord'], keys: 3, gain: 0.8, speed: 0.96, pull: 0.08, intro: 'Someone is chained in the cellar. Do not leave without them.' }
  ];

  const HOUR = 45;
  const LIGHT_RANGE = 6.5;
  // What the player can see: a cone in front of them and nothing else.
  const VIEW_RANGE = 6;
  const VIEW_HALF_ANGLE = 0.62;
  const WALK = 2.6;
  const RUN = 4;

  function buildTiles() {
    const solid = new Uint8Array(W * H).fill(1);
    const tall = new Uint8Array(W * H).fill(1);
    const open = (x, y) => { solid[y * W + x] = 0; tall[y * W + x] = 0; };
    Object.values(ROOMS).forEach(r => {
      for (let y = r.y; y < r.y + r.h; y += 1) for (let x = r.x; x < r.x + r.w; x += 1) open(x, y);
    });
    DOORS.concat(ARCHES).forEach(([x, y]) => open(x, y));
    const walls = solid.slice();
    FURNITURE.forEach(([type, fx, fy, w, h]) => {
      for (let y = fy; y < fy + h; y += 1) for (let x = fx; x < fx + w; x += 1) {
        solid[y * W + x] = 1;
        if (type === 'shelf' || type === 'statue') tall[y * W + x] = 1;
      }
    });
    CHESTS.forEach(([, x, y]) => { solid[y * W + x] = 1; });
    WARDROBES.forEach(([x, y]) => { solid[y * W + x] = 1; tall[y * W + x] = 1; });
    solid[27 * W + 38] = 1;
    return { solid, tall, walls };
  }

  function roomAt(x, y) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    return Object.keys(ROOMS).find(id => {
      const r = ROOMS[id];
      return tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h;
    }) || null;
  }

  function createGame({ night, classId, rng = Math.random }) {
    const rules = NIGHTS[night - 1];
    const hero = CLASSES[classId];
    const tiles = buildTiles();
    const doors = DOORS.map(([x, y]) => ({ x, y, closed: x === GATE.x && y === GATE.y, locked: x === GATE.x && y === GATE.y }));
    const doorAt = new Map(doors.map(d => [d.y * W + d.x, d]));
    const pick = list => list[Math.floor(rng() * list.length)];
    const shuffled = list => {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    // Each key comes with a hint naming two rooms, only one of which is right.
    // That is what the three scrying scrolls are for.
    const order = shuffled(CHESTS);
    const chests = CHESTS.map(([room, x, y]) => ({ room, x, y, opened: false, loot: 'note' }));
    const chestIn = room => chests.find(c => c.room === room);
    const hints = [];
    for (let i = 0; i < rules.keys; i += 1) {
      const real = order[i * 2][0];
      const decoy = order[i * 2 + 1][0];
      chestIn(real).loot = 'key';
      hints.push({ rooms: shuffled([real, decoy]), real, found: false });
    }
    order.slice(rules.keys * 2).forEach(([room], i) => { chestIn(room).loot = ['oil', 'incense', 'note'][i % 3]; });

    const g = {
      night, classId, rules, hero, tiles, doors, chests, hints,
      time: 0, hour: 0, phase: 'playing', caughtBy: null,
      suspicion: 0, hunting: false, calmTimer: 0, lastSeenAt: -99, seenBy: null,
      keys: 0, scrolls: 3, scry: null, freed: false, finale: false, listen: null,
      player: {
        x: START.x, y: START.y, fx: 0, fy: 1, moving: false, running: false, still: 0,
        hidden: false, wardrobe: null, compromised: false, breath: 1, stamina: 1, winded: false,
        oil: 1, lit: false, invisible: 0, cooldown: 0, search: null, stepPhase: 0, roomTime: 0, room: 'guest'
      },
      family: rules.family.map((kind, i) => {
        const f = FAMILY[kind];
        return {
          kind, info: f, x: f.at[0], y: f.at[1], fx: 0, fy: 1, mode: 'patrol', beat: i, goal: null,
          path: null, pathAt: -9, pathGoal: -1, wait: 1 + i, stunned: 0, lit: false, litFor: 0, resist: 0,
          fleeFor: 0, rattle: 0, sees: false, searchFor: 0, moving: false, stepPhase: 0, restUntil: 0
        };
      }),
      events: []
    };
    g.trail = { x: Math.floor(START.x), y: Math.floor(START.y) };
    const p = g.player;
    const emit = (type, data) => g.events.push({ type, ...data });
    const say = text => emit('message', { text });

    const closedAt = (tx, ty) => { const d = doorAt.get(ty * W + tx); return Boolean(d && d.closed); };
    const solidAt = (tx, ty) => tx < 0 || ty < 0 || tx >= W || ty >= H || tiles.solid[ty * W + tx] === 1 || closedAt(tx, ty);
    const opaqueAt = (tx, ty) => tx < 0 || ty < 0 || tx >= W || ty >= H || tiles.tall[ty * W + tx] === 1 || closedAt(tx, ty);

    function lineOfSight(ax, ay, bx, by) {
      const d = Math.hypot(bx - ax, by - ay);
      const n = Math.ceil(d / 0.12);
      for (let i = 1; i < n; i += 1) {
        const t = i / n;
        if (opaqueAt(Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t))) return false;
      }
      return true;
    }

    function blocked(x, y, r) {
      for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty += 1) {
        for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx += 1) {
          if (!solidAt(tx, ty)) continue;
          const cx = Math.max(tx, Math.min(x, tx + 1));
          const cy = Math.max(ty, Math.min(y, ty + 1));
          if (Math.hypot(x - cx, y - cy) < r) return true;
        }
      }
      return false;
    }

    // Breadth-first path over the floor. Closed doors are passable (the family
    // will rattle them open) but locked ones are not.
    function findPath(sx, sy, gx, gy) {
      const start = sy * W + sx;
      const goal = gy * W + gx;
      if (start === goal) return [];
      const from = new Int32Array(W * H).fill(-1);
      const queue = [start];
      from[start] = start;
      for (let i = 0; i < queue.length; i += 1) {
        const c = queue[i];
        if (c === goal) break;
        for (const n of [c + 1, c - 1, c + W, c - W]) {
          if (n < 0 || n >= W * H || from[n] !== -1 || tiles.solid[n]) continue;
          const d = doorAt.get(n);
          if (d && d.locked) continue;
          from[n] = c;
          queue.push(n);
        }
      }
      if (from[goal] === -1) return null;
      const path = [];
      for (let c = goal; c !== start; c = from[c]) path.unshift({ x: c % W, y: Math.floor(c / W) });
      return path;
    }

    function freeTileIn(roomId) {
      const r = ROOMS[roomId];
      for (let i = 0; i < 40; i += 1) {
        const x = r.x + Math.floor(rng() * r.w);
        const y = r.y + Math.floor(rng() * r.h);
        if (!tiles.solid[y * W + x]) return { x, y };
      }
      return null;
    }

    function noise(x, y, radius) {
      g.family.forEach(e => {
        if (e.stunned > 0 || e.fleeFor > 0 || e.mode === 'chase') return;
        const ears = e.kind === 'lord' ? 1.4 : 1;
        if (Math.hypot(e.x - x, e.y - y) > radius * ears) return;
        e.mode = 'investigate';
        e.goal = { x: Math.floor(x), y: Math.floor(y) };
        e.wait = 0;
      });
    }

    function leaveHiding() {
      if (!p.hidden) return;
      p.hidden = false;
      p.compromised = false;
      emit('sound', { name: 'wardrobe' });
    }

    function nearest(list, reach, cx, cy) {
      let best = null;
      let bestD = reach;
      list.forEach(item => {
        const d = Math.hypot(cx(item) - p.x, cy(item) - p.y);
        if (d < bestD) { best = item; bestD = d; }
      });
      return best;
    }

    // What the E key would do right now.
    function target() {
      if (p.hidden) return { type: 'leave', label: 'Step out' };
      if (g.night === 5 && !g.freed && Math.hypot(PRISONER.x - p.x, PRISONER.y - p.y) < 1.7) return { type: 'prisoner', label: 'Break the chains' };
      const chest = nearest(chests.filter(c => !c.opened), 1.35, c => c.x + 0.5, c => c.y + 0.5);
      if (chest) return { type: 'chest', chest, label: 'Search chest' };
      const spot = nearest(WARDROBES, 1.35, w => w[0] + 0.5, w => w[1] + 0.5);
      if (spot) return { type: 'wardrobe', spot, label: 'Hide' };
      if (Math.hypot(EXIT.x + 0.5 - p.x, EXIT.y + 0.7 - p.y) < 1.3) return { type: 'exit', label: 'Front door' };
      const door = nearest(doors, 1.5, d => d.x + 0.5, d => d.y + 0.5);
      if (door) return { type: 'door', door, label: door.locked ? 'Cellar gate' : door.closed ? 'Open door' : 'Shut door' };
      return null;
    }

    function interact() {
      const t = target();
      if (!t || p.search) return;
      if (t.type === 'leave') leaveHiding();
      else if (t.type === 'chest') { p.search = { chest: t.chest, left: 1.2, total: 1.2 }; emit('sound', { name: 'chest' }); }
      else if (t.type === 'prisoner') { p.search = { prisoner: true, left: 3.5, total: 3.5 }; emit('sound', { name: 'chain' }); }
      else if (t.type === 'wardrobe') {
        p.hidden = true;
        p.wardrobe = t.spot;
        p.compromised = g.family.some(e => e.sees);
        emit('sound', { name: 'wardrobe' });
        say(p.compromised ? 'They saw you climb in!' : 'Hold your breath. You cannot stay in here for long.');
      } else if (t.type === 'door') {
        const d = t.door;
        if (d.locked) {
          if (g.night === 5 && g.keys >= rules.keys) {
            d.locked = false; d.closed = false;
            emit('sound', { name: 'unlock' });
            say('The cellar gate swings open. Something is breathing down there.');
          } else say(g.night === 5 ? 'The cellar gate needs every key.' : 'The cellar gate is chained. Someone is crying behind it.');
          return;
        }
        const inWay = [p].concat(g.family).some(b => Math.abs(b.x - d.x - 0.5) < 0.8 && Math.abs(b.y - d.y - 0.5) < 0.8);
        if (!d.closed && inWay) { say('Step clear of the doorway to shut it.'); return; }
        d.closed = !d.closed;
        emit('sound', { name: d.closed ? 'doorShut' : 'doorOpen' });
        noise(p.x, p.y, d.closed ? 4 : 2.5);
      } else if (t.type === 'exit') {
        if (g.keys < rules.keys) say(`The front door is locked. Keys: ${g.keys} of ${rules.keys}.`);
        else if (g.night === 5 && !g.freed) say('You cannot leave them down there in chains. Go to the cellar.');
        else { g.phase = 'won'; emit('sound', { name: 'bell' }); }
      }
    }

    function finishSearch() {
      const s = p.search;
      p.search = null;
      if (s.prisoner) {
        g.freed = true;
        g.finale = true;
        g.suspicion = 0;
        g.family.forEach(e => { e.stunned = 8; e.mode = 'patrol'; e.path = null; });
        emit('sound', { name: 'snap' });
        emit('freed');
        say('The strings go slack. RUN for the front door before they pull tight again!');
        return;
      }
      const c = s.chest;
      c.opened = true;
      noise(p.x, p.y, 4.5 * hero.noise);
      if (c.loot === 'key') {
        g.keys += 1;
        g.hints.forEach(h => { if (h.real === c.room) h.found = true; });
        emit('sound', { name: 'key' });
        if (g.keys < rules.keys) say(`A brass key! ${rules.keys - g.keys} more to find.`);
        else say(g.night === 5 ? 'That is the last key. Now open the cellar gate.' : 'That is every key. Get to the Grand Foyer!');
      } else if (c.loot === 'oil') {
        p.oil = 1;
        emit('sound', { name: 'loot' });
        say('Lamp oil. Your light is full again.');
      } else if (c.loot === 'incense') {
        g.suspicion = Math.max(0, g.suspicion - 35);
        emit('sound', { name: 'loot' });
        say('Calming incense. The house settles a little.');
      } else {
        emit('sound', { name: 'empty' });
        say(pick(['Empty, except for a spool of green thread.', 'Empty. The lining has been scratched from the inside.', 'A torn family portrait. Every face has strings drawn on it.', 'Empty. The dust has been disturbed recently.']));
      }
    }

    function useAbility() {
      if (p.cooldown > 0 || p.hidden) return;
      if (g.classId === 'fighter') {
        const foe = nearest(g.family, 1.7, e => e.x, e => e.y);
        if (!foe) { say('No one is close enough to bash.'); return; }
        foe.stunned = 2;
        foe.mode = 'patrol';
        foe.path = null;
        noise(p.x, p.y, 5);
        say(`${foe.info.name} reels. Move!`);
      } else if (g.classId === 'rogue') {
        let landed = null;
        for (let step = 0.2; step <= 3.2; step += 0.2) {
          const x = p.x + p.fx * step;
          const y = p.y + p.fy * step;
          if (blocked(x, y, 0.28)) break;
          landed = { x, y };
        }
        if (!landed) { say('There is no room to step through.'); return; }
        emit('blink', { x: p.x, y: p.y });
        p.x = landed.x;
        p.y = landed.y;
        if (!g.hunting) g.suspicion = Math.max(0, g.suspicion - 18);
      } else {
        p.invisible = 3.5;
        say('Glamour holds. You are not here.');
      }
      p.cooldown = hero.cooldown;
      p.search = null;
      g.scry = null;
      emit('sound', { name: 'ability' });
    }

    function canScry() {
      return g.phase === 'playing' && g.scrolls > 0 && !p.moving && p.still > 0.3 && !p.search && !g.scry;
    }

    function castScry(roomId) {
      if (!canScry() || !ROOMS[roomId] || roomId === p.room) return false;
      g.scrolls -= 1;
      g.scry = { room: roomId, left: hero.scry, total: hero.scry };
      emit('sound', { name: 'scry' });
      return true;
    }

    function inLight(e) {
      if (!p.lit) return false;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > LIGHT_RANGE) return false;
      if (d > 0.4 && (dx * p.fx + dy * p.fy) / d < 0.84) return false;
      return lineOfSight(p.x, p.y, e.x, e.y);
    }

    // Whether the player can see this family member right now.
    function inView(e) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (p.hidden || d > (p.lit ? LIGHT_RANGE + 1 : VIEW_RANGE)) return false;
      if (d > 1 && (dx * p.fx + dy * p.fy) / d < Math.cos(VIEW_HALF_ANGLE + 0.08)) return false;
      return lineOfSight(p.x, p.y, e.x, e.y);
    }

    function canSee(e, d) {
      if (p.invisible > 0 || p.hidden || e.stunned > 0 || e.fleeFor > 0) return false;
      // The Lord only notices movement or light unless you are right beside him.
      if (e.kind === 'lord' && !p.moving && !p.lit && !p.search && d > 1.5 && !g.hunting) return false;
      const range = e.info.range * (p.lit ? 1.25 : 1);
      if (d > range) return false;
      if (d > 1.4) {
        const len = Math.hypot(e.fx, e.fy) || 1;
        if (((p.x - e.x) * e.fx + (p.y - e.y) * e.fy) / (d * len) < (e.mode === 'chase' ? -0.2 : e.info.cone)) return false;
      }
      return lineOfSight(e.x, e.y, p.x, p.y);
    }

    function face(e, dx, dy, dt) {
      const d = Math.hypot(dx, dy);
      if (d < 0.001) return;
      const k = Math.min(1, dt * 7);
      e.fx += (dx / d - e.fx) * k;
      e.fy += (dy / d - e.fy) * k;
    }

    // Returns true once the goal has been reached (or cannot be).
    function walk(e, gx, gy, speed, dt) {
      const sx = Math.floor(e.x);
      const sy = Math.floor(e.y);
      const goalId = gy * W + gx;
      if (!e.path || e.pathGoal !== goalId || g.time - e.pathAt > 1.5) {
        e.path = findPath(sx, sy, gx, gy);
        e.pathGoal = goalId;
        e.pathAt = g.time;
        if (!e.path) return true;
      }
      if (!e.path.length) return true;
      const next = e.path[0];
      const d = doorAt.get(next.y * W + next.x);
      if (d && d.closed) {
        const before = Math.floor(e.rattle / 0.7);
        e.rattle += dt;
        face(e, d.x + 0.5 - e.x, d.y + 0.5 - e.y, dt);
        if (Math.floor(e.rattle / 0.7) !== before) emit('sound', { name: 'rattle', x: e.x, y: e.y });
        if (e.rattle > e.info.hold) {
          d.closed = false;
          e.rattle = 0;
          emit('sound', { name: 'doorOpen', x: e.x, y: e.y });
        }
        return false;
      }
      e.rattle = 0;
      const dx = next.x + 0.5 - e.x;
      const dy = next.y + 0.5 - e.y;
      const dist = Math.hypot(dx, dy);
      const step = speed * dt;
      face(e, dx, dy, dt);
      e.moving = true;
      if (dist <= step) { e.x = next.x + 0.5; e.y = next.y + 0.5; e.path.shift(); } else { e.x += dx / dist * step; e.y += dy / dist * step; }
      return false;
    }

    function choosePatrol(e) {
      const pull = rules.pull + g.hour * 0.03 + (p.roomTime > 25 ? 0.35 : 0);
      let room;
      if (g.time > e.restUntil && rng() < pull) room = p.room;
      if (!room || room === 'cellar') {
        e.beat = (e.beat + 1) % e.info.beat.length;
        room = e.info.beat[e.beat];
      }
      if (g.time < e.restUntil && room === p.room) room = e.info.beat[(e.beat + 1) % e.info.beat.length];
      e.goal = freeTileIn(room);
    }

    function think(e, dt) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      const wasX = e.x;
      const wasY = e.y;
      e.moving = false;
      e.stunned = Math.max(0, e.stunned - dt);
      e.resist = Math.max(0, e.resist - dt);
      e.lit = inLight(e) && e.kind !== 'lord';
      const held = e.lit && e.resist <= 0 && !g.finale;
      e.held = held && e.kind !== 'little';
      if (held) {
        e.litFor += dt;
        if (e.kind === 'steward' && e.litFor > 2.6) { e.resist = 5; e.litFor = 0; }
        if (e.kind === 'little' && e.litFor > 0.45) {
          e.fleeFor = 7;
          e.litFor = 0;
          e.mode = 'patrol';
          e.goal = freeTileIn(Math.hypot(e.x - 30, e.y - 4) > 14 ? 'nursery' : 'kitchen');
          emit('sound', { name: 'giggle', x: e.x, y: e.y });
        }
      } else e.litFor = Math.max(0, e.litFor - dt);
      e.sees = canSee(e, d) && !e.held;
      if (e.stunned > 0 || e.held) return;

      const speed = rules.speed * (1 + g.hour * 0.015);
      if (e.fleeFor > 0) {
        e.fleeFor -= dt;
        if (e.goal && walk(e, e.goal.x, e.goal.y, 4.2, dt)) e.fleeFor = 0;
      } else if (g.hunting && (e.sees || e === g.seenBy || d < 9)) {
        if (!p.hidden || p.compromised) {
          e.mode = 'chase';
          if (d < 1 && lineOfSight(e.x, e.y, p.x, p.y)) { face(e, p.x - e.x, p.y - e.y, dt); e.x += (p.x - e.x) * Math.min(1, dt * 4); e.y += (p.y - e.y) * Math.min(1, dt * 4); e.path = null; }
          else {
            // They only know where you are for a moment after losing sight of
            // you. After that they run to the last place you were seen.
            if (g.finale || g.time - g.lastSeenAt < 0.8) g.trail = { x: Math.floor(p.x), y: Math.floor(p.y) };
            if (walk(e, g.trail.x, g.trail.y, e.info.hunt * speed, dt) && !e.sees) { e.mode = 'search'; e.searchFor = 3; }
          }
        } else if (e.mode === 'chase') { e.mode = 'search'; e.searchFor = 4; }
      } else if (e.sees) {
        e.mode = 'chase';
        e.goal = { x: Math.floor(p.x), y: Math.floor(p.y) };
        face(e, p.x - e.x, p.y - e.y, dt);
        // A first glimpse makes them stop and stare. They close in once sure.
        if (g.suspicion > 30 && d > 0.6) walk(e, e.goal.x, e.goal.y, e.info.chase * speed, dt);
      } else if (e.mode === 'chase' || e.mode === 'investigate') {
        if (!e.goal || walk(e, e.goal.x, e.goal.y, e.info.chase * speed, dt)) { e.mode = 'search'; e.searchFor = 3; }
      }
      if (e.mode === 'search') {
        e.searchFor -= dt;
        const a = Math.atan2(e.fy, e.fx) + dt * 1.8;
        e.fx = Math.cos(a);
        e.fy = Math.sin(a);
        if (e.searchFor <= 0) { e.mode = 'patrol'; e.goal = null; e.restUntil = g.time + 14; }
      } else if (e.mode === 'patrol' && e.fleeFor <= 0) {
        if (e.wait > 0) e.wait -= dt;
        else if (!e.goal) choosePatrol(e);
        else if (walk(e, e.goal.x, e.goal.y, e.info.patrol * speed, dt)) { e.goal = null; e.wait = 0.8 + rng() * 2; }
      }
      const moved = Math.hypot(e.x - wasX, e.y - wasY);
      const before = Math.floor(e.stepPhase);
      e.stepPhase += moved * 1.5;
      if (Math.floor(e.stepPhase) !== before) emit('sound', { name: 'step', kind: e.kind, x: e.x, y: e.y });
    }

    function step(dt, input) {
      if (g.phase !== 'playing') return;
      g.time += dt;
      g.hour = Math.min(5, Math.floor(g.time / HOUR));

      // Player
      let mx = input.mx || 0;
      let my = input.my || 0;
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      p.moving = len > 0.15;
      if (p.moving) {
        leaveHiding();
        p.search = null;
        if (g.scry) { g.scry = null; say('You moved, and the vision broke.'); }
        p.still = 0;
        const n = Math.hypot(mx, my);
        p.fx = mx / n;
        p.fy = my / n;
        p.running = Boolean(input.run) && !p.winded;
        const speed = p.running ? RUN : WALK;
        const before = Math.floor(p.stepPhase);
        const ox = p.x;
        const oy = p.y;
        if (!blocked(p.x + mx * speed * dt, p.y, 0.28)) p.x += mx * speed * dt;
        if (!blocked(p.x, p.y + my * speed * dt, 0.28)) p.y += my * speed * dt;
        p.stepPhase += Math.hypot(p.x - ox, p.y - oy) * 1.3;
        if (Math.floor(p.stepPhase) !== before) {
          emit('sound', { name: 'ownStep', run: p.running });
          noise(p.x, p.y, (p.running ? 7 : 1.8) * hero.noise);
        }
      } else { p.running = false; p.still += dt; }
      p.stamina = Math.max(0, Math.min(1, p.stamina + (p.running ? -dt / 5 : dt / 7)));
      if (p.stamina === 0) p.winded = true;
      if (p.stamina > 0.3) p.winded = false;
      p.lit = Boolean(input.light) && p.oil > 0 && !p.hidden && !g.scry;
      p.oil = Math.max(0, Math.min(1, p.oil + (p.lit ? -dt / 8 : dt / 22)));
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.invisible = Math.max(0, p.invisible - dt);
      const room = roomAt(p.x, p.y);
      if (room && room !== p.room) { p.room = room; p.roomTime = 0; } else p.roomTime += dt;
      if (input.interact) interact();
      if (input.ability) useAbility();
      if (g.phase !== 'playing') return;
      if (p.search) { p.search.left -= dt; if (p.search.left <= 0) finishSearch(); }
      if (g.scry) { g.scry.left -= dt; if (g.scry.left <= 0) g.scry = null; }
      if (p.hidden) {
        p.breath = Math.max(0, p.breath - dt / 9);
        if (p.breath === 0) {
          g.suspicion = Math.min(100, g.suspicion + 16 * dt);
          if (Math.floor(g.time) !== Math.floor(g.time - dt)) { noise(p.x, p.y, 8); say('You gasp for air. They can hear you!'); }
        }
      } else p.breath = Math.min(1, p.breath + dt / 6);

      // Family
      g.family.forEach(e => think(e, dt));

      // Suspicion
      let gain = 0;
      let grabbed = null;
      const grace = g.time < 4;
      g.family.forEach(e => {
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        const exposed = !p.hidden || p.compromised || p.breath === 0;
        if (d < 0.95 && exposed && p.invisible <= 0 && e.stunned <= 0 && e.fleeFor <= 0 && !e.held && lineOfSight(e.x, e.y, p.x, p.y)) {
          grabbed = e;
        }
        if (e.sees) {
          const near = 1.5 - Math.min(1, d / e.info.range) * 0.9;
          const rate = 27 * near * rules.gain * hero.nerve * (p.lit ? 1.25 : 1) * (p.running ? 1.15 : 1);
          if (rate > gain) { gain = rate; g.seenBy = e; }
        }
      });
      if (grace) gain = 0;
      // Being touched early is a warning, not the end: a big jolt of suspicion
      // and a moment to tear free. At full suspicion the same touch is fatal.
      if (grabbed && !g.hunting && !grace) {
        g.suspicion = Math.min(100, g.suspicion + 45);
        g.seenBy = grabbed;
        g.lastSeenAt = g.time;
        grabbed.stunned = 2.5;
        p.search = null;
        g.scry = null;
        if (p.hidden) { p.hidden = false; p.compromised = false; }
        emit('grab', { kind: grabbed.kind });
        say(`${grabbed.info.name} grabs at you! Tear free and run!`);
        grabbed = null;
      }
      if (gain > 0) {
        g.lastSeenAt = g.time;
        g.suspicion = Math.min(100, g.suspicion + gain * dt);
      } else if (!g.hunting && g.time - g.lastSeenAt > 1 && !(p.hidden && p.breath === 0)) {
        g.suspicion = Math.max(0, g.suspicion - (p.hidden ? 15 : 9) * dt);
      }
      if (g.finale && !g.hunting && g.family.every(e => e.stunned <= 0)) {
        g.hunting = true;
        g.suspicion = 100;
        g.lastSeenAt = g.time + 600;
        emit('hunt');
      }
      if (!g.hunting && g.suspicion >= 100) {
        g.hunting = true;
        emit('hunt');
        say('THEY KNOW. Break their sight and hide!');
      }
      if (g.hunting) {
        g.suspicion = 100;
        if (grabbed) {
          g.phase = 'caught';
          g.caughtBy = grabbed.kind;
          emit('caught', { kind: grabbed.kind });
          return;
        }
        if (g.time - g.lastSeenAt > 3) {
          g.hunting = false;
          g.suspicion = 55;
          g.family.forEach(e => { if (e.mode === 'chase') { e.mode = 'search'; e.searchFor = 2; } e.restUntil = g.time + 14; });
          emit('lost');
          say('They lost you. For now.');
        }
      }

      // Standing still lets you listen through the walls.
      g.listen = null;
      if (p.still > 0.7) {
        const near = g.family.filter(e => e.stunned <= 0).map(e => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < 9) {
          const dx = near.e.x - p.x;
          const dy = near.e.y - p.y;
          g.listen = { text: near.e.info.sound, near: near.d < 4, dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north') };
        }
      }
    }

    Object.assign(g, { step, castScry, canScry, inView, target, lineOfSight, opaqueAt, solidAt, findPath, blocked });
    return g;
  }

  root.AshbornEngine = { W, H, ROOMS, DOORS, ARCHES, GATE, EXIT, START, PRISONER, FURNITURE, CHESTS, WARDROBES, CLASSES, FAMILY, NIGHTS, LIGHT_RANGE, VIEW_RANGE, VIEW_HALF_ANGLE, buildTiles, roomAt, createGame };
})(typeof window === 'undefined' ? globalThis : window);

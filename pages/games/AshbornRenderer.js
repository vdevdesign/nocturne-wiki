// Five Nights at Ashborn's: drawing and sound. Reads game state from
// AshbornEngine and never changes it.
(function () {
  const E = window.AshbornEngine;
  const T = 64;
  const VIEW_W = 1088;
  const VIEW_H = 704;
  const LIGHT_SCALE = 4;
  const BASE = 'assets/ashborn/';
  const SPRITES = {
    steward: 'steward', lord: 'lord', lady: 'lady', little: 'little-one', chained: 'chained-one',
    fighter: 'fighter', rogue: 'rogue', wizard: 'wizard',
    'scare-steward': 'scare-steward', 'scare-lord': 'scare-lord', 'scare-lady': 'scare-lady', 'scare-little': 'scare-little-one'
  };
  // Where each sprite stands inside its picture: centre x, feet y, eye height.
  const ANCHOR = {
    steward: [40, 107, 27], lord: [40, 105, 21], lady: [40, 105, 21], little: [40, 111, 33],
    fighter: [40, 105, 0], rogue: [40, 105, 0], wizard: [40, 109, 0], chained: [52, 116, 0]
  };
  const FLOORS = {
    library: ['#4a3426', '#533b2b'], music: ['#3b2f45', '#43364e'], guest: ['#4b3b33', '#54433a'], nursery: ['#4d3a4c', '#574256'],
    study: ['#3d2a24', '#46312a'], northHall: ['#45262b', '#4d2b30'], southHall: ['#45262b', '#4d2b30'], dining: ['#48372a', '#514030'],
    gallery: ['#3a3b47', '#424350'], chamber: ['#472838', '#502e40'], chapel: ['#363c46', '#3e4550'], kitchen: ['#4a4a46', '#3a3b39'],
    servants: ['#41372d', '#4a3f34'], foyer: ['#50484a', '#3a3438'], conservatory: ['#2f4237', '#364b3f'], cellar: ['#292a30', '#303138']
  };

  let sprites = null;
  function loadSprites() {
    if (!sprites) {
      sprites = Promise.all(Object.entries(SPRITES).map(([id, file]) => new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve([id, image]);
        image.onerror = () => reject(new Error(`Could not load ${file}.png`));
        image.src = `${BASE}${file}.png?v=1`;
      }))).then(Object.fromEntries);
      sprites.catch(() => { sprites = null; });
    }
    return sprites;
  }

  function hash(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function rect(c, color, x, y, w, h) { c.fillStyle = color; c.fillRect(x, y, w, h); }
  function box(c, x, y, w, h, dark, mid, light) {
    rect(c, '#0e090c', x, y, w, h);
    rect(c, dark, x + 4, y + 4, w - 8, h - 8);
    rect(c, mid, x + 4, y + 4, w - 8, h - 16);
    rect(c, light, x + 4, y + 4, w - 8, 4);
  }

  function drawFurniture(c, type, x, y, w, h) {
    const px = x * T;
    const py = y * T;
    const pw = w * T;
    const ph = h * T;
    rect(c, 'rgba(0,0,0,.35)', px + 2, py + ph - 8, pw - 4, 10);
    if (type === 'shelf') {
      box(c, px, py - 24, pw, ph + 20, '#2c1a12', '#4a2d1c', '#70472b');
      const colors = ['#7b2730', '#2f5a56', '#9a7a35', '#3a3f6b', '#5d3a52'];
      for (let row = 0; row < 2; row += 1) {
        rect(c, '#160d0a', px + 8, py - 14 + row * 34, pw - 16, 26);
        for (let b = 0; b < (pw - 20) / 8; b += 1) {
          const tall = 14 + Math.floor(hash(px + b, row + py) * 10);
          rect(c, colors[Math.floor(hash(b + px, row * 9 + py) * 5)], px + 10 + b * 8, py + 12 + row * 34 - tall, 6, tall);
        }
      }
    } else if (type === 'table' || type === 'desk') {
      box(c, px + 2, py + 4, pw - 4, ph - 6, '#3a2216', '#5f3a22', '#86573a');
      if (type === 'table') {
        rect(c, '#6d1f2a', px + 6, py + ph / 2 - 14, pw - 12, 24);
        for (let i = 0; i < w; i += 1) {
          rect(c, '#c9c2b2', px + i * T + 22, py + 12, 20, 8);
          rect(c, '#8d8779', px + i * T + 26, py + 14, 12, 4);
        }
      } else {
        rect(c, '#d8cba6', px + 24, py + 14, 28, 18);
        rect(c, '#d8cba6', px + 64, py + 18, 22, 16);
        rect(c, '#b58a3a', px + pw - 34, py + 8, 10, 20);
      }
    } else if (type === 'piano') {
      box(c, px, py, pw, ph, '#100c12', '#231b28', '#42344a');
      rect(c, '#e9e2cf', px + 10, py + ph - 30, pw - 20, 14);
      for (let i = 0; i < pw / 10 - 3; i += 1) rect(c, '#17121a', px + 16 + i * 10, py + ph - 30, 4, 8);
    } else if (type === 'bed') {
      box(c, px + 2, py, pw - 4, ph - 2, '#3a2216', '#5f3a22', '#86573a');
      rect(c, '#d9d2c5', px + 10, py + 12, pw - 20, 26);
      rect(c, '#5a1c34', px + 10, py + 40, pw - 20, ph - 54);
      rect(c, '#7c2a4a', px + 10, py + 40, pw - 20, 8);
    } else if (type === 'pew') {
      box(c, px + 2, py + 10, pw - 4, ph - 22, '#33201a', '#57372a', '#7d5440');
    } else if (type === 'stove') {
      box(c, px, py - 8, pw, ph + 4, '#15161a', '#2b2d34', '#4a4d57');
      rect(c, '#120504', px + 18, py + 18, 40, 22);
      rect(c, '#7a2d12', px + 22, py + 32, 32, 6);
      rect(c, '#0c0d10', px + 80, py + 2, 30, 8);
    } else if (type === 'crate') {
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
        box(c, px + i * T + 2, py + j * T + 2, T - 4, T - 6, '#33241a', '#594029', '#80603d');
        rect(c, '#33241a', px + i * T + 8, py + j * T + 26, T - 16, 4);
      }
    } else if (type === 'toys') {
      box(c, px + 6, py + 20, 52, 36, '#4e2340', '#85406b', '#b8669a');
      rect(c, '#c9a24a', px + 14, py + 10, 14, 14);
      rect(c, '#4e8f8a', px + 34, py + 6, 16, 18);
    } else if (type === 'plant') {
      rect(c, '#0e090c', px + 18, py + 30, 28, 28);
      rect(c, '#7c4a34', px + 22, py + 34, 20, 20);
      for (let i = 0; i < 9; i += 1) {
        const a = hash(px + i, py) * 6.28;
        const r = 8 + hash(i, px) * 14;
        rect(c, i % 2 ? '#2f5f41' : '#417d52', px + 24 + Math.cos(a) * r, py + 16 + Math.sin(a) * r, 14, 12);
      }
    } else if (type === 'statue') {
      box(c, px + 8, py + 30, 48, 30, '#4c5058', '#6f747f', '#9a9fab');
      rect(c, '#0e1015', px + 18, py - 30, 28, 62);
      rect(c, '#7d838f', px + 21, py - 6, 22, 38);
      rect(c, '#a4a9b5', px + 24, py - 26, 16, 18);
      rect(c, '#20232a', px + 27, py - 19, 3, 3);
      rect(c, '#20232a', px + 35, py - 19, 3, 3);
    }
  }

  let houseCanvas = null;
  function drawHouse() {
    if (houseCanvas) return houseCanvas;
    houseCanvas = document.createElement('canvas');
    houseCanvas.width = E.W * T;
    houseCanvas.height = E.H * T;
    const c = houseCanvas.getContext('2d');
    const { walls } = E.buildTiles();
    const wall = (x, y) => x < 0 || y < 0 || x >= E.W || y >= E.H || walls[y * E.W + x] === 1;
    rect(c, '#050509', 0, 0, houseCanvas.width, houseCanvas.height);
    for (let y = 0; y < E.H; y += 1) {
      for (let x = 0; x < E.W; x += 1) {
        const px = x * T;
        const py = y * T;
        if (!wall(x, y)) {
          const room = E.roomAt(x, y);
          const [a, b] = FLOORS[room] || ['#3a2a22', '#42312a'];
          if (['kitchen', 'foyer', 'chapel', 'cellar', 'conservatory', 'gallery'].includes(room)) {
            rect(c, (x + y) % 2 ? a : b, px, py, T, T);
            rect(c, 'rgba(0,0,0,.22)', px, py, T, 2);
            rect(c, 'rgba(0,0,0,.22)', px, py, 2, T);
            if (hash(x, y) > 0.75) rect(c, 'rgba(0,0,0,.18)', px + 14 + hash(y, x) * 24, py + 20, 14, 3);
          } else if (room === 'northHall' || room === 'southHall') {
            rect(c, '#33231d', px, py, T, T);
            const top = !wall(x, y + 1) && E.roomAt(x, y + 1) === room;
            rect(c, (x % 2) ? a : b, px, top ? py + 14 : py, T, T - 14);
            rect(c, '#9a7434', px, top ? py + 14 : py + T - 18, T, 4);
            if (x % 2) rect(c, 'rgba(154,116,52,.35)', px + 28, top ? py + 38 : py + 18, 8, 8);
          } else {
            for (let i = 0; i < 4; i += 1) {
              rect(c, (i + y) % 2 ? a : b, px, py + i * 16, T, 16);
              rect(c, 'rgba(0,0,0,.28)', px, py + i * 16, T, 2);
              rect(c, 'rgba(0,0,0,.28)', px + Math.floor(hash(x, y * 4 + i) * 15) * 4, py + i * 16, 2, 16);
            }
          }
          if (wall(x, y - 1)) rect(c, 'rgba(0,0,0,.35)', px, py, T, 10);
        } else if (!wall(x, y + 1)) {
          // Wall face looking into the room below.
          rect(c, '#2b2230', px, py, T, T);
          rect(c, '#3a2e40', px, py + 10, T, 30);
          for (let i = 0; i < 4; i += 1) rect(c, '#33293a', px + i * 16 + 4, py + 10, 6, 30);
          rect(c, '#6b4a30', px, py + 40, T, 4);
          rect(c, '#3d291d', px, py + 44, T, 20);
          rect(c, '#2a1b13', px + 30, py + 46, 3, 16);
          rect(c, '#15101a', px, py, T, 10);
        } else {
          rect(c, '#15101a', px, py, T, T);
          if (!wall(x, y - 1)) rect(c, '#33283a', px, py, T, 5);
          if (!wall(x - 1, y)) rect(c, '#33283a', px, py, 5, T);
          if (!wall(x + 1, y)) rect(c, '#33283a', px + T - 5, py, 5, T);
        }
      }
    }
    // Portraits line the gallery and the north hall.
    [[15, 11], [18, 11], [20, 11], [22, 11], [27, 11], [3, 8], [11, 8], [18, 8], [26, 8], [35, 8]].forEach(([x, y], i) => {
      const px = x * T + 14;
      const py = y * T + 4;
      rect(c, '#0e090c', px, py, 36, 38);
      rect(c, '#a37a35', px + 2, py + 2, 32, 34);
      rect(c, '#1d1820', px + 6, py + 6, 24, 26);
      rect(c, ['#8e2028', '#b9424a', '#a32c31'][i % 3], px + 12, py + 12, 12, 14);
      rect(c, '#79ff6b', px + 14, py + 16, 3, 2);
      rect(c, '#79ff6b', px + 20, py + 16, 3, 2);
      rect(c, 'rgba(120,255,110,.5)', px + 18, py + 6, 1, 6);
    });
    E.FURNITURE.forEach(([type, x, y, w, h]) => drawFurniture(c, type, x, y, w, h));
    E.WARDROBES.forEach(([x, y]) => {
      const px = x * T;
      const py = y * T;
      box(c, px + 6, py - 26, 52, 88, '#2b1811', '#573320', '#83532f');
      rect(c, '#1b0f0a', px + 31, py - 18, 3, 64);
      for (let i = 0; i < 4; i += 1) { rect(c, '#341d13', px + 14, py - 12 + i * 8, 13, 3); rect(c, '#341d13', px + 38, py - 12 + i * 8, 13, 3); }
      rect(c, '#d0a24a', px + 26, py + 22, 3, 6);
      rect(c, '#d0a24a', px + 36, py + 22, 3, 6);
    });
    return houseCanvas;
  }

  function createRenderer(canvas, images, { calm }) {
    const c = canvas.getContext('2d');
    const house = drawHouse();
    const dark = document.createElement('canvas');
    dark.width = VIEW_W / LIGHT_SCALE;
    dark.height = VIEW_H / LIGHT_SCALE;
    const d = dark.getContext('2d');
    const cam = { x: -1, y: -1 };
    const look = { angle: 0, set: false };
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;

    function sprite(id, x, y, { flip = false, bob = 0, tilt = 0, alpha = 1 } = {}) {
      const image = images[id];
      const [ax, ay] = ANCHOR[id];
      c.save();
      c.globalAlpha = alpha;
      c.translate(Math.round(x), Math.round(y - bob));
      if (flip) c.scale(-1, 1);
      if (tilt) c.rotate(tilt);
      c.drawImage(image, -ax, -ay);
      c.restore();
    }

    // Their gaze shows which way they are looking. Drawn under the darkness, so
    // it only shows on floor you can already see.
    function drawGaze(e) {
      const x = e.x * T;
      const y = e.y * T;
      const a = Math.atan2(e.fy, e.fx);
      const reach = e.info.range * T;
      const beam = c.createRadialGradient(x, y, 10, x, y, reach);
      beam.addColorStop(0, e.sees ? 'rgba(255,90,70,.38)' : 'rgba(120,255,110,.28)');
      beam.addColorStop(1, 'rgba(120,255,110,0)');
      c.fillStyle = beam;
      c.beginPath();
      c.moveTo(x, y);
      c.arc(x, y, reach, a - 1.2, a + 1.2);
      c.closePath();
      c.fill();
    }

    function drawMember(e, time, scrying) {
      const x = e.x * T;
      const y = e.y * T + 22;
      const swing = e.moving ? Math.sin(e.stepPhase * Math.PI) : 0;
      rect(c, 'rgba(0,0,0,.4)', x - 26, y - 6, 52, 10);
      // Puppet strings run up out of the picture.
      const top = y - ANCHOR[e.kind][1];
      [-21, 0, 21].forEach(offset => {
        const g = c.createLinearGradient(0, top - 150, 0, top + 12);
        g.addColorStop(0, 'rgba(120,255,110,0)');
        g.addColorStop(1, 'rgba(150,255,140,.55)');
        rect(c, g, Math.round(x + offset), top - 150, 2, 162);
      });
      const shake = e.held || e.stunned > 0 ? Math.sin(time * 50) * 2 : 0;
      sprite(e.kind, x + shake, y, { flip: e.fx < -0.2, bob: Math.abs(swing) * 5, tilt: swing * 0.05 });
      if (scrying) return;
      const mark = e.stunned > 0 ? '✶' : e.held ? '…' : e.mode === 'chase' ? '!' : (e.mode === 'search' || e.mode === 'investigate') ? '?' : '';
      if (mark) {
        c.font = 'bold 28px "Courier New", monospace';
        c.textAlign = 'center';
        c.fillStyle = mark === '!' ? '#ff6a55' : '#f5dc8c';
        c.fillText(mark, x, top - 6);
      }
    }

    function drawObjects(g, time) {
      g.doors.forEach(door => {
        const px = door.x * T;
        const py = door.y * T;
        const vertical = g.solidAt(door.x, door.y - 1);
        if (door.locked || (door.x === E.GATE.x && door.y === E.GATE.y && door.closed)) {
          rect(c, '#0a0a0d', px, py, T, T);
          for (let i = 0; i < 5; i += 1) rect(c, '#555a66', px + 6 + i * 12, py, 5, T);
          rect(c, '#7c8290', px, py + 18, T, 6);
          rect(c, '#b08a3a', px + 24, py + 26, 16, 16);
        } else if (door.closed) {
          if (vertical) box(c, px + 18, py, 28, T, '#2b1811', '#643c24', '#96623a');
          else box(c, px, py, T, T, '#2b1811', '#643c24', '#96623a');
          rect(c, '#d0a24a', px + (vertical ? 29 : 46), py + 32, 6, 8);
        } else {
          rect(c, '#6b452a', px, py, vertical ? T : 6, vertical ? 6 : T);
          rect(c, '#6b452a', vertical ? px : px + T - 6, vertical ? py + T - 6 : py, vertical ? T : 6, vertical ? 6 : T);
        }
      });
      g.chests.forEach(chest => {
        const px = chest.x * T;
        const py = chest.y * T;
        rect(c, 'rgba(0,0,0,.35)', px + 6, py + 52, 52, 8);
        if (chest.opened) {
          box(c, px + 8, py + 4, 48, 20, '#33200f', '#5c3a1d', '#80552c');
          rect(c, '#0b0708', px + 8, py + 22, 48, 14);
          box(c, px + 8, py + 30, 48, 26, '#33200f', '#6b4522', '#8f6133');
        } else {
          box(c, px + 8, py + 14, 48, 42, '#3b2410', '#7d5126', '#b27a3c');
          rect(c, '#1c110a', px + 8, py + 30, 48, 4);
          rect(c, '#e5bd57', px + 27, py + 27, 10, 12);
        }
      });
      // Front door, set into the wall below the foyer.
      const ex = E.EXIT.x * T;
      const ey = (E.EXIT.y + 1) * T;
      const ready = g.keys >= g.rules.keys && (g.night < 5 || g.freed);
      box(c, ex - 24, ey - 6, T + 48, T, '#2b1811', ready ? '#4d6b36' : '#57331f', ready ? '#a5d977' : '#8a5a35');
      rect(c, '#160d0a', ex + 30, ey, 4, T - 14);
      rect(c, '#e5bd57', ex + 20, ey + 24, 6, 8);
      rect(c, '#e5bd57', ex + 38, ey + 24, 6, 8);
      if (ready) { c.fillStyle = `rgba(190,255,140,${0.16 + Math.sin(time * 3) * 0.06})`; c.fillRect(ex - 40, ey - 70, T + 80, 70); }
      if (!g.freed) {
        rect(c, 'rgba(0,0,0,.4)', E.PRISONER.x * T - 36, E.PRISONER.y * T + 18, 72, 12);
        [-31, 31].forEach(o => rect(c, '#23252c', E.PRISONER.x * T + o - 3, (E.PRISONER.y - 3.4) * T, 6, 130));
      } else {
        [-31, 31].forEach(o => rect(c, '#23252c', E.PRISONER.x * T + o - 3, (E.PRISONER.y - 3.4) * T, 6, 90 + Math.sin(time * 2 + o) * 3));
      }
    }

    // A polygon of everything that can be seen from a point, in view pixels.
    function sightPath(g, x, y, range, from, to, rays) {
      d.beginPath();
      if (to - from < 6.2) d.moveTo((x * T - cam.x) / LIGHT_SCALE, (y * T - cam.y) / LIGHT_SCALE);
      for (let i = 0; i <= rays; i += 1) {
        const a = from + (to - from) * i / rays;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        let r = 0;
        while (r < range && !g.opaqueAt(Math.floor(x + dx * r), Math.floor(y + dy * r))) r += 0.1;
        // Light the whole face of a wall above you, but only the rim of others.
        if (r < range) {
          const facing = dy < 0 && !g.opaqueAt(Math.floor(x + dx * r), Math.floor(y + dy * r) + 1);
          r = Math.min(range, r + (facing ? Math.min(1, 0.85 / -dy) : 0.08));
        }
        d.lineTo(((x + dx * r) * T - cam.x) / LIGHT_SCALE, ((y + dy * r) * T - cam.y) / LIGHT_SCALE);
      }
      d.closePath();
    }

    function lamp(g, x, y, range, strength, from = 0, to = Math.PI * 2, rays = 110) {
      sightPath(g, x, y, range, from, to, rays);
      const px = (x * T - cam.x) / LIGHT_SCALE;
      const py = (y * T - cam.y) / LIGHT_SCALE;
      const grad = d.createRadialGradient(px, py, 0, px, py, range * T / LIGHT_SCALE);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.75})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = grad;
      d.fill();
    }

    function drawDarkness(g, time) {
      const p = g.player;
      d.globalCompositeOperation = 'source-over';
      d.clearRect(0, 0, dark.width, dark.height);
      // Almost solid: just enough shows through to make out walls nearby.
      d.fillStyle = 'rgba(2,2,6,.955)';
      d.fillRect(0, 0, dark.width, dark.height);
      d.globalCompositeOperation = 'destination-out';
      // A faint pool at your feet so you can always find yourself.
      lamp(g, p.x, p.y - 0.3, 1.3, 0.95, 0, Math.PI * 2, 40);
      const a = look.angle;
      const half = E.VIEW_HALF_ANGLE;
      if (!p.hidden) lamp(g, p.x, p.y, E.VIEW_RANGE, 0.82, a - half, a + half, 60);
      if (p.lit) {
        const flicker = p.oil < 0.2 ? 0.75 + Math.sin(time * 9) * 0.12 : 1;
        lamp(g, p.x, p.y, E.LIGHT_RANGE + 1, flicker, a - half, a + half, 60);
      }
      g.family.forEach(e => {
        if (e.kind === 'steward' && e.visible) lamp(g, e.x, e.y, 1.6, 0.7 + Math.sin(time * 7) * 0.05, 0, Math.PI * 2, 40);
      });
      c.imageSmoothingEnabled = true;
      c.drawImage(dark, 0, 0, VIEW_W, VIEW_H);
      c.imageSmoothingEnabled = false;
    }

    function drawEyes(g, time) {
      g.family.forEach(e => {
        if (!e.visible || e.stunned > 0) return;
        const x = e.x * T - cam.x;
        const y = e.y * T + 22 - ANCHOR[e.kind][1] + ANCHOR[e.kind][2] - cam.y;
        const glow = 0.75 + Math.sin(time * 4 + e.beat) * 0.2;
        [-5, 5].forEach(o => {
          rect(c, `rgba(120,255,110,${glow * 0.35})`, x + o - 4, y - 3, 9, 7);
          rect(c, `rgba(205,255,195,${glow})`, x + o - 1, y - 1, 3, 2);
        });
      });
    }

    function draw(g, time, shake) {
      const p = g.player;
      const tx = Math.max(0, Math.min(E.W * T - VIEW_W, p.x * T - VIEW_W / 2));
      const ty = Math.max(0, Math.min(E.H * T - VIEW_H, p.y * T - VIEW_H / 2 - 20));
      if (cam.x < 0) { cam.x = tx; cam.y = ty; }
      cam.x += (tx - cam.x) * 0.16;
      cam.y += (ty - cam.y) * 0.16;
      const jx = calm ? 0 : (Math.random() - 0.5) * shake;
      const jy = calm ? 0 : (Math.random() - 0.5) * shake;
      c.imageSmoothingEnabled = false;
      rect(c, '#030309', 0, 0, VIEW_W, VIEW_H);
      c.save();
      c.translate(-Math.round(cam.x + jx), -Math.round(cam.y + jy));
      c.drawImage(house, 0, 0);
      drawObjects(g, time);
      // The cone swings round to where you face instead of snapping.
      const want = Math.atan2(p.fy, p.fx);
      const turn = Math.atan2(Math.sin(want - look.angle), Math.cos(want - look.angle));
      look.angle += look.set ? turn * 0.3 : turn;
      look.set = true;
      g.family.forEach(e => { e.visible = g.inView(e); });
      const cast = g.family.filter(e => e.visible).map(e => ({ y: e.y, draw: () => drawMember(e, time) }));
      if (!g.freed) cast.push({ y: E.PRISONER.y, draw: () => sprite('chained', E.PRISONER.x * T, E.PRISONER.y * T + 28 + Math.sin(time * 2.2) * 1.5) });
      if (!p.hidden) {
        cast.push({ y: p.y, draw: () => {
          const swing = p.moving ? Math.sin(p.stepPhase * Math.PI) : 0;
          rect(c, 'rgba(0,0,0,.4)', p.x * T - 24, p.y * T + 16, 48, 10);
          sprite(g.classId, p.x * T, p.y * T + 22, { flip: p.fx < -0.2, bob: p.moving ? Math.abs(swing) * 5 : Math.sin(time * 2), tilt: swing * 0.05, alpha: p.invisible > 0 ? 0.35 : 1 });
        } });
      }
      g.family.forEach(e => { if (e.visible && e.stunned <= 0) drawGaze(e); });
      cast.sort((a, b) => a.y - b.y).forEach(item => item.draw());
      c.restore();
      drawDarkness(g, time);
      drawEyes(g, time);
      // A red tick beside you points at anyone watching from outside your view.
      g.family.forEach(e => {
        if (!e.sees || e.visible) return;
        const a = Math.atan2(e.y - p.y, e.x - p.x);
        c.strokeStyle = `rgba(255,70,55,${0.55 + Math.sin(time * 6) * 0.2})`;
        c.lineWidth = 5;
        c.beginPath();
        c.arc(p.x * T - cam.x, p.y * T - 20 - cam.y, 78, a - 0.22, a + 0.22);
        c.stroke();
      });
      if (p.hidden) {
        const x = p.wardrobe[0] * T + 32 - cam.x;
        const y = p.wardrobe[1] * T - cam.y;
        rect(c, '#fff3c4', x - 10, y, 4, 3);
        rect(c, '#fff3c4', x + 6, y, 4, 3);
      }
      if (p.search) {
        const x = p.x * T - cam.x;
        const y = p.y * T - 106 - cam.y;
        rect(c, '#0e090c', x - 34, y, 68, 12);
        rect(c, '#e5bd57', x - 31, y + 3, 62 * (1 - p.search.left / p.search.total), 6);
      }
      if (g.suspicion > 20) {
        const v = c.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.6);
        v.addColorStop(0, 'rgba(150,10,15,0)');
        v.addColorStop(1, `rgba(150,10,15,${g.suspicion / 100 * 0.5})`);
        c.fillStyle = v;
        c.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      if (g.scry) drawScry(g, time);
    }

    // The scrying vision: one far-off room, fully lit, seen through green glass.
    function drawScry(g, time) {
      const room = E.ROOMS[g.scry.room];
      rect(c, 'rgba(2,6,8,.8)', 0, 0, VIEW_W, VIEW_H);
      const w = 880;
      const h = 520;
      const x = (VIEW_W - w) / 2;
      const y = 92;
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      rect(c, '#02050a', x, y, w, h);
      const wide = room.w > 20;
      const scale = wide ? 0.75 : Math.min(1, w / ((room.w + 2) * T), h / ((room.h + 2) * T));
      // Halls are too long for one picture, so the vision drifts along them.
      const span = Math.max(0, (room.w + 2) * T - w / scale);
      const drift = wide ? span * (1 - g.scry.left / g.scry.total) : span / 2;
      c.translate(x + (wide ? 0 : w / 2), y + h / 2);
      c.scale(scale, scale);
      c.translate(wide ? -((room.x - 1) * T + drift) : -(room.x + room.w / 2) * T, -(room.y - 0.3 + room.h / 2) * T);
      c.beginPath();
      c.rect((room.x - 1) * T, (room.y - 1) * T, (room.w + 2) * T, (room.h + 2) * T);
      c.clip();
      c.drawImage(house, 0, 0);
      drawObjects(g, time);
      g.chests.forEach(chest => {
        if (chest.room !== g.scry.room || chest.opened || chest.loot !== 'key') return;
        const cx = chest.x * T + 32;
        const cy = chest.y * T + 32;
        const glow = c.createRadialGradient(cx, cy, 4, cx, cy, 80);
        glow.addColorStop(0, `rgba(255,215,100,${0.75 + Math.sin(time * 5) * 0.2})`);
        glow.addColorStop(1, 'rgba(255,215,100,0)');
        c.fillStyle = glow;
        c.fillRect(cx - 80, cy - 80, 160, 160);
      });
      if (!g.freed) sprite('chained', E.PRISONER.x * T, E.PRISONER.y * T + 28 + Math.sin(time * 2.2) * 1.5);
      g.family.slice().sort((a, b) => a.y - b.y).forEach(e => drawMember(e, time, true));
      c.restore();
      rect(c, 'rgba(60,200,150,.17)', x, y, w, h);
      for (let i = 0; i < h; i += 4) rect(c, 'rgba(0,10,8,.28)', x, y + i, w, 2);
      if (!calm) rect(c, 'rgba(170,255,210,.08)', x, y + (time * 120) % h, w, 26);
      c.strokeStyle = '#7fe0b0';
      c.lineWidth = 4;
      c.strokeRect(x, y, w, h);
      rect(c, '#7fe0b0', x, y + h + 10, w * g.scry.left / g.scry.total, 5);
      const inRoom = g.family.filter(e => E.roomAt(e.x, e.y) === g.scry.room);
      const key = g.chests.some(k => k.room === g.scry.room && !k.opened && k.loot === 'key');
      c.textAlign = 'left';
      c.font = 'bold 24px "Courier New", monospace';
      c.fillStyle = '#c9ffe2';
      c.fillText(room.name.toUpperCase(), x, y - 16);
      c.textAlign = 'right';
      c.fillStyle = inRoom.length ? '#ff8d78' : '#9fd6bd';
      c.fillText(inRoom.length ? `${inRoom.map(e => e.info.name).join(', ')}` : key ? 'A key glints in the chest' : g.scry.room === 'cellar' && !g.freed ? 'Someone is crying' : 'Nothing stirs', x + w, y - 16);
    }

    // seconds since being caught. One hard red flash, then slower pulses: kept
    // under three a second because faster flashing can trigger seizures.
    function drawScare(kind, t) {
      const image = images[`scare-${kind}`];
      c.imageSmoothingEnabled = false;
      rect(c, '#060003', 0, 0, VIEW_W, VIEW_H);
      const pulse = calm ? 0.25 : Math.max(0, Math.cos(t * Math.PI * 2 * 2.2)) * Math.max(0.35, 1 - t * 0.4);
      rect(c, `rgba(215,0,12,${pulse})`, 0, 0, VIEW_W, VIEW_H);
      const lunge = calm ? 1 : Math.min(1, t / 0.16);
      const scale = calm ? 6 : 2 + lunge * 5 + Math.min(1.4, t * 0.8);
      const shake = calm ? 0 : Math.max(8, 46 - t * 20);
      c.save();
      c.globalAlpha = calm ? Math.min(1, t * 1.5) : 1;
      c.translate(VIEW_W / 2 + (Math.random() - 0.5) * shake, VIEW_H / 2 + (Math.random() - 0.5) * shake + 10);
      c.rotate(calm ? 0 : (Math.random() - 0.5) * 0.09);
      c.drawImage(image, -image.width * scale / 2, -image.height * scale / 2, image.width * scale, image.height * scale);
      c.restore();
      rect(c, `rgba(215,0,12,${pulse * 0.35})`, 0, 0, VIEW_W, VIEW_H);
      if (t > 1.7) rect(c, `rgba(0,0,0,${Math.min(1, (t - 1.7) / 0.5)})`, 0, 0, VIEW_W, VIEW_H);
    }

    return { draw, drawScare };
  }

  function createAudio() {
    let ctx = null;
    let master = null;
    let noiseBuffer = null;
    let muted = false;
    let drone = null;
    let nextBreath = 0;
    let nextHeart = 0;
    let nextChime = 0;
    let chimeNote = 0;

    function start() {
      if (!ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        ctx = new Ctx();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.6;
        master.connect(ctx.destination);
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      }
      ctx.resume();
      if (!drone) {
        drone = ctx.createGain();
        drone.gain.value = 0.05;
        drone.connect(master);
        [41, 43.5, 61.7].forEach(f => {
          const o = ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = f;
          o.connect(drone);
          o.start();
        });
      }
    }

    function out(volume, pan) {
      const gain = ctx.createGain();
      gain.gain.value = volume;
      if (ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan || 0));
        gain.connect(panner);
        panner.connect(master);
      } else gain.connect(master);
      return gain;
    }

    function hiss(volume, pan, freq, length, type = 'bandpass', delay = 0, attack = 0.01) {
      const at = ctx.currentTime + delay;
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(1, at + attack);
      env.gain.exponentialRampToValueAtTime(0.001, at + length);
      source.connect(filter);
      filter.connect(env);
      env.connect(out(volume, pan));
      source.start(at, Math.random());
      source.stop(at + length + 0.05);
    }

    function tone(volume, pan, from, to, length, type = 'sine', delay = 0) {
      const at = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + length);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(1, at + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, at + length);
      o.connect(env);
      env.connect(out(volume, pan));
      o.start(at);
      o.stop(at + length + 0.05);
    }

    function play(event, p) {
      if (!ctx) return;
      let v = 1;
      let pan = 0;
      if (event.x !== undefined && p) {
        const distance = Math.hypot(event.x - p.x, event.y - p.y);
        if (distance > 12) return;
        v = Math.pow(1 - distance / 12, 1.6);
        pan = (event.x - p.x) / 7;
      }
      switch (event.name) {
        case 'ownStep': hiss(event.run ? 0.22 : 0.08, 0, 220, 0.09, 'lowpass'); break;
        case 'step':
          if (event.kind === 'lord') { tone(v * 0.7, pan, 75, 38, 0.22); hiss(v * 0.3, pan, 160, 0.14, 'lowpass'); }
          else if (event.kind === 'lady') hiss(v * 0.22, pan, 3200, 0.28, 'bandpass', 0, 0.1);
          else if (event.kind === 'little') hiss(v * 0.35, pan, 900, 0.05);
          else { hiss(v * 0.4, pan, 320, 0.1, 'lowpass'); hiss(v * 0.06, pan, 5200, 0.3, 'highpass'); }
          break;
        case 'giggle': [0, 0.12, 0.24, 0.38].forEach((t, i) => tone(v * 0.25, pan, 900 + i * 90, 700 + i * 60, 0.1, 'triangle', t)); break;
        case 'rattle': [0, 0.09, 0.17].forEach(t => hiss(v * 0.9, pan, 420, 0.08, 'bandpass', t)); tone(v * 0.4, pan, 90, 50, 0.15); break;
        case 'doorShut': tone(v * 0.7, pan, 95, 45, 0.25); hiss(v * 0.5, pan, 300, 0.15, 'lowpass'); break;
        case 'doorOpen': tone(v * 0.12, pan, 260, 420, 0.5, 'sawtooth'); break;
        case 'wardrobe': tone(0.08, 0, 190, 260, 0.3, 'sawtooth'); hiss(0.3, 0, 350, 0.15, 'lowpass', 0.25); break;
        case 'chest': tone(0.07, 0, 150, 240, 0.7, 'sawtooth'); break;
        case 'chain': [0, 0.5, 1, 1.6, 2.2, 2.9].forEach(t => hiss(0.4, 0, 2600, 0.14, 'bandpass', t)); break;
        case 'key': [784, 988, 1319].forEach((f, i) => tone(0.22, 0, f, f, 0.5, 'triangle', i * 0.1)); break;
        case 'loot': [523, 659].forEach((f, i) => tone(0.18, 0, f, f, 0.4, 'triangle', i * 0.1)); break;
        case 'empty': tone(0.14, 0, 220, 160, 0.3, 'triangle'); break;
        case 'unlock': hiss(0.5, 0, 1800, 0.1); tone(0.5, 0, 80, 40, 0.8); break;
        case 'ability': tone(0.2, 0, 300, 1100, 0.3, 'triangle'); hiss(0.15, 0, 2400, 0.35); break;
        case 'scry': [440, 554, 659, 880].forEach((f, i) => tone(0.13, 0, f, f * 1.01, 1.4, 'sine', i * 0.12)); break;
        case 'grab': tone(0.5, 0, 700, 180, 0.35, 'sawtooth'); hiss(0.6, 0, 1500, 0.3); break;
        case 'hunt': [110, 116.5, 165].forEach(f => tone(0.3, 0, f, f * 1.5, 1.3, 'sawtooth')); break;
        case 'snap': hiss(0.9, 0, 3000, 0.12); tone(0.4, 0, 1400, 60, 1.2, 'triangle'); break;
        case 'bell': [0, 0.9, 1.8].forEach(t => { tone(0.4, 0, 392, 390, 1.8, 'sine', t); tone(0.16, 0, 987, 980, 1.2, 'sine', t); }); break;
        case 'scare':
          [310, 437, 622, 881].forEach(f => tone(event.calm ? 0.06 : 0.34, 0, f, f * 1.7, 1.7, 'sawtooth'));
          hiss(event.calm ? 0.1 : 0.9, 0, 1700, 1.8, 'bandpass');
          tone(event.calm ? 0.1 : 0.8, 0, 90, 30, 1.2, 'square');
          break;
        default:
      }
    }

    // Looping background cues: breathing close by, a music box, your heart.
    function ambience(g) {
      if (!ctx) return;
      const now = ctx.currentTime;
      const p = g.player;
      const close = g.family.filter(e => e.stunned <= 0).map(e => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) })).sort((a, b) => a.d - b.d)[0];
      if (close && close.d < 6 && now > nextBreath) {
        const v = (1 - close.d / 6) * (p.still > 0.5 ? 0.5 : 0.22);
        const pan = (close.e.x - p.x) / 5;
        hiss(v, pan, close.e.kind === 'little' ? 1500 : 650, 0.8, 'bandpass', 0, 0.35);
        hiss(v * 0.8, pan, close.e.kind === 'little' ? 1100 : 420, 1, 'bandpass', 0.95, 0.3);
        nextBreath = now + 2.2;
      }
      if (g.suspicion > 30 && now > nextHeart) {
        const v = g.suspicion / 100 * 0.6;
        tone(v, 0, 62, 40, 0.14);
        tone(v * 0.7, 0, 55, 36, 0.14, 'sine', 0.19);
        nextHeart = now + 1.15 - g.suspicion / 100 * 0.6;
      }
      const little = g.family.find(e => e.kind === 'little');
      if (little && now > nextChime) {
        const d = Math.hypot(little.x - p.x, little.y - p.y);
        if (d < 11) {
          const tune = [659, 784, 740, 587, 659, 494, 523, 440];
          tone((1 - d / 11) * 0.12, (little.x - p.x) / 6, tune[chimeNote % 8], tune[chimeNote % 8] * 0.995, 0.9, 'triangle');
          chimeNote += 1;
        }
        nextChime = now + 0.62;
      }
      drone.gain.setTargetAtTime(0.04 + g.suspicion / 100 * 0.08, now, 0.5);
    }

    return {
      start, play, ambience,
      setMuted(value) { muted = value; if (master) master.gain.value = value ? 0 : 0.6; },
      pause() { if (ctx) ctx.suspend(); },
      resume() { if (ctx) ctx.resume(); },
      close() { if (ctx) ctx.close(); ctx = null; drone = null; }
    };
  }

  window.AshbornRenderer = { VIEW_W, VIEW_H, loadSprites, createRenderer, createAudio, spriteUrl: id => `${BASE}${SPRITES[id]}.png?v=1` };
})();

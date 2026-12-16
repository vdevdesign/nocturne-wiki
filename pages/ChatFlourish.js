// Moments in Session Chat that gold pays for: entrances and tavern rounds.
// An entrance is copied onto a player's first public message in a chat by the database, and a round is a
// message of its own (supabase-chat-boutique.sql, supabase-gold-market.sql). Both play once when they arrive
// and keep a Replay button, so anyone who missed one can watch it later.
(function () {
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ENTRANCE_MS = 4200;
  const ROUND_MS = 3000;
  const random = (low, high) => low + Math.random() * (high - low);

  const MUGS = {
    cider: '<path d="M12 18h30v34a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6Z" fill="#c8802e" stroke="#4a2a10" stroke-width="3"/><path d="M42 26h8a6 6 0 0 1 6 6v8a8 8 0 0 1-8 8h-6" fill="none" stroke="#4a2a10" stroke-width="5"/><path d="M20 26v24M28 26v24M35 26v24" stroke="#e9a94f" stroke-width="3" stroke-linecap="round"/><path d="M9 20c-2-9 7-12 11-8 3-7 14-6 16 1 7-2 11 3 8 8-3 4-7 1-9 3-4 4-8 0-11 1-5 2-12 1-15-5Z" fill="#fff4d8" stroke="#4a2a10" stroke-width="2.500"/>',
    wine: '<path d="M14 6h32c2 18-4 28-16 28S12 24 14 6Z" fill="#eaf6ee" fill-opacity=".35" stroke="#e8eef4" stroke-width="2.500"/><path d="M15 15h30c-1 11-6 17-15 17s-14-6-15-17Z" fill="#d9e58a"/><circle cx="24" cy="21" r="1.700" fill="#fff"/><circle cx="34" cy="25" r="1.500" fill="#fff"/><path d="M30 34v20M19 57h22" stroke="#e8eef4" stroke-width="3.500" stroke-linecap="round"/><path d="M44 8c5-6 10-3 8 2" fill="none" stroke="#7fb46a" stroke-width="2"/><circle cx="50" cy="6" r="3" fill="#fffbe0"/>',
    whisky: '<path d="M10 22h40l-4 32a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4Z" fill="#3a1410" stroke="#f0b45a" stroke-width="2.500"/><path d="M13 32h34l-3 21a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3Z" fill="#e2571e"/><path d="M20 30c-5-9 4-12 3-21 7 4 6 9 5 12 4-3 4-8 3-11 8 6 10 14 5 20Z" fill="#ffb037" stroke="#7a1f0d" stroke-width="1.500"/><path d="M26 30c-2-5 3-7 3-11 5 4 6 8 3 11Z" fill="#fff1a8"/>'
  };
  const mug = drink => `<svg viewBox="0 0 60 60" aria-hidden="true">${MUGS[drink] || MUGS.cider}</svg>`;

  // Each scene returns a function that draws one frame; t runs from 0 to 1 over the entrance.
  const SCENES = {
    'drifting-petals': (ctx, w, h) => {
      const petals = Array.from({ length: 130 }, () => ({ x: random(-.3, 1.1), y: random(-.7, .5), r: random(5, 11), spin: random(-4, 4), sway: random(0, 6.3), hue: random(335, 355), fall: random(.6, 1.2) }));
      return t => petals.forEach(p => {
        ctx.save();
        ctx.translate((p.x + t * .3 + Math.sin(t * 7 + p.sway) * .02) * w, (p.y + t * p.fall) * h);
        ctx.rotate(p.sway + t * p.spin);
        ctx.scale(1, .55 + .4 * Math.sin(t * 12 + p.sway));
        ctx.fillStyle = `hsl(${p.hue} 85% 80%)`;
        ctx.beginPath(); ctx.moveTo(0, -p.r); ctx.bezierCurveTo(p.r, -p.r, p.r, p.r * .6, 0, p.r); ctx.bezierCurveTo(-p.r, p.r * .6, -p.r, -p.r, 0, -p.r); ctx.fill();
        ctx.restore();
      });
    },
    'smoke-and-mirrors': (ctx, w, h) => {
      const puffs = Array.from({ length: 54 }, (_, i) => ({ side: i % 2 ? 1 : -1, x: random(0, .5), y: random(.05, .95), r: random(.12, .26), drift: random(.5, 1.1), tone: random(58, 80) }));
      return t => puffs.forEach(p => {
        // Smoke fills the stage, then parts down the middle like a curtain.
        const open = Math.max(0, t - .14) * 1.5 * p.drift;
        const x = (.5 + p.side * (p.x + open)) * w;
        const y = (p.y - t * .12) * h;
        const r = p.r * Math.max(w * .5, h) * (.7 + t);
        const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
        const alpha = Math.min(1, t * 12) * Math.max(0, 1 - t * 1.15) * .55;
        fill.addColorStop(0, `hsla(255 18% ${p.tone}% / ${alpha})`); fill.addColorStop(1, 'hsla(255 18% 60% / 0)');
        ctx.fillStyle = fill; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      });
    },
    thunderclap: (ctx, w, h) => {
      const bolt = x => { const pts = [[x, 0]]; for (let y = 0; y < 1; y += .09) pts.push([x += random(-.045, .045), y + .09]); return pts; };
      const bolts = [[.07, bolt(.22)], [.07, bolt(.8)], [.3, bolt(.55)]];
      const rain = Array.from({ length: 90 }, () => [random(-.1, 1.1), random(0, 1), random(.6, 1)]);
      return t => {
        ctx.strokeStyle = `rgba(170,200,255,${.45 * (1 - t)})`; ctx.lineWidth = 1.5; ctx.beginPath();
        rain.forEach(([x, y, speed]) => { const py = (y + t * 5 * speed) % 1.1; ctx.moveTo(x * w, py * h); ctx.lineTo(x * w - 5, py * h + 22); });
        ctx.stroke();
        bolts.forEach(([at, points]) => {
          const age = (t - at) * 7;
          if (age < 0 || age > 1) return;
          // One soft glow per strike rather than a flicker, which can be unsafe for some people.
          ctx.fillStyle = `rgba(200,215,255,${.2 * (1 - age)})`; ctx.fillRect(0, 0, w, h);
          ctx.save(); ctx.globalAlpha = 1 - age; ctx.shadowColor = '#9dbbff'; ctx.shadowBlur = 24; ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
          ctx.beginPath(); points.forEach(([x, y]) => ctx.lineTo(x * w, y * h)); ctx.stroke(); ctx.restore();
        });
      };
    },
    'raven-flock': (ctx, w, h) => {
      const birds = Array.from({ length: 26 }, (_, i) => ({ delay: random(0, .32), y: random(.06, .94), size: random(16, 30) + (i % 6 ? 0 : 22), beat: random(22, 34), rise: random(-.3, .05) })).sort((a, b) => a.size - b.size);
      const feathers = Array.from({ length: 22 }, () => ({ x: random(0, 1), at: random(.1, .5), sway: random(0, 6), r: random(7, 13) }));
      return t => {
        ctx.fillStyle = '#0b0814';
        feathers.forEach(f => {
          const p = (t - f.at) * 1.9;
          if (p < 0 || p > 1) return;
          ctx.save(); ctx.globalAlpha = 1 - p; ctx.translate((f.x + Math.sin(p * 8 + f.sway) * .03) * w, p * h); ctx.rotate(Math.sin(p * 8 + f.sway));
          ctx.beginPath(); ctx.ellipse(0, 0, f.r, f.r * .28, 0, 0, 7); ctx.fill(); ctx.restore();
        });
        birds.forEach(b => {
          const p = (t - b.delay) * 1.8;
          if (p < 0 || p > 1.2) return;
          const s = b.size, flap = Math.sin(p * b.beat);
          const wing = (root, reach, lift) => {
            ctx.beginPath(); ctx.moveTo(root + s * .42, 0);
            ctx.quadraticCurveTo(root + s * .35, lift * .7, root - s * .15, lift);
            // Splayed feathers along the trailing edge.
            for (let i = 1; i <= 4; i += 1) { ctx.lineTo(root - s * (.15 + i * reach), lift * (1 - i * .16)); ctx.lineTo(root - s * (.1 + i * reach * .7), lift * (.78 - i * .17)); }
            ctx.lineTo(root - s * .4, 0); ctx.closePath(); ctx.fill();
          };
          ctx.save();
          ctx.translate((-.1 + p * 1.2) * w, (b.y + b.rise * p) * h); ctx.rotate(b.rise * .7);
          ctx.fillStyle = '#231a38'; wing(s * .08, .16, -s * (.35 + 1.05 * flap));
          ctx.fillStyle = '#0b0814'; wing(-s * .05, .2, -s * (.3 + 1.3 * flap));
          ctx.beginPath(); ctx.ellipse(0, 0, s * .72, s * .21, 0, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.arc(s * .68, -s * .1, s * .19, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.moveTo(s * .82, -s * .2); ctx.lineTo(s * 1.16, -s * .02); ctx.lineTo(s * .8, 0); ctx.fill();
          ctx.beginPath(); ctx.moveTo(-s * .5, -s * .12); ctx.lineTo(-s * 1.3, -s * .16); ctx.lineTo(-s * 1.22, s * .02); ctx.lineTo(-s * 1.32, s * .18); ctx.lineTo(-s * .5, s * .14); ctx.fill();
          ctx.fillStyle = '#d9ccff'; ctx.beginPath(); ctx.arc(s * .73, -s * .14, Math.max(1, s * .04), 0, 7); ctx.fill();
          ctx.restore();
        });
      };
    },
    'arcane-portal': (ctx, w, h) => {
      const sparks = Array.from({ length: 80 }, () => ({ a: random(0, 6.3), speed: random(.5, 1.4), hue: random(255, 310), at: random(0, .7) }));
      return t => {
        const grow = Math.min(1, t * 5) * (t > .85 ? Math.max(0, 1 - (t - .85) * 7) : 1);
        const radius = Math.min(w * .42, h * .44) * grow;
        ctx.save(); ctx.translate(w / 2, h / 2);
        const well = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.25 + 1);
        well.addColorStop(0, `rgba(20,8,50,${.8 * grow})`); well.addColorStop(.7, `rgba(120,60,220,${.4 * grow})`); well.addColorStop(1, 'rgba(160,90,255,0)');
        ctx.fillStyle = well; ctx.beginPath(); ctx.arc(0, 0, radius * 1.25 + 1, 0, 7); ctx.fill();
        ctx.shadowColor = '#b98aff'; ctx.shadowBlur = 16; ctx.strokeStyle = '#dcc2ff'; ctx.lineWidth = 2.5;
        [[1, 1.4, 12], [.86, -2.2, 8]].forEach(([scale, spin, marks]) => {
          const r = radius * scale;
          ctx.save(); ctx.rotate(t * spin);
          ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.stroke();
          for (let i = 0; i < marks; i += 1) { ctx.rotate(6.2832 / marks); ctx.beginPath(); ctx.moveTo(-6, -r + 6); ctx.lineTo(0, -r + 17); ctx.lineTo(6, -r + 6); ctx.moveTo(0, -r + 4); ctx.lineTo(0, -r + 21); ctx.stroke(); }
          ctx.restore();
        });
        sparks.forEach(s => {
          const age = (t - s.at) * 3.2 * s.speed;
          if (age < 0 || age > 1) return;
          const r = radius * (1 + age * .7);
          ctx.fillStyle = `hsla(${s.hue} 95% 78% / ${1 - age})`;
          ctx.beginPath(); ctx.arc(Math.cos(s.a + t) * r, Math.sin(s.a + t) * r, 2.6, 0, 7); ctx.fill();
        });
        ctx.restore();
      };
    },
    'opening-number': (ctx, w, h) => {
      const notes = Array.from({ length: 30 }, (_, i) => ({ at: random(0, .6), line: i % 5, size: random(22, 40), char: '♪♫♩♬'[i % 4], hue: random(38, 52), bob: random(0, 6.3) }));
      const wave = (x, t, line) => h * .5 + (line - 2) * h * .085 + Math.sin(x / w * 7 - t * 9) * h * .13;
      return t => {
        // Curtains part, two spotlights settle on the performer, and the tune runs across the stage.
        const fade = Math.min(1, t * 6) * (t > .85 ? Math.max(0, 1 - (t - .85) * 7) : 1);
        [[.12, 1], [.88, -1]].forEach(([x, side]) => {
          const aim = w * (.5 + side * .22 * Math.cos(t * 7) * Math.max(0, 1 - t * 1.6));
          const beam = ctx.createLinearGradient(x * w, 0, aim, h);
          beam.addColorStop(0, `rgba(255,240,190,${.5 * fade})`); beam.addColorStop(1, `rgba(255,220,130,${.08 * fade})`);
          ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(x * w - 8, -10); ctx.lineTo(x * w + 8, -10); ctx.lineTo(aim + w * .17, h); ctx.lineTo(aim - w * .17, h); ctx.fill();
        });
        ctx.strokeStyle = `rgba(255,222,140,${.6 * fade})`; ctx.lineWidth = 1.5;
        for (let line = 0; line < 5; line += 1) {
          ctx.beginPath();
          for (let x = 0; x <= w * Math.min(1, t * 4); x += 12) ctx.lineTo(x, wave(x, t, line));
          ctx.stroke();
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        notes.forEach(n => {
          const p = (t - n.at) * 2.5;
          if (p < 0 || p > 1) return;
          ctx.globalAlpha = Math.min(1, p * 6, (1 - p) * 6) * fade;
          ctx.fillStyle = `hsl(${n.hue} 95% 76%)`; ctx.font = `${n.size}px serif`;
          ctx.fillText(n.char, p * w, wave(p * w, t, n.line) + Math.sin(t * 20 + n.bob) * 4);
        });
        ctx.globalAlpha = 1;
        const drape = Math.max(0, 1 - t * 4) * .5 * w;
        for (let i = 0; i < 8 && drape > 0; i += 1) {
          const fold = drape / 8;
          [i * fold, w - (i + 1) * fold].forEach(x => {
            const cloth = ctx.createLinearGradient(x, 0, x + fold, 0);
            cloth.addColorStop(0, '#5e0b1c'); cloth.addColorStop(.5, '#c22a40'); cloth.addColorStop(1, '#5a0a1a');
            ctx.fillStyle = cloth; ctx.fillRect(x, 0, fold + 1, h);
          });
        }
      };
    }
  };

  // Shows one moment over `host`. They queue, so two people arriving together both get their turn.
  // A click anywhere skips the one playing; the stage itself takes clicks, so nothing under it is pressed.
  let queue = Promise.resolve();
  let playing = null;
  function play(host, className, ms, build) {
    queue = queue.then(() => new Promise(done => {
      if (!host.isConnected) { done(); return; }
      const stage = document.createElement('div');
      stage.className = `chat-stage ${className}`;
      stage.setAttribute('aria-hidden', 'true'); // the message itself carries the same words
      stage.style.setProperty('--stage-ms', `${ms}ms`);
      host.append(stage);
      const stop = build(stage);
      stage.append(Object.assign(document.createElement('span'), { className: 'stage-skip', textContent: 'Click to skip' }));
      const openedAt = performance.now();
      // The click that started this may still be travelling up the page, and must not end it.
      const skip = event => { if (event.timeStamp > openedAt) playing?.(); };
      let timer = null;
      playing = () => {
        clearTimeout(timer);
        document.removeEventListener('click', skip, true);
        playing = null;
        stop?.();
        stage.remove();
        done();
      };
      document.addEventListener('click', skip, true);
      timer = setTimeout(playing, ms);
    }));
  }
  const chatHost = () => document.querySelector('#session-chats .chat-body') || document.body;

  function playEntrance({ style, line, name, look, image, isDM, host }) {
    if (!SCENES[style]) return;
    play(host || chatHost(), `entrance entrance-${style}`, ENTRANCE_MS, stage => {
      const canvas = document.createElement('canvas');
      const card = document.createElement('div');
      card.className = 'entrance-card';
      const words = document.createElement('div');
      const title = window.ChatIdentity.titleText(look);
      const who = document.createElement('strong');
      who.className = `${window.ChatIdentity.nameClass(look)}${isDM ? ' dm' : ''}`;
      who.textContent = name;
      words.append(who);
      if (title) words.append(Object.assign(document.createElement('span'), { className: 'entrance-title', textContent: title }));
      if (line) words.append(Object.assign(document.createElement('p'), { textContent: line }));
      card.append(window.ChatIdentity.avatar({ name, image, frame: look?.frame, isDM }), words);
      stage.append(canvas, card);
      if (still()) return null;

      const { width, height } = stage.getBoundingClientRect();
      const scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = width * scale; canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      const draw = SCENES[style](ctx, width, height);
      const startedAt = performance.now();
      let frame;
      const tick = now => {
        ctx.clearRect(0, 0, width, height);
        draw(Math.min(1, Math.max(0, now - startedAt) / ENTRANCE_MS));
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    });
  }

  function playRound({ drink, toast, name }) {
    play(chatHost(), 'round', ROUND_MS, stage => {
      stage.innerHTML = `<div class="round-mugs">${Array.from({ length: 7 }, (_, i) => `<span style="--i:${i - 3}">${mug(drink)}</span>`).join('')}</div>`;
      const words = Object.assign(document.createElement('p'), { textContent: toast });
      words.prepend(Object.assign(document.createElement('strong'), { textContent: `${name} raises a glass` }));
      stage.append(words);
    });
  }

  // Adds the banner and Replay button to a chat row. `look` is read again at each replay, so it is current.
  function dressRow(row, msg, look, isNew) {
    const text = row.querySelector('.chat-msg-text');
    const banner = document.createElement('div');
    const replay = Object.assign(document.createElement('button'), { type: 'button', className: 'chat-replay', textContent: 'Replay' });
    if (msg.round) {
      const show = () => playRound({ drink: msg.round.drink, toast: msg.content, name: msg.sender_name });
      banner.className = 'chat-round';
      banner.innerHTML = mug(msg.round.drink);
      banner.append(Object.assign(document.createElement('span'), { textContent: `bought everyone a round of ${msg.round.name}.` }), replay);
      replay.setAttribute('aria-label', `Replay the round from ${msg.sender_name}`);
      replay.addEventListener('click', show);
      text.append(banner);
      if (isNew) show();
      return;
    }
    if (!msg.entrance || !SCENES[msg.entrance.style]) return;
    const show = () => playEntrance({ ...msg.entrance, ...look() });
    banner.className = `chat-entrance entrance-${msg.entrance.style}`;
    banner.append(Object.assign(document.createElement('span'), { textContent: msg.entrance.line || 'makes an entrance.' }), replay);
    replay.setAttribute('aria-label', `Replay the entrance of ${msg.sender_name}`);
    replay.addEventListener('click', show);
    text.prepend(banner);
    if (isNew) show();
  }

  window.ChatFlourish = { playEntrance, dressRow, mug, stop: () => playing?.() };
})();

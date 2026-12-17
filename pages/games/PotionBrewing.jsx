// The Potion Workshop. Recipes live only in the database (supabase-potions.sql): the browser sends
// a base, three or four ingredients, the one that was ground and a flame, and hears back what came of it
// and what was right or wrong.
// Three mistimed stirs cost one of each ingredient used. A well-timed one costs nothing, even if the recipe is wrong. The database keeps that count and the daily stock.
(() => {
  const ESSENCES = {
    ember: 'Ember', tide: 'Tide', gale: 'Gale', stone: 'Stone', dawn: 'Dawn', dusk: 'Dusk'
  };
  // The same ids, essences and rarities as potion_ingredients in supabase-potions.sql.
  const INGREDIENTS = [
    ['emberroot', 'Emberroot', 'ember', 'common'], ['silver-kelp', 'Silver Kelp', 'tide', 'common'],
    ['cloudberry', 'Cloudberry', 'gale', 'common'], ['ironcap', 'Ironcap', 'stone', 'common'],
    ['sunpetal', 'Sunpetal', 'dawn', 'common'], ['nightbell', 'Nightbell', 'dusk', 'common'],
    ['drake-pepper', 'Drake Pepper', 'ember', 'common'], ['brook-mint', 'Brook Mint', 'tide', 'common'],
    ['thistledown', 'Thistledown', 'gale', 'common'], ['troll-moss', 'Troll Moss', 'stone', 'common'],
    ['lark-egg', 'Lark Egg', 'dawn', 'common'], ['moth-wing', 'Moth Wing', 'dusk', 'common'],
    ['salamander-ash', 'Salamander Ash', 'ember', 'uncommon'], ['moonpearl', 'Moonpearl', 'tide', 'uncommon'],
    ['griffin-down', 'Griffin Down', 'gale', 'uncommon'], ['quartz-bloom', 'Quartz Bloom', 'stone', 'uncommon'],
    ['honey-amber', 'Honey Amber', 'dawn', 'uncommon'], ['raven-ink', 'Raven Ink', 'dusk', 'uncommon'],
    ['phoenix-feather', 'Phoenix Feather', 'ember', 'rare'], ['siren-tear', 'Siren Tear', 'tide', 'rare'],
    ['stormglass', 'Stormglass', 'gale', 'rare'], ['basilisk-scale', 'Basilisk Scale', 'stone', 'rare'],
    ['unicorn-hair', 'Unicorn Hair', 'dawn', 'rare'], ['ghost-orchid', 'Ghost Orchid', 'dusk', 'rare']
  ].map(([id, name, essence, rarity]) => ({ id, name, essence, rarity }));
  const BASES = [
    { id: 'water', name: 'Spring Water', color: '#7fd0ff' },
    { id: 'wine', name: 'Elven Wine', color: '#c4467a' },
    { id: 'oil', name: 'Lamp Oil', color: '#e3b23c' },
    { id: 'spirits', name: 'Dwarven Spirits', color: '#e9eef8' }
  ];
  const baseById = Object.fromEntries(BASES.map(base => [base.id, base]));
  const byId = Object.fromEntries(INGREDIENTS.map(item => [item.id, item]));
  const icon = id => `assets/potions/ingredients/${id}.svg`;
  // Midnight UTC, on the reader's own clock. The database uses the same moment.
  const restockTime = () => new Date(new Date().setUTCHours(24, 0, 0, 0)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // The slots above the cauldron: each ingredient takes the first free slot of its own kind, and anything that
  // fits none of them takes whatever is left, or a slot of its own.
  function placeInSlots(mix, kinds) {
    const slots = kinds.map(kind => ({ kind, id: null }));
    const loose = mix.filter(id => {
      const slot = slots.find(entry => !entry.id && (!entry.kind || entry.kind === byId[id].rarity));
      if (slot) slot.id = id;
      return !slot;
    });
    loose.forEach(id => {
      const slot = slots.find(entry => !entry.id);
      if (slot) Object.assign(slot, { id, misfit: true });
      else slots.push({ kind: null, id, misfit: true });
    });
    return slots;
  }

  // What browsers say when a request gets no answer at all: Chrome, Firefox, Safari.
  const connectionLost = error => /failed to fetch|networkerror|load failed/i.test(error?.message || '');
  const mixKey = ids => [...ids].sort().join('+');
  const nameOf = id => byId[id]?.name || id;

  // What each kind of page takes. The mystery keeps its pattern to itself: that is what its hint sells.
  const PATTERNS = {
    common: ['common', 'common', 'common'],
    uncommon: ['common', 'common', 'uncommon'],
    rare: ['common', 'common', 'uncommon', 'rare'],
    mystery: [null, null, null, null]
  };
  const patternText = rarity => (rarity === 'mystery' ? 'Four ingredients, kinds unknown'
    : ['common', 'uncommon', 'rare'].map(kind => [PATTERNS[rarity].filter(item => item === kind).length, kind]).filter(([count]) => count).map(([count, kind]) => `${count} ${kind}`).join(', '));

  // sweep is the milliseconds the marker takes to cross once. A hotter flame also makes the stirring gauge faster and its gold zone narrower.
  const FLAMES = [
    { id: 'low', name: 'Low simmer', zoneWidth: 0.21, sweep: 2500 },
    { id: 'steady', name: 'Steady flame', zoneWidth: 0.175, sweep: 2000 },
    { id: 'high', name: 'Rolling boil', zoneWidth: 0.145, sweep: 1600 }
  ];
  const flameById = Object.fromEntries(FLAMES.map(flame => [flame.id, flame]));

  // How hard a brew is to stir follows the rarest thing in it. Every turn, and then the pour, has to land
  // in the gold, and one miss spills the lot. zone and sweep scale the flame's own numbers, drift is how far
  // the gold slides each way, and lurch makes the marker speed up and slow down.
  const STIRS = {
    common: { turns: 1, zone: 1.25, sweep: 1.2, drift: 0, lurch: 0, about: 'One steady pour.' },
    uncommon: { turns: 2, zone: 1, sweep: 1, drift: 0, lurch: 0, about: 'One turn, then the pour.' },
    rare: { turns: 3, zone: 0.9, sweep: 0.9, drift: 0.07, lurch: 0, about: 'Two turns, then the pour, and the gold drifts.' },
    mystery: { turns: 4, zone: 0.85, sweep: 0.9, drift: 0.1, lurch: 250, about: 'The spoon is already moving. Three turns, then the pour.' }
  };
  const stirOf = mix => {
    const rarities = mix.map(id => byId[id].rarity);
    if (rarities.length === 4 && rarities.every(rarity => rarity === 'rare')) return 'mystery';
    return ['rare', 'uncommon'].find(rarity => rarities.includes(rarity)) || 'common';
  };
  const zoneWidth = (flame, level) => flame.zoneWidth * STIRS[level].zone;

  // Where the marker and the left edge of the gold are, from 0 to 1 along the gauge.
  function gaugeAt(now, { startedAt, zone, level }, flame) {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { sweep, drift, lurch } = STIRS[level];
    const elapsed = Math.max(0, now - startedAt);
    const lap = ((elapsed + (calm ? 0 : lurch * Math.sin(elapsed / 500))) / (flame.sweep * sweep * (calm ? 1.4 : 1))) % 2;
    return { marker: lap < 1 ? lap : 2 - lap, zone: zone + (calm ? 0 : drift * Math.sin(elapsed / 900)) };
  }

  // A fresh spot for the gold: clear of both ends however far it drifts, and never right under the marker.
  function nextZone(flame, level, marker) {
    const width = zoneWidth(flame, level);
    const edge = 0.05 + STIRS[level].drift;
    let zone;
    do zone = edge + Math.random() * (1 - width - edge * 2);
    while (Math.abs(zone + width / 2 - marker) < 0.15); // every level has room for this
    return zone;
  }

  function StirGauge({ stir, flame }) {
    const marker = React.useRef(null);
    const gold = React.useRef(null);
    const { turns } = STIRS[stir.level];
    React.useLayoutEffect(() => {
      let frame;
      const draw = now => {
        const at = gaugeAt(now, stir, flame);
        marker.current.style.left = `${at.marker * 100}%`;
        gold.current.style.left = `${at.zone * 100}%`;
        frame = requestAnimationFrame(draw);
      };
      draw(performance.now());
      return () => cancelAnimationFrame(frame);
    }, [stir, flame]);
    return (
      <div className={`pw-stir ${stir.level}`} aria-hidden="true">
        {turns > 1 ? <div className="pw-turns">{Array.from({ length: turns }, (_, turn) => <i className={turn < stir.turn ? 'done' : turn === stir.turn ? 'now' : ''} key={turn} />)}</div> : null}
        <div className="pw-gauge">
          <span className="pw-gauge-zone" ref={gold} style={{ width: `${zoneWidth(flame, stir.level) * 100}%` }} />
          <span className="pw-gauge-marker" ref={marker} />
        </div>
      </div>
    );
  }

  function FlameIcon({ heat }) {
    const size = { low: 0.6, steady: 0.8, high: 1 }[heat];
    return (
      <svg className="pw-flame-icon" viewBox="0 0 32 32" aria-hidden="true">
        <g transform={`translate(16 30) scale(${size}) translate(-16 -30)`} stroke="#141a3a" strokeWidth="2.200" strokeLinejoin="round">
          <path d="M16 2C18 9 27 12 27 21A11 9.500 0 0 1 5 21C5 15 9 13 10 8C13 10 14 12 14 14C16 11 17 7 16 2Z" fill="#ff9a2e" />
          <path d="M16 16C17 19 21 20 21 24A5 4.500 0 0 1 11 24C11 21 15 20 16 16Z" fill="#ffe27a" stroke="none" />
        </g>
      </svg>
    );
  }

  function BaseIcon({ base }) {
    return (
      <svg className="pw-base-icon" viewBox="0 0 32 32" aria-hidden="true" stroke="#141a3a" strokeWidth="2.200" strokeLinejoin="round">
        <path d="M12 8V13Q6 16 6 22V26Q6 30 10 30H22Q26 30 26 26V22Q26 16 20 13V8Z" fill={baseById[base].color} />
        <path d="M11 3H21V8H11Z" fill="#b87d4b" /><path d="M10 21V25" stroke="#fff" strokeLinecap="round" />
      </svg>
    );
  }

  function MortarIcon() {
    return (
      <svg className="pw-mortar-icon" viewBox="0 0 32 32" aria-hidden="true" stroke="#141a3a" strokeWidth="2.200" strokeLinejoin="round">
        <path d="M18 14L25 2L29 4L23 16Z" fill="#b87d4b" /><path d="M4 14H28Q28 24 20 26L22 30H10L12 26Q4 24 4 14Z" fill="#dfe5f5" />
      </svg>
    );
  }

  function Cauldron({ mood, heat, base, essences, reaction }) {
    const [a, b, c] = essences;
    const plain = base ? baseById[base].color : 'var(--pw-plain)';
    return (
      <div className={`pw-pot ${reaction?.mood || ''}`}>
      <svg className={`pw-cauldron ${mood} heat-${heat || 'none'}`} viewBox="0 0 260 220" aria-hidden="true"
        style={{ '--a': a ? `var(--pw-${a})` : plain, '--b': b || a ? `var(--pw-${b || a})` : plain, '--c': c || b || a ? `var(--pw-${c || b || a})` : plain }}>
        <defs>
          <linearGradient id="pwLiquid"><stop stopColor="var(--a)" /><stop offset=".5" stopColor="var(--b)" /><stop offset="1" stopColor="var(--c)" /></linearGradient>
          <linearGradient id="pwIron" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#5a6bb0" /><stop offset=".45" stopColor="#2a3470" /><stop offset="1" stopColor="#12183f" /></linearGradient>
        </defs>
        <g className="pw-fire">
          <path d="M70 214C58 196 76 188 74 172C92 182 88 196 98 198C98 184 110 178 108 160C130 172 124 190 136 194C136 182 146 176 148 164C166 178 160 192 172 196C176 188 178 182 178 174C194 190 196 204 184 214Z" fill="#ff9a2e" stroke="#141a3a" strokeWidth="4" strokeLinejoin="round" />
          <path d="M92 214C88 204 98 200 98 198C108 204 112 196 112 186C126 194 124 204 134 206C140 202 146 196 148 188C158 198 160 206 154 214Z" fill="#ffe27a" />
        </g>
        <path d="M62 178L48 206M198 178L212 206" stroke="#141a3a" strokeWidth="14" strokeLinecap="round" />
        <path d="M40 72C18 128 42 190 130 190S242 128 220 72Z" fill="url(#pwIron)" stroke="#141a3a" strokeWidth="5" />
        <path d="M54 96C46 130 58 158 84 172" fill="none" stroke="#a9bcff" strokeWidth="7" strokeLinecap="round" opacity=".7" />
        <path d="M44 104C90 124 170 124 216 104" fill="none" stroke="#e6c56a" strokeWidth="5" />
        <path d="M130 116L142 132L130 148L118 132Z" fill="#e6c56a" stroke="#141a3a" strokeWidth="3" />
        <ellipse cx="130" cy="70" rx="104" ry="27" fill="#3c4a8f" stroke="#141a3a" strokeWidth="5" />
        <ellipse cx="130" cy="71" rx="90" ry="19" fill="url(#pwLiquid)" stroke="#141a3a" strokeWidth="3" />
        <path className="pw-swirl" d="M66 72C90 58 168 60 186 70C172 82 112 84 104 74C112 68 142 68 150 72" fill="none" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" opacity=".65" />
        <g className="pw-bubbles" fill="url(#pwLiquid)" stroke="#fff" strokeWidth="2">
          <circle cx="92" cy="64" r="7" /><circle cx="128" cy="60" r="10" /><circle cx="164" cy="64" r="6" /><circle cx="146" cy="68" r="5" />
        </g>
      </svg>
      {reaction ? (
        <div className="pw-reaction" aria-hidden="true">
          {reaction.items.map(({ id, fate }, at) => (
            <img className={fate} src={icon(id)} alt="" key={id} style={{ '--at': `${50 + (at - (reaction.items.length - 1) / 2) * 17}%`, '--side': at < reaction.items.length / 2 ? -1 : 1, '--wait': `${at * 90}ms` }} />
          ))}
        </div>
      ) : null}
      </div>
    );
  }

  // Same prices as buy_potion_hint and buy_potion_clue in supabase-gold-market.sql.
  const HINT_PRICE = 10;
  const CLUE_PRICES = { common: 10, uncommon: 25, rare: 50, mystery: 50 };

  function Offer({ label, price, onBuy }) {
    const [busy, setBusy] = React.useState(false);
    return (
      <div className="pw-offer">
        <span><strong>{label}</strong><small>{price} gold{window.currentUserIsDM ? ', free for the DM' : ''}</small></span>
        <button className="pw-button" type="button" disabled={busy} aria-label={`Reveal ${label.toLowerCase()} for ${price} gold`}
          onClick={async () => { setBusy(true); await onBuy(); setBusy(false); }}>{busy ? 'Asking...' : 'Reveal'}</button>
      </div>
    );
  }

  // clues is null until supabase-gold-market.sql has been run, and then nothing can be sold.
  function PageSecrets({ page, clues, onHint, onClue, error }) {
    const clue = clues?.[page.page];
    return (
      <div className="pw-secrets">
        {page.hint ? <p className="pw-hint">{page.hint}</p>
          : clues ? <Offer label="A hint" price={HINT_PRICE} onBuy={() => onHint(page.page)} /> : null}
        {clue ? <div><p>One ingredient is:</p><ul className="pw-recipe"><li><img src={icon(clue)} alt="" />{byId[clue]?.name || clue}</li></ul></div>
          : clues ? <Offer label="One ingredient" price={CLUE_PRICES[page.rarity]} onBuy={() => onClue(page.page)} /> : null}
        {!clues && !page.hint ? <p>Nobody is selling hints yet.</p> : null}
        {error ? <p className="pw-error" role="alert">{error}</p> : null}
      </div>
    );
  }

  // Adds up what every try on one page proved. Values are true, false, or missing when untested.
  function factsFrom(notes) {
    const facts = { ingredients: {}, base: {}, ground: {}, heat: {}, heatOff: {}, oneOf: [] };
    notes.forEach(note => {
      Object.assign(facts.ingredients, note.ingredients);
      if (note.matches === 1) facts.oneOf.push(note.mix);
      if (note.matches < 2) return; // too little in common to say anything about the method
      facts.base[note.base] = note.base_right;
      facts.ground[note.ground] = note.ground_right;
      facts.heat[note.heat] = note.heat_off === 0;
      facts.heatOff[note.heat] = note.heat_off;
      // Too hot rules out every hotter flame as well, and too low every lower one.
      if (note.heat_off) {
        const order = FLAMES.map(flame => flame.id);
        const tried = order.indexOf(note.heat);
        order.forEach((id, index) => { if ((index - tried) * note.heat_off > 0) facts.heat[id] = false; });
      }
    });
    // "One of these belongs" is settled once one of them has been proven.
    const settled = facts.oneOf.filter(mix => !mix.some(id => facts.ingredients[id]));
    facts.oneOf = [...new Map(settled.map(mix => [mixKey(mix), mix])).values()];
    return facts;
  }

  // The option known to be right, counting the last one left when all the others are ruled out.
  const settledOption = (options, known) => {
    const open = options.filter(option => known[option.id] !== false);
    return options.find(option => known[option.id]) || (open.length === 1 ? open[0] : null);
  };

  function provenOn(page, facts, clues) {
    const proven = Object.keys(facts.ingredients).filter(id => facts.ingredients[id]);
    const paid = clues?.[page.page];
    return paid && !proven.includes(paid) ? [...proven, paid] : proven;
  }

  // Sets the bench for the page being worked on: everything proven goes in, everything crossed off comes out.
  // With nothing proven yet, what is left of the last mixture stays.
  function benchFor(book, clues, last) {
    const page = book.pages.find(entry => entry.page === book.pursuing && !entry.discovered);
    if (!page) return null;
    const facts = factsFrom(book.notes.filter(note => note.page === page.page));
    const proven = provenOn(page, facts, clues);
    const inStock = id => book.bench.endless || book.bench.stock[id] > 0;
    const mix = (proven.length ? proven : last.mix.filter(id => facts.ingredients[id] !== false)).filter(inStock);
    const keep = (known, id) => (known[id] === false ? null : id);
    const ground = Object.keys(facts.ground).find(id => facts.ground[id]) || keep(facts.ground, last.ground);
    return {
      mix,
      ground: mix.includes(ground) ? ground : null,
      base: settledOption(BASES, facts.base)?.id || keep(facts.base, last.base),
      heat: settledOption(FLAMES, facts.heat)?.id || keep(facts.heat, last.heat)
    };
  }

  // How each ingredient behaves in the pot once a try has been judged: it sinks if it belongs, is spat out if
  // not, and bobs about while nobody can say. A perfect match makes the cauldron flare.
  function reactionTo(data, mix) {
    const judged = data.other?.complete ? data.other : data.note;
    const all = fate => mix.map(id => ({ id, fate }));
    if (data.potion) return { items: all('sink'), mood: 'flare' };
    if (judged?.complete) return { items: all('sink'), mood: 'flare' };
    if (judged && judged.matches !== 1) return { items: mix.map(id => ({ id, fate: judged.ingredients[id] ? 'sink' : 'spit' })), mood: judged.matches ? '' : 'grumble' };
    if (judged || data.choices?.length) return { items: all('bob'), mood: 'grumble' };
    return { items: all(data.made ? 'bob' : 'spit'), mood: 'grumble' };
  }
  const REACTION_MS = 1900;

  // The alchemist's own words for each thing a try can prove. Every line has to name its ingredient and
  // leave no doubt whether it was right, because players work the recipe out from these.
  // Ingredients: belongs, does not belong, right to grind, wrong to grind.
  const INGREDIENT_NOTES = {
    'emberroot': ['Emberroot took to the brew like a drunk to a tavern bench. It belongs.', 'Emberroot sulked at the bottom and scorched the pot. It has no place here.', 'Emberroot gives up its heat only under the pestle. Grinding it was right.', 'I beat the Emberroot to powder like a man with a grudge. It should have gone in whole.'],
    'silver-kelp': ['Silver Kelp uncurled in the pot as if it had come home. It belongs.', 'Silver Kelp turned the lot to harbour slime. Leave it to the fishwives.', 'Silver Kelp, ground to a paste, gave up its brine. That was well done.', 'I ground the Silver Kelp to green muck. Whole, you fool. Whole.'],
    'cloudberry': ['Cloudberry sweetened the fumes and the brew held. It belongs.', 'Cloudberry is for jam and for grandmothers. Not for this.', 'Cloudberry wants crushing, seeds and all. The mortar served me well.', 'Perhaps I was hasty in grinding the Cloudberry. It wanted to go in whole.'],
    'ironcap': ['Ironcap sank, hissed, and did its duty. It belongs.', 'Ironcap sat in the brew like a tax collector at a wedding. Nobody wanted it there.', 'Ironcap cracked hard, but the dust was worth the blisters. Right to grind it.', 'I near broke the pestle on that Ironcap, and all for nothing. It goes in whole.'],
    'sunpetal': ['Sunpetal opened on the surface, bright as a temple window. It belongs.', 'Sunpetal blackened the moment it touched the brew. An ill omen, and the wrong flower.', 'Sunpetal ground fine, and the whole pot caught its gold. Rightly done.', 'I bruised the Sunpetal in the mortar and its virtue fled. Leave it whole.'],
    'nightbell': ['Nightbell rang once beneath the surface, soft as a secret. It belongs.', 'Nightbell curdled the brew and gave me a foul dream besides. Not this one.', 'Nightbell keeps its secrets until it is crushed. Grinding it was right.', 'Crushed Nightbell weeps, and so nearly did I. It should have stayed whole.'],
    'drake-pepper': ['Drake Pepper bit the brew, and the brew bit back. A fine match. It belongs.', 'Drake Pepper set my eyes streaming and mended nothing. Out with it.', 'Drake Pepper, ground, put the fear of dragons in that pot. Just so.', 'I ground the Drake Pepper and sneezed until vespers. A fool\'s labour. It goes in whole.'],
    'brook-mint': ['Brook Mint settled the pot like a kind word. It belongs.', 'Brook Mint made it smell like a barber\'s shop, and work like one. Wrong herb.', 'Brook Mint wants a firm hand and a mortar. It had both, and rightly.', 'I pounded the Brook Mint until the good went out of it. Whole leaves, next time.'],
    'thistledown': ['Thistledown drifted in and the brew drew breath. It belongs.', 'Thistledown floated about like a lordling at harvest, and was as much use. Not wanted.', 'Who grinds Thistledown? I do, and I was right to.', 'I ground Thistledown, which is to say I ground nothing and lost half of it up my nose. Leave it whole.'],
    'troll-moss': ['Troll Moss stank to high heaven, and the brew was glad of it. It belongs.', 'Troll Moss gave the pot a troll\'s breath and none of its strength. Wrong.', 'Troll Moss yields to the pestle in the end, as trolls do. Right to grind it.', 'I mashed the Troll Moss, and it took offence. It must go in whole.'],
    'lark-egg': ['Lark Egg went in, and the brew turned clear as morning. It belongs.', 'Lark Egg merely poached. I have made breakfast, not a potion. Leave it out.', 'Lark Egg, shell and all, under the pestle. Grim work, but right.', 'I was too quick to smash the Lark Egg. Whole, and gently, by the gods.'],
    'moth-wing': ['Moth Wing dissolved without a sound. It belongs.', 'Moth Wing went up in a puff of soot. The brew would not have it.', 'Moth Wing turns to the finest dust under the pestle, and dust was wanted.', 'I ground the Moth Wing and the draught from the door took the rest. It goes in whole.'],
    'salamander-ash': ['Salamander Ash woke the embers in the brew. It belongs.', 'Salamander Ash made good coin into bad soup. It has no business here.', 'Salamander Ash is never so fine that it cannot be finer. Grinding it was right.', 'Grinding Salamander Ash. Grinding ash. What was I thinking? Leave it be.'],
    'moonpearl': ['Moonpearl sank slow and lit the pot from below. It belongs.', 'Moonpearl lay at the bottom, cold as a widow\'s hearth. Not for this brew.', 'Moonpearl crushed to powder, a duchess\'s dowry gone in a breath. Yet it was right.', 'I crushed a Moonpearl for naught. Somewhere a jeweller weeps. It goes in whole.'],
    'griffin-down': ['Griffin Down lifted the whole brew a finger\'s breadth. It belongs.', 'Griffin Down clotted like wet wool. Men bleed for those feathers, and I wasted one.', 'Griffin Down does not grind easily, but this brew asked it of me. Rightly done.', 'I took a pestle to Griffin Down. The griffin would laugh. It goes in whole.'],
    'quartz-bloom': ['Quartz Bloom chimed against the iron, and the brew answered. It belongs.', 'Quartz Bloom rattled about like dice in a cup, and I lost the throw. Wrong.', 'Quartz Bloom, ground to glitter, gave all it had. The mortar was right.', 'I shattered the Quartz Bloom, and its song with it. It should go in whole.'],
    'honey-amber': ['Honey Amber melted slow and bound the brew together. It belongs.', 'Honey Amber made it sticky, sweet and useless. I have known such men. Leave it out.', 'Honey Amber must be ground or it sulks in lumps. I judged it well.', 'I ground the Honey Amber and it glued my pestle fast. Whole, next time.'],
    'raven-ink': ['Raven Ink wrote itself across the brew in a hand I did not know. It belongs.', 'Raven Ink blackened the pot and told me nothing. Wrong.', 'Raven Ink, dried and ground, ran darker still. Just as it should.', 'I ground Raven Ink and wear the proof to my elbows. It wanted no grinding.'],
    'phoenix-feather': ['Phoenix Feather burned, died, and burned again in the brew. It belongs.', 'Phoenix Feather turned to ash, and this time it stayed ash. A costly error.', 'It felt like sacrilege to grind a Phoenix Feather. It was also right.', 'I ground a Phoenix Feather, and may the gods look elsewhere. It goes in whole.'],
    'siren-tear': ['Siren Tear fell in, and for a moment the pot sang. It belongs.', 'Siren Tear brought only sorrow, and the brew had enough of that. Wrong.', 'Siren Tear, hard as salt, gives up its grief to the pestle. Right to grind it.', 'I ground down a Siren Tear, and something far off at sea cursed me. Leave it whole.'],
    'stormglass': ['Stormglass cracked the air, and my ears with it. It belongs.', 'Stormglass threw a tantrum and spoiled the pot. Not this storm, not this brew.', 'Stormglass ground to sparks. I have lost an eyebrow, but I was right.', 'I ground the Stormglass, and the storm got out. It must go in whole.'],
    'basilisk-scale': ['Basilisk Scale stiffened the brew, but did not turn it to stone. It belongs.', 'Basilisk Scale set half the pot like mortar. I had to chisel it out. Wrong.', 'Basilisk Scale blunts the pestle and tries the patience, yet grinding it was right.', 'I ground the Basilisk Scale, and my hand is still numb. It goes in whole.'],
    'unicorn-hair': ['Unicorn Hair drew the filth from the brew in one clean breath. It belongs.', 'Unicorn Hair shrank from the pot, and I can hardly blame it. It does not belong.', 'Unicorn Hair, ground. No priest shall hear of it, but it was right.', 'I ground Unicorn Hair like common barley. Shame on me. It goes in whole.'],
    'ghost-orchid': ['Ghost Orchid faded into the brew, and the brew remembered it. It belongs.', 'Ghost Orchid wanted no part of this, and the candles went out to say so. Wrong.', 'Ghost Orchid screams a little under the pestle. Pay it no mind. Grinding it was right.', 'I crushed the Ghost Orchid, and it will not forgive me. Leave it whole.']
  };
  // Bases: right, wrong.
  const BASE_NOTES = {
    water: ['Spring Water, plain and honest. The right base, whatever the guild masters say.', 'Spring Water was too meek a base. This brew wants something with more nerve.'],
    wine: ['Elven Wine is the right base. A pity to boil it, but there it is.', 'Elven Wine was the wrong base. I should have drunk it and saved us both the trouble.'],
    oil: ['Lamp Oil is the right base. Foul to smell, fair in its work.', 'Lamp Oil was the wrong base. It smoked, it spat, and it ruined a good shirt.'],
    spirits: ['Dwarven Spirits are the right base. The dwarves would tell you so at length.', 'Dwarven Spirits were the wrong base. The brew got drunk and forgot its purpose.']
  };
  const FLAME_NOTES = {
    low: { right: 'A low simmer suits it. Patience, for once, has paid.', cool: 'A low simmer was too cool. I have met warmer corpses.' },
    steady: {
      right: 'A steady flame suits it. Neither haste nor sloth.',
      cool: 'A steady flame was too cool. This one wants a proper fire under it.',
      hot: 'A steady flame was too hot. This one wants coaxing, not cooking.'
    },
    high: { right: 'A rolling boil suits it. Let it rage.', hot: 'A rolling boil was too hot. I was making a potion, not storming a keep.' }
  };

  function Findings({ facts, spilled }) {
    const right = [];
    const wrong = [];
    Object.entries(facts.ingredients).forEach(([id, fits]) => (fits ? right : wrong).push(INGREDIENT_NOTES[id][fits ? 0 : 1]));
    Object.entries(facts.ground).forEach(([id, fits]) => {
      if (fits) right.push(INGREDIENT_NOTES[id][2]);
      else if (facts.ingredients[id]) wrong.push(INGREDIENT_NOTES[id][3]);
    });
    Object.entries(facts.base).forEach(([id, fits]) => (fits ? right : wrong).push(BASE_NOTES[id][fits ? 0 : 1]));
    Object.entries(facts.heatOff).forEach(([id, off]) => (off ? wrong : right).push(FLAME_NOTES[id][off > 0 ? 'hot' : off < 0 ? 'cool' : 'right']));
    if (spilled) wrong.push('My timing slipped, and the floor drank the better half.');
    return (
      <div className="pw-findings">
        {[['What I did well', right, 'right'], ['Where I erred', wrong, 'wrong']].map(([title, lines, kind]) => (lines.length ? (
          <div key={kind}><h5>{title}</h5><ul className={kind}>{lines.map(text => <li key={text}>{text}</li>)}</ul></div>
        ) : null))}
      </div>
    );
  }

  // The warmth, salt or weight that gives a common ingredient's essence away.
  const COMMON_LEADS = {
    ember: 'Of Ember, by the warmth of it.',
    tide: 'Of Tide, by the salt in the steam.',
    gale: 'Of Gale, by the way the smoke leans.',
    stone: 'Of Stone, by the weight on the spoon.',
    dawn: 'Of Dawn, by the light on its surface.',
    dusk: 'Of Dusk, by the way the candles dim.'
  };
  const leadText = ({ rarity, essences }) => `It still wants something ${rarity}. ${rarity === 'common' ? COMMON_LEADS[essences[0]]
    : `Of ${essences.map(id => ESSENCES[id]).join(' or of ')}, I cannot tell.`}`;

  function PatternSlots({ rarity, proven }) {
    const left = [...proven];
    return (
      <ul className="pw-pattern" aria-label="Ingredients it takes">
        {PATTERNS[rarity].map((kind, slot) => {
          const at = left.findIndex(id => !kind || byId[id]?.rarity === kind);
          const id = at < 0 ? null : left.splice(at, 1)[0];
          return (
            <li key={slot} className={id ? 'found' : ''}>
              <span>{id ? <img src={icon(id)} alt="" /> : <b aria-hidden="true">?</b>}</span>
              <small className={id ? '' : kind || ''}>{id ? nameOf(id) : kind || 'Unknown'}</small>
            </li>
          );
        })}
      </ul>
    );
  }

  // What is known about the base, the grinding and the flame, counting anything left over when the rest is ruled out.
  function Method({ facts, proven }) {
    const rows = [
      ['Base', BASES, facts.base],
      ['Grind', proven.map(id => byId[id]), facts.ground],
      ['Flame', FLAMES, facts.heat]
    ].map(([label, options, known]) => {
      const wrong = options.filter(option => known[option.id] === false);
      const right = label === 'Grind' ? options.find(option => known[option.id]) : settledOption(options, known);
      return [label, right ? right.name : wrong.length ? `Not ${wrong.map(option => option.name).join(' or ')}` : 'Not known yet', Boolean(right)];
    });
    return <dl className="pw-method">{rows.map(([label, text, sure]) => <div key={label} className={sure ? 'sure' : ''}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>;
  }

  // An undiscovered page. In the notebook it lists everything learned so far. Beside the cauldron (brief)
  // it sums that up and only spells out the latest try.
  function UnknownPage({ page, notes, leads, clues, flawed, spilled, brief }) {
    const facts = factsFrom(notes);
    const proven = Object.keys(facts.ingredients).filter(id => facts.ingredients[id]);
    const crossed = Object.keys(facts.ingredients).filter(id => !facts.ingredients[id]);
    const latest = notes[notes.length - 1];
    return (
      <>
        {flawed ? null : <p className="pw-teaser">{page.teaser}</p>}
        {flawed && brief ? <p className="pw-flaw-note">You have made this, but not well. Put the method right to make it properly.</p> : null}
        <PatternSlots rarity={page.rarity} proven={provenOn(page, facts, clues)} />
        {leads.map(lead => <p className="pw-lead" key={`${lead.rarity}${lead.essences}`}>{leadText(lead)}</p>)}
        {brief && notes.length ? <Method facts={facts} proven={proven} /> : null}
        {facts.oneOf.length ? (
          <div className="pw-unsure">
            <h5>One of these belongs. I cannot say which.</h5>
            <ul>{facts.oneOf.map(mix => (
              <li key={mixKey(mix)}>{mix.map((id, at) => <React.Fragment key={id}>{at ? ', ' : ''}{facts.ingredients[id] === false ? <s>{nameOf(id)}</s> : nameOf(id)}</React.Fragment>)}</li>
            ))}</ul>
          </div>
        ) : null}
        {brief && crossed.length ? (
          <div className="pw-crossed">
            <h5>Crossed off</h5>
            <ul>{crossed.map(id => <li key={id}><img src={icon(id)} alt="" /><s>{nameOf(id)}</s></li>)}</ul>
          </div>
        ) : null}
        {brief && latest && latest.matches !== 1 ? <h5 className="pw-latest">From the last try</h5> : null}
        {notes.length ? <Findings facts={brief ? factsFrom([latest]) : facts} spilled={spilled} /> : null}
      </>
    );
  }

  function Rules({ restock, onClose }) {
    return (
      <div className="pw-rules" id="pw-rules" role="region" aria-label="How to brew">
        <h4>How to brew</h4>
        <ol>
          <li><strong>Fill the cauldron.</strong> Choose a base, a flame and three ingredients. Rare potions take four. Then press one ingredient above the cauldron to grind it.</li>
          <li><strong>Stir.</strong> Press when the marker crosses the gold. The rarest ingredient in the pot decides how hard that is.</li>
          <li><strong>Read your notes.</strong> Two ingredients from the same unknown potion are enough to learn what was right and wrong. If they fit several potions, you choose which to work on.</li>
          <li><strong>Work on a page.</strong> It opens beside the cauldron, and every try is judged against it. Its slots show the kinds of ingredient it takes. You can also start one from the potion-notebook.</li>
          <li><strong>Earn a clue.</strong> Your second different mixture with two right ingredients gives a clue to one that is missing. Rare pages give another on the fourth.</li>
        </ol>
        <p><strong>Nothing is wasted:</strong> stir well and you always get something. The right ingredients with the wrong grinding, flame or base make a flawed potion, which works but has a caveat. A mixture that is no recipe at all makes a happy accident, and the types you put in decide which.</p>
        <p><strong>What it costs:</strong> a well-timed try is free. Every third badly timed one loses you one of each ingredient in the cauldron. Discovering a potion gives you all three chances back, and ingredients restock at {restock}.</p>
        <p>One page in the notebook follows its own rules.</p>
        <button className="pw-button" type="button" onClick={onClose}>Got it</button>
      </div>
    );
  }

  // Shown when a try fits more than one unknown potion.
  function Choice({ pages, noted, owed, busy, error, onPick, onSkip }) {
    const title = React.useRef(null);
    React.useEffect(() => { title.current?.focus(); }, []);
    return (
      <div className="pw-choice" role="dialog" aria-modal="true" aria-labelledby="pw-choice-title" onKeyDown={event => { if (event.key === 'Escape' && !busy) onSkip(); }}>
        <h4 id="pw-choice-title" tabIndex={-1} ref={title}>This could be the start of more than one brew. Which will you pursue?</h4>
        <div className="pw-choice-list">
          {pages.map(page => (
            <button type="button" key={page.page} disabled={busy} onClick={() => onPick(page.page)}>
              <span className={`pw-rarity ${page.rarity}`}>{page.rarity}</span>
              <strong>{page.teaser || `Page ${page.page}`}</strong>
              <small>{patternText(page.rarity)}</small>
              {noted(page.page) ? <small className="noted">You have notes on this one</small> : null}
            </button>
          ))}
        </div>
        {error ? <p className="pw-error" role="alert">{error}</p> : null}
        <button className="pw-button quiet" type="button" disabled={busy} onClick={onSkip}>{owed ? 'Keep experimenting' : 'Stay on this page'}</button>
      </div>
    );
  }

  const listOf = names => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  function accidentText([first, ...rest]) {
    if (first === 'pairs') return 'Four ingredients: two of one type and two of another.';
    if (first === 'medley') return 'Four ingredients of four different types.';
    if (!rest.length) return `More ${ESSENCES[first]} in the pot than anything else.`;
    return `Three ingredients: one each of ${listOf([first, ...rest].map(id => ESSENCES[id]))}.`;
  }

  function Notebook({ book, page, setPage, onCraft, crafting, craftError, clues, onHint, onClue, clueError, onPursue, pursueError }) {
    const open = book.pages.find(entry => entry.page === page) || book.pages[0];
    const crafted = book.pages.find(entry => entry.page === book.crafted_page);
    const found = book.pages.filter(entry => entry.discovered).length;
    const notesOn = pageNumber => (book.notes || []).filter(note => note.page === pageNumber);
    const notes = notesOn(open.page);
    const flawedOn = pageNumber => (book.flaws || []).find(entry => entry.page === pageNumber);
    const flawed = open.discovered ? null : flawedOn(open.page);
    const craftedName = crafted ? crafted.name || flawedOn(crafted.page)?.name || 'a potion' : '';
    const craft = (
      <div className="pw-craft">
        {window.currentUserIsDM ? <p>Players can craft from here. DM accounts have no inventory.</p>
          : crafted ? <p>You crafted {craftedName}. You can craft again after the next long rest.</p>
            : <>
              <button className="pw-button" type="button" disabled={crafting} onClick={() => onCraft(open)}>{crafting ? 'Bottling...' : 'Craft for my inventory'}</button>
              <p>This uses your one potion until the next long rest.</p>
            </>}
        {craftError ? <p className="pw-error" role="alert">{craftError}</p> : null}
      </div>
    );
    const entryButton = entry => {
      const name = entry.discovered ? entry.name : flawedOn(entry.page)?.name;
      const noted = !entry.discovered && notesOn(entry.page).length > 0;
      return (
        <button className={`pw-index-entry${entry.discovered ? '' : ' unknown'}${entry.rarity === 'mystery' ? ' mystery' : ''}${noted ? ' noted' : ''}`} type="button" key={entry.page}
          aria-pressed={entry.page === open.page} onClick={() => setPage(entry.page)}
          aria-label={name || `Page ${entry.page}, ${entry.rarity === 'oddity' ? 'unknown accident' : 'unknown potion'}${noted ? ', with notes' : ''}`} title={name || `Page ${entry.page}`}>
          {name ? <img src={entry.image_url || flawedOn(entry.page).image_url} alt="" /> : <span aria-hidden="true">?</span>}
        </button>
      );
    };
    const accidents = book.pages.filter(entry => entry.rarity === 'oddity');
    return (
      <div className="pw-book">
        <div className="pw-index" role="group" aria-label={`Potion-notebook, ${found} of ${book.pages.length} discovered`}>
          {book.pages.filter(entry => entry.rarity !== 'oddity').map(entryButton)}
          {accidents.length ? <h4>Happy accidents <small>{accidents.filter(entry => entry.discovered).length} of {accidents.length}</small></h4> : null}
          {accidents.map(entryButton)}
        </div>
        <article className="pw-page" aria-live="polite">
          <span className={`pw-rarity ${open.rarity}`}>{open.rarity === 'oddity' ? 'Happy accident' : open.rarity}</span>
          {open.discovered ? (
            <>
              <div className="pw-page-title">
                <img src={open.image_url} alt="" />
                <h4>{open.name}</h4>
              </div>
              <p>{open.effect}</p>
              {open.rarity === 'oddity' ? <p className="pw-mixture"><strong>How it happens:</strong> {accidentText(open.essences)}</p> : (
                <ul className="pw-recipe" aria-label="Recipe">
                  {baseById[open.base] ? <li><BaseIcon base={open.base} />{baseById[open.base].name}</li> : null}
                  {open.ingredients.map(id => <li key={id}><img src={icon(id)} alt="" />{byId[id]?.name || id}{id === open.ground ? ', ground' : ''}</li>)}
                  {flameById[open.heat] ? <li><FlameIcon heat={open.heat} />{flameById[open.heat].name}</li> : null}
                </ul>
              )}
              {craft}
            </>
          ) : open.rarity === 'oddity' ? (
            <>
              <div className="pw-page-title"><h4>Unknown accident</h4></div>
              <p>Nobody sets out to make one of these. Any mixture that is not a recipe turns into one if you stir it well, and the types of the ingredients, such as Ember or Tide, decide which.</p>
            </>
          ) : (
            <>
              <div className="pw-page-title">{flawed ? <img src={flawed.image_url} alt="" /> : null}<h4>{flawed ? flawed.name : 'Unknown potion'}</h4></div>
              {flawed ? (
                <div className="pw-flawed">
                  <p>{flawed.effect}</p>
                  <ul>{flawed.caveats.map(text => <li key={text}><strong>But:</strong> {text}</li>)}</ul>
                  {craft}
                </div>
              ) : null}
              <UnknownPage flawed={flawed} page={open} notes={notes} leads={(book.leads || []).filter(lead => lead.page === open.page)} clues={clues} />
              <div className="pw-work">
                <button className="pw-button" type="button" onClick={() => onPursue(open.page)}>{book.pursuing === open.page ? 'Back to the cauldron' : 'Work on this potion'}</button>
                {pursueError ? <p className="pw-error" role="alert">{pursueError}</p> : null}
              </div>
              <PageSecrets key={open.page} page={open} clues={clues} onHint={onHint} onClue={onClue} error={clueError} />
            </>
          )}
        </article>
      </div>
    );
  }

  const RULES_SEEN = 'nocturne-potion-rules-seen';

  window.PotionBrewing = function PotionBrewing() {
    const [book, setBook] = React.useState(null);
    const [loadError, setLoadError] = React.useState('');
    const [tab, setTab] = React.useState('brew');
    const [page, setPage] = React.useState(1);
    const [mix, setMix] = React.useState([]);
    const [base, setBase] = React.useState(null);
    const [ground, setGround] = React.useState(null);
    const [heat, setHeat] = React.useState(null);
    const [stir, setStir] = React.useState(null);
    const [brewing, setBrewing] = React.useState(false);
    const [outcome, setOutcome] = React.useState(null);
    const [crafting, setCrafting] = React.useState(false);
    const [craftError, setCraftError] = React.useState('');
    const [reaction, setReaction] = React.useState(null);
    const [clues, setClues] = React.useState(null); // stays null, hiding the offers, until supabase-gold-market.sql has been run
    const [clueError, setClueError] = React.useState('');
    const [switching, setSwitching] = React.useState(false); // choosing another page for a try that already has one
    const [pursueBusy, setPursueBusy] = React.useState(false);
    const [pursueError, setPursueError] = React.useState('');
    const [notesOpen, setNotesOpen] = React.useState(false); // only matters on narrow screens, where the notes start folded
    const [rulesOpen, setRulesOpen] = React.useState(() => { try { return !localStorage.getItem(RULES_SEEN); } catch { return true; } });
    const alive = React.useRef(true);
    const loaded = React.useRef(false);
    const cutInButton = React.useRef(null);

    function setBench(next) {
      if (!next) return;
      setMix(next.mix);
      setBase(next.base || null);
      setGround(next.ground || null);
      setHeat(next.heat || null);
    }

    const load = React.useCallback(async () => {
      const { data, error } = await sb.rpc('get_potion_book', { p_as_player: window.previewAsPlayer === true });
      if (!alive.current) return;
      if (error) {
        if (connectionLost(error) && loaded.current) return; // keep the bench on screen and try again on the next load
        setLoadError(error.code === 'PGRST202'
          ? 'The workshop is not open yet. The DM needs to run the latest supabase-potions.sql in the Supabase SQL editor.'
          : error.message);
      } else {
        setLoadError('');
        setBook(data);
      }
      const bought = await sb.from('potion_clues').select('page, ingredient').eq('user_id', window.currentUserId);
      if (!alive.current) return;
      const known = bought.error ? null : Object.fromEntries(bought.data.map(row => [row.page, row.ingredient]));
      if (known) setClues(known);
      if (data && !loaded.current) {
        loaded.current = true;
        setBench(benchFor(data, known, { mix: [] })); // only when the page opens, so a reload never touches a mixture
      }
    }, []);

    React.useEffect(() => {
      alive.current = true;
      load();
      window.addEventListener('nocturne-long-rest', load);
      window.addEventListener('focus', load); // the stock may have been refilled since the page was last looked at
      const channel = sb.channel('long-rests-live')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'long_rests' }, load)
        .subscribe();
      return () => {
        alive.current = false;
        window.removeEventListener('nocturne-long-rest', load);
        window.removeEventListener('focus', load);
        sb.removeChannel(channel);
      };
    }, [load]);

    const discovery = outcome?.cutIn || null;
    React.useEffect(() => { if (discovery) cutInButton.current?.focus(); }, [discovery]);

    if (loadError) return <p className="games-error" role="alert">{loadError}</p>;
    if (!book) return <p className="empty-note">Lighting the burners...</p>;

    const found = book.pages.filter(entry => entry.discovered);
    const recipes = found.filter(entry => entry.ingredients);
    const full = mix.length >= 3; // rare potions take a fourth
    const key = mixKey(mix);
    const knownPotion = full ? recipes.find(entry => mixKey(entry.ingredients) === key) : null;
    const pursued = book.pages.find(entry => entry.page === book.pursuing && !entry.discovered);
    const pursuedNotes = pursued ? book.notes.filter(note => note.page === pursued.page) : [];
    const pursuedFacts = factsFrom(pursuedNotes);
    const pursuedFlawed = pursued && (book.flaws || []).find(entry => entry.page === pursued.page);
    // A mixture that makes nothing can still teach something about a page it was never judged against.
    const triedBefore = full && book.failures.some(ids => mixKey(ids) === key)
      && (!pursued || pursuedNotes.some(note => mixKey(note.mix) === key));
    const proven = pursued ? provenOn(pursued, pursuedFacts, clues) : [];
    const kinds = pursued ? PATTERNS[pursued.rarity] : [null, null, null, null];
    const slots = placeInSlots(mix, kinds);
    // Kinds of ingredient the open page still has room for. The mystery gives nothing away.
    const wanted = placeInSlots(proven, kinds).filter(slot => !slot.id).map(slot => slot.kind);
    const choosing = (book.pending?.length ? book.pending : switching ? outcome?.choices || [] : [])
      .map(number => book.pages.find(entry => entry.page === number)).filter(entry => entry && !entry.discovered);
    const bench = book.bench || { stock: {}, chances: 3, endless: false };
    const stockOf = id => (bench.endless ? Infinity : bench.stock[id] ?? 0);
    const busy = Boolean(stir) || brewing || Boolean(reaction);
    const locked = busy || choosing.length > 0;
    const flame = flameById[heat];
    const stirLevel = stirOf(mix);
    const lastTurn = stir && stir.turn + 1 === STIRS[stir.level].turns;

    // Once these exact ingredients are known to belong together, everything noted about that page applies.
    const noted = full && !knownPotion ? (book.notes || []).find(note => note.complete && mixKey(Object.keys(note.ingredients)) === key) : null;
    const belongs = Boolean(noted);
    const method = belongs ? factsFrom(book.notes.filter(note => note.page === noted.page)) : { base: {}, ground: {}, heat: {} };
    // Wrong if it was tried and failed, or if another choice is already known to be the right one.
    const ruledOut = (part, id) => method[part][id] === false || (method[part][id] !== true && Object.values(method[part]).includes(true));
    const chosen = { base, ground, heat };
    const mistakes = [['base', 'base'], ['ground', 'grinding'], ['heat', 'flame']].filter(([part]) => chosen[part] && ruledOut(part, chosen[part])).map(([, name]) => name);
    const ready = full && base && ground && heat && !knownPotion && !triedBefore && !mistakes.length;

    function toggleIngredient(id) {
      setOutcome(null);
      if (mix.includes(id)) {
        setMix(mix.filter(item => item !== id));
        if (ground === id) setGround(null);
      } else setMix([...mix, id]);
    }

    function choose(setter, id) {
      setOutcome(null);
      setter(id);
    }

    // Plays the cauldron's answer. Readers who prefer less motion get the result straight away.
    async function react(next) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      setReaction(next);
      await new Promise(resolve => setTimeout(resolve, REACTION_MS));
      if (alive.current) setReaction(null);
    }

    async function pour(spilled) {
      setStir(null);
      setBrewing(true);
      const send = () => sb.rpc('brew_potion', { p_base: base, p_ingredients: mix, p_ground: ground, p_heat: heat, p_spilled: spilled, p_as_player: window.previewAsPlayer === true });
      // The database may have counted a try whose answer got lost. Sending a well-timed pour again is
      // harmless, but a mistimed one could cost a second chance, so that is left to the player.
      const sendTwice = async () => {
        const first = await send();
        if (spilled || !connectionLost(first.error)) return first;
        await new Promise(resolve => setTimeout(resolve, 1200));
        return send();
      };
      const [{ data, error }] = await Promise.all([
        sendTwice(),
        new Promise(resolve => setTimeout(resolve, spilled ? 250 : 900))
      ]);
      if (!alive.current) return;
      setBrewing(false);
      if (connectionLost(error)) {
        setOutcome({ kind: 'error', text: 'The connection dropped before the cauldron could answer. Check your internet, then stir again.' });
        load(); // shows the true count of chances if the try did arrive
        return;
      }
      if (error) {
        setOutcome({ kind: 'error', text: error.code === 'PGRST202' ? 'The DM needs to run the latest supabase-potions.sql before anyone can brew.' : error.message });
        return;
      }
      await react(reactionTo(data, mix));
      if (!alive.current) return;
      if (data.book) setBook(data.book);
      else load(); // a brew of something already known
      if (data.potion || data.note) setPage((data.potion || data.note).page);
      const next = data.book && !data.potion ? benchFor(data.book, clues, { mix, base, ground, heat }) : null;
      if (next) setBench(next);
      else if (!data.bench.endless) { // whatever just ran out cannot stay in the cauldron
        setMix(mix.filter(id => data.bench.stock[id] > 0));
        if (data.bench.stock[ground] <= 0) setGround(null);
      }
      // 'known' here means the discovery was made by a try whose answer got lost.
      const cutIn = data.potion ? { kind: 'discovered', potion: data.potion } : data.made?.new ? data.made : null;
      setOutcome({ kind: data.result === 'known' ? 'discovered' : data.result, cutIn, made: data.made, note: data.note, other: data.other, choices: data.choices || [], spilled: data.spilled, lost: data.lost || [], chances: data.bench.chances, endless: data.bench.endless });
    }

    // Chooses the page to work on, or none with null. A try that is waiting for an answer is settled by it.
    async function pursue(pageNumber) {
      setPursueError('');
      if (pageNumber && pageNumber === book.pursuing) { setSwitching(false); setTab('brew'); return; }
      setPursueBusy(true);
      const { data, error } = await sb.rpc('pursue_potion', { p_page: pageNumber, p_as_player: window.previewAsPlayer === true });
      if (!alive.current) return;
      if (error) {
        setPursueBusy(false);
        setPursueError(connectionLost(error) ? 'The connection dropped. Check your internet, then try again.'
          : error.code === 'PGRST202' ? 'The DM needs to run the latest supabase-potions.sql first.' : error.message);
        return;
      }
      if (data.note && tab === 'brew') await react(reactionTo(data, data.note.mix)); // the answer that waited for a choice
      if (!alive.current) return;
      setPursueBusy(false);
      setBook(data.book);
      setBench(benchFor(data.book, clues, { mix: data.note ? data.note.mix : [], base, ground, heat }));
      setOutcome(current => (current && data.note ? { ...current, note: data.note, other: null, choices: [] } : null));
      setSwitching(false);
      setClueError('');
      if (data.note || pageNumber) setPage(pageNumber || data.note.page);
      if (pageNumber) setTab('brew');
    }

    function toggleRules() {
      setRulesOpen(!rulesOpen);
      try { localStorage.setItem(RULES_SEEN, '1'); } catch { /* private windows may refuse; the rules just open again */ }
    }

    function mainAction() {
      const now = performance.now();
      if (!stir) {
        setOutcome(null);
        setStir({ level: stirLevel, turn: 0, startedAt: now, movedAt: now, zone: nextZone(flame, stirLevel, 0) });
        return;
      }
      if (now - stir.movedAt < 250) return; // the second half of a double click
      const at = gaugeAt(now, stir, flame);
      const hit = at.marker >= at.zone && at.marker <= at.zone + zoneWidth(flame, stir.level);
      if (hit && stir.turn + 1 < STIRS[stir.level].turns) setStir({ ...stir, turn: stir.turn + 1, movedAt: now, zone: nextZone(flame, stir.level, at.marker) });
      else pour(!hit);
    }

    async function craft(potion) {
      setCrafting(true);
      setCraftError('');
      const { error } = await sb.rpc('craft_potion', { p_page: potion.page });
      if (!alive.current) return;
      if (error) setCraftError(error.message);
      else window.loadPlayerPrivateInventory?.();
      await load();
      setCrafting(false);
    }

    async function buyClue(pageNumber) {
      setClueError('');
      const { data, error } = await sb.rpc('buy_potion_clue', { p_page: pageNumber });
      if (!alive.current) return;
      if (error) setClueError(error.message);
      else {
        setClues(current => ({ ...current, [data.page]: data.ingredient }));
        if (data.page === book.pursuing && !mix.includes(data.ingredient) && mix.length < kinds.length && stockOf(data.ingredient) > 0) setMix([...mix, data.ingredient]);
      }
    }

    async function buyHint(pageNumber) {
      setClueError('');
      const { data, error } = await sb.rpc('buy_potion_hint', { p_page: pageNumber });
      if (!alive.current) return;
      if (error) setClueError(error.code === 'PGRST202' ? 'The DM needs to run the latest supabase-gold-market.sql before hints can be sold.' : error.message);
      else setBook(current => ({ ...current, pages: current.pages.map(entry => (entry.page === data.page ? { ...entry, hint: data.hint } : entry)) }));
    }

    function closeCutIn(showNotebook) {
      if (discovery.kind === 'discovered') {
        setOutcome(null);
        setMix([]);
        setGround(null);
      } else setOutcome({ ...outcome, cutIn: null }); // the mixture stays, and so does what was learned from it
      if (showNotebook) {
        setPage(discovery.potion.page);
        setTab('notebook');
      }
    }

    const listNames = ids => ids.map(nameOf).join(', ');
    function failureLine({ note, other, choices, made, spilled, lost, chances, endless }) {
      const what = other?.complete ? 'A true match, but for a different brew than this one.'
        : note?.matches === 1 ? 'Murky. One of these belongs, but I cannot say which.'
        : note?.matches === 0 ? 'Foul. Not one of these belongs in this brew.'
        : !note && choices?.length ? 'Swill, but promising swill. Some of this belongs together.'
        : note?.complete ? 'Close enough to curse over. These ingredients belong together.'
        : note ? 'Swill, but honest swill. Some of this belongs together.'
          : `${spilled ? 'It boiled over, and no loss. These' : 'Ditchwater. These'} ingredients have no potion in common.`;
      if (made?.kind === 'flawed') return `${what} It came out as ${made.potion.name}.`;
      if (made) return `${what} It did make ${made.new ? 'something' : 'another'}: ${made.potion.name}.`;
      if (endless) return what;
      if (!spilled) return `${what} Your timing was true, so it cost you no chance.`;
      if (lost.length) return `${what} That was your third miss, so you lose one of each: ${listNames(lost)}.`;
      return `${what} ${chances} ${chances === 1 ? 'chance' : 'chances'} left.`;
    }

    let line = `Choose a base, ingredients and a flame.${pursued ? ' Every try is judged against the open page.' : ` Your notebook sells hints for ${HINT_PRICE} gold.`}`;
    if (reaction) line = 'The cauldron considers it...';
    else if (brewing) line = 'The mixture turns over, and over...';
    else if (stir) line = lastTurn ? `${stir.turn ? 'Now pour' : 'Pour'} when the marker crosses the gold.` : `Turn ${stir.turn + 1} of ${STIRS[stir.level].turns - 1}: press when the marker crosses the gold.`;
    else if (['nothing', 'close'].includes(outcome?.kind)) line = failureLine(outcome);
    else if (outcome?.kind === 'error') line = outcome.text;
    else if (knownPotion) line = `This makes ${knownPotion.name}. It is already in your notebook.`;
    else if (triedBefore) line = `You have tried these ${mix.length === 3 ? 'three' : 'four'} before. They are not a potion${mix.length === 3 ? ' on their own' : ''}.`;
    else if (mistakes.length) line = `These belong together, but you already know this ${mistakes.join(' and ')} is wrong.`;
    else if (full && !ground) line = 'Grind one of them: press it above the cauldron.';
    else if (mix.length && !full) line = `${kinds.length === 3 || !pursued ? 3 - mix.length : kinds.length - mix.length} more to add.`;
    else if (full && !base) line = 'Choose a base.';
    else if (full && !heat) line = 'Choose a flame.';
    else if (full) line = `${belongs ? 'These belong together.' : 'Ready to stir.'} ${mix.length < kinds.length && pursued ? 'This page still has an empty slot, but you can stir as it is.' : STIRS[stirLevel].about}`;
    const cutInTitle = { discovered: 'Discovery!', oddity: 'Happy accident!', flawed: 'Flawed, but it works!' }[discovery?.kind];
    const mood = brewing || stir ? 'stirring' : outcome?.kind === 'nothing' && !outcome.made || outcome?.spilled ? 'ruined' : mix.length ? 'warm' : 'idle';

    return (
      <div className={`pw${pursued && tab === 'brew' ? ' with-page' : ''}`}>
        <div className="pw-bar">
          <div className="pw-tabs" role="group" aria-label="Potion Workshop views">
            <button type="button" aria-pressed={tab === 'brew'} disabled={busy} onClick={() => setTab('brew')}>Cauldron</button>
            <button type="button" aria-pressed={tab === 'notebook'} disabled={busy} onClick={() => { setCraftError(''); setTab('notebook'); }}>Potion-notebook</button>
          </div>
          <div className="pw-bar-end">
            <button className="pw-rules-toggle" type="button" aria-expanded={rulesOpen} aria-controls="pw-rules" onClick={toggleRules}>How to brew</button>
            <span className="pw-count"><strong>{found.length}</strong> of {book.pages.length} discovered</span>
          </div>
        </div>
        {rulesOpen ? <Rules restock={restockTime()} onClose={toggleRules} /> : null}

        {tab === 'notebook' ? (
          <Notebook book={book} page={page} onPursue={pursue} pursueError={pursueError} setPage={next => { setCraftError(''); setPursueError(''); setClueError(''); setPage(next); }} onCraft={craft} onHint={buyHint} crafting={crafting} craftError={craftError} clues={clues} onClue={buyClue} clueError={clueError} />
        ) : (
          <div className="pw-brew">
            <div className="pw-stage">
              <div className="pw-bench">
                <div className="pw-options" role="group" aria-label="Base">
                  <span aria-hidden="true">Base</span>
                  {BASES.map(option => (
                    <button type="button" key={option.id} aria-pressed={base === option.id} disabled={locked || Boolean(discovery) || ruledOut('base', option.id)}
                      onClick={() => choose(setBase, option.id)}><BaseIcon base={option.id} />{option.name}</button>
                  ))}
                </div>
                <div className="pw-middle">
                  <div className="pw-slots" role="group" aria-label="Mortar: choose one ingredient to grind" style={{ '--slots': slots.length }}>
                    {slots.map(({ kind, id, misfit }, at) => {
                      const item = byId[id];
                      const wants = pursued ? kind || 'unknown' : '';
                      if (!item) {
                        return (
                          <span className={`pw-slot-place${!pursued && at === 3 ? ' optional' : ''}`} key={at}>
                            <span className="pw-slot" />{wants ? <small className={`wants ${wants}`}>{wants}</small> : null}
                          </span>
                        );
                      }
                      return (
                        <button className={`pw-slot-place${misfit ? ' misfit' : ''}`} type="button" key={at} data-essence={item.essence} aria-pressed={ground === id}
                          aria-label={`Grind ${item.name}`} disabled={locked || Boolean(discovery) || ruledOut('ground', id)} onClick={() => choose(setGround, id)}>
                          <span className="pw-slot filled"><img src={icon(id)} alt="" /></span>
                          <small>{ground === id ? <><MortarIcon />Ground</> : ground ? 'Whole' : 'Grind'}</small>
                        </button>
                      );
                    })}
                  </div>
                  <Cauldron reaction={reaction} mood={mood} heat={heat} base={base} essences={mix.map(id => byId[id].essence)} />
                </div>
                <div className="pw-options" role="group" aria-label="Flame">
                  <span aria-hidden="true">Flame</span>
                  {FLAMES.map(option => (
                    <button type="button" key={option.id} aria-pressed={heat === option.id} disabled={locked || Boolean(discovery) || ruledOut('heat', option.id)}
                      onClick={() => choose(setHeat, option.id)}><FlameIcon heat={option.id} />{option.name}</button>
                  ))}
                </div>
              </div>
              <div className="pw-dialogue">
                <div>
                  <p role="status">{line}</p>
                  <p className="pw-chances">{bench.endless ? 'Endless ingredients and chances for the DM' : <>
                    {[1, 2, 3].map(chance => <i className={chance <= bench.chances ? 'left' : ''} key={chance} />)}
                    {bench.chances} of 3 chances left
                  </>}</p>
                </div>
                {stir ? <StirGauge stir={stir} flame={flame} /> : null}
                <button className="pw-button" type="button" disabled={!stir && (!ready || locked)} onClick={mainAction}
                  onKeyDown={event => { if (event.repeat) event.preventDefault(); /* a held key is one press */ }}>
                  {stir ? (lastTurn ? 'Pour' : 'Turn') : brewing ? 'Brewing...' : outcome?.spilled && ready ? 'Stir again' : 'Stir'}
                </button>
              </div>
              {outcome?.note && outcome.note.page !== pursued?.page ? (
                <div className="pw-report">
                  <Findings facts={factsFrom([outcome.note])} spilled={outcome.spilled} />
                  <button className="pw-button quiet" type="button" disabled={locked || pursueBusy} onClick={() => pursue(outcome.note.page)}>Work on this potion</button>
                </div>
              ) : null}
              {pursued && outcome?.choices?.length ? (
                <div className="pw-also">
                  <p>{outcome.other ? 'This mixture came closer to a different potion, and that page has notes now.'
                    : `This mixture also fits ${outcome.choices.length === 1 ? 'another unknown potion' : `${outcome.choices.length} other unknown potions`}.`}</p>
                  <button className="pw-button quiet" type="button" disabled={locked || pursueBusy} onClick={() => { setPursueError(''); if (outcome.other) pursue(outcome.other.page); else setSwitching(true); }}>
                    {outcome.other ? 'Turn to that page' : 'See the choices'}</button>
                </div>
              ) : null}
              {choosing.length && !discovery && !reaction ? (
                <Choice pages={choosing} owed={Boolean(book.pending?.length)} noted={number => book.notes.some(note => note.page === number)} busy={pursueBusy} error={pursueError}
                  onPick={pursue} onSkip={() => (book.pending?.length ? pursue(null) : setSwitching(false))} />
              ) : null}
              {discovery ? (
                <div className={`pw-cutin ${discovery.kind}`} role="dialog" aria-modal="true" aria-label={`${cutInTitle}: ${discovery.potion.name}`}
                  onKeyDown={event => { if (event.key === 'Escape') closeCutIn(false); }}>
                  <div className="pw-cutin-band">
                    <img src={discovery.potion.image_url} alt="" />
                    <div><span>{cutInTitle}</span><strong>{discovery.potion.name}</strong></div>
                  </div>
                  {discovery.kind === 'discovered' ? null : (
                    <div className="pw-cutin-text">
                      <p>{discovery.potion.effect}</p>
                      {discovery.potion.caveats?.map(text => <p key={text}><strong>But:</strong> {text}</p>)}
                    </div>
                  )}
                  <div className="pw-cutin-actions">
                    <button className="pw-button" type="button" ref={cutInButton} onClick={() => closeCutIn(false)}>Keep brewing</button>
                    {choosing.length ? null : <button className="pw-button quiet" type="button" onClick={() => closeCutIn(true)}>Open its page</button>}
                  </div>
                </div>
              ) : null}
            </div>
            {pursued ? (
              <aside className={`pw-page pw-side${notesOpen ? ' open' : ''}`} aria-label="The potion you are working on" key={pursued.page}>
                <div className="pw-side-top">
                  <span className={`pw-rarity ${pursued.rarity}`}>{pursued.rarity}, page {pursued.page}</span>
                  <button type="button" disabled={locked || pursueBusy} onClick={() => pursue(null)}>Set aside</button>
                </div>
                <div className="pw-page-title"><h4>{pursuedFlawed ? pursuedFlawed.name : 'Unknown potion'}</h4></div>
                <button className="pw-side-toggle" type="button" aria-expanded={notesOpen} onClick={() => setNotesOpen(!notesOpen)}>{notesOpen ? 'Hide notes' : 'Show notes'}</button>
                {pursueError && !choosing.length ? <p className="pw-error" role="alert">{pursueError}</p> : null}
                <UnknownPage brief flawed={pursuedFlawed} page={pursued} notes={pursuedNotes} leads={(book.leads || []).filter(lead => lead.page === pursued.page)} clues={clues}
                  spilled={outcome?.note?.page === pursued.page && outcome.spilled} />
                <PageSecrets page={pursued} clues={clues} onHint={buyHint} onClue={buyClue} error={clueError} />
              </aside>
            ) : null}
            <div className="pw-shelf">
              {['common', 'uncommon', 'rare'].map(rarity => (
                <div className="pw-shelf-row" role="group" aria-label={`${rarity} ingredients`} key={rarity}>
                  <span className={`pw-shelf-label ${rarity}`} aria-hidden="true">{rarity}</span>
                  {INGREDIENTS.filter(item => item.rarity === rarity).map(item => {
                    const inMix = mix.includes(item.id);
                    const left = stockOf(item.id);
                    const fits = proven.includes(item.id) || pursuedFacts.ingredients[item.id];
                    const unfit = pursued && !inMix && !proven.includes(item.id) && (fits === false || (wanted.every(Boolean) && !wanted.includes(rarity)));
                    return (
                      <button className={`pw-ingredient${unfit ? ' unfit' : ''}`} type="button" key={item.id} data-essence={item.essence} aria-pressed={inMix}
                        disabled={locked || Boolean(discovery) || (!inMix && (mix.length === 4 || left <= 0))} onClick={() => toggleIngredient(item.id)}>
                        {fits === undefined ? null : <i className={`pw-mark ${fits ? 'right' : 'wrong'}`} role="img" aria-label={fits ? 'Belongs on this page.' : 'Crossed off this page.'}>{fits ? '\u2713' : '\u2717'}</i>}
                        <img src={icon(item.id)} alt="" />
                        <span><strong>{item.name}</strong><small>{ESSENCES[item.essence]}</small></span>
                        <em>{bench.endless ? 'Endless' : left > 0 ? `${left} left` : 'None left'}</em>
                      </button>
                    );
                  })}
                </div>
              ))}
              {bench.endless ? null : <p className="pw-restock">Ingredients restock at {restockTime()}.</p>}
            </div>
          </div>
        )}
      </div>
    );
  };
})();

// How people look in Session Chat: portrait, frame, name colour and glow, title and dice.
// Shared by the chat itself and by the Chat Boutique, so a preview always matches the real thing.
// Colours, glows and dice are drawn in pages/gold-shop.css, frames in assets/chat-frames/; entrances
// are in pages/ChatFlourish.js. To add an item, name it here and give it a price in shop_items.
(function () {
  const items = {
    color: {
      ember: 'Ember', rose: 'Rose', moss: 'Moss', lagoon: 'Lagoon', sky: 'Sky', violet: 'Violet',
      'phoenix-fire': 'Phoenix Fire', foxglove: 'Foxglove', 'selkie-tide': 'Selkie Tide', aurora: 'Aurora', troubadour: 'Troubadour'
    },
    glow: {
      candlelight: 'Candlelight', moonlight: 'Moonlight', emberheart: 'Emberheart', feywild: 'Feywild', heartbeat: 'Heartbeat', limelight: 'Limelight'
    },
    frame: {
      'silver-band': 'Silver Band', 'gilded-laurel': 'Gilded Laurel', thornwood: 'Thornwood',
      'moon-and-stars': 'Moon and Stars', 'rune-circle': 'Rune Circle', 'dragon-crown': 'Dragon Crown',
      'dungeon-master': 'Dungeon Master', 'minstrels-ring': 'Minstrel’s Ring'
    },
    title: {
      'slayer-of-doors': 'Slayer of Doors', 'professional-bystander': 'Professional Bystander',
      'not-a-mimic': 'Definitely Not a Mimic', 'snack-quartermaster': 'Snack Quartermaster',
      'roller-of-ones': 'Roller of Ones', 'midnight-librarian': 'Midnight Librarian',
      'romancer-of-random-objects': 'Romancer of Random Objects', 'friend-to-owlbears': 'Friend to All Owlbears',
      'twice-cursed': 'Twice-Cursed', 'last-one-standing': 'Last One Standing',
      'one-hit-wonder': 'One-Hit Wonder'
    },
    dice: {
      'verdant-dice': 'Verdant Dice', 'frostglass-dice': 'Frostglass Dice', 'deepwater-dice': 'Deepwater Dice',
      'dragonfire-dice': 'Dragonfire Dice', 'starfall-dice': 'Starfall Dice', 'solid-gold-dice': 'Solid Gold Dice',
      'virtuoso-dice': 'Virtuoso Dice'
    },
    entrance: {
      'drifting-petals': 'Drifting Petals', 'smoke-and-mirrors': 'Smoke and Mirrors', thunderclap: 'Thunderclap',
      'raven-flock': 'Raven Flock', 'arcane-portal': 'Arcane Portal', 'opening-number': 'Opening Number'
    },
    // Pictures in assets/profile-backgrounds/, shown across the top of a profile.
    background: {
      'emerald-scales': 'Emerald Scales', wyrmfire: 'Wyrmfire', 'dragons-hoard': 'Dragon’s Hoard',
      'wizards-library': 'Wizard’s Library', 'summoning-circle': 'Summoning Circle', 'astral-observatory': 'Astral Observatory',
      'center-stage': 'Center Stage', 'moonlit-serenade': 'Moonlit Serenade', 'song-of-valor': 'Song of Valor',
      'dungeon-gate': 'Dungeon Gate'
    }
  };
  const known = (kind, id) => (id && Object.hasOwn(items[kind], id) ? id : '');

  function avatar({ name, image, frame, isDM }) {
    const root = document.createElement('span');
    root.className = `chat-avatar${isDM ? ' dm' : ''}`;
    root.setAttribute('aria-hidden', 'true');
    const face = document.createElement('span');
    face.className = 'chat-avatar-face';
    face.textContent = isDM ? 'DM' : (String(name || '?').trim().charAt(0).toUpperCase() || '?');
    if (image) {
      const portrait = document.createElement('img');
      portrait.alt = '';
      // A portrait that fails to load leaves the initial showing.
      portrait.addEventListener('error', () => portrait.remove());
      portrait.src = image;
      face.append(portrait);
    }
    root.append(face);
    if (known('frame', frame)) {
      root.classList.add(`framed-${frame}`);
      const ring = document.createElement('img');
      ring.className = `chat-avatar-frame frame-${frame}`;
      ring.alt = '';
      ring.src = `assets/chat-frames/${frame}.svg?v=2`;
      root.append(ring);
    }
    return root;
  }

  function nameClass(style) {
    const color = known('color', style?.color);
    const glow = known('glow', style?.glow);
    return `chat-name${color ? ` name-color-${color}` : ''}${glow ? ` name-glow-${glow}` : ''}`;
  }

  const titleText = style => (known('title', style?.title) ? items.title[style.title] : '');
  const backgroundUrl = style => (known('background', style?.background) ? `assets/profile-backgrounds/${style.background}.svg` : '');
  const diceClass = style => (known('dice', style?.dice) ? `die-skin-${style.dice}` : '');

  // A d20 showing one number. Its colours come from CSS variables, which a dice skin overrides.
  function dieSvg(number, points = '30,2 55,16 55,44 30,58 5,44 5,16') {
    return `<svg viewBox="0 0 60 60" aria-hidden="true"><polygon points="${points}" fill="var(--die-face, var(--surface-2))" stroke="var(--die-edge, var(--gold))" stroke-width="2.500" stroke-linejoin="round"/><path d="M30 2V15M5 16 30 15 55 16M5 44 12 43 30 15 48 43 55 44M12 43H48M12 43 30 58 48 43" fill="none" stroke="var(--die-line, var(--purple))" stroke-width="1.300" stroke-linejoin="round"/><text x="30" y="39" text-anchor="middle" fill="var(--die-ink, var(--text))" font-family="var(--font-mono)" font-size="${String(number).length > 2 ? 12 : 16}" font-weight="700">${Number(number)}</text></svg>`;
  }

  window.ChatIdentity = { items, avatar, nameClass, titleText, backgroundUrl, diceClass, dieSvg };
})();

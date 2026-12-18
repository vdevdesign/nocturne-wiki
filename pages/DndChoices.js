// Menus of D&D options with a "Custom" choice that opens a text box.
//   dndChoice(kind, id, value, options) returns HTML for a form. The text box keeps the id and always
//   holds the value, so saving reads it like any other field. <DndChoice kind value onChange /> is for React.
// Anything already saved that is not on a list shows up as Custom, unchanged.
(() => {
  const list = text => text.split(', ');
  const CLASSES = list('Artificer, Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard');
  const CREATURES = list('Aberration, Beast, Celestial, Construct, Dragon, Elemental, Fey, Fiend, Giant, Humanoid, Monstrosity, Ooze, Plant, Undead');
  const RACES = [
    ['Player\'s Handbook', list('Aasimar, Dragonborn, Dwarf, Elf, Gnome, Goliath, Half-Elf, Half-Orc, Halfling, Human, Orc, Tiefling')],
    ['More of the multiverse', list('Aarakocra, Air Genasi, Astral Elf, Autognome, Bugbear, Centaur, Changeling, Deep Gnome, Dhampir, Drow, Duergar, Earth Genasi, Eladrin, Fairy, Fire Genasi, Firbolg, Giff, Githyanki, Githzerai, Goblin, Grung, Hadozee, Harengon, Hexblood, Hobgoblin, Kalashtar, Kenku, Kobold, Leonin, Lizardfolk, Locathah, Loxodon, Minotaur, Owlin, Plasmoid, Reborn, Satyr, Sea Elf, Shadar-kai, Shifter, Simic Hybrid, Tabaxi, Thri-kreen, Tortle, Triton, Vedalken, Verdan, Warforged, Water Genasi, Yuan-ti')]
  ];
  const LISTS = {
    race: { name: 'Race', groups: RACES },
    class: { name: 'Class', groups: [['', CLASSES]] },
    npcRace: { name: 'Race', groups: [...RACES, ['Creatures', CREATURES]] },
    npcClass: {
      name: 'Class or role',
      groups: [['Classes', CLASSES], ['People', list('Acolyte, Archmage, Assassin, Bandit, Commoner, Cultist, Guard, Knight, Mage, Merchant, Noble, Priest, Professor, Royalty, Scout, Spy, Student, Veteran')], ['Creatures', CREATURES]]
    },
    background: {
      name: 'Background', multiline: true,
      groups: [
        ['Player\'s Handbook', list('Acolyte, Artisan, Charlatan, Criminal, Entertainer, Farmer, Guard, Guide, Hermit, Merchant, Noble, Sage, Sailor, Scribe, Soldier, Wayfarer')],
        ['More backgrounds', list('Anthropologist, Archaeologist, City Watch, Courtier, Far Traveler, Folk Hero, Gladiator, Guild Artisan, Haunted One, Investigator, Knight, Mercenary Veteran, Outlander, Pirate, Spy, Urchin')]
      ]
    },
    hometown: {
      name: 'Home',
      groups: [['Regions', list('Elthizar, Ember Isles, Evron, Kirael, Vardok')], ['Capitals', list('Golvane, Kore, Umbra, Zenith')]],
      // shown beside the name in the menu; only the name is saved
      notes: { Golvane: 'Vardok, Capital', Kore: 'Evron, Capital', Umbra: 'Ember Isles, Capital', Zenith: 'Kirael, Capital' }
    },
    value: { name: 'Value or rarity', custom: 'Custom price or value', placeholder: 'Such as 50 gp', groups: [['Rarity', list('Common, Uncommon, Rare, Very Rare, Legendary, Artifact')]] },
    item: {
      name: 'Item', empty: 'Choose an item', custom: 'Custom item', placeholder: 'Item name',
      groups: [
        ['Adventuring gear', list('Backpack, Bedroll, Caltrops, Candle, Component Pouch, Crowbar, Grappling Hook, Healer\'s Kit, Holy Symbol, Hooded Lantern, Hunting Trap, Ink and Quill, Manacles, Mirror, Oil Flask, Quiver, Rations, Rope, Spellbook, Tent, Thieves\' Tools, Tinderbox, Torch, Waterskin')],
        ['Potions and magic', list('Potion of Healing, Potion of Greater Healing, Potion of Superior Healing, Potion of Supreme Healing, Potion of Invisibility, Potion of Climbing, Potion of Water Breathing, Antitoxin, Alchemist\'s Fire, Holy Water, Spell Scroll, Bag of Holding, Cloak of Protection, Ring of Protection, Boots of Elvenkind, Cloak of Elvenkind, Wand of Magic Missiles')],
        ['Simple weapons', list('Club, Dagger, Dart, Greatclub, Handaxe, Javelin, Light Crossbow, Light Hammer, Mace, Quarterstaff, Shortbow, Sickle, Sling, Spear')],
        ['Martial weapons', list('Battleaxe, Blowgun, Flail, Glaive, Greataxe, Greatsword, Halberd, Hand Crossbow, Heavy Crossbow, Lance, Longbow, Longsword, Maul, Morningstar, Pike, Rapier, Scimitar, Shortsword, Trident, War Pick, Warhammer, Whip')],
        ['Ammunition', list('Arrows, Bolts, Sling Bullets, Blowgun Needles')],
        ['Armour', list('Padded Armour, Leather Armour, Studded Leather, Hide Armour, Chain Shirt, Scale Mail, Breastplate, Half Plate, Ring Mail, Chain Mail, Splint, Plate, Shield')],
        ['Instruments', list('Bagpipes, Drum, Dulcimer, Flute, Horn, Lute, Lyre, Pan Flute, Shawm, Viol')]
      ]
    }
  };
  const CUSTOM = '__custom__';
  const optionLabel = (info, name) => (info.notes && info.notes[name] ? `${name} (${info.notes[name]})` : name);

  // `used` adds choices already in the campaign, such as factions or an NPC's own race.
  function menu(kind, value, { groups, used = [] } = {}) {
    const source = groups || LISTS[kind].groups;
    const known = new Set(source.flatMap(([, names]) => names.map(name => name.toLowerCase())));
    const extra = [...new Set(used.map(name => String(name || '').trim()).filter(name => name && name.length <= 60 && !known.has(name.toLowerCase())))].sort((a, b) => a.localeCompare(b));
    const all = extra.length ? [['Already in the campaign', extra], ...source] : source;
    const text = String(value ?? '').trim();
    const match = all.flatMap(([, names]) => names).find(name => name.toLowerCase() === text.toLowerCase());
    return { all, picked: !text ? '' : match ?? CUSTOM };
  }

  function dndChoice(kind, id, value, options = {}) {
    const info = LISTS[kind] || {};
    const name = options.name || info.name || 'Choice';
    const { all, picked } = menu(kind, value, options);
    const safeId = escapeHtml(String(id));
    const option = text => `<option value="${escapeHtml(text)}"${picked === text ? ' selected' : ''}>${escapeHtml(optionLabel(info, text))}</option>`;
    const attributes = `id="${safeId}" class="input-field" aria-label="Custom ${escapeHtml(name.toLowerCase())}" placeholder="${escapeHtml(options.placeholder || info.placeholder || 'Type your own')}"${options.maxLength ? ` maxlength="${options.maxLength}"` : ''}${picked === CUSTOM ? '' : ' hidden'}`;
    return `<span class="dnd-choice">
      <select id="${safeId}-choice" class="input-field" data-dnd-choice aria-label="${escapeHtml(name)}">
        <option value="">${escapeHtml(options.empty || info.empty || 'Not set')}</option>
        <option value="${CUSTOM}"${picked === CUSTOM ? ' selected' : ''}>${escapeHtml(options.custom || info.custom || 'Custom')}…</option>
        ${all.map(([label, names]) => (label ? `<optgroup label="${escapeHtml(label)}">${names.map(option).join('')}</optgroup>` : names.map(option).join(''))).join('')}
      </select>
      ${info.multiline ? `<textarea ${attributes} rows="2">${escapeHtml(value ?? '')}</textarea>` : `<input type="text" ${attributes} value="${escapeHtml(value ?? '')}">`}
    </span>`;
  }
  document.addEventListener('change', event => {
    if (!event.target.matches?.('[data-dnd-choice]')) return;
    const field = event.target.nextElementSibling;
    const custom = event.target.value === CUSTOM;
    field.hidden = !custom;
    if (custom) { field.focus(); field.select(); } else field.value = event.target.value;
  });

  window.DndChoice = function DndChoice({ kind, value, onChange, label, className = 'input-control', ...options }) {
    const info = LISTS[kind] || {};
    const { all, picked } = menu(kind, value, options);
    const [custom, setCustom] = React.useState(picked === CUSTOM);
    const create = React.createElement;
    const option = name => create('option', { key: name, value: name }, optionLabel(info, name));
    const name = label || info.name || 'Choice';
    return create('span', { className: 'dnd-choice' },
      create('select', {
        className, 'aria-label': name, required: options.required, value: custom ? CUSTOM : picked,
        onChange: event => {
          const next = event.target.value;
          setCustom(next === CUSTOM);
          if (next !== CUSTOM) onChange(next);
        }
      },
        create('option', { value: '' }, options.empty || info.empty || 'Not set'),
        create('option', { value: CUSTOM }, `${options.custom || info.custom || 'Custom'}…`),
        all.map(([group, names]) => (group ? create('optgroup', { key: group, label: group }, names.map(option)) : names.map(option)))),
      custom ? create('input', {
        className, 'aria-label': `Custom ${name.toLowerCase()}`, value, maxLength: options.maxLength, required: options.required,
        placeholder: options.placeholder || info.placeholder || 'Type your own', onChange: event => onChange(event.target.value)
      }) : null);
  };
  window.dndChoice = dndChoice;
})();

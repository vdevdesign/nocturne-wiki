// The Elthizar course catalogue, shared by the Classes page, player profiles and character cards.
// Course ids and the required pair must match supabase-character-courses.sql.
(function () {
  const catalog = {
    core: [
      { id: 'flight', name: 'Flight', teacher: 'Professor Reza', description: 'Riding pegasi, formation flight, dragon-back travel, emergency dismounts.', perk: 'Sure Seat: advantage on checks to stay mounted or control a flying mount.', required: true },
      { id: 'potions', name: 'Potions', teacher: 'TBA', description: 'Brewing, healing draughts, poisons and antidotes.', perk: 'Steady Hands: once per long rest, when you drink or give a Potion of Healing, roll its dice twice and take the higher total.', required: true },
      { id: 'arcane', name: 'Arcane Foundations', teacher: 'TBA', description: 'The schools of magic, wards, sensing magic.', perk: 'Arcane Eye: once per long rest, sense whether magic is active within 30 feet (no school or details).' },
      { id: 'herb', name: 'Herbology', teacher: 'Professor Flynn Thistlebloom', description: 'Healing and poisonous plants, magical flora, remedies.', perk: 'Green Thumb: advantage on checks to identify plants and fungi, and on foraging for herbs.' },
      { id: 'monster', name: 'Monster Studies and Combat', teacher: 'TBA', description: 'Creature identification, tracking, group tactics.', perk: 'Know Thy Foe: once per long rest, after seeing a creature, ask the DM its vulnerability, resistance, or weakest save.' },
      { id: 'history', name: 'History of Nocturne', teacher: 'TBA', description: 'The kingdoms, the Zenith Civil War, the Vardok and Evron conflict.', perk: 'Well Read: advantage on History checks about Kirael, Vardok, Evron or the Ember Isles.' }
    ],
    elective: [
      { id: 'fae', name: 'Fae Etiquette and Kirael Court Studies', teacher: 'A visiting Kirael noble', description: 'Fae customs, titles, bargains and courtly manners.', perk: 'Courtly Grace: advantage on Persuasion with fae and Kirael nobility.' },
      { id: 'draconic', name: 'Draconic Languages and Culture', teacher: 'A Vardok scholar', description: 'Draconic, dragonkin customs and honor.', perk: 'Dragon Tongue: learn Draconic (or another language if you know it), and advantage on Insight with dragonkin.' },
      { id: 'heal', name: 'Healing and Restoration', teacher: 'A temple cleric', description: 'First aid, stabilizing the wounded, gentle magic.', perk: 'Field Medic: stabilize a creature as a bonus action; once per long rest, a creature you stabilize regains 1d4 hit points.' },
      { id: 'alchemy', name: 'Alchemy and Crafting', teacher: 'The potions professor', description: 'Turning loot and ingredients into useful items.', perk: 'Tinker: halve the time and cost of crafting common items and potions during downtime.' },
      { id: 'nav', name: 'Navigation and Cartography', teacher: 'A guest lecturer', description: 'Maps, stars, weather and finding your way.', perk: "True North: you can't become lost by nonmagical means, and you have advantage on checks to read maps and stars." },
      { id: 'duel', name: 'House Games and Dueling', teacher: 'House prefects', description: 'Rune Duels, tournament rules, friendly sparring.', perk: "Duelist's Nerve: once per long rest, add 1d4 to an initiative roll or a contested check." }
    ]
  }
  const required = catalog.core.filter(course => course.required).map(course => course.id);
  const all = [...catalog.core, ...catalog.elective];
  const byId = id => all.find(course => course.id === id);

  // Arcane Foundations used to be required and Potions optional. Schedules saved back then are read
  // as if Potions had always been required, the same way the SQL migration rewrites them.
  function normalize(schedule) {
    if (!schedule || !Array.isArray(schedule.core)) return schedule || null;
    const core = schedule.core.map(id => (id === 'potions' ? 'arcane' : id));
    const major = schedule.major === 'arcane' && !core.includes('arcane') ? 'potions' : schedule.major;
    return { ...schedule, core, major };
  }

  function isComplete(schedule) {
    const isPair = (ids, courses) => Array.isArray(ids) && ids.length === 2 && ids[0] !== ids[1] &&
      ids.every(id => courses.some(course => course.id === id && !course.required));
    return isPair(schedule?.core, catalog.core) && isPair(schedule?.elective, catalog.elective) &&
      [...required, ...schedule.core, ...schedule.elective].includes(schedule.major);
  }

  // Every course in a saved schedule, required ones first. Empty when there is no valid schedule.
  function coursesOf(saved) {
    const schedule = normalize(saved);
    if (!isComplete(schedule)) return [];
    return [...required, ...schedule.core, ...schedule.elective]
      .map(id => ({ ...byId(id), major: id === schedule.major }));
  }

  window.AcademyCourses = { catalog, required, byId, normalize, isComplete, coursesOf };
})();

window.ClassesPage = function ClassesPage() {
  const { useEffect, useState } = React;

  const CATALOG = {
    core: [
      { id: 'flight', name: 'Flight', teacher: 'Professor Reza', description: 'Riding pegasi, formation flight, dragon-back travel, emergency dismounts.', perk: 'Sure Seat: advantage on checks to stay mounted or control a flying mount.', required: true },
      { id: 'arcane', name: 'Arcane Foundations', teacher: 'TBA', description: 'The schools of magic, wards, sensing magic.', perk: 'Arcane Eye: once per long rest, sense whether magic is active within 30 feet (no school or details).', required: true },
      { id: 'herb', name: 'Herbology', teacher: 'Professor Flynn Thistlebloom', description: 'Healing and poisonous plants, magical flora, remedies.', perk: 'Green Thumb: advantage on checks to identify plants and fungi, and on foraging for herbs.' },
      { id: 'potions', name: 'Potions', teacher: 'TBA', description: 'Brewing, healing draughts, poisons and antidotes.', perk: 'Steady Hands: once per long rest, when you drink or give a Potion of Healing, roll its dice twice and take the higher total.' },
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
  };

  const ALL = [...CATALOG.core, ...CATALOG.elective];
  const byId = id => ALL.find(course => course.id === id);
  const storageKey = 'elthizar-catalog-v1-' + (window.currentUserId || 'guest');

  const [character, setCharacter] = useState(null);
  const [characterName, setCharacterName] = useState('');
  const [house, setHouse] = useState('');
  const [core, setCore] = useState([]);
  const [elective, setElective] = useState([]);
  const [major, setMajor] = useState('');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadSchedule() {
      let initial = null;
      try {
        initial = JSON.parse(localStorage.getItem(storageKey) || 'null');
      } catch (_) {}

      if (!initial) {
        try { initial = JSON.parse(localStorage.getItem('elthizar-catalog-v1') || 'null'); } catch (_) {}
      }

      const playerId = (window.currentUserId === 'dev-user')
        ? ''
        : (typeof getCurrentPlayerId === 'function' ? getCurrentPlayerId() : (window.currentUserId || ''));
      const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);

      let remote = null;
      if (sbApi && playerId) {
        const result = await sbApi.from('characters').select('*').eq('id', playerId).maybeSingle();
        if (!cancelled && result.data) {
          remote = result.data;
          setCharacter(result.data);
        }
      }

      if (cancelled) return;
      const saved = remote?.course_schedule || initial;
      const nextName = remote?.name || saved?.name || '';
      const rawHouse = remote?.house || saved?.house || '';
      const nextHouse = ['fox', 'phoenix', 'selkie'].includes(String(rawHouse).toLowerCase())
        ? String(rawHouse)[0].toUpperCase() + String(rawHouse).slice(1).toLowerCase()
        : '';
      setCharacterName(nextName);
      setHouse(nextHouse);
      setCore(Array.isArray(saved?.core) ? saved.core.filter(id => byId(id)) : []);
      setElective(Array.isArray(saved?.elective) ? saved.elective.filter(id => byId(id)) : []);
      setMajor(saved?.major || '');
      setLoaded(true);
    }
    loadSchedule();
    return () => { cancelled = true; };
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ name: characterName, house, core, elective, major }));
    } catch (_) {}
  }, [loaded, characterName, house, core, elective, major, storageKey]);

  const chosenCore = core.slice(0, 2);
  const chosenElective = elective.slice(0, 2);
  const picked = ['flight', 'arcane', ...chosenCore, ...chosenElective];
  const validMajor = picked.includes(major) ? major : '';

  useEffect(() => {
    if (major && !picked.includes(major)) setMajor('');
  }, [core, elective, major]);

  function toggleCore(id) {
    setCore(previous => previous.includes(id)
      ? previous.filter(value => value !== id)
      : previous.length < 2 ? [...previous, id] : previous
    );
  }

  function toggleElective(id) {
    setElective(previous => previous.includes(id)
      ? previous.filter(value => value !== id)
      : previous.length < 2 ? [...previous, id] : previous
    );
  }

  async function saveToCharacter() {
    setStatus('');
    if (!characterName.trim()) return setStatus('Add a character name before saving.');
    if (!house) return setStatus('Choose a house before saving.');
    if (chosenCore.length !== 2) return setStatus('Choose two core courses.');
    if (chosenElective.length !== 2) return setStatus('Choose two electives.');
    if (!validMajor) return setStatus('Choose a Major Focus.');

    const schedule = {
      name: characterName.trim(),
      house,
      core: chosenCore,
      elective: chosenElective,
      major: validMajor,
      saved_at: new Date().toISOString()
    };

    setSaving(true);
    const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);
    if (!sbApi || !character) {
      setStatus(window.currentUserId === 'dev-user'
        ? 'Saved in this browser for offline preview.'
        : 'Schedule saved in this browser. Supabase character record was not available.');
      setSaving(false);
      return;
    }

    const update = {
      course_schedule: schedule,
      house,
      name: characterName.trim()
    };
    const result = await sbApi.from('characters').update(update).eq('id', character.id).select().maybeSingle();
    setSaving(false);
    if (result.error) {
      setStatus('Could not save to the character: ' + result.error.message);
      return;
    }
    setCharacter(result.data || { ...character, ...update });
    setStatus('Schedule saved to ' + characterName.trim() + '.');
  }

  async function copySchedule() {
    const slots = [
      ['Core 1', 'flight'],
      ['Core 2', 'arcane'],
      ['Core 3', chosenCore[0]],
      ['Core 4', chosenCore[1]],
      ['Elective 1', chosenElective[0]],
      ['Elective 2', chosenElective[1]]
    ];
    const majorCourse = validMajor ? byId(validMajor) : null;
    const text = ['Elthizar Schedule', `${characterName.trim() || '(no name)'}, House ${house || '(none)'}`]
      .concat(slots.map(([slot, id]) => {
        const course = id ? byId(id) : null;
        return `${slot}: ${course ? course.name : 'not chosen'}`;
      }))
      .concat(majorCourse ? [`Major Focus perk: ${majorCourse.perk}`] : [])
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setStatus('Schedule copied.');
    } catch (_) {
      setStatus('Copy was blocked. Use the schedule table and copy it manually.');
    }
  }

  function resetSchedule() {
    setCharacterName(character?.name || '');
    const existingHouse = String(character?.house || '');
    setHouse(['fox', 'phoenix', 'selkie'].includes(existingHouse.toLowerCase())
      ? existingHouse[0].toUpperCase() + existingHouse.slice(1).toLowerCase()
      : '');
    setCore([]);
    setElective([]);
    setMajor('');
    setStatus('');
  }

  function CourseList({ kind, courses }) {
    const selected = kind === 'core' ? chosenCore : chosenElective;
    const limit = 2;
    return h('div', { className: 'catalog-course-list' }, courses.map(course => {
      const required = kind === 'core' && course.required;
      const checked = required || selected.includes(course.id);
      const disabled = required || (selected.length >= limit && !selected.includes(course.id));
      return h('label', { key: course.id, className: 'catalog-course' + (disabled && !required ? ' unavailable' : '') },
        h('input', { type: 'checkbox', checked, disabled, onChange: () => kind === 'core' ? toggleCore(course.id) : toggleElective(course.id) }),
        h('div', { className: 'catalog-course-copy' },
          h('div', { className: 'catalog-course-title' }, course.name, required && h('span', { className: 'catalog-tag' }, 'required')),
          h('div', { className: 'catalog-course-meta' }, course.teacher + ' · ' + course.description),
          h('div', { className: 'catalog-course-perk' }, h('strong', null, 'Perk: '), course.perk)
        )
      );
    }));
  }

  const missing = [];
  if (chosenCore.length < 2) missing.push(`${2 - chosenCore.length} core`);
  if (chosenElective.length < 2) missing.push(`${2 - chosenElective.length} elective`);
  if (!validMajor) missing.push('major focus');

  return h(PageSection, { id: 'classes', eyebrow: 'Elthizar Academy', title: 'Course Catalog', subtitle: 'Build a first-year schedule and save it to your character.' },
    h('style', null, `
      #classes .catalog-intro { margin-bottom: 20px; }
      #classes .catalog-layout { display:grid; grid-template-columns:minmax(0,1fr) minmax(280px,.75fr); gap:16px; align-items:start; }
      #classes .catalog-form-card { background:var(--surface); border:1px solid var(--line); border-radius:8px; padding:18px; }
      #classes .catalog-fields { display:grid; grid-template-columns:minmax(180px,1fr) minmax(180px,.7fr); gap:12px; }
      #classes .catalog-field { display:flex; flex-direction:column; gap:6px; color:var(--text-dim); font-size:13px; }
      #classes .catalog-field input, #classes .catalog-field select { width:100%; min-height:44px; padding:10px 12px; border:1px solid var(--line); border-radius:6px; background:var(--bg-alt); color:var(--text); font:15px var(--font-body); }
      #classes .catalog-section-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:24px 0 8px; }
      #classes .catalog-section-heading h3 { margin:0; border:0; padding:0; }
      #classes .catalog-count { color:var(--gold); font-size:13px; }
      #classes .catalog-course-list { border:1px solid var(--line); border-radius:8px; background:var(--surface); overflow:hidden; }
      #classes .catalog-course { display:grid; grid-template-columns:22px minmax(0,1fr); gap:10px; padding:14px 16px; border-top:1px solid var(--line); cursor:pointer; }
      #classes .catalog-course:first-child { border-top:0; }
      #classes .catalog-course:hover { background:var(--surface-2); }
      #classes .catalog-course input { width:18px; height:18px; margin:3px 0 0; accent-color:var(--purple); }
      #classes .catalog-course.unavailable { opacity:.48; }
      #classes .catalog-course-title { color:var(--text); font-family:var(--font-title); font-size:18px; font-weight:600; }
      #classes .catalog-tag { display:inline-block; margin-left:8px; padding:1px 7px; border:1px solid var(--gold-dim); border-radius:999px; color:var(--gold); font:11px var(--font-body); vertical-align:3px; }
      #classes .catalog-course-meta { color:var(--text-dim); font-size:13px; line-height:1.45; margin-top:2px; }
      #classes .catalog-course-perk { color:var(--text-dim); font-size:13px; margin-top:5px; }
      #classes .catalog-course-perk strong { color:var(--gold); }
      #classes .catalog-summary { position:sticky; top:16px; }
      #classes .catalog-summary table { width:100%; border-collapse:collapse; font-size:13px; }
      #classes .catalog-summary th { text-align:left; color:var(--text-dim); font-weight:600; background:var(--surface-2); }
      #classes .catalog-summary th, #classes .catalog-summary td { padding:9px 10px; border:1px solid var(--line); vertical-align:top; }
      #classes .catalog-summary td:first-child { width:82px; color:var(--text-dim); }
      #classes .catalog-actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:14px; }
      #classes .catalog-status { min-height:22px; color:var(--gold); font-size:13px; margin:10px 0 0; }
      #classes .catalog-grades { margin-top:24px; }
      @media(max-width:980px){ #classes .catalog-layout{grid-template-columns:1fr;} #classes .catalog-summary{position:static;} }
      @media(max-width:600px){ #classes .catalog-fields{grid-template-columns:1fr;} }
    `),
    h('p', { className: 'catalog-intro' }, 'Every first year takes Flight and Arcane Foundations, chooses two additional core courses and two electives, then chooses one class as a Major Focus. The Major Focus perk begins immediately; other perks are earned by passing midterms.'),
    h('div', { className: 'catalog-layout' },
      h('div', null,
        h('div', { className: 'catalog-form-card' },
          h('div', { className: 'catalog-fields' },
            h('label', { className: 'catalog-field' }, 'Character name', h('input', { type: 'text', value: characterName, onChange: event => setCharacterName(event.target.value), placeholder: 'Character name' })),
            h('label', { className: 'catalog-field' }, 'House', h('select', { value: house, onChange: event => setHouse(event.target.value) },
              h('option', { value: '' }, 'Choose a house'), h('option', { value: 'Fox' }, 'Fox'), h('option', { value: 'Phoenix' }, 'Phoenix'), h('option', { value: 'Selkie' }, 'Selkie')
            ))
          ),
          h('p', { style: { margin: '10px 0 0', fontSize: 13 } }, 'Fox: cunning and quick thinking. Phoenix: courage and resilience. Selkie: loyalty and healing or weather magic.')
        ),
        h('div', { className: 'catalog-section-heading' }, h('h3', null, 'Core Courses'), h('span', { className: 'catalog-count' }, `${chosenCore.length} of 2 chosen`)),
        h(CourseList, { kind: 'core', courses: CATALOG.core }),
        h('div', { className: 'catalog-section-heading' }, h('h3', null, 'Electives'), h('span', { className: 'catalog-count' }, `${chosenElective.length} of 2 chosen`)),
        h(CourseList, { kind: 'elective', courses: CATALOG.elective })
      ),
      h('aside', { className: 'catalog-form-card catalog-summary' },
        h('h3', { style: { marginTop: 0 } }, 'Your Schedule'),
        h('label', { className: 'catalog-field' }, 'Major Focus', h('select', { value: validMajor, onChange: event => setMajor(event.target.value) },
          h('option', { value: '' }, 'Choose from your classes'),
          picked.map(id => h('option', { key: id, value: id }, byId(id).name))
        )),
        h('p', { className: 'catalog-status' }, missing.length ? 'Still needed: ' + missing.join(', ') + '.' : 'Schedule is ready.'),
        h('div', { className: 'catalog-summary-table' }, h('table', null,
          h('thead', null, h('tr', null, h('th', null, 'Slot'), h('th', null, 'Course'))),
          h('tbody', null, [
            ['Core 1', 'flight'], ['Core 2', 'arcane'], ['Core 3', chosenCore[0]], ['Core 4', chosenCore[1]], ['Elective 1', chosenElective[0]], ['Elective 2', chosenElective[1]]
          ].map(([slot, id]) => {
            const course = id ? byId(id) : null;
            return h('tr', { key: slot }, h('td', null, slot), h('td', null, course ? course.name + (id === validMajor ? ' · Major' : '') : 'Not chosen'));
          }))
        )),
        h('div', { className: 'catalog-actions' },
          h('button', { type: 'button', className: 'btn', disabled: saving, onClick: saveToCharacter }, saving ? 'Saving...' : 'Save to character'),
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: copySchedule }, 'Copy schedule'),
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: resetSchedule }, 'Start over')
        ),
        h('p', { className: 'catalog-status', role: 'status', 'aria-live': 'polite' }, status)
      )
    ),
    h('div', { className: 'catalog-grades' },
      h('h3', null, 'Grades and House Points'),
      h('div', { className: 'scroll' }, h('table', null,
        h('thead', null, h('tr', null, h('th', null, 'Result'), h('th', null, 'Effect'))),
        h('tbody', null,
          h('tr', null, h('td', null, 'Pass the midterm'), h('td', null, 'Earn the class perk, and +5 points for your house.')),
          h('tr', null, h('td', null, 'Top of the class'), h('td', null, 'Earn the perk, and +10 points for your house.')),
          h('tr', null, h('td', null, 'Fail the midterm'), h('td', null, 'No perk yet; you can retake it once later in the year.')),
          h('tr', null, h('td', null, 'Skip class'), h('td', null, '-5 points for your house, and a professor may come looking for you.'))
        )
      ))
    )
  );
};

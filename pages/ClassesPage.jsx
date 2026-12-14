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
  const isCompleteSchedule = schedule =>
    Array.isArray(schedule?.core) && schedule.core.length === 2 &&
    Array.isArray(schedule?.elective) && schedule.elective.length === 2 &&
    schedule.core.every(id => CATALOG.core.some(course => course.id === id && !course.required)) &&
    new Set(schedule.core).size === 2 &&
    schedule.elective.every(id => CATALOG.elective.some(course => course.id === id)) &&
    new Set(schedule.elective).size === 2 &&
    ['flight', 'arcane', ...schedule.core, ...schedule.elective].includes(schedule.major);

  const [character, setCharacter] = useState(null);
  const [characterName, setCharacterName] = useState('');
  const [house, setHouse] = useState('');
  const [core, setCore] = useState([]);
  const [elective, setElective] = useState([]);
  const [major, setMajor] = useState('');
  const [currentSchedule, setCurrentSchedule] = useState(null);
  const [accountName, setAccountName] = useState(window.currentPlayerName || 'Player');
  const [catalogOpen, setCatalogOpen] = useState(true);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [reviewRequests, setReviewRequests] = useState([]);
  const [status, setStatus] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [isDM, setIsDM] = useState(window.currentUserIsDM === true);
  const hasCurrentSchedule = isCompleteSchedule(currentSchedule);
  const changingSchedule = hasCurrentSchedule && catalogOpen;

  useEffect(() => {
    let cancelled = false;
    async function loadSchedule() {
      setLoaded(false);
      setCurrentSchedule(null);
      setPendingRequest(null);
      let initial = null;
      try {
        initial = JSON.parse(localStorage.getItem(storageKey) || 'null');
      } catch (error) {
        console.warn('Could not read the saved course schedule:', error);
      }

      const userId = window.currentUserId || '';
      const offline = userId === 'dev-user';
      const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);
      let remoteSchedule = null;
      let profileHouse = '';
      if (sbApi && userId && !offline) {
        try {
          const [profileResult, scheduleResult, requestResult] = await Promise.all([
            sbApi.from('profiles').select('house').eq('id', userId).maybeSingle(),
            sbApi.from('player_course_schedules').select('schedule').eq('user_id', userId).maybeSingle(),
            sbApi.from('class_change_requests').select('id, requested_schedule, created_at')
              .eq('requested_by', userId).eq('status', 'pending').maybeSingle()
          ]);
          if (profileResult.error) throw new Error('Could not load your account house: ' + profileResult.error.message);
          if (scheduleResult.error) throw new Error('Could not load your account schedule: ' + scheduleResult.error.message + '. Run supabase-character-courses.sql to enable account schedules.');
          if (requestResult.error) throw new Error('Could not load your class-change request: ' + requestResult.error.message);
          profileHouse = profileResult.data?.house || '';
          remoteSchedule = scheduleResult.data?.schedule || null;
          if (!cancelled) setPendingRequest(requestResult.data || null);
        } catch (error) {
          if (!cancelled) setStatus('Could not load your character schedule: ' + (error.message || String(error)));
        }
      }

      if (cancelled) return;
      const saved = remoteSchedule || (offline ? initial : null);
      const rawHouse = profileHouse || window.currentHouse || (offline ? initial?.house : '');
      const nextHouse = ['fox', 'phoenix', 'selkie'].includes(String(rawHouse).toLowerCase())
        ? String(rawHouse)[0].toUpperCase() + String(rawHouse).slice(1).toLowerCase()
        : '';
      const savedSchedule = isCompleteSchedule(saved) ? saved : null;
      setAccountName(window.currentPlayerName || 'Player');
      setHouse(nextHouse);
      setCurrentSchedule(savedSchedule);
      const draft = savedSchedule || initial;
      setCore(Array.isArray(draft?.core) ? draft.core.filter(id => byId(id) && id !== 'flight' && id !== 'arcane').slice(0, 2) : []);
      setElective(Array.isArray(draft?.elective) ? draft.elective.filter(id => CATALOG.elective.some(course => course.id === id)).slice(0, 2) : []);
      setMajor(draft?.major || '');
      setCatalogOpen(!savedSchedule);

      setLoaded(true);
    }

    function handleAuthChange() {
      const signedInAsDM = window.currentUserIsDM === true;
      setIsDM(signedInAsDM);
      if (!signedInAsDM) setReviewRequests([]);
      loadSchedule();
    }

    window.addEventListener('nocturne-auth-changed', handleAuthChange);
    loadSchedule();
    return () => {
      cancelled = true;
      window.removeEventListener('nocturne-auth-changed', handleAuthChange);
    };
  }, [storageKey]);

  useEffect(() => {
    if (!loaded || hasCurrentSchedule) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ name: characterName, house, core, elective, major }));
    } catch (error) {
      console.warn('Could not save the course draft in this browser:', error);
    }
  }, [loaded, hasCurrentSchedule, characterName, house, core, elective, major, storageKey]);

  async function loadReviewRequests() {
    if (!isDM) return;
    const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);
    if (!sbApi) {
      setReviewError('DM review is unavailable while offline.');
      return;
    }
    const result = await sbApi.from('class_change_requests')
      .select('id, requested_by, requester_name, requested_schedule, created_at')
      .eq('status', 'pending').order('created_at', { ascending: true });
    if (result.error) {
      setReviewError('Could not load class-change requests: ' + result.error.message + '. Run supabase-character-courses.sql to enable this feature.');
      return;
    }
    setReviewError('');
    setReviewRequests(result.data || []);
  }

  useEffect(() => {
    loadReviewRequests().catch(error => {
      setReviewError('Could not load class-change requests: ' + (error.message || String(error)));
    });
  }, [isDM]);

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

  function makeSchedule() {
    return {
      core: chosenCore,
      elective: chosenElective,
      major: validMajor,
      saved_at: new Date().toISOString()
    };
  }

  function validateSelection() {
    if (!house) return 'Choose your house in Common Rooms before saving your schedule.';
    if (chosenCore.length !== 2) return 'Choose two core courses.';
    if (chosenElective.length !== 2) return 'Choose two electives.';
    if (!validMajor) return 'Choose a Major Focus.';
    return '';
  }

  async function saveInitialSchedule() {
    const validationError = validateSelection();
    if (validationError) return setStatus(validationError);
    const schedule = makeSchedule();
    setSaving(true);
    setStatus('');
    const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);
    if (!sbApi || !window.currentUserId || window.currentUserId === 'dev-user') {
      if (window.currentUserId !== 'dev-user') {
        setSaving(false);
        setStatus('Sign in with your account before saving a course schedule.');
        return;
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(schedule));
      } catch (error) {
        setSaving(false);
        setStatus('Could not save the offline schedule in this browser: ' + (error.message || String(error)));
        return;
      }
      setCurrentSchedule(schedule);
      setCatalogOpen(false);
      setSaving(false);
      setStatus('Schedule saved in this browser for offline preview.');
      return;
    }

    try {
      const result = await sbApi.from('player_course_schedules')
        .insert({ user_id: window.currentUserId, schedule })
        .select('schedule').single();
      if (result.error) throw result.error;
      setCurrentSchedule(schedule);
      setCatalogOpen(false);
      setStatus('Schedule saved to your account.');
    } catch (error) {
      setStatus('Could not save the schedule: ' + (error.message || String(error)));
    } finally {
      setSaving(false);
    }
  }

  async function requestScheduleChange() {
    const validationError = validateSelection();
    if (validationError) return setStatus(validationError);
    if (pendingRequest) return setStatus('You already have a class-change request awaiting DM approval.');
    if (!window.currentUserId || window.currentUserId === 'dev-user') {
      return setStatus('Sign in to your account to request a class change.');
    }
    const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);
    if (!sbApi) return setStatus('Could not submit the request because the database is unavailable.');

    setSaving(true);
    setStatus('');
    try {
      const result = await sbApi.from('class_change_requests').insert({
        requested_by: window.currentUserId,
        requester_name: accountName,
        requested_schedule: makeSchedule()
      }).select('id, requested_schedule, created_at').single();
      if (result.error) throw result.error;
      setPendingRequest(result.data);
      setCatalogOpen(false);
      setStatus('Class-change request sent to the DM. Your current schedule stays active until it is approved.');
    } catch (error) {
      setStatus('Could not submit the class-change request: ' + (error.message || String(error)));
    } finally {
      setSaving(false);
    }
  }

  async function reviewScheduleChange(request, approve) {
    const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);
    if (!isDM || !sbApi) {
      setReviewError('Only a connected DM can review class-change requests.');
      return;
    }
    setReviewingId(request.id);
    setReviewError('');
    try {
      const result = await sbApi.rpc('review_course_change_request', {
        p_request_id: request.id,
        p_approve: approve
      });
      if (result.error) throw result.error;
      await loadReviewRequests();
    } catch (error) {
      setReviewError('Could not review the class-change request: ' + (error.message || String(error)));
    } finally {
      setReviewingId(null);
    }
  }

  async function refreshScheduleStatus() {
    const sbApi = window.sb || (typeof sb !== 'undefined' ? sb : null);
    if (!sbApi || !window.currentUserId || window.currentUserId === 'dev-user') {
      setStatus('Could not refresh the schedule because your account is unavailable.');
      return;
    }
    try {
      const requestResult = await sbApi.from('class_change_requests').select('id, requested_schedule, created_at')
        .eq('requested_by', window.currentUserId).eq('status', 'pending').maybeSingle();
      if (requestResult.error) throw requestResult.error;
      setPendingRequest(requestResult.data || null);
      if (!requestResult.data) {
        const scheduleResult = await sbApi.from('player_course_schedules').select('schedule')
          .eq('user_id', window.currentUserId).maybeSingle();
        if (scheduleResult.error) throw scheduleResult.error;
        const updatedSchedule = scheduleResult.data?.schedule;
        if (isCompleteSchedule(updatedSchedule)) {
          setCurrentSchedule(updatedSchedule);
          setCore(updatedSchedule.core.slice());
          setElective(updatedSchedule.elective.slice());
          setMajor(updatedSchedule.major);
          setStatus('Schedule status is up to date.');
        } else {
          setStatus('There is no pending request or saved schedule.');
        }
      } else {
        setStatus('Your class-change request is still awaiting DM approval.');
      }
    } catch (error) {
      setStatus('Could not refresh the schedule: ' + (error.message || String(error)));
    }
  }

  async function copySchedule(schedule = currentSchedule) {
    if (!schedule) return;
    const slots = [
      ['Core 1', 'flight'],
      ['Core 2', 'arcane'],
      ['Core 3', schedule.core?.[0]],
      ['Core 4', schedule.core?.[1]],
      ['Elective 1', schedule.elective?.[0]],
      ['Elective 2', schedule.elective?.[1]]
    ];
    const majorCourse = byId(schedule.major);
    const text = ['Elthizar Schedule', `${schedule.name || '(no name)'}, House ${schedule.house || '(none)'}`]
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
      setStatus('Copy was blocked. Use the schedule below and copy it manually.');
    }
  }

  function CourseList({ kind, courses }) {
    const selected = kind === 'core' ? chosenCore : chosenElective;
    return h('div', { className: 'catalog-course-list' }, courses.map(course => {
      const required = kind === 'core' && course.required;
      const checked = required || selected.includes(course.id);
      const disabled = required || (selected.length >= 2 && !selected.includes(course.id));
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

  function CourseCard({ id, slot }) {
    const course = byId(id);
    if (!course) return null;
    return h('article', { className: 'syllabus-course' },
      h('div', { className: 'syllabus-course-heading' },
        h('span', { className: 'catalog-tag' }, slot),
        id === currentSchedule?.major && h('span', { className: 'catalog-tag major-tag' }, 'Major Focus')
      ),
      h('h3', null, course.name),
      h('p', { className: 'catalog-course-meta' }, course.teacher),
      h('p', null, course.description),
      h('p', { className: 'catalog-course-perk' }, h('strong', null, 'Perk: '), course.perk)
    );
  }

  function RequestedCourses({ schedule }) {
    if (!schedule) return null;
    const ids = ['flight', 'arcane', ...(schedule.core || []), ...(schedule.elective || [])];
    return h('ul', { className: 'request-course-list' }, ids.map(id => {
      const course = byId(id);
      return course && h('li', { key: id }, course.name + (id === schedule.major ? ' · Major Focus' : ''));
    }));
  }

  const missing = [];
  if (chosenCore.length < 2) missing.push(`${2 - chosenCore.length} core`);
  if (chosenElective.length < 2) missing.push(`${2 - chosenElective.length} elective`);
  if (!validMajor) missing.push('major focus');
  const classesSubtitle = hasCurrentSchedule && !catalogOpen
    ? 'Your current classes, instructors, and course perks.'
    : 'Build a first-year schedule. Class changes to an existing schedule need DM approval.';

  return h(PageSection, {
    id: 'classes',
    eyebrow: 'Elthizar Academy',
    title: hasCurrentSchedule && !catalogOpen ? 'Current Schedule & Syllabus' : 'Course Catalog',
    subtitle: classesSubtitle
  },
    h('style', null, `
      #classes .catalog-content { width:100%; min-width:0; container-type:inline-size; }
      #classes .catalog-intro { margin-bottom:20px; }
      #classes .catalog-layout { display:grid; grid-template-columns:minmax(0,1.35fr) minmax(17rem,.8fr); gap:16px; align-items:start; }
      #classes .catalog-main, #classes .catalog-summary { min-width:0; }
      #classes .catalog-form-card { min-width:0; background:var(--surface); border:1px solid var(--line); border-radius:8px; padding:clamp(12px,2.2cqi,20px); }
      #classes .catalog-fields { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,.8fr); gap:12px; }
      #classes .catalog-field { display:flex; flex-direction:column; gap:6px; min-width:0; color:var(--text-dim); font-size:13px; }
      #classes .catalog-field input, #classes .catalog-field select { width:100%; min-width:0; min-height:44px; padding:10px 12px; border:1px solid var(--line); border-radius:6px; background:var(--bg-alt); color:var(--text); font:15px var(--font-body); }
      #classes .catalog-section-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:24px 0 8px; }
      #classes .catalog-section-heading h3 { margin:0; border:0; padding:0; }
      #classes .catalog-count { flex:0 0 auto; color:var(--gold); font-size:13px; }
      #classes .catalog-course-list { min-width:0; border:1px solid var(--line); border-radius:8px; background:var(--surface); overflow:hidden; }
      #classes .catalog-course { display:grid; grid-template-columns:22px minmax(0,1fr); gap:10px; padding:14px clamp(10px,1.8cqi,16px); border-top:1px solid var(--line); cursor:pointer; }
      #classes .catalog-course:first-child { border-top:0; }
      #classes .catalog-course:hover { background:var(--surface-2); }
      #classes .catalog-course input { width:18px; height:18px; margin:3px 0 0; accent-color:var(--purple); }
      #classes .catalog-course.unavailable { opacity:.48; }
      #classes .catalog-course-copy { min-width:0; overflow-wrap:anywhere; }
      #classes .catalog-course-title { color:var(--text); font-family:var(--font-title); font-size:18px; font-weight:600; }
      #classes .catalog-tag { display:inline-block; padding:2px 8px; border:1px solid var(--gold-dim); border-radius:999px; color:var(--gold); font:11px var(--font-body); white-space:nowrap; }
      #classes .catalog-course-title .catalog-tag { margin-left:8px; vertical-align:3px; }
      #classes .catalog-course-meta { color:var(--text-dim); font-size:13px; line-height:1.45; margin:3px 0 0; overflow-wrap:anywhere; }
      #classes .catalog-course-perk { color:var(--text-dim); font-size:13px; line-height:1.5; margin:7px 0 0; overflow-wrap:anywhere; }
      #classes .catalog-course-perk strong { color:var(--gold); }
      #classes .catalog-summary { position:sticky; top:16px; }
      #classes .catalog-summary table { width:100%; table-layout:fixed; border-collapse:collapse; font-size:13px; }
      #classes .catalog-summary th { text-align:left; color:var(--text-dim); font-weight:600; background:var(--surface-2); }
      #classes .catalog-summary th, #classes .catalog-summary td { padding:9px 10px; border:1px solid var(--line); vertical-align:top; overflow-wrap:anywhere; }
      #classes .catalog-summary td:first-child { width:82px; color:var(--text-dim); }
      #classes .catalog-actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:14px; }
      #classes .catalog-actions .btn { max-width:100%; }
      #classes .catalog-status { min-height:22px; color:var(--gold); font-size:13px; line-height:1.5; margin:10px 0 0; overflow-wrap:anywhere; }
      #classes .catalog-grades { margin-top:24px; }
      #classes .schedule-banner, #classes .request-banner { margin:0 0 16px; padding:12px 14px; border:1px solid var(--gold-dim); border-radius:8px; background:var(--surface); color:var(--text-dim); line-height:1.5; overflow-wrap:anywhere; }
      #classes .request-banner { border-color:var(--purple-dim); }
      #classes .schedule-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:14px; flex-wrap:wrap; margin-bottom:16px; }
      #classes .schedule-heading h3 { margin:0 0 4px; }
      #classes .schedule-heading p { margin:0; color:var(--text-dim); }
      #classes .schedule-actions { display:flex; flex-wrap:wrap; gap:8px; }
      #classes .syllabus-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr)); gap:12px; }
      #classes .syllabus-course { min-width:0; padding:clamp(13px,2cqi,18px); border:1px solid var(--line); border-radius:8px; background:var(--surface); overflow-wrap:anywhere; }
      #classes .syllabus-course-heading { display:flex; flex-wrap:wrap; gap:6px; }
      #classes .syllabus-course h3 { margin:10px 0 4px; }
      #classes .syllabus-course > p:not(.catalog-course-meta):not(.catalog-course-perk) { color:var(--text-dim); font-size:13px; line-height:1.5; }
      #classes .major-tag { border-color:var(--purple-dim); color:var(--text); }
      #classes .request-course-list { margin:8px 0 0; padding-left:20px; color:var(--text-dim); }
      #classes .request-course-list li { margin-top:3px; }
      #classes .dm-course-requests { margin-top:28px; }
      #classes .dm-course-request { min-width:0; margin-top:10px; padding:14px; border:1px solid var(--line); border-radius:8px; background:var(--surface); overflow-wrap:anywhere; }
      #classes .dm-course-request h4 { margin:0; color:var(--text); }
      #classes .dm-course-request p { margin:6px 0; color:var(--text-dim); font-size:13px; }
      #classes .catalog-grades table { width:100%; }
      @container (max-width:680px) {
        #classes .catalog-layout { grid-template-columns:minmax(0,1fr); }
        #classes .catalog-summary { position:static; }
      }
      @container (max-width:430px) {
        #classes .catalog-fields { grid-template-columns:minmax(0,1fr); }
        #classes .catalog-form-card { padding:12px; }
      }
    `),
    h('div', { className: 'catalog-content' },
      hasCurrentSchedule && !catalogOpen
        ? h(React.Fragment, null,
          pendingRequest && h('div', { className: 'request-banner', role: 'status' },
            h('strong', null, 'Class change awaiting DM approval. '),
            'Your current schedule remains active until the request is approved.',
            h(RequestedCourses, { schedule: pendingRequest.requested_schedule }),
            h('div', { className: 'catalog-actions' },
              h('button', { type: 'button', className: 'btn btn-sm btn-secondary', onClick: refreshScheduleStatus }, 'Check request status')
            )
          ),
          h('div', { className: 'schedule-heading' },
            h('div', null,
              h('h3', null, `${currentSchedule.name || characterName || 'Your character'} · House ${currentSchedule.house || house || '—'}`),
              h('p', null, 'First-year course schedule')
            ),
            h('div', { className: 'schedule-actions' },
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => copySchedule() }, 'Copy schedule'),
              h('button', {
                type: 'button',
                className: 'btn',
                disabled: !!pendingRequest,
                title: pendingRequest ? 'A request is already awaiting DM approval.' : undefined,
                onClick: () => { setCore(currentSchedule.core.slice()); setElective(currentSchedule.elective.slice()); setMajor(currentSchedule.major); setCatalogOpen(true); setStatus(''); }
              }, pendingRequest ? 'Change request pending' : 'Open catalogue to request a change')
            )
          ),
          h('div', { className: 'syllabus-grid' }, [
            ['flight', 'Core 1'], ['arcane', 'Core 2'],
            ...currentSchedule.core.map((id, index) => [id, `Core ${index + 3}`]),
            ...currentSchedule.elective.map((id, index) => [id, `Elective ${index + 1}`])
          ].map(([id, slot]) => h(CourseCard, { key: `${slot}-${id}`, id, slot }))),
          h('p', { className: 'catalog-status', role: 'status', 'aria-live': 'polite' }, status)
        )
        : h(React.Fragment, null,
          h('p', { className: 'catalog-intro' }, changingSchedule
            ? 'Choose replacement classes and submit a request. Your current schedule stays in place until the DM approves the change.'
            : 'Every first year takes Flight and Arcane Foundations, chooses two additional core courses and two electives, then chooses one class as a Major Focus. The Major Focus perk begins immediately; other perks are earned by passing midterms.'),
          h('div', { className: 'catalog-layout' },
            h('div', { className: 'catalog-main' },
              h('div', { className: 'catalog-form-card' },
                h('div', { className: 'catalog-fields' },
                  h('label', { className: 'catalog-field' }, 'Character name', h('input', { type: 'text', value: characterName, disabled: changingSchedule, onChange: event => setCharacterName(event.target.value), placeholder: 'Character name' })),
                  h('label', { className: 'catalog-field' }, 'House', h('select', { value: house, disabled: changingSchedule, onChange: event => setHouse(event.target.value) },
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
              h('h3', { style: { marginTop: 0 } }, changingSchedule ? 'Proposed Schedule' : 'Your Schedule'),
              h('label', { className: 'catalog-field' }, 'Major Focus', h('select', { value: validMajor, onChange: event => setMajor(event.target.value) },
                h('option', { value: '' }, 'Choose from your classes'),
                picked.map(id => h('option', { key: id, value: id }, byId(id).name))
              )),
              h('p', { className: 'catalog-status' }, missing.length ? 'Still needed: ' + missing.join(', ') + '.' : 'Schedule is ready.'),
              h('table', null,
                h('thead', null, h('tr', null, h('th', null, 'Slot'), h('th', null, 'Course'))),
                h('tbody', null, [
                  ['Core 1', 'flight'], ['Core 2', 'arcane'], ['Core 3', chosenCore[0]], ['Core 4', chosenCore[1]], ['Elective 1', chosenElective[0]], ['Elective 2', chosenElective[1]]
                ].map(([slot, id]) => {
                  const course = id ? byId(id) : null;
                  return h('tr', { key: slot }, h('td', null, slot), h('td', null, course ? course.name + (id === validMajor ? ' · Major' : '') : 'Not chosen'));
                }))
              ),
              h('div', { className: 'catalog-actions' },
                h('button', { type: 'button', className: 'btn', disabled: saving || (!!pendingRequest && changingSchedule), onClick: changingSchedule ? requestScheduleChange : saveInitialSchedule },
                  saving ? 'Saving...' : changingSchedule ? 'Request class change' : 'Save schedule'),
                changingSchedule && h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => { setCore(currentSchedule.core.slice()); setElective(currentSchedule.elective.slice()); setMajor(currentSchedule.major); setCatalogOpen(false); setStatus(''); } }, 'Cancel'),
                !changingSchedule && h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => copySchedule(makeSchedule()) }, 'Copy schedule'),
                !changingSchedule && h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => {
                  const savedHouse = String(character?.house || '');
                  setCharacterName(character?.name || '');
                  setHouse(['fox', 'phoenix', 'selkie'].includes(savedHouse.toLowerCase())
                    ? savedHouse[0].toUpperCase() + savedHouse.slice(1).toLowerCase()
                    : '');
                  setCore([]);
                  setElective([]);
                  setMajor('');
                  setStatus('');
                } }, 'Start over')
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
        ),
      isDM && h('section', { className: 'dm-course-requests' },
        h('div', { className: 'catalog-section-heading' },
          h('h3', null, 'Class-change requests'),
          h('button', { type: 'button', className: 'btn btn-sm btn-secondary', onClick: () => loadReviewRequests().catch(error => setReviewError(error.message || String(error))) }, 'Refresh')
        ),
        reviewError && h('p', { className: 'catalog-status', role: 'alert' }, reviewError),
        !reviewRequests.length && !reviewError && h('p', { className: 'catalog-course-meta' }, 'No pending requests.'),
        reviewRequests.map(request => h('article', { className: 'dm-course-request', key: request.id },
          h('h4', null, `${request.requester_name} · ${request.requested_schedule?.name || request.character_id}`),
          h('p', null, `Requested ${new Date(request.created_at).toLocaleString()}`),
          h(RequestedCourses, { schedule: request.requested_schedule }),
          h('div', { className: 'catalog-actions' },
            h('button', { type: 'button', className: 'btn btn-sm', disabled: reviewingId === request.id, onClick: () => reviewScheduleChange(request, true) }, reviewingId === request.id ? 'Reviewing...' : 'Approve change'),
            h('button', { type: 'button', className: 'btn btn-sm btn-secondary', disabled: reviewingId === request.id, onClick: () => reviewScheduleChange(request, false) }, 'Reject')
          )
        ))
      )
    )
  );
};

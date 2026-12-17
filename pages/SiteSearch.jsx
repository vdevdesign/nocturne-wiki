// The bar at the top right of every page: site search for everyone signed in, then DM Controls.
// Players only ever search what their own pages would show them: hidden entries, secrets and private
// notes are neither fetched nor matched, including while the DM is previewing the site as a player.
// Session chat and whispers are left out.
(() => {
  const PAGES = [
    ['home', 'Home', 'dashboard welcome next session'], ['session-chats', 'Session Chat', 'messages whisper dice'],
    ['characters', 'Players', 'party characters'], ['loot', 'Inventory', 'items bag gold loot'],
    ['quest-board', 'Quest & Rumor Board', 'quests rumours'], ['summaries', 'Session Summaries', 'recap notes'],
    ['shop', 'Chat Boutique', 'gold frames titles profile backgrounds colours'], ...(window.SITE_FEATURES.favours ? [['favours', 'DM Favours', 'gold ask']] : []),
    ['common-rooms', 'Common Rooms', 'house noticeboard trophies points'], ['games', 'House Games', 'rune duel dragonchess ashborn potion brewing tavern constellation'],
    ['classes', 'Classes', 'courses schedule major'], ['library', 'Library', 'books'], ['market', 'Shops', 'realm stores buy'],
    ['npcs', 'NPCs & Friendship Points', 'people friends'], ['worldbook', 'Worldbook', 'map places lore'],
    ['primer', 'Player Primer', 'rules safety new players'], ['theme-studio', 'Theme Studio', 'colours themes look']
  ];
  const ARCHIVES = {
    encounters: ['Encounters', 'Encounters & Stat Blocks', 'Monsters, NPC combat stats, and tactical notes with HP trackers.', 'Encounter'],
    lore: ['Deep Lore', 'Deep Lore', 'Behind-the-scenes world history, truths, and campaign secrets.', 'Lore Entry'],
    session_skeletons: ['Session Outlines', 'Session Skeletons', 'Upcoming session outlines, beats, and contingencies.', 'Session Skeleton'],
    character_template_secrets: ['Templates', 'Template Characters', 'Pre-made character archetypes, secret stats, and player templates.', 'Template Character']
  };

  /* ---------- Opening a result ---------- */
  const pause = ms => new Promise(done => setTimeout(done, ms));
  async function reveal(find) {
    for (let tries = 0; tries < 40; tries += 1) {
      const target = find();
      if (target?.getClientRects().length) {
        target.scrollIntoView({ block: target.offsetHeight > window.innerHeight * 0.7 ? 'start' : 'center' });
        target.classList.add('search-found');
        setTimeout(() => target.classList.remove('search-found'), 2600);
        return;
      }
      await pause(100);
    }
  }
  const byId = id => () => document.querySelector(`#react-root [id="${CSS.escape(id)}"]`);
  const page = target => () => window.navigateTo(target, true);
  const card = (target, id) => () => { window.navigateTo(target, true); reveal(byId(id)); };

  /* ---------- What can be found ---------- */
  async function loadEntries(dm) {
    const found = [];
    const failed = [];
    const add = (group, id, title, text, open, tag = '') => found.push({ group, key: `${group}:${id}`, title: title || 'Untitled', text: window.markdownToText(String(text || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '')), tag, open });
    const seen = row => dm || row.visible_to_players !== false;
    const read = (name, columns) => ['characters', 'session_summaries'].includes(name)
      ? window.readShared(name, rows => rows.select(columns))
      : sb.from(name).select(columns);
    const table = (name, columns, label, each) => read(name, columns).then(({ data, error }) => {
      if (error) { failed.push(label); return; }
      (data || []).forEach(each);
    });
    PAGES.forEach(([id, title, words]) => found.push({ group: 'Pages', key: `page:${id}`, title, text: '', words, tag: '', open: page(id) }));
    if (dm) found.push({ group: 'Pages', key: 'page:party', title: 'Party overview', text: '', words: 'dm players status gold inventory items classes', tag: 'Restricted Archives', open: () => { window.navigateTo('restricted', true); window.openPartyOverview(); } });
    if (dm) found.push({ group: 'Pages', key: 'page:restricted', title: 'Restricted Archives', text: '', words: 'dm secrets encounters lore house points', tag: '', open: page('restricted') });
    (window.AcademyCourses?.catalog ? [...AcademyCourses.catalog.core, ...AcademyCourses.catalog.elective] : [])
      .forEach(course => add('Classes', course.id, course.name, `${course.description} ${course.perk}`, page('classes'), course.teacher === 'TBA' ? '' : course.teacher));

    const jobs = [
      table('characters', 'id, name, race, class, hometown, public_bio, appearance, visible_to_players', 'players', row => seen(row) && add('Players', row.id, row.name,
        [row.public_bio, row.appearance].filter(Boolean).join('\n\n'), () => { window.navigateTo('characters', true); window.openCharacterInfo(row.id); }, [row.race, row.class, row.hometown].filter(Boolean).join(', '))),
      table('npcs', 'id, name, race, class, faction, bio, visible_to_players', 'NPCs', row => seen(row) && add('NPCs', row.id, row.name, row.bio,
        () => { window.navigateTo('npcs', true); reveal(() => window.openNpc(row.id)); }, [row.race, row.class, row.faction].filter(Boolean).join(', '))),
      table('worldbook_places', 'id, title, body, visible_to_players', 'places', row => seen(row) && add('World', `place-${row.id}`, row.title, row.body, card('worldbook', `place-${row.id}`), 'Place')),
      table('worldbook', 'id, title, body, visible_to_players', 'the worldbook', row => seen(row) && add('World', row.id, row.title, row.body, card('worldbook', `generic-block-${row.id}`))),
      table('quest_board', 'id, title, description, reward, entry_type, visible_to_players', 'quests', row => seen(row) && add('Quests and rumours', row.id, row.title, [row.description, row.reward].filter(Boolean).join('\n\n'),
        () => { window.navigateTo('quest-board', true); window.filterQuestBoard('all'); reveal(byId(`quest-board-card-${row.id}`)); }, row.entry_type === 'rumor' ? 'Rumour' : 'Quest')),
      table('session_summaries', `id, title, body, visible_to_players${dm ? ', secret' : ''}`, 'summaries', row => seen(row) && add('Summaries', row.id, row.title, [row.body, dm && row.secret].filter(Boolean).join('\n\n'), card('summaries', `summary-card-${row.id}`))),
      table('library_books', 'id, title, author, body, visible_to_players', 'books', row => seen(row) && add('Library', row.id, row.title, row.body, () => { window.navigateTo('library', true); window.location.hash = `book-${row.id}`; }, row.author)),
      table('loot', 'id, name, description, is_spoiler, visible_to_players', 'loot', row => seen(row) && add('Items', row.id, row.name, dm || !row.is_spoiler ? row.description : '', card('loot', `loot-item-${row.id}`), 'Campaign loot')),
      table('market_shops', 'id, name, blurb, area_id', 'shops', row => {
        // Players can only open shops where the party is.
        const market = window.currentMarket?.();
        if (dm || market?.areaId === row.area_id) add('Shops', row.id, row.name, row.blurb, page(market?.areaId === row.area_id ? `market:${row.id}` : 'market:manage'));
      })
    ];
    let bags = sb.from('player_inventories').select('id, user_id, item_name, item_description, loot(name, description)');
    if (!dm) bags = bags.eq('user_id', window.currentUserId);
    jobs.push(Promise.all([bags, dm ? sb.from('profiles').select('id, email') : { data: [] }, dm && window.loadInactivePlayers()]).then(([{ data, error }, people]) => {
      if (error) { failed.push('inventories'); return; }
      // Inactive players are not in the Inventory page's menu, so their bags cannot be opened.
      const owners = new Map((people.data || []).filter(window.isActivePlayer).map(person => [person.id, window.formatPlayerName(person.email || '')]));
      (data || []).filter(row => !dm || owners.has(row.user_id)).forEach(row => add('Items', `bag-${row.id}`, row.item_name || row.loot?.name, row.item_description ?? row.loot?.description, () => {
        if (dm) localStorage.setItem('nocturne-dm-inventory-view', row.user_id);
        window.navigateTo('loot', true);
        if (dm) window.loadLoot();
        reveal(byId(`inventory-item-${row.id}`));
      }, dm ? `${owners.get(row.user_id)}'s inventory` : 'Your inventory'));
    }));
    if (dm) {
      Object.entries(ARCHIVES).forEach(([name, [label, ...details]]) => jobs.push(table(name, 'id, title, body', label.toLowerCase(), row => add('Restricted Archives', `${name}-${row.id}`, row.title, row.body, () => {
        window.navigateTo('restricted', true);
        window.openRestrictedSubSection(name, ...details);
        reveal(byId(`generic-block-${row.id}`));
      }, label))));
      jobs.push(Promise.all([sb.from('npc_secrets').select('npc_id, secret, milestones'), sb.from('npcs').select('id, name')]).then(([secrets, npcs]) => {
        if (secrets.error) { failed.push('NPC notes'); return; }
        const names = new Map((npcs.data || []).map(npc => [String(npc.id), npc.name]));
        (secrets.data || []).filter(row => row.secret || row.milestones?.length).forEach(row => add('Restricted Archives', `npc-${row.npc_id}`, names.get(String(row.npc_id)), [row.secret, ...[].concat(row.milestones || [])].join('\n\n'),
          () => { window.navigateTo('npcs', true); reveal(() => window.openNpc(row.npc_id, true)); }, 'NPC notes'));
      }));
    }
    await Promise.all(jobs.map(job => Promise.resolve(job).catch(() => failed.push('some entries'))));
    return { found, failed: [...new Set(failed)] };
  }

  const plain = text => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function search(entries, query) {
    const words = plain(query).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const whole = words.join(' ');
    return entries.map(entry => {
      const title = plain(entry.title);
      const all = `${title} ${plain(entry.tag || '')} ${plain(entry.words || '')} ${plain(entry.text)}`;
      if (!words.every(word => all.includes(word))) return null;
      const score = title === whole ? 5 : title.startsWith(whole) ? 4 : title.includes(whole) ? 3 : words.every(word => title.includes(word)) ? 2 : 1;
      return { ...entry, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  }
  function snippet(text, query) {
    if (!text) return '';
    const word = query.trim().split(/\s+/)[0] || '';
    const at = plain(text).indexOf(plain(word));
    const start = at > 50 ? text.lastIndexOf(' ', at - 35) + 1 : 0;
    return `${start ? '…' : ''}${text.slice(start, start + 150)}${text.length > start + 150 ? '…' : ''}`;
  }
  function Marked({ text, query }) {
    const words = query.trim().split(/\s+/).filter(Boolean).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length) return text;
    return text.split(new RegExp(`(${words.join('|')})`, 'gi')).map((piece, index) => (index % 2 ? <mark key={index}>{piece}</mark> : piece));
  }

  /* ---------- The dialog ---------- */
  function SearchDialog({ onClose }) {
    const dialog = React.useRef(null);
    const list = React.useRef(null);
    const [query, setQuery] = React.useState('');
    const [active, setActive] = React.useState(0);
    const [data, setData] = React.useState(null);
    const dm = window.currentUserIsDM === true;
    React.useEffect(() => {
      let on = true;
      dialog.current.showModal();
      loadEntries(dm).then(result => { if (on) setData(result); });
      return () => { on = false; };
    }, []);
    const { groups, flat, total } = React.useMemo(() => {
      const results = search(data?.found || [], query);
      const byGroup = new Map();
      results.forEach(result => byGroup.set(result.group, [...(byGroup.get(result.group) || []), result]));
      const shown = [...byGroup].map(([name, items]) => [name, items.slice(0, 6), items.length]);
      return { groups: shown, flat: shown.flatMap(([, items]) => items), total: results.length };
    }, [data, query]);
    React.useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active]);
    function choose(entry) {
      onClose();
      entry.open();
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault(); // a search box would only empty itself
        onClose();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (flat.length) setActive((active + (event.key === 'ArrowDown' ? 1 : flat.length - 1)) % flat.length);
      } else if (event.key === 'Enter' && flat[active]) {
        event.preventDefault();
        choose(flat[active]);
      }
    }
    return (
      <dialog className="site-search" ref={dialog} aria-label="Search the site" onClose={onClose} onClick={event => { if (event.target === dialog.current) onClose(); }}>
        <div className="site-search-top">
          <input type="search" className="input-field" autoFocus value={query} placeholder="Search the whole site" aria-label="Search the whole site" role="combobox" aria-expanded={flat.length > 0} aria-controls="site-search-results"
            aria-activedescendant={flat[active] ? `site-search-${active}` : undefined} onChange={event => { setQuery(event.target.value); setActive(0); }} onKeyDown={onKeyDown} />
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
        <div className="site-search-results" id="site-search-results" role="listbox" aria-label="Results" ref={list}>
          {groups.map(([name, items, count]) => (
            <div role="group" aria-label={name} key={name}>
              <h3>{name}{count > items.length ? <small>{items.length} of {count}</small> : null}</h3>
              {items.map(entry => {
                const index = flat.indexOf(entry);
                const text = snippet(entry.text, query);
                return (
                  <button type="button" role="option" id={`site-search-${index}`} tabIndex={-1} aria-selected={index === active} key={entry.key} onMouseMove={() => setActive(index)} onClick={() => choose(entry)}>
                    <strong><Marked text={entry.title} query={query} /></strong>{entry.tag ? <span>{entry.tag}</span> : null}
                    {text ? <p><Marked text={text} query={query} /></p> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <p className="site-search-status" role="status">
          {!data ? 'Gathering everything…' : !query.trim() ? `Players, NPCs, places, quests, items, shops, books and more${dm ? ', including your private archives' : ''}.` : total ? `${total} ${total === 1 ? 'result' : 'results'}` : `Nothing found for “${query.trim()}”.`}
          {data?.failed.length ? ` Could not search ${data.failed.join(', ')}.` : ''}
        </p>
      </dialog>
    );
  }

  window.TopBar = function TopBar() {
    const [signedIn, setSignedIn] = React.useState(Boolean(window.currentUserId));
    const [open, setOpen] = React.useState(false);
    React.useEffect(() => {
      function sync() {
        const on = Boolean(window.currentUserId);
        setSignedIn(on);
        document.documentElement.classList.toggle('has-top-bar', on);
        if (!on) setOpen(false);
      }
      function onKeyDown(event) {
        if (!window.currentUserId || document.querySelector('dialog[open]')) return;
        const typing = event.target.closest?.('input, textarea, select, [contenteditable="true"]');
        const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
        if (shortcut || (event.key === '/' && !typing)) { event.preventDefault(); setOpen(true); }
      }
      sync();
      window.addEventListener('nocturne-auth-changed', sync);
      document.addEventListener('keydown', onKeyDown);
      return () => {
        window.removeEventListener('nocturne-auth-changed', sync);
        document.removeEventListener('keydown', onKeyDown);
      };
    }, []);
    return (
      <div className="top-bar">
        {signedIn ? (
          <button type="button" className="dm-controls-toggle site-search-open" title="Search the site (Ctrl+K)" aria-label="Search the site" onClick={() => setOpen(true)}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
            <span>Search</span>
          </button>
        ) : null}
        <DmControls />
        {open ? <SearchDialog onClose={() => setOpen(false)} /> : null}
      </div>
    );
  };
})();

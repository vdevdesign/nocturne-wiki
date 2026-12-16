// The NPCs page: faction groups of cards, search and filters, and the DM's hit points, death saves,
// friendship points, private notes and editing. Runs inside the main script's scope (sb, isDM,
// currentUser and the shared form helpers come from index.html).
//
// Each fact lives in one place: race, class, faction, bio and hp on `npcs`; private notes and
// milestones in `npc_secrets`; friendship in `npc_friendship_points`, per player. `npcs` used to have
// its own `secret` and `friendship_points` columns. supabase-npc-merge.sql moves those across; until it
// has been run, the old values are shown with the rest, and saving an NPC moves its old secret over.
(() => {
  const FIELDS = 'id, name, race, class, faction, bio, hp, death_save_successes, death_save_failures, image_url, visible_to_players';
  const rows = new Map();
  const notes = new Map();
  const friendship = new Map();
  let players = [];
  let friendshipError = '';
  let notesError = '';
  let editing = ''; // an NPC id, 'new', or ''
  let loaded = false;
  let loadTurn = 0;
  const view = { search: '', faction: '', seen: 'all' };
  const closedGroups = new Set(JSON.parse(localStorage.getItem('nocturne-npc-closed') || '[]'));
  const openParts = new Set(); // details and long bios left open, as "npcId:part"
  const hpTimers = new Map();

  const container = () => document.getElementById('npc-cards-container');
  const key = id => encodeURIComponent(String(id));
  const cardOf = id => document.getElementById(`npc-card-${key(id)}`);
  const part = (id, name) => `${id}:${name}`;
  const factionOf = npc => String(npc.faction || '').trim() || 'Other';
  const factions = () => [...new Set([...rows.values()].map(factionOf))].sort((a, b) => (a === 'Other') - (b === 'Other') || a.localeCompare(b));
  const whole = value => (Number.isSafeInteger(Number(value)) && Number(value) >= 0 && String(value).trim() !== '' ? Number(value) : null);

  function milestonesOf(entry) {
    let list = entry?.milestones || [];
    if (typeof list === 'string') { try { list = JSON.parse(list); } catch { list = [list]; } }
    return Array.isArray(list) ? list.map(String) : [];
  }
  // The DM's notes, including anything still in the old column.
  function secretOf(npc) {
    const current = String(notes.get(String(npc.id))?.secret || '').trim();
    const old = String(npc.secret || '').trim();
    return !old || current.includes(old) ? current : [current, old].filter(Boolean).join('\n\n');
  }

  async function loadNPCs() {
    if (!container()) return;
    const turn = ++loadTurn;
    const { data, error } = await sb.from('npcs').select(isDM ? '*' : FIELDS).order('name');
    if (turn !== loadTurn) return;
    if (error) {
      container().innerHTML = `<p class="error-msg">Failed to load NPCs: ${escapeHtml(error.message)}</p>`;
      return;
    }
    const shown = (data || []).filter(npc => isDM || npc.visible_to_players !== false);
    const ids = shown.map(npc => String(npc.id));
    let found = [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
    if (ids.length && isDM) {
      found = await Promise.all([
        sb.from('npc_friendship_points').select('npc_id, player_id, points').in('npc_id', ids),
        sb.from('npc_secrets').select('npc_id, secret, milestones').in('npc_id', ids),
        sb.from('profiles').select('id, email, role').neq('role', 'dm').order('email'),
        window.loadInactivePlayers()
      ]);
    } else if (ids.length && currentUser?.id) {
      found[0] = await sb.from('npc_friendship_points').select('npc_id, player_id, points').eq('player_id', currentUser.id).in('npc_id', ids);
    }
    if (turn !== loadTurn) return;
    const [points, secrets, people] = found;
    rows.clear();
    notes.clear();
    friendship.clear();
    shown.forEach(npc => rows.set(String(npc.id), npc));
    (points.data || []).forEach(row => friendship.set(part(row.npc_id, row.player_id), Number(row.points) || 0));
    (secrets.data || []).forEach(row => notes.set(String(row.npc_id), row));
    players = (people.data || []).filter(window.isActivePlayer);
    friendshipError = points.error ? 'Friendship points need supabase-npc-management.sql to be run first.' : '';
    notesError = secrets.error ? `Private notes could not load: ${secrets.error.message}` : '';
    loaded = true;
    if (!isDM || (editing && editing !== 'new' && !rows.has(editing))) editing = '';
    render();
  }

  /* ---------- Page ---------- */
  function render() {
    // A half-written form survives the list being drawn again.
    const form = editing ? document.getElementById('npc-form') : null;
    const focused = document.activeElement?.id === 'npc-search';
    const names = factions();
    if (view.faction && !names.includes(view.faction)) view.faction = '';
    const all = [...rows.values()];
    const hidden = all.filter(npc => npc.visible_to_players === false).length;
    const chip = (attribute, value, label, number, on) => `<button type="button" ${attribute}="${escapeHtml(value)}" aria-pressed="${on}">${escapeHtml(label)}${number === null ? '' : ` <span>${number}</span>`}</button>`;
    container().innerHTML = `
      <div class="npc-toolbar">
        <div class="npc-toolbar-row">
          <input type="search" id="npc-search" class="input-field" value="${escapeHtml(view.search)}" placeholder="${isDM ? 'Search names, bios and your notes' : 'Search NPCs'}" aria-label="Search NPCs">
          ${isDM ? `<button type="button" class="btn" data-npc-do="new">Add NPC</button>` : ''}
        </div>
        ${all.length ? `<div class="npc-chips" role="group" aria-label="Faction">
          ${chip('data-npc-faction', '', 'All', all.length, !view.faction)}
          ${names.map(name => chip('data-npc-faction', name, name, all.filter(npc => factionOf(npc) === name).length, view.faction === name)).join('')}
          ${isDM && (hidden || view.seen !== 'all') ? `<span class="npc-chip-gap"></span>${chip('data-npc-seen', 'visible', 'Shown to players', all.length - hidden, view.seen === 'visible')}${chip('data-npc-seen', 'hidden', 'Hidden', hidden, view.seen === 'hidden')}` : ''}
        </div>` : ''}
      </div>
      ${notesError ? `<p class="error-msg">${escapeHtml(notesError)}</p>` : ''}
      ${editing === 'new' ? '<div class="npc-form-slot"></div>' : ''}
      ${names.map(name => {
        const members = all.filter(npc => factionOf(npc) === name);
        return `<details class="npc-group" data-npc-group="${escapeHtml(name)}"${closedGroups.has(name) ? '' : ' open'}>
          <summary><h3>${escapeHtml(name)}</h3><span class="npc-group-count">${members.length}</span></summary>
          <div class="npc-list">${members.map(npc => renderCard(npc)).join('')}</div>
        </details>`;
      }).join('')}
      <p class="empty-note" id="npc-none" role="status" hidden></p>`;
    const slot = container().querySelector('.npc-form-slot');
    if (slot) {
      if (form) slot.replaceWith(form); else slot.outerHTML = renderForm(editing === 'new' ? null : rows.get(editing));
    }
    filter();
    measure();
    if (focused) {
      const search = document.getElementById('npc-search');
      search.focus();
      search.setSelectionRange(search.value.length, search.value.length);
    }
    updateSpoilerButtons();
  }

  // Only hides cards, so typing in the search box never loses the focus or an open form.
  function filter() {
    const words = view.search.toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    container().querySelectorAll('.npc-group').forEach(group => {
      let members = 0;
      group.querySelectorAll('[data-npc-id]').forEach(card => {
        const npc = rows.get(card.dataset.npcId);
        if (!npc) return;
        const text = [npc.name, npc.race, npc.class, factionOf(npc), markdownToText(npc.bio || ''), isDM ? `${secretOf(npc)} ${milestonesOf(notes.get(String(npc.id))).join(' ')}` : ''].join(' ').toLowerCase();
        const on = editing === String(npc.id) || ((!view.faction || factionOf(npc) === view.faction)
          && (view.seen === 'all' || (view.seen === 'hidden') === (npc.visible_to_players === false))
          && words.every(word => text.includes(word)));
        card.hidden = !on;
        members += on;
      });
      group.hidden = !members;
      group.querySelector('.npc-group-count').textContent = members;
      // Matches inside a closed group still have to be found.
      const narrowed = words.length || view.faction || view.seen !== 'all';
      group.open = narrowed ? true : !closedGroups.has(group.dataset.npcGroup);
      count += members;
    });
    const none = document.getElementById('npc-none');
    none.hidden = count > 0 || editing === 'new';
    none.textContent = rows.size ? 'No NPCs match that.' : 'No NPCs recorded yet.';
  }

  // "Read more" appears only where the bio is really cut short.
  function measure(root = container()) {
    root.querySelectorAll('.npc-bio').forEach(bio => {
      const more = bio.nextElementSibling;
      const open = openParts.has(part(bio.closest('[data-npc-id]').dataset.npcId, 'bio'));
      bio.classList.remove('open');
      const long = bio.scrollHeight > bio.clientHeight + 2;
      bio.classList.toggle('open', open);
      more.hidden = bio.clientHeight > 0 && !long;
      more.textContent = open ? 'Show less' : 'Read more';
      more.setAttribute('aria-expanded', String(open));
    });
  }

  /* ---------- Cards ---------- */
  function renderCard(npc) {
    const id = String(npc.id);
    if (editing === id) return `<div class="npc-editing" data-npc-id="${escapeHtml(id)}"><div class="npc-form-slot"></div></div>`;
    const name = escapeHtml(npc.name || 'Unnamed NPC');
    const hidden = npc.visible_to_players === false;
    const tags = [npc.race, npc.class].map(value => String(value || '').trim()).filter(Boolean);
    const points = friendship.get(part(id, currentUser?.id));
    return `<article class="npc-card${npc.image_url ? '' : ' no-picture'}" id="npc-card-${key(id)}" data-npc-id="${escapeHtml(id)}">
      <div class="npc-card-picture">${npc.image_url ? `<img src="${escapeHtml(npc.image_url)}" alt="Picture of ${name}" loading="lazy">` : ''}</div>
      <div class="npc-card-text">
        <h4>${name}</h4>
        ${tags.length || hidden ? `<div class="player-tags">${hidden ? '<span class="player-tag alert">Hidden from players</span>' : ''}${tags.map(tag => `<span class="player-tag">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
        ${npc.bio ? `<div class="npc-bio">${renderMarkdown(npc.bio)}</div><button type="button" class="npc-more" data-npc-do="bio" hidden>Read more</button>` : isDM ? '<p class="npc-quiet">No bio yet.</p>' : ''}
        ${isDM ? renderDmPart(npc) : `
          ${npc.hp === null || npc.hp === undefined ? '' : `<p class="npc-fact">Hit points <strong>${escapeHtml(npc.hp)}</strong></p>`}
          ${Number(npc.hp) <= 0 && npc.hp !== null ? renderDeathSaves(npc) : ''}
          ${Number.isFinite(points) ? `<p class="npc-fact">Your friendship points <strong>${points}</strong></p>` : ''}`}
      </div>
    </article>`;
  }

  function renderDmPart(npc) {
    const id = String(npc.id);
    const name = escapeHtml(npc.name || 'this NPC');
    const secret = secretOf(npc);
    const milestones = milestonesOf(notes.get(id));
    const old = Number(npc.friendship_points) || 0;
    const open = panel => (openParts.has(part(id, panel)) ? ' open' : '');
    const met = players.filter(player => friendship.get(part(id, player.id)) > 0).length;
    return `
      <div class="npc-hp" role="group" aria-label="Hit points for ${name}">
        <button type="button" data-npc-hp="-5" aria-label="Take 5 hit points">−5</button><button type="button" data-npc-hp="-1" aria-label="Take 1 hit point">−1</button>
        <label>HP <input type="number" min="0" step="1" value="${escapeHtml(npc.hp ?? '')}" data-npc-hp-input aria-label="Hit points for ${name}"></label>
        <button type="button" data-npc-hp="1" aria-label="Give 1 hit point">+1</button><button type="button" data-npc-hp="5" aria-label="Give 5 hit points">+5</button>
      </div>
      ${npc.hp !== null && npc.hp !== undefined && Number(npc.hp) <= 0 ? renderDeathSaves(npc) : ''}
      <p class="npc-status" role="status"></p>
      <details class="npc-part" data-npc-part="friends"${open('friends')}>
        <summary>Friendship points${met ? ` <span>${met} ${met === 1 ? 'player' : 'players'}</span>` : ''}</summary>
        ${friendshipError ? `<p class="npc-quiet">${friendshipError}</p>` : players.length ? players.map(player => {
          const who = escapeHtml(formatPlayerName(player.email || player.id));
          return `<label class="npc-friend">${who}<input type="number" min="0" step="1" value="${friendship.get(part(id, player.id)) || 0}" data-npc-friend="${escapeHtml(player.id)}" aria-label="${who}'s friendship points with ${name}"></label>`;
        }).join('') : '<p class="npc-quiet">No active players yet.</p>'}
        ${old ? `<p class="npc-quiet">${old} earlier ${old === 1 ? 'point was' : 'points were'} recorded before points were kept per player.</p>` : ''}
      </details>
      <details class="npc-part secret" data-npc-part="notes"${open('notes')}>
        <summary>DM notes${secret || milestones.length ? '' : ' <span>empty</span>'}</summary>
        ${secret ? `<div class="spoiler-mask revealed">${renderMarkdown(secret)}</div>` : ''}
        ${milestones.length ? `<p class="npc-part-title">Friendship milestones</p><ol>${milestones.map(text => `<li><span class="spoiler-mask revealed">${escapeHtml(text)}</span></li>`).join('')}</ol>` : ''}
        ${secret || milestones.length ? '' : '<p class="npc-quiet">Edit this NPC to add a secret or friendship milestones. Players never see them.</p>'}
      </details>
      <div class="npc-actions">
        <label class="npc-visible"><input type="checkbox" data-npc-visible${npc.visible_to_players === false ? '' : ' checked'}> Show to players</label>
        <button type="button" class="btn btn-sm btn-secondary" data-npc-do="edit" aria-label="Edit ${name}">Edit</button>
      </div>`;
  }

  function renderDeathSaves(npc) {
    const good = Math.max(0, Math.min(3, Number(npc.death_save_successes) || 0));
    const bad = Math.max(0, Math.min(3, Number(npc.death_save_failures) || 0));
    const marks = (count, type) => [0, 1, 2].map(index => `<span class="npc-death-save-marker ${index < count ? `filled ${type}` : ''}" aria-hidden="true"></span>`).join('');
    return `<div class="npc-death-saves">
      <strong>${good >= 3 ? 'Stable' : bad >= 3 ? 'Dead' : 'Death saves'}</strong>
      <span class="npc-death-save-track">Successes <span class="npc-death-save-markers" role="img" aria-label="${good} of 3">${marks(good, 'success')}</span></span>
      <span class="npc-death-save-track">Failures <span class="npc-death-save-markers" role="img" aria-label="${bad} of 3">${marks(bad, 'failure')}</span></span>
      ${isDM ? `<span class="npc-death-save-controls"><button type="button" class="btn btn-sm btn-secondary" data-npc-do="roll"${good >= 3 || bad >= 3 ? ' disabled' : ''}>Roll d20</button><button type="button" class="btn btn-sm btn-secondary" data-npc-do="reset">Reset</button></span>` : ''}
    </div>`;
  }

  function refreshCard(id, message = '', isError = false) {
    const card = cardOf(id);
    const npc = rows.get(id);
    if (!card || !npc) return;
    const active = card.contains(document.activeElement) ? document.activeElement : null;
    const again = active && ['data-npc-hp', 'data-npc-do', 'data-npc-friend', 'data-npc-hp-input', 'data-npc-visible'].find(name => active.hasAttribute(name));
    const selector = again && `[${again}="${CSS.escape(active.getAttribute(again))}"]`;
    card.outerHTML = renderCard(npc);
    const next = cardOf(id);
    measure(next);
    if (selector) next.querySelector(selector)?.focus();
    say(id, message, isError);
  }
  function say(id, message, isError = false) {
    const status = cardOf(id)?.querySelector('.npc-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  /* ---------- Changes on the card ---------- */
  async function change(id, update, message = '') {
    const { error } = await sb.from('npcs').update(update).eq('id', rows.get(id)?.id);
    if (error) { refreshCard(id, `Not saved: ${error.message}`, true); return false; }
    Object.assign(rows.get(id), update);
    refreshCard(id, message);
    return true;
  }
  function setHp(id, value) {
    const npc = rows.get(id);
    const hp = whole(value);
    clearTimeout(hpTimers.get(id));
    if (hp === null) { say(id, 'Enter a whole number of 0 or more.', true); return; }
    const input = cardOf(id).querySelector('[data-npc-hp-input]');
    input.value = hp;
    // Several quick presses become one save.
    hpTimers.set(id, setTimeout(() => {
      hpTimers.delete(id);
      if (hp !== npc.hp) change(id, { hp, ...(hp > 0 ? { death_save_successes: 0, death_save_failures: 0 } : {}) });
    }, 350));
  }
  async function rollDeathSave(id) {
    const npc = rows.get(id);
    const good = Number(npc.death_save_successes) || 0;
    const bad = Number(npc.death_save_failures) || 0;
    const roll = Math.floor(Math.random() * 20) + 1;
    if (roll === 20) {
      await change(id, { hp: 1, death_save_successes: 0, death_save_failures: 0 }, 'Rolled a natural 20: back up with 1 hit point.');
      return;
    }
    const failures = roll === 1 ? 2 : roll < 10 ? 1 : 0;
    const update = { death_save_successes: Math.min(3, good + (failures ? 0 : 1)), death_save_failures: Math.min(3, bad + failures) };
    const result = update.death_save_successes >= 3 ? 'Stable.' : update.death_save_failures >= 3 ? 'Dead.' : '';
    await change(id, update, `Rolled ${roll}: ${roll === 1 ? 'two failures' : failures ? 'a failure' : 'a success'}. ${result}`.trim());
  }
  async function saveFriendship(id, input) {
    const points = whole(input.value);
    if (points === null) { say(id, 'Use a whole number of 0 or more.', true); return; }
    const player = input.dataset.npcFriend;
    const { error } = await sb.from('npc_friendship_points').upsert({ npc_id: id, player_id: player, points, updated_at: new Date().toISOString() }, { onConflict: 'npc_id,player_id' });
    if (error) { say(id, `Not saved: ${error.message}`, true); return; }
    friendship.set(part(id, player), points);
    say(id, 'Friendship points saved.');
  }

  /* ---------- Adding and editing ---------- */
  function renderForm(npc) {
    const id = npc ? key(npc.id) : 'new';
    const used = field => [...rows.values()].map(row => row[field]);
    const field = (name, label, control) => `<div class="form-group"><label for="npc-edit-${name}${['race', 'class', 'faction'].includes(name) ? '-choice' : ''}">${label}</label>${control}</div>`;
    return `<form class="npc-form card" id="npc-form" data-picture="${id}" novalidate>
      <div class="character-edit-bar">
        <h4>${npc ? `Edit ${escapeHtml(npc.name || 'NPC')}` : 'New NPC'}</h4>
        <button type="button" class="btn btn-secondary" data-npc-do="cancel">Cancel</button>
        <button type="submit" class="btn">${npc ? 'Save changes' : 'Add NPC'}</button>
      </div>
      <p class="npc-form-error error-msg" role="alert" hidden></p>
      <div class="npc-form-fields">
        ${field('name', 'Name', `<input type="text" id="npc-edit-name" class="input-field" maxlength="160" value="${escapeHtml(npc?.name || '')}">`)}
        ${field('faction', 'Faction', dndChoice('faction', 'npc-edit-faction', npc ? factionOf(npc) : view.faction, { name: 'Faction', groups: [['', [...new Set([...factions(), 'Other'])]]], custom: 'New faction', placeholder: 'Faction name', empty: 'Choose a faction', maxLength: 120 }))}
        ${field('race', 'Race', dndChoice('npcRace', 'npc-edit-race', npc?.race, { used: used('race'), maxLength: 120 }))}
        ${field('class', 'Class or role', dndChoice('npcClass', 'npc-edit-class', npc?.class, { used: used('class'), maxLength: 120 }))}
        ${field('hp', 'Hit points', `<input type="number" id="npc-edit-hp" class="input-field" min="0" step="1" value="${escapeHtml(npc ? npc.hp ?? '' : 10)}">`)}
      </div>
      <label class="npc-visible"><input type="checkbox" id="npc-edit-visible"${npc?.visible_to_players === false ? '' : ' checked'}> Show to players</label>
      ${renderEditableImageField('npc', id, npc?.image_url || '', 'Picture', 'Shown at the top of the card.')}
      <div class="form-group"><label>Bio, shown on the card</label>${markdownEditor('npc-edit-bio', npc?.bio || '', 5, '', '', { label: 'Bio' })}</div>
      <section class="npc-form-private">
        <h5>Only you see this</h5>
        <div class="form-group"><label>DM notes and secrets</label>${markdownEditor('npc-edit-secret', npc ? secretOf(npc) : '', 4, '', '', { label: 'DM notes and secrets' })}</div>
        <div class="form-group"><label for="npc-edit-milestones">Friendship milestones, one per line</label><textarea id="npc-edit-milestones" class="input-field" rows="3" maxlength="5000">${escapeHtml(npc ? milestonesOf(notes.get(String(npc.id))).join('\n') : '')}</textarea></div>
      </section>
      ${npc ? '<button type="button" class="btn btn-sm btn-secondary npc-delete" data-npc-do="delete">Delete this NPC</button>' : ''}
    </form>`;
  }
  function startEditing(id) {
    if (editing && editing !== id && document.getElementById('npc-form') && !confirm('Leave the NPC you are editing? Unsaved changes will be lost.')) return;
    document.getElementById('npc-form')?.remove();
    editing = id;
    render();
    const form = document.getElementById('npc-form');
    form?.scrollIntoView({ block: 'start' });
    document.getElementById('npc-edit-name')?.focus({ preventScroll: true });
  }
  function stopEditing(id) {
    document.getElementById('npc-form')?.remove();
    editing = '';
    render();
    if (id) cardOf(id)?.scrollIntoView({ block: 'nearest' });
  }
  async function save(form) {
    const npc = editing === 'new' ? null : rows.get(editing);
    const value = name => document.getElementById(`npc-edit-${name}`).value.trim();
    const error = form.querySelector('.npc-form-error');
    const button = form.querySelector('[type="submit"]');
    const fail = message => { error.textContent = message; error.hidden = false; button.disabled = false; error.scrollIntoView({ block: 'center' }); };
    const picture = getEditableImageValue('npc', form.dataset.picture);
    const hp = value('hp') === '' ? null : whole(value('hp'));
    if (!value('name')) return fail('Enter a name.');
    if (!value('faction')) return fail('Choose or enter a faction.');
    if (value('hp') !== '' && hp === null) return fail('Hit points must be a whole number of 0 or more.');
    error.hidden = true;
    button.disabled = true;
    const id = npc ? String(npc.id) : crypto.randomUUID?.() || `npc_${Date.now().toString(36)}`;
    const row = {
      name: value('name'), faction: value('faction'), race: value('race') || null, class: value('class') || null, hp,
      bio: value('bio'), visible_to_players: document.getElementById('npc-edit-visible').checked,
      // A new upload is shrunk first; phone photos are too big for the database.
      image_url: !picture || picture === npc?.image_url ? picture || null : await new Promise(done => compressImageDataUrl(picture, 1200, 0.85, done))
    };
    if (npc && hp > 0) Object.assign(row, { death_save_successes: 0, death_save_failures: 0 });
    const milestones = value('milestones').split(/\r?\n/).map(text => text.trim()).filter(Boolean);
    const secret = value('secret');

    const result = npc ? { error: await updateRow('npcs', npc.id, row) } : await sb.from('npcs').insert({ id, ...row });
    if (result.error) return fail(`Not saved: ${result.error.message}`);
    if (!npc) { editing = id; rows.set(id, { id, ...row }); } // a retry updates the new NPC instead of adding another
    Object.assign(rows.get(id), row);
    if (secret || milestones.length || notes.has(id) || npc?.secret) {
      const { error: notesFailure } = await sb.from('npc_secrets').upsert({ npc_id: id, secret, milestones }, { onConflict: 'npc_id' });
      if (notesFailure) return fail(`The NPC was saved, but your private notes were not: ${notesFailure.message}`);
      // Only once the notes are safe is the old copy, which players could read, cleared.
      if (npc?.secret) await sb.from('npcs').update({ secret: null }).eq('id', npc.id);
    }
    form.remove();
    editing = '';
    await loadNPCs();
    cardOf(id)?.scrollIntoView({ block: 'nearest' });
  }
  async function remove() {
    const npc = rows.get(editing);
    if (!npc || !confirm(`Delete ${npc.name || 'this NPC'}, with their notes and friendship points? This cannot be undone.`)) return;
    const { error } = await sb.from('npcs').delete().eq('id', npc.id);
    if (error) { alert(`Failed to delete NPC: ${error.message}`); return; }
    document.getElementById('npc-form')?.remove();
    editing = '';
    await loadNPCs();
  }

  /* ---------- Events ---------- */
  const idOf = target => target.closest('[data-npc-id]')?.dataset.npcId || '';
  const here = event => container()?.contains(event.target);
  document.addEventListener('input', event => {
    if (event.target.id !== 'npc-search') return;
    view.search = event.target.value;
    filter();
    measure();
  });
  document.addEventListener('click', event => {
    if (!here(event)) return;
    const target = event.target.closest('button');
    if (!target) return;
    const id = idOf(target);
    if (target.dataset.npcFaction !== undefined || target.dataset.npcSeen) {
      if (target.dataset.npcSeen) view.seen = view.seen === target.dataset.npcSeen ? 'all' : target.dataset.npcSeen;
      else view.faction = view.faction === target.dataset.npcFaction ? '' : target.dataset.npcFaction;
      container().querySelectorAll('[data-npc-faction]').forEach(chip => chip.setAttribute('aria-pressed', String(chip.dataset.npcFaction === view.faction)));
      container().querySelectorAll('[data-npc-seen]').forEach(chip => chip.setAttribute('aria-pressed', String(chip.dataset.npcSeen === view.seen)));
      filter();
      measure();
      return;
    }
    if (target.dataset.npcDo === 'bio') {
      const name = part(id, 'bio');
      if (!openParts.delete(name)) openParts.add(name);
      measure(cardOf(id));
      return;
    }
    if (!isDM) return;
    if (target.dataset.npcHp) setHp(id, Math.max(0, (whole(cardOf(id).querySelector('[data-npc-hp-input]').value) || 0) + Number(target.dataset.npcHp)));
    const actions = {
      new: () => startEditing('new'), edit: () => startEditing(id), cancel: () => stopEditing(editing), delete: remove,
      roll: () => { target.disabled = true; rollDeathSave(id); },
      reset: () => change(id, { death_save_successes: 0, death_save_failures: 0 }, 'Death saves reset.')
    };
    actions[target.dataset.npcDo]?.();
  });
  document.addEventListener('change', event => {
    if (!isDM || !here(event)) return;
    const id = idOf(event.target);
    if (event.target.matches('[data-npc-hp-input]')) setHp(id, event.target.value);
    else if (event.target.matches('[data-npc-friend]')) saveFriendship(id, event.target);
    else if (event.target.matches('[data-npc-visible]')) change(id, { visible_to_players: event.target.checked }, event.target.checked ? 'Players can see this NPC.' : 'Hidden from players.');
  });
  document.addEventListener('submit', event => {
    if (event.target.id !== 'npc-form') return;
    event.preventDefault();
    save(event.target);
  });
  document.addEventListener('click', event => {
    const summary = event.target.closest('.npc-group > summary, .npc-part > summary');
    if (!summary || !here(event)) return;
    const details = summary.parentElement;
    const opening = !details.open;
    if (details.dataset.npcGroup !== undefined) {
      if (opening) closedGroups.delete(details.dataset.npcGroup); else closedGroups.add(details.dataset.npcGroup);
      localStorage.setItem('nocturne-npc-closed', JSON.stringify([...closedGroups]));
      requestAnimationFrame(() => measure(details));
    } else {
      const name = part(idOf(details), details.dataset.npcPart);
      if (opening) openParts.add(name); else openParts.delete(name);
    }
  });
  // Bios are measured when the page is first shown and again when the columns change width.
  let width = 0;
  function watch() {
    // Not the plain copy of the page that index.html starts with.
    if (!document.querySelector('#react-root #npc-cards-container')) { setTimeout(watch, 300); return; }
    new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      if (width && loaded) measure();
    }).observe(container());
  }
  watch();

  // Used by the site search.
  window.openNpc = (id, showNotes = false) => {
    Object.assign(view, { search: '', faction: '', seen: 'all' });
    const npc = rows.get(String(id));
    if (!npc) return null;
    closedGroups.delete(factionOf(npc));
    if (showNotes) openParts.add(part(npc.id, 'notes'));
    render();
    return cardOf(id) || document.getElementById('npc-form');
  };
  window.loadNPCs = loadNPCs;
})();

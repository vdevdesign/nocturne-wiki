// Restricted Archives > Party: every player's status, gold, items and classes in one place, for the DM.
// The DM can also give or take gold and mark a character active or inactive. Each player is one row that opens.
(() => {
  let party = null; // { players, loose, failed } from the last load
  let find = '';
  let showInactive = localStorage.getItem('nocturne-party-inactive') === 'yes';
  const open = new Set(); // player ids
  let goldNote = null; // { id, text, error } under the gold form that was used last
  const plural = (count, one, many = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : many}`;
  const text = value => escapeHtml(String(value ?? ''));

  // A table that cannot be read is named on the page, never shown as "none".
  async function load() {
    const failed = [];
    const read = async (name, query) => {
      const { data, error } = await query;
      if (error) { failed.push(`${name} (${error.message})`); return null; }
      return data || [];
    };
    const [profiles, characters, wallets, items, schedules, changes, favours] = await Promise.all([
      read('players', sb.from('profiles').select('id, email, role').order('email')),
      read('characters', readShared('characters', rows => rows.select('*').order('name'))),
      read('gold', sb.from('gold_wallets').select('user_id, balance')),
      read('inventories', sb.from('player_inventories').select('*, loot(*)')),
      read('classes', sb.from('player_course_schedules').select('user_id, schedule')),
      read('class change requests', sb.from('class_change_requests').select('requested_by').eq('status', 'pending')),
      window.SITE_FEATURES.favours ? read('favour requests', sb.from('favour_requests').select('user_id, favour_name').eq('status', 'pending')) : null
    ]);
    const linked = new Set();
    const players = normalizePlayerProfiles(profiles).map(profile => {
      const accounts = [String(profile.id).toLowerCase(), String(profile.email || '').toLowerCase(), String(profile.email || '').split('@')[0].trim().toLowerCase()].filter(Boolean);
      const own = (characters || []).filter(char => getCharacterAccountIds(char).some(id => accounts.includes(id)))
        .sort((a, b) => Number(isCharacterActive(b.activity)) - Number(isCharacterActive(a.activity)));
      own.forEach(char => linked.add(char.id));
      const mine = rows => rows && rows.filter(row => row.user_id === profile.id);
      return {
        id: profile.id,
        name: formatPlayerName(profile.email),
        characters: own,
        active: !own.length || own.some(char => isCharacterActive(char.activity)),
        gold: wallets && (Number(mine(wallets)[0]?.balance) || 0),
        items: items && mine(items).map(row => ({
          name: row.item_name || row.loot?.name || 'Item',
          about: markdownToText(row.item_description ?? row.loot?.description ?? ''),
          value: row.item_value ?? row.loot?.value ?? '',
          quantity: Number(row.quantity ?? 1) || 0
        })).sort((a, b) => a.name.localeCompare(b.name)),
        courses: schedules && window.AcademyCourses.coursesOf(mine(schedules)[0]?.schedule),
        classChange: Boolean(changes?.some(row => row.requested_by === profile.id)),
        favours: favours ? mine(favours).map(row => row.favour_name) : []
      };
    }).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
    return { players, failed, loose: (characters || []).filter(char => !linked.has(char.id)) };
  }

  const countItems = items => items.reduce((sum, item) => sum + item.quantity, 0);
  const itemMatches = (item, words) => words.every(word => `${item.name} ${item.about}`.toLowerCase().includes(word));
  const playerMatches = (player, words) => {
    const facts = [player.name, ...player.characters.flatMap(char => [char.name, char.race, char.class, getCharacterHouse(char)]), ...(player.courses || []).map(course => course.name)].join(' ').toLowerCase();
    return words.every(word => facts.includes(word));
  };

  function row(player, words) {
    const char = player.characters[0];
    const house = getCharacterHouse(char);
    const major = player.courses?.find(course => course.major);
    const foundItems = words.length ? (player.items || []).filter(item => itemMatches(item, words)) : [];
    const pendingPicture = player.characters.some(hasPendingCharacterImage);
    const waiting = [
      player.classChange ? ['Class change to review', 'classes'] : null,
      player.favours.length ? [`Favour asked: ${player.favours.join(', ')}`, 'favours'] : null,
      pendingPicture ? ['Picture to approve', 'character'] : null
    ].filter(Boolean);
    const about = char ? [char.name, char.race, char.class].filter(value => String(value ?? '').trim()).join(' · ') : 'No character yet';
    const picture = char?.image_url ? `<img src="${text(char.image_url)}" alt="" />`
      : house ? `<img class="crest" src="assets/house-${house.toLowerCase()}.png" alt="" />` : '<i aria-hidden="true">✦</i>';
    const tags = [
      !player.active ? '<span class="player-tag alert">Inactive</span>' : '',
      char && char.visible_to_players === false ? '<span class="player-tag alert">Hidden</span>' : '',
      waiting.length ? `<span class="player-tag party-waiting">${waiting.length} waiting for you</span>` : ''
    ].join('');
    // While searching, a row opens by itself when the match is inside its bag.
    const isOpen = words.length ? foundItems.length > 0 || open.has(player.id) : open.has(player.id);
    return `<details class="party-player${player.active ? '' : ' inactive'}" data-player="${text(player.id)}" ${isOpen ? 'open' : ''}>
      <summary>
        <span class="party-picture">${picture}</span>
        <span class="party-who"><strong>${text(player.name)}</strong><span>${text(about)}</span>${tags ? `<span class="player-tags">${tags}</span>` : ''}</span>
        <span class="party-fact"><b>${player.gold == null ? '—' : player.gold.toLocaleString()}</b><small>gold</small></span>
        <span class="party-fact"><b>${player.items ? countItems(player.items).toLocaleString() : '—'}</b><small>${player.items && countItems(player.items) === 1 ? 'item' : 'items'}</small></span>
        <span class="party-major"><small>Major</small>${major ? text(major.name) : player.courses ? 'Not chosen' : '—'}</span>
      </summary>
      <div class="party-inside">
        ${waiting.length ? `<ul class="party-todo">${waiting.map(([label, target]) => `<li>${text(label)} <button type="button" data-party-go="${target}">Open</button></li>`).join('')}</ul>` : ''}
        <div class="party-part"><h4>Inventory</h4>${!player.items ? '<p>Could not be loaded.</p>' : player.items.length ? `<ul class="party-items">${player.items.map(item => `
          <li${foundItems.includes(item) ? ' class="found"' : ''}><span><strong>${text(item.name)}</strong>${item.quantity === 1 ? '' : ` ×${item.quantity}`}${item.about ? `<small>${text(item.about)}</small>` : ''}</span>${item.value ? `<em>${text(item.value)}</em>` : ''}</li>`).join('')}</ul>` : '<p>Carrying nothing.</p>'}</div>
        <div class="party-part"><h4>Classes</h4>${!player.courses ? '<p>Could not be loaded.</p>' : player.courses.length ? `<ul class="party-courses">${player.courses.map(course => `<li><strong>${text(course.name)}${course.major ? ' (major)' : ''}</strong><small>${text(course.perk)}</small></li>`).join('')}</ul>` : '<p>No classes chosen yet.</p>'}</div>
        ${player.characters.length > 1 ? `<p class="party-others">Also plays ${player.characters.slice(1).map(other => text(other.name || 'Unnamed')).join(', ')}.</p>` : ''}
        ${player.gold == null ? '' : `<form class="party-gold" data-party-gold>
          <label>Gold <input class="input-field" type="number" name="amount" min="1" max="100000" step="1" inputmode="numeric" required /></label>
          <button class="btn btn-sm" type="submit" value="give">Give</button>
          <button class="btn btn-sm btn-secondary" type="submit" value="take">Take</button>
          <span role="status" class="${goldNote?.id === player.id && goldNote.error ? 'error-msg' : ''}">${goldNote?.id === player.id ? text(goldNote.text) : ''}</span>
        </form>`}
        <div class="party-actions">
          ${char ? '<button class="btn btn-sm" type="button" data-party-go="character">Open character</button>' : ''}
          ${player.active ? '<button class="btn btn-sm" type="button" data-party-go="inventory">Manage inventory</button>' : ''}
          ${player.characters.length === 1 ? `<button class="btn btn-sm btn-secondary" type="button" data-party-go="activity">Mark ${player.active ? 'inactive' : 'active'}</button>` : ''}
        </div>
      </div>
    </details>`;
  }

  function draw() {
    const list = document.getElementById('party-list');
    if (!list || !party) return;
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    const pool = party.players.filter(player => showInactive || player.active);
    const shown = words.length ? pool.filter(player => playerMatches(player, words) || (player.items || []).some(item => itemMatches(item, words))) : pool;
    const total = pick => (pool.some(player => pick(player) == null) ? '—' : pool.reduce((sum, player) => sum + pick(player), 0).toLocaleString());
    const waiting = pool.reduce((sum, player) => sum + Number(player.classChange) + player.favours.length + Number(player.characters.some(hasPendingCharacterImage)), 0);
    document.getElementById('party-totals').innerHTML = [
      [pool.length.toLocaleString(), pool.length === 1 ? 'player' : 'players'],
      [total(player => player.gold), 'gold between them'],
      [total(player => player.items && countItems(player.items)), 'items carried'],
      [waiting.toLocaleString(), 'waiting for you']
    ].map(([number, label]) => `<div><strong>${number}</strong><span>${label}</span></div>`).join('');
    const inactive = party.players.filter(player => !player.active).length;
    document.getElementById('party-inactive').hidden = !inactive;
    document.getElementById('party-inactive-count').textContent = `Show ${plural(inactive, 'inactive player')}`;
    document.getElementById('party-failed').innerHTML = party.failed.length ? `Could not load ${party.failed.map(text).join('; ')}.` : '';
    list.innerHTML = shown.map(player => row(player, words)).join('')
      || `<p class="empty-note">${words.length ? 'No player or item matches that.' : party.players.length ? 'No active players.' : 'No players have signed up yet.'}</p>`;
    document.getElementById('party-loose').textContent = party.loose.length
      ? `Not linked to any account: ${party.loose.map(char => char.name || 'Unnamed').join(', ')}.` : '';
  }

  async function refresh() {
    const fresh = await load();
    party = fresh;
    draw();
  }

  async function openPartyOverview() {
    const container = document.getElementById('restricted-container');
    if (!isDM || !container) return;
    find = '';
    goldNote = null;
    party = null;
    container.innerHTML = `
      ${renderRestrictedNavigation('party')}
      <h3 class="party-title">Party</h3>
      <div id="party-totals" class="party-totals"></div>
      <div class="party-toolbar">
        <input id="party-find" class="input-field" type="search" placeholder="Find a player, item or class" aria-label="Find a player, item or class" autocomplete="off" />
        <label id="party-inactive" hidden><input type="checkbox" ${showInactive ? 'checked' : ''} /> <span id="party-inactive-count"></span></label>
      </div>
      <p id="party-failed" class="error-msg" role="alert"></p>
      <div id="party-list"><p class="empty-note">Gathering the party…</p></div>
      <p id="party-loose" class="party-loose"></p>`;
    await refresh();
  }
  window.openPartyOverview = openPartyOverview;

  document.addEventListener('input', event => {
    if (event.target.id !== 'party-find') return;
    find = event.target.value.trim();
    draw();
  });
  document.addEventListener('change', event => {
    if (!event.target.closest?.('#party-inactive')) return;
    showInactive = event.target.checked;
    localStorage.setItem('nocturne-party-inactive', showInactive ? 'yes' : 'no');
    draw();
  });
  document.addEventListener('submit', async event => {
    const form = event.target.closest?.('[data-party-gold]');
    if (!form) return;
    event.preventDefault();
    const player = party?.players.find(entry => entry.id === form.closest('.party-player').dataset.player);
    if (!isDM || !player) return;
    const amount = Number(form.elements.amount.value);
    const take = event.submitter?.value === 'take';
    form.querySelectorAll('button').forEach(button => { button.disabled = true; });
    const { data, error } = await sb.rpc('adjust_player_gold', { p_user: player.id, p_amount: take ? -amount : amount });
    if (error) {
      goldNote = { id: player.id, error: true, text: error.code === 'PGRST202' ? 'Run supabase-gold-adjustments.sql in the Supabase SQL editor first, then try again.' : error.message };
    } else {
      player.gold = data;
      goldNote = { id: player.id, text: `${take ? 'Took' : 'Gave'} ${amount.toLocaleString()} gold. ${player.name} now has ${data.toLocaleString()}.` };
    }
    open.add(player.id);
    draw();
    const input = [...document.querySelectorAll('.party-player')].find(entry => entry.dataset.player === player.id)?.querySelector('[name="amount"]');
    if (input && error) input.value = amount;
    input?.focus();
  });
  document.addEventListener('click', async event => {
    const summary = event.target.closest?.('.party-player > summary');
    if (summary) { // the row has not changed yet
      const id = summary.parentElement.dataset.player;
      if (summary.parentElement.open) open.delete(id); else open.add(id);
      return;
    }
    const button = event.target.closest?.('[data-party-go]');
    if (!button || !isDM) return;
    const player = party?.players.find(entry => entry.id === button.closest('.party-player').dataset.player);
    const char = player?.characters.find(hasPendingCharacterImage) || player?.characters[0];
    const target = button.dataset.partyGo;
    if (target === 'classes') window.navigateTo('classes', true);
    if (target === 'favours') window.navigateTo('favours', true);
    if (target === 'character') { window.navigateTo('characters', true); openCharacterInfo(char.id); }
    if (target === 'inventory') {
      localStorage.setItem('nocturne-dm-inventory-view', player.id);
      window.navigateTo('loot', true);
      loadLoot();
    }
    if (target === 'activity') {
      button.disabled = true;
      open.add(player.id);
      if (player.active && !showInactive) { // keep the row in sight, so it can be undone
        showInactive = true;
        document.querySelector('#party-inactive input').checked = true;
      }
      await setCharacterActivity(char.id, player.active ? 'inactive' : 'active', typeof char.activity === 'boolean');
      await refresh();
    }
  });
})();

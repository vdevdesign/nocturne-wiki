// Starred messages in Session Chat: the star on each message and the Starred list.
// Stars are copies kept by supabase-starred-messages.sql, so they outlive the chat they came from.
(function () {
  const CHANGED = 'nocturne-stars-changed';
  const OPEN = 'nocturne-open-starred';
  const STAR = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.1 6.6 20l1.1-6.1-4.5-4.3 6.1-.8Z"/></svg>';
  let starred = [];
  let error = '';
  let request = 0;
  let channel = null;
  const pending = new Set();

  const offline = () => window.currentUserId === 'dev-user';
  const isStarred = id => starred.some(item => item.message_id === String(id));
  const explain = problem => (['42P01', 'PGRST202', 'PGRST205'].includes(problem.code)
    ? 'Starred messages are not set up yet. The DM needs to run supabase-starred-messages.sql in the Supabase SQL editor.'
    : problem.message);

  function paint(row) {
    const button = row.querySelector('.chat-msg-star-btn');
    if (!button) return;
    const on = isStarred(button.dataset.messageId);
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? 'Remove from your starred messages' : 'Star this message';
  }

  function changed() {
    document.querySelectorAll('#chatMessages .chat-msg-row').forEach(paint);
    window.dispatchEvent(new CustomEvent(CHANGED));
  }

  async function load() {
    const userId = window.currentUserId;
    if (!userId || offline()) return;
    const current = ++request;
    const { data, error: problem } = await sb.from('message_stars')
      .select('starred_at, starred_by, starred_by_name, message:starred_messages(*)')
      .eq('user_id', userId).order('starred_at', { ascending: false });
    if (current !== request) return;
    error = problem ? `Could not load your starred messages: ${explain(problem)}` : '';
    if (!problem) starred = data.filter(row => row.message).map(({ message, ...star }) => ({ ...message, ...star }));
    changed();
  }

  async function toggle(id) {
    if (pending.has(id)) return;
    const on = isStarred(id);
    if (offline()) {
      const row = document.getElementById(`msg-${id}`);
      const gif = row?.querySelector('img.chat-gif-message');
      starred = on ? starred.filter(item => item.message_id !== id) : [{
        message_id: id, session_id: 'dev_preview', sender_name: row?.dataset.senderName || '',
        content: gif ? `[gif] ${gif.getAttribute('src')}` : row?.querySelector('.chat-msg-text > span')?.textContent || '',
        sent_at: new Date().toISOString(), starred_by: 'dev-user'
      }, ...starred];
      changed();
      return;
    }
    pending.add(id);
    const { error: problem } = await sb.rpc(on ? 'unstar_message' : 'star_message', { p_message_id: id });
    pending.delete(id);
    if (problem) { window.alert(`Could not ${on ? 'remove' : 'star'} that message: ${explain(problem)}`); return; }
    await load();
  }

  function reset() {
    request += 1;
    starred = [];
    error = '';
    if (channel) { sb.removeChannel(channel); channel = null; }
    changed();
    const userId = window.currentUserId;
    if (!userId || offline()) return;
    load();
    channel = sb.channel(`stars-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_stars', filter: `user_id=eq.${userId}` }, load)
      .subscribe();
  }

  window.addEventListener('nocturne-auth-changed', reset);
  document.addEventListener('click', event => {
    const button = event.target.closest?.('.chat-msg-star-btn');
    if (button) toggle(button.dataset.messageId);
  });
  if (window.currentUserId) reset();

  window.ChatStars = {
    paint,
    button: id => `<button class="chat-msg-star-btn" type="button" data-message-id="${escapeHtml(String(id))}" aria-label="Star message" aria-pressed="false">${STAR}</button>`,
    open: () => window.dispatchEvent(new CustomEvent(OPEN))
  };

  function StarredMessage({ item }) {
    const { text, media } = window.renderChatContent(item.content);
    const mine = item.starred_by === window.currentUserId;
    const sent = item.sent_at ? new Date(item.sent_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
    return (
      <li className={item.is_whisper ? 'whisper' : undefined}>
        <div className="starred-head">
          <strong>{item.sender_name}</strong>
          {item.is_whisper ? <span>whispered to {item.recipient_name || 'a player'}</span> : null}
          <button type="button" onClick={() => toggle(item.message_id)} aria-label={`Remove message from ${item.sender_name}`}>Remove</button>
        </div>
        <div className="starred-text" dangerouslySetInnerHTML={{ __html: media || text }} />
        <p>{[item.session_id.replace(/_/g, ' '), sent, !mine && item.starred_by_name && `Starred by ${item.starred_by_name}`].filter(Boolean).join(' · ')}</p>
      </li>
    );
  }

  window.StarredMessagesDialog = function StarredMessagesDialog() {
    const [, refresh] = React.useReducer(count => count + 1, 0);
    const dialog = React.useRef(null);
    React.useEffect(() => {
      function open() {
        if (!dialog.current.open) dialog.current.showModal();
        load();
      }
      const close = () => dialog.current?.close();
      window.addEventListener(CHANGED, refresh);
      window.addEventListener(OPEN, open);
      window.addEventListener('nocturne-auth-changed', close);
      return () => {
        window.removeEventListener(CHANGED, refresh);
        window.removeEventListener(OPEN, open);
        window.removeEventListener('nocturne-auth-changed', close);
      };
    }, []);

    return (
      <dialog className="profile-dialog" ref={dialog} aria-labelledby="starred-title"
        onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); /* it would also leave the chat page */ }}
        onMouseDown={event => { if (event.target === event.currentTarget) dialog.current.close(); }}>
        <div className="profile-card starred-card">
          <button className="profile-close" type="button" aria-label="Close starred messages" onClick={() => dialog.current.close()}>×</button>
          <h3 id="starred-title">Starred messages</h3>
          {error ? <p className="error-msg" role="alert">{error}</p> : null}
          {starred.length ? <ul className="starred-list">{starred.map(item => <StarredMessage key={item.message_id} item={item} />)}</ul>
            : error ? null : <p className="empty-note">Nothing starred yet. Choose the star on any message to keep it here, even if its chat is deleted.</p>}
        </div>
      </dialog>
    );
  };
})();

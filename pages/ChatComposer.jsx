// The Session Chat message box: a field that grows upward as you type, and the whisper picker.
// While a whisper target is set, everything sent from chat goes only to that player (see
// chatRecipientFields in index.html).
(() => {
  const CHANGED = 'nocturne-whisper-changed';
  window.chatWhisperTarget = null;

  window.setChatWhisperTarget = function (target) {
    window.chatWhisperTarget = target;
    window.dispatchEvent(new CustomEvent(CHANGED));
    if (target) document.getElementById('chatInput')?.focus();
  };

  function useWhisperTarget() {
    const [target, setTarget] = React.useState(window.chatWhisperTarget);
    React.useEffect(() => {
      const sync = () => setTarget(window.chatWhisperTarget);
      window.addEventListener(CHANGED, sync);
      return () => window.removeEventListener(CHANGED, sync);
    }, []);
    return target;
  }

  function accountName(profile) {
    if (String(profile.role || '').trim().toLowerCase() === 'dm') return 'DM';
    const username = String(profile.email || '').split('@')[0];
    return username.charAt(0).toUpperCase() + username.slice(1);
  }

  // Sizes the field to its text. It sits at the bottom of the chat, so it grows upward.
  window.fitChatInput = function () {
    const input = document.getElementById('chatInput');
    if (!input) return;
    const log = document.getElementById('chatMessages');
    const atBottom = log && log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    input.style.height = '';
    if (input.value && input.scrollHeight > input.clientHeight) {
      input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`;
    }
    if (atBottom) log.scrollTop = log.scrollHeight;
  };
  window.addEventListener('resize', () => window.fitChatInput());

  window.ChatComposer = function ChatComposer() {
    const target = useWhisperTarget();
    React.useEffect(() => {
      const clear = () => window.setChatWhisperTarget(null);
      window.addEventListener('nocturne-auth-changed', clear);
      return () => window.removeEventListener('nocturne-auth-changed', clear);
    }, []);

    function onKeyDown(event) {
      if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.currentTarget.form.requestSubmit();
    }

    return (
      <div className="chat-composer">
        {target ? (
          <div className="chat-whisper-chip" role="status">
            <span>Whispering to <strong>{target.name}</strong></span>
            <button type="button" aria-label={`Stop whispering to ${target.name}`} title="Back to everyone" onClick={() => window.setChatWhisperTarget(null)}>×</button>
          </div>
        ) : null}
        <textarea id="chatInput" className="input-control" rows={1} aria-label="Message" placeholder="Type /help for chat commands..." disabled onInput={() => window.fitChatInput()} onKeyDown={onKeyDown} />
      </div>
    );
  };

  window.ChatWhisperButton = function ChatWhisperButton() {
    const [open, setOpen] = React.useState(false);
    const [people, setPeople] = React.useState(null);
    const [error, setError] = React.useState('');
    const [canType, setCanType] = React.useState(window.__chatCanType === true);
    const root = React.useRef(null);
    const button = React.useRef(null);
    const target = useWhisperTarget();

    React.useEffect(() => {
      function sync() {
        setCanType(window.__chatCanType === true);
        if (!window.__chatCanType) setOpen(false);
      }
      window.addEventListener('nocturne-chat-state', sync);
      return () => window.removeEventListener('nocturne-chat-state', sync);
    }, []);

    React.useEffect(() => {
      if (!open) return undefined;
      let active = true;
      setPeople(null);
      setError('');
      Promise.all([sb.from('profiles').select('id, email, role').order('email'), window.loadInactivePlayers()]).then(([result]) => {
        if (!active) return;
        if (result.error) {
          setError(`Could not load players: ${result.error.message}`);
          return;
        }
        setPeople(result.data
          .filter(profile => profile.id !== window.currentUserId && profile.email
            && (String(profile.role || '').trim().toLowerCase() === 'dm' || window.isActivePlayer(profile)))
          .map(profile => ({ id: profile.id, name: accountName(profile) })));
      });
      function onPointerDown(event) {
        if (!root.current?.contains(event.target)) setOpen(false);
      }
      function onKeyDown(event) {
        if (event.key !== 'Escape') return;
        event.stopPropagation(); // Escape also leaves the chat page.
        setOpen(false);
        button.current?.focus();
      }
      document.addEventListener('pointerdown', onPointerDown);
      document.addEventListener('keydown', onKeyDown, true);
      return () => {
        active = false;
        document.removeEventListener('pointerdown', onPointerDown);
        document.removeEventListener('keydown', onKeyDown, true);
      };
    }, [open]);

    function toggle() {
      window.toggleEmojiPanel(false);
      window.toggleGifPanel(false);
      setOpen(!open);
    }

    function choose(person) {
      setOpen(false);
      window.setChatWhisperTarget(person);
    }

    return (
      <span className="chat-whisper-anchor" ref={root}>
        <button ref={button} id="chatWhisperBtn" className={`chat-emoji-btn${target ? ' active' : ''}`} type="button" title="Whisper to a player" aria-label="Choose a player to whisper to" aria-expanded={open} disabled={!canType} onClick={toggle}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 5h16v11h-8l-4.5 4v-4H4z" />
            <rect x="9.3" y="9.8" width="5.4" height="3.7" rx=".7" />
            <path d="M10.5 9.8V8.9a1.5 1.5 0 0 1 3 0v.9" />
          </svg>
        </button>
        {open ? (
          <div className="chat-whisper-menu" role="group" aria-label="Whisper to">
            <p>Whisper to</p>
            {error ? <p className="error-msg" role="alert">{error}</p> : null}
            {!error && !people ? <p>Loading players...</p> : null}
            {people && !people.length ? <p>No other players yet.</p> : null}
            {target ? <button type="button" onClick={() => choose(null)}>Everyone (stop whispering)</button> : null}
            {(people || []).map(person => (
              <button type="button" key={person.id} aria-pressed={target?.id === person.id} onClick={() => choose(person)}>{person.name}</button>
            ))}
          </div>
        ) : null}
      </span>
    );
  };
})();

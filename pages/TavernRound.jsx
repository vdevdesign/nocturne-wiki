// The round button in Session Chat: buy everyone a drink with a toast. Prices are in tavern_drinks.
window.ChatRoundButton = function ChatRoundButton() {
  const [open, setOpen] = React.useState(false);
  const [drinks, setDrinks] = React.useState(null);
  const [balance, setBalance] = React.useState(0);
  const [choice, setChoice] = React.useState('');
  const [toast, setToast] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [canType, setCanType] = React.useState(window.__chatCanType === true);
  const root = React.useRef(null);
  const button = React.useRef(null);
  const isDM = window.currentUserIsDM === true;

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
    setError('');
    Promise.all([
      sb.from('tavern_drinks').select('*').order('sort'),
      sb.from('gold_wallets').select('balance').eq('user_id', window.currentUserId).maybeSingle()
    ]).then(([menu, wallet]) => {
      if (!active) return;
      if (menu.error) {
        setError(['42P01', 'PGRST205'].includes(menu.error.code)
          ? 'The tavern is not open yet. The DM needs to run supabase-gold-market.sql.'
          : menu.error.message);
        return;
      }
      setDrinks(menu.data);
      setBalance(wallet.data?.balance || 0);
      setChoice(current => current || menu.data[0]?.id || '');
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

  const picked = drinks?.find(drink => drink.id === choice);
  const short = picked && !isDM ? Math.max(0, picked.price - balance) : 0;

  async function buy() {
    if (busy || !picked || short) return;
    setBusy(true);
    setError('');
    const { data, error: failure } = await sb.rpc('buy_tavern_round', {
      p_session_id: window.getCurrentChatSession(), p_drink_id: picked.id, p_toast: toast
    });
    setBusy(false);
    if (failure) {
      setError(failure.message);
      return;
    }
    window.showChatMessage(data.message);
    setToast('');
    setOpen(false);
  }

  return (
    <span className="chat-whisper-anchor" ref={root}>
      <button ref={button} id="chatRoundBtn" className="chat-emoji-btn" type="button" title="Buy a round" aria-label="Buy everyone a round" aria-expanded={open} disabled={!canType} onClick={toggle}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 9h11v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z" /><path d="M16 11h2a2 2 0 0 1 2 2v2a3 3 0 0 1-3 3h-1" /><path d="M8.500 12.500v5M12.500 12.500v5" /><path d="M5 9a2.500 2.500 0 0 1 1-4.500 3.500 3.500 0 0 1 6.300-1A2.800 2.800 0 0 1 16 9" />
        </svg>
      </button>
      {open ? (
        // Not a form: this sits inside the chat form.
        <div className="chat-whisper-menu round-menu" role="group" aria-label="Buy everyone a round">
          <p>Buy everyone a round{isDM ? '' : `. You have ${balance} gold.`}</p>
          {(drinks || []).map(drink => (
            <button type="button" key={drink.id} aria-pressed={choice === drink.id} onClick={() => setChoice(drink.id)}>
              <span dangerouslySetInnerHTML={{ __html: window.ChatFlourish.mug(drink.id) }} />{drink.name}<b>{isDM ? 'Free' : `${drink.price} gold`}</b>
            </button>
          ))}
          {drinks ? (
            <>
              <input className="input-control" type="text" maxLength={100} value={toast} aria-label="Toast" placeholder="To everyone here."
                onChange={event => setToast(event.target.value)}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); buy(); } }} />
              <button className="btn round-buy" type="button" disabled={busy || !picked || short > 0} onClick={buy}>{busy ? 'Pouring...' : short ? `You need ${short} more gold` : 'Raise a toast'}</button>
            </>
          ) : null}
          {!drinks && !error ? <p>Finding the barkeep...</p> : null}
          {error ? <p className="error-msg" role="alert">{error}</p> : null}
        </div>
      ) : null}
    </span>
  );
};

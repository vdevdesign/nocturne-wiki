// DM Favours: players spend gold to ask the DM for something in the story. Gold is taken when they ask
// and comes back if the DM declines. The DM answers here or from DM Controls.
(() => {
  const CHANGED = 'nocturne-favours-changed';
  const STATUS = { pending: 'Waiting for the DM', granted: 'Granted', declined: 'Declined, gold returned', withdrawn: 'Withdrawn, gold returned' };
  let state = { ready: false, error: '', menu: [], requests: [], balance: 0 };
  let channel = null;

  async function loadFavours() {
    const userId = window.currentUserId;
    if (!userId || userId === 'dev-user') return;
    const [menu, requests, wallet] = await Promise.all([
      sb.from('dm_favours').select('*').order('sort'),
      sb.from('favour_requests').select('*').order('created_at', { ascending: false }).limit(60),
      sb.from('gold_wallets').select('balance').eq('user_id', userId).maybeSingle()
    ]);
    if (userId !== window.currentUserId) return;
    const error = menu.error || requests.error;
    state = {
      ready: true, menu: menu.data || [], requests: requests.data || [], balance: wallet.data?.balance || 0,
      error: !error ? '' : ['42P01', 'PGRST205'].includes(error.code)
        ? 'Favours are not set up yet. The DM needs to run supabase-gold-market.sql in the Supabase SQL editor.'
        : `Favours could not load: ${error.message}`
    };
    window.dispatchEvent(new CustomEvent(CHANGED));
    if (error || channel) return;
    channel = sb.channel('favours-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'favour_requests' }, loadFavours)
      .subscribe();
  }
  window.loadFavours = loadFavours;
  window.addEventListener('nocturne-auth-changed', () => {
    state = { ready: false, error: '', menu: [], requests: [], balance: 0 };
    window.dispatchEvent(new CustomEvent(CHANGED));
    loadFavours();
  });
  if (window.currentUserId) loadFavours();

  window.useFavours = function useFavours() {
    const [value, setValue] = React.useState(state);
    React.useEffect(() => {
      const sync = () => setValue(state);
      sync();
      window.addEventListener(CHANGED, sync);
      return () => window.removeEventListener(CHANGED, sync);
    }, []);
    return value;
  };

  async function resolve(request, grant, reply) {
    const { error } = await sb.rpc('resolve_favour', { p_request_id: request.id, p_grant: grant, p_reply: reply });
    await loadFavours();
    return error;
  }

  // Used here and in DM Controls.
  window.FavourAnswer = function FavourAnswer({ request }) {
    const [reply, setReply] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState('');
    async function answer(grant) {
      setBusy(true);
      const failure = await resolve(request, grant, reply);
      if (failure) { setError(failure.message); setBusy(false); }
    }
    return (
      <article className="favour-request">
        <h4>{request.player_name}: {request.favour_name} <small>{request.price} gold</small></h4>
        {request.note ? <Markdown text={request.note} /> : null}
        <RichText compact rows={2} maxLength={1000} value={reply} label={`Reply to ${request.player_name}`} placeholder="Reply (optional)" onChange={setReply} />
        <div>
          <button className="btn btn-sm" type="button" disabled={busy} onClick={() => answer(true)}>Grant</button>
          <button className="btn btn-sm btn-secondary" type="button" disabled={busy} onClick={() => answer(false)}>Decline and refund</button>
        </div>
        {error ? <p className="error-msg" role="alert">{error}</p> : null}
      </article>
    );
  };

  function Request({ request, isDM }) {
    const [error, setError] = React.useState('');
    return (
      <li className={`favour-past ${request.status}`}>
        <h4>{isDM ? `${request.player_name}: ` : ''}{request.favour_name} <small>{STATUS[request.status]}</small></h4>
        {request.note ? <Markdown text={request.note} /> : null}
        {request.reply ? <blockquote><Markdown text={request.reply} /></blockquote> : null}
        {request.status === 'pending' && !isDM ? (
          <button className="btn btn-sm btn-secondary" type="button" onClick={async () => setError((await resolve(request, false, ''))?.message || '')}>Withdraw and get {request.price} gold back</button>
        ) : null}
        {error ? <p className="error-msg" role="alert">{error}</p> : null}
      </li>
    );
  }

  window.FavoursPage = function FavoursPage() {
    const data = window.useFavours();
    const [picked, setPicked] = React.useState('');
    const [note, setNote] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState('');
    const isDM = window.currentUserIsDM === true;
    const waiting = data.requests.filter(request => request.status === 'pending');

    async function ask(event) {
      event.preventDefault();
      setBusy(true);
      setError('');
      const { error: failure } = await sb.rpc('request_favour', { p_favour_id: picked, p_note: note });
      if (failure) setError(failure.message);
      else { setPicked(''); setNote(''); }
      await loadFavours();
      setBusy(false);
    }

    let body = <p className="empty-note">Asking around...</p>;
    if (data.ready && data.error) body = <p className="error-msg" role="alert">{data.error}</p>;
    else if (data.ready) {
      body = (
        <>
          {isDM ? (
            <>
              <h3>Waiting for you</h3>
              {waiting.length ? <div className="favour-queue">{waiting.map(request => <FavourAnswer key={request.id} request={request} />)}</div> : <p className="empty-note">Nobody is asking for anything.</p>}
            </>
          ) : (
            <>
              <p className="market-purse inline">Your gold<strong>{data.balance}</strong></p>
              {waiting.length ? <p className="games-note">You can ask for another favour once the DM has answered this one.</p> : null}
              <ul className="favour-menu">
                {data.menu.map(favour => {
                  const short = Math.max(0, favour.price - data.balance);
                  return (
                    <li key={favour.id}>
                      <div><h4>{favour.name}</h4><p>{favour.blurb}</p></div>
                      <div className="market-price">
                        <strong>{favour.price}<span> gold</span></strong>
                        {waiting.length || picked === favour.id ? null : <button className="btn" type="button" disabled={short > 0} onClick={() => { setPicked(favour.id); setNote(''); setError(''); }} aria-label={`Ask for ${favour.name}`}>{short ? `Need ${short} more` : 'Ask'}</button>}
                      </div>
                      {picked === favour.id && !waiting.length ? (
                        <form onSubmit={ask}>
                          <div className="market-field"><span>{favour.ask}</span><RichText compact autoFocus rows={3} maxLength={500} label={favour.ask} value={note} onChange={setNote} /></div>
                          {error ? <p className="error-msg" role="alert">{error}</p> : null}
                          <div className="market-editor-actions">
                            <button className="btn" type="submit" disabled={busy || note.length > 500}>{busy ? 'Asking...' : `Ask for ${favour.price} gold`}</button>
                            <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setPicked('')}>Cancel</button>
                          </div>
                        </form>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {data.requests.length > (isDM ? waiting.length : 0) ? (
            <>
              <h3>{isDM ? 'Answered' : 'Your requests'}</h3>
              <ul className="favour-history">{data.requests.filter(request => !isDM || request.status !== 'pending').map(request => <Request key={request.id} request={request} isDM={isDM} />)}</ul>
            </>
          ) : null}
        </>
      );
    }
    return (
      <PageSection id="favours" title="DM Favours" subtitle={isDM ? 'Players spend gold on these. Declining one returns the gold.' : 'Spend gold to nudge the story. If the DM says no, you get it all back.'}>
        {body}
      </PageSection>
    );
  };
})();

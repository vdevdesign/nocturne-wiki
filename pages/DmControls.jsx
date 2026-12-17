// DM Controls: a button in the top-right bar (see SiteSearch.jsx), shown only to the DM. While the DM is
// previewing the site as a player, "Exit preview" takes its place.
// Holds the party's location (which realm shops are open), favour requests, long rests and whether new
// players can sign up (supabase-signups.sql).
// Long rests are recorded in the database (supabase-potions.sql), which works out what each one resets.
window.DmControls = function DmControls() {
  const [isDM, setIsDM] = React.useState(false);
  const [previewing, setPreviewing] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [lastRest, setLastRest] = React.useState(null);
  const [status, setStatus] = React.useState(null);
  const [signups, setSignups] = React.useState(null); // null until known
  const root = React.useRef(null);
  const toggle = React.useRef(null);
  const market = window.useMarket();
  const favours = window.useFavours();
  const waiting = favours.requests.filter(request => request.status === 'pending');

  React.useEffect(() => {
    function sync() {
      const dm = window.currentUserIsDM === true && Boolean(window.currentUserId);
      setIsDM(dm);
      const preview = window.previewAsPlayer === true && Boolean(window.currentUserId);
      setPreviewing(preview);
      document.documentElement.classList.toggle('has-dm-controls', dm || preview);
      if (!dm) setOpen(false);
    }
    sync();
    window.addEventListener('nocturne-auth-changed', sync);
    return () => window.removeEventListener('nocturne-auth-changed', sync);
  }, []);

  React.useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setConfirming(false);
    setStatus(null);
    sb.from('long_rests').select('rested_at').order('id', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => { if (active) setLastRest(data?.rested_at || null); });
    sb.rpc('signups_open').then(({ data, error }) => {
      if (active) setSignups(error ? { error: error.code === 'PGRST202' ? 'Run supabase-signups.sql in the Supabase SQL editor to use this.' : error.message } : { open: data });
    });
    function onPointerDown(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function declareRest() {
    if (!confirming) {
      setStatus(null);
      setConfirming(true);
      return;
    }
    setBusy(true);
    const { data, error } = await sb.rpc('declare_long_rest');
    if (error) {
      const missing = error.code === 'PGRST202';
      setStatus({ isError: true, text: missing ? 'Run supabase-potions.sql in the Supabase SQL editor first.' : error.message });
    } else {
      setLastRest(data.rested_at);
      setStatus({ text: 'Long rest recorded. Potion crafting and shop stock are reset.' });
      window.dispatchEvent(new CustomEvent('nocturne-long-rest'));
    }
    setConfirming(false);
    setBusy(false);
  }

  async function changeSignups(allow) {
    setBusy(true);
    const { data, error } = await sb.rpc('set_signups_open', { p_open: allow });
    if (error) setStatus({ isError: true, text: `Sign-ups were not changed: ${error.message}` });
    else {
      setSignups({ open: data });
      setStatus({ text: data ? 'Sign-ups are open.' : 'Sign-ups are closed.' });
    }
    setBusy(false);
  }

  if (previewing) {
    return (
      <div className="dm-controls">
        <button className="dm-controls-toggle" type="button" onClick={() => window.setPlayerPreview(false)}>Exit preview</button>
      </div>
    );
  }
  if (!isDM) return null;
  return (
    <div className="dm-controls" ref={root}>
      <button className="dm-controls-toggle" type="button" ref={toggle} aria-expanded={open} aria-controls="dmControlsMenu" onClick={() => setOpen(!open)}>DM Controls{waiting.length ? <b aria-label={`${waiting.length} favours waiting`}>{waiting.length}</b> : null}</button>
      {open ? (
        <div className="dm-controls-menu" id="dmControlsMenu" role="group" aria-label="DM Controls">
          {waiting.length ? (
            <div className="dm-controls-part">
              <h4>Favours</h4>
              {waiting.map(request => <FavourAnswer key={request.id} request={request} />)}
            </div>
          ) : null}
          {market.ready && !market.error ? (
            <div className="dm-controls-part">
              <h4><label htmlFor="dm-party-area">Where is the party?</label></h4>
              <p>Opens that area's shops on everyone's Shops page.</p>
              <select id="dm-party-area" className="input-control" value={market.areaId || ''} onChange={async event => {
                const error = await window.setPartyArea(event.target.value || null);
                setStatus(error ? { isError: true, text: error.message } : null);
              }}>
                <option value="">Nowhere with shops</option>
                {market.areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}
              </select>
              <button className="dm-controls-link" type="button" onClick={() => { setOpen(false); window.navigateTo('market:manage'); }}>Edit areas and shops</button>
            </div>
          ) : null}
          <h4>Long rest</h4>
          <p>Resets everything limited to once per long rest. Right now that is potion crafting and realm shop stock.</p>
          <p className="dm-controls-last">{lastRest
            ? `Last one: ${new Date(lastRest).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`
            : 'None recorded yet.'}</p>
          <div className="dm-controls-actions">
            <button className="btn" type="button" disabled={busy} onClick={declareRest}>{confirming ? 'Confirm long rest' : 'Long rest'}</button>
            {confirming ? <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button> : null}
          </div>
          <div className="dm-controls-preview">
            <h4>New sign-ups</h4>
            <p>When this is off, nobody can create an account. Existing players can still sign in.</p>
            {signups?.error ? <p className="dm-controls-status error">{signups.error}</p> : (
              <label className="npc-visible">
                <input type="checkbox" checked={signups?.open === true} disabled={busy || !signups} onChange={event => changeSignups(event.target.checked)} />
                Allow new sign-ups
              </label>
            )}
          </div>
          {window.currentUserId === 'dev-user' ? null : (
            <div className="dm-controls-preview">
              <h4>Player preview</h4>
              <p>Shows the site as a player sees it. You are still signed in as yourself, so anything you post or change is real.</p>
              <button className="btn btn-secondary" type="button" onClick={() => window.setPlayerPreview(true)}>View as a player</button>
            </div>
          )}
          {status ? <p className={`dm-controls-status${status.isError ? ' error' : ''}`} role="status">{status.text}</p> : null}
        </div>
      ) : null}
    </div>
  );
};

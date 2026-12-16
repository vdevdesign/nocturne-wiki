// The Shops page: lists the shops in the area the party is in, and opens one at `market:<shop id>`.
// The DM chooses the area in DM Controls, and edits areas, shops and goods on the "Areas and shops" page.
// Players are only ever sent the current area (supabase-gold-market.sql), so the rest stays a surprise.
(() => {
  const MISSING = ['42P01', 'PGRST205', 'PGRST202'];
  const EMPTY = { ready: false, missing: false, error: '', areaId: null, areas: [], shops: [], goods: [], stock: {}, balance: 0 };
  const CHANGED = 'nocturne-market-changed';
  let market = EMPTY;
  let request = 0;
  let channel = null;

  function publish(next) {
    market = next;
    window.dispatchEvent(new CustomEvent(CHANGED));
  }

  async function loadMarket() {
    const userId = window.currentUserId;
    const current = ++request;
    if (!userId || userId === 'dev-user') { publish(EMPTY); return; }
    const [state, areas, shops, goods, stock, wallet] = await Promise.all([
      sb.from('market_state').select('*').eq('id', 1).maybeSingle(),
      sb.from('market_areas').select('*').order('created_at').order('name'),
      sb.from('market_shops').select('*').order('created_at'),
      sb.from('market_goods').select('*').order('once_only').order('price').order('name'),
      sb.rpc('get_market_stock'),
      sb.from('gold_wallets').select('balance').eq('user_id', userId).maybeSingle()
    ]);
    if (current !== request) return;
    const error = [state, areas, shops, goods, stock].map(result => result.error).find(Boolean);
    if (error) {
      publish({ ...EMPTY, ready: true, missing: MISSING.includes(error.code), error: error.message });
      return;
    }
    publish({
      ready: true, missing: false, error: '', areaId: state.data?.area_id || null,
      areas: areas.data, shops: shops.data, goods: goods.data, stock: stock.data || {}, balance: wallet.data?.balance || 0
    });
    if (channel) return;
    channel = sb.channel('market-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'market_state' }, loadMarket)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'long_rests' }, loadMarket)
      .subscribe();
  }
  window.loadMarket = loadMarket;
  window.currentMarket = () => market;
  window.addEventListener('nocturne-auth-changed', () => { publish(EMPTY); loadMarket(); });
  window.addEventListener('nocturne-long-rest', loadMarket);

  window.useMarket = function useMarket() {
    const [value, setValue] = React.useState(market);
    React.useEffect(() => {
      const sync = () => setValue(market);
      sync();
      window.addEventListener(CHANGED, sync);
      return () => window.removeEventListener(CHANGED, sync);
    }, []);
    return value;
  };
  if (window.currentUserId) loadMarket();

  const openShops = data => data.shops.filter(shop => shop.area_id === data.areaId);
  const missingText = 'The realm shops are not open yet. The DM needs to run supabase-gold-market.sql in the Supabase SQL editor.';

  // Lets the DM move the party from anywhere on the site.
  window.setPartyArea = async areaId => {
    const { error } = await sb.from('market_state').update({ area_id: areaId }).eq('id', 1);
    if (!error) await loadMarket();
    return error;
  };

  function ShopList({ data }) {
    const shops = openShops(data);
    const area = data.areas.find(entry => entry.id === data.areaId);
    const isDM = window.currentUserIsDM === true;
    return (
      <>
        <div className="market-list-head">
          <p>{shops.length ? <>Open in <strong>{area?.name}</strong></> : area ? `There are no shops in ${area.name}.` : 'No shops are open. They appear here when the party reaches a place that has some.'}</p>
          {isDM ? null : <div className="market-purse inline">Your gold<strong>{data.balance}</strong></div>}
        </div>
        <ul className="market-list">
          {shops.map(shop => (
            <li key={shop.id}>
              <button type="button" onClick={() => window.navigateTo(`market:${shop.id}`)}>
                {shop.image_url ? <span className="market-list-picture"><img src={shop.image_url} alt="" /></span> : <span className="market-list-picture"><NavIcon name="market" /></span>}
                <span className="market-list-text"><strong>{shop.name}</strong><span>{markdownToText(shop.blurb)}</span></span>
              </button>
            </li>
          ))}
        </ul>
        {isDM ? <button className="btn btn-secondary" type="button" onClick={() => window.navigateTo('market:manage')}>{area ? 'Edit areas and shops' : 'Choose where the party is'}</button> : null}
      </>
    );
  }

  function Good({ good, left, data, busy, onBuy, result }) {
    const short = Math.max(0, good.price - data.balance);
    const isDM = window.currentUserIsDM === true;
    let stock = good.once_only ? 'Only one, ever' : `${left} left until the next long rest`;
    if (!isDM && left === 0) stock = good.once_only ? 'Yours' : 'Sold out until the next long rest';
    if (isDM) stock = good.once_only ? 'One per player, ever' : `${good.per_rest} per player each long rest`;
    return (
      <li className={`market-good${good.once_only ? ' treasure' : ''}${!isDM && left === 0 ? ' gone' : ''}`}>
        <div>
          <h4>{good.name}{good.value ? <small>{good.value}</small> : null}</h4>
          <Markdown text={good.effect} />
          <p className="market-stock">{stock}</p>
          {result ? <p className={result.isError ? 'error-msg' : 'market-bought'} role="status">{result.text}</p> : null}
        </div>
        <div className="market-price">
          <strong>{good.price}<span> gold</span></strong>
          {isDM || left === 0 ? null : (
            <button className="btn" type="button" disabled={busy || short > 0} onClick={() => onBuy(good)} aria-label={`Buy ${good.name} for ${good.price} gold`}>
              {short ? `Need ${short} more` : 'Buy'}
            </button>
          )}
        </div>
      </li>
    );
  }

  function Shopfront({ shop, data }) {
    const [busy, setBusy] = React.useState(false);
    const [result, setResult] = React.useState(null);
    const goods = data.goods.filter(good => good.shop_id === shop.id);
    const area = data.areas.find(entry => entry.id === shop.area_id);

    async function buy(good) {
      // Treasures cost weeks of gold, so they ask first.
      if (good.once_only && !window.confirm(`Buy ${good.name} for ${good.price} gold? You will have ${data.balance - good.price} left.`)) return;
      setBusy(true);
      setResult(null);
      const { error } = await sb.rpc('buy_market_good', { p_good_id: good.id });
      setResult({ id: good.id, isError: Boolean(error), text: error ? error.message : 'Bought. It is in your inventory.' });
      if (!error) window.loadPlayerPrivateInventory?.();
      await loadMarket();
      setBusy(false);
    }

    return (
      <>
        <div className={`market-front${shop.image_url ? '' : ' plain'}`}>
          {shop.image_url ? <img src={shop.image_url} alt="" /> : null}
          <div>
            <span>{area?.name}</span>
            <Markdown text={shop.blurb} />
          </div>
          {window.currentUserIsDM ? null : <div className="market-purse">Your gold<strong>{data.balance}</strong></div>}
        </div>
        {goods.length ? (
          <ul className="market-goods">
            {goods.map(good => <Good key={good.id} good={good} left={data.stock[good.id] ?? 0} data={data} busy={busy} onBuy={buy} result={result?.id === good.id ? result : null} />)}
          </ul>
        ) : <p className="empty-note">The shelves are empty today.</p>}
        {window.currentUserIsDM ? <button className="btn btn-secondary" type="button" onClick={() => window.navigateTo('market:manage')}>Edit areas and shops</button> : null}
      </>
    );
  }

  // ---------- DM editing ----------
  async function send(query) {
    const { data, error } = await query.select('id');
    if (error) throw error;
    if (!data.length) throw new Error('Nothing was saved. Only the DM account can edit shops.');
    await loadMarket();
    return data[0].id;
  }

  // A label around the text editor would send clicks to its first button.
  const Field = ({ label, group, children }) => group
    ? <div className="market-field"><span>{label}</span>{children}</div>
    : <label className="market-field"><span>{label}</span>{children}</label>;

  // One form for adding and editing. `fields` is [key, label, kind, extra props].
  function Editor({ table, fields, values, fixed, onDone, saveLabel }) {
    const [draft, setDraft] = React.useState(values);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState('');
    async function save(event) {
      event.preventDefault();
      setBusy(true);
      setError('');
      const row = { ...fixed };
      fields.forEach(([key, , kind]) => {
        const value = draft[key];
        row[key] = kind === 'number' ? Number(value) : typeof value === 'string' ? value.trim() : value;
      });
      if ('image_url' in row) row.image_url = row.image_url || null;
      try {
        await send(values.id ? sb.from(table).update(row).eq('id', values.id) : sb.from(table).insert(row));
        onDone();
      } catch (failure) {
        setError(failure.message);
        setBusy(false);
      }
    }
    // Builds on the newest draft, so text still arriving from the editor is never overwritten.
    const set = key => event => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      setDraft(now => ({ ...now, [key]: value }));
    };
    return (
      <form className="market-editor" onSubmit={save}>
        {fields.map(([key, label, kind, extra]) => kind === 'check' ? (
          <label className="market-check" key={key}><input type="checkbox" checked={draft[key]} onChange={set(key)} /> {label}</label>
        ) : (
          <Field label={label} key={key} group={kind === 'area' || kind === 'dnd'}>
            {kind === 'area' ? <RichText compact rows={3} label={label} value={draft[key]} onChange={value => setDraft(now => ({ ...now, [key]: value }))} {...extra} />
              : kind === 'dnd' ? <DndChoice {...extra} label={label} value={draft[key]} onChange={value => setDraft(now => ({ ...now, [key]: value }))} />
              : kind === 'select' ? <select className="input-control" value={draft[key]} onChange={set(key)}>{extra.options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>
                : <input className="input-control" type={kind} value={draft[key]} onChange={set(key)} {...extra} />}
          </Field>
        ))}
        {error ? <p className="error-msg" role="alert">{error}</p> : null}
        <div className="market-editor-actions">
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving...' : saveLabel}</button>
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={onDone}>Cancel</button>
        </div>
      </form>
    );
  }

  const goodFields = [
    ['name', 'Item', 'dnd', { kind: 'item', required: true, maxLength: 80 }],
    ['effect', 'What it does', 'area', { maxLength: 1000 }],
    ['value', 'Value or rarity shown in inventory', 'dnd', { kind: 'value', maxLength: 60 }],
    ['price', 'Price in gold', 'number', { required: true, min: 1, max: 100000 }],
    ['per_rest', 'How many each player can buy per long rest', 'number', { required: true, min: 1, max: 99 }],
    ['once_only', 'A treasure: one per player, ever', 'check']
  ];
  const shopFields = areas => [
    ['name', 'Shop name', 'text', { required: true, maxLength: 60 }],
    ['blurb', 'Description', 'area', { maxLength: 400 }],
    ['image_url', 'Picture (a link, or a file in assets/places)', 'text', { placeholder: 'assets/places/zenith-docks.jpg' }],
    ['area_id', 'Area', 'select', { options: areas }]
  ];

  function ManageMarket({ data }) {
    const [areaId, setAreaId] = React.useState(data.areaId || data.areas[0]?.id || '');
    const [editing, setEditing] = React.useState('');
    const [error, setError] = React.useState('');
    const area = data.areas.find(entry => entry.id === areaId) || data.areas[0];
    const shops = data.shops.filter(shop => shop.area_id === area?.id);
    const done = () => setEditing('');

    async function attempt(action) {
      setError('');
      try { await action(); } catch (failure) { setError(failure.message); }
    }
    function remove(table, row, warning) {
      if (window.confirm(`Delete ${row.name}? ${warning} This cannot be undone.`)) attempt(() => send(sb.from(table).delete().eq('id', row.id)));
    }
    async function travel(id) {
      const failure = await window.setPartyArea(id);
      setError(failure ? failure.message : '');
    }

    return (
      <>
        <div className="market-areas" role="group" aria-label="Areas">
          {data.areas.map(entry => (
            <button type="button" key={entry.id} aria-pressed={entry.id === area?.id} onClick={() => { setAreaId(entry.id); done(); }}>
              {entry.name}{entry.id === data.areaId ? <small>The party is here</small> : null}
            </button>
          ))}
          <button type="button" aria-pressed={editing === 'new-area'} onClick={() => setEditing('new-area')}>+ Add an area</button>
        </div>
        {error ? <p className="error-msg" role="alert">{error}</p> : null}
        {editing === 'new-area' ? <Editor table="market_areas" fields={[['name', 'Area name', 'text', { required: true, maxLength: 80 }]]} values={{ name: '' }} onDone={done} saveLabel="Add area" /> : null}
        {area ? (
          <>
            <div className="market-area-bar">
              <h3>{area.name}</h3>
              {area.id === data.areaId
                ? <button className="btn btn-secondary" type="button" onClick={() => travel(null)}>Leave this area</button>
                : <button className="btn" type="button" onClick={() => travel(area.id)}>Bring the party here</button>}
              <button className="btn btn-secondary" type="button" onClick={() => setEditing(`area:${area.id}`)}>Rename</button>
              <button className="btn btn-secondary" type="button" onClick={() => remove('market_areas', area, 'Its shops and everything they sell go too.')}>Delete</button>
            </div>
            {editing === `area:${area.id}` ? <Editor key={area.id} table="market_areas" fields={[['name', 'Area name', 'text', { required: true, maxLength: 80 }]]} values={area} onDone={done} saveLabel="Save" /> : null}
            {shops.map(shop => (
              <article className="market-manage-shop" key={shop.id}>
                <header>
                  <div><h4>{shop.name}</h4><p>{markdownToText(shop.blurb)}</p></div>
                  <button className="btn btn-sm btn-secondary" type="button" onClick={() => setEditing(`shop:${shop.id}`)}>Edit shop</button>
                  <button className="btn btn-sm btn-secondary" type="button" onClick={() => remove('market_shops', shop, 'Everything it sells goes too.')}>Delete</button>
                </header>
                {editing === `shop:${shop.id}` ? <Editor table="market_shops" fields={shopFields(data.areas)} values={{ ...shop, image_url: shop.image_url || '' }} onDone={done} saveLabel="Save shop" /> : null}
                <ul>
                  {data.goods.filter(good => good.shop_id === shop.id).map(good => (
                    <li key={good.id}>
                      {editing === `good:${good.id}` ? <Editor table="market_goods" fields={goodFields} values={good} onDone={done} saveLabel="Save item" /> : (
                        <>
                          <span>{good.name}{good.once_only ? <small>Treasure</small> : null}</span>
                          <span>{good.price} gold</span>
                          <button className="btn btn-sm btn-secondary" type="button" aria-label={`Edit ${good.name}`} onClick={() => setEditing(`good:${good.id}`)}>Edit</button>
                          <button className="btn btn-sm btn-secondary" type="button" aria-label={`Delete ${good.name}`} onClick={() => remove('market_goods', good, 'Players keep any they bought.')}>Delete</button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
                {editing === `new-good:${shop.id}`
                  ? <Editor table="market_goods" fields={goodFields} fixed={{ shop_id: shop.id }} values={{ name: '', effect: '', value: '', price: 30, per_rest: 1, once_only: false }} onDone={done} saveLabel="Add item" />
                  : <button className="btn btn-sm" type="button" onClick={() => setEditing(`new-good:${shop.id}`)}>Add an item</button>}
              </article>
            ))}
            {editing === 'new-shop'
              ? <Editor table="market_shops" fields={shopFields(data.areas)} values={{ name: '', blurb: '', image_url: '', area_id: area.id }} onDone={done} saveLabel="Add shop" />
              : <button className="btn" type="button" onClick={() => setEditing('new-shop')}>Add a shop to {area.name}</button>}
            <p className="games-note">A win pays 10 gold, up to 50 a day. One-use items sit around 15 to 75 gold, and permanent treasures at 300 or more.</p>
          </>
        ) : <p className="empty-note">Add an area to start.</p>}
      </>
    );
  }

  window.MarketPage = function MarketPage() {
    const data = window.useMarket();
    const [view, setView] = React.useState('');
    React.useEffect(() => {
      window.showMarket = id => { setView(id); loadMarket(); };
      const saved = window.localStorage.getItem('nocturne-active-page') || '';
      if (saved.startsWith('market:')) setView(saved.slice(7));
      return () => { window.showMarket = undefined; };
    }, []);
    const managing = view === 'manage' && window.currentUserIsDM === true;
    const shop = openShops(data).find(entry => entry.id === view);
    let body = <p className="empty-note">Unlocking the door...</p>;
    if (data.ready) {
      if (data.error) body = <p className="error-msg" role="alert">{data.missing ? missingText : `The shops could not load: ${data.error}`}</p>;
      else if (managing) body = <ManageMarket data={data} />;
      else if (shop) body = <Shopfront key={shop.id} shop={shop} data={data} />;
      else body = <>{view ? <p className="empty-note">That shop is not where the party is now.</p> : null}<ShopList data={data} /></>;
    }
    return (
      <PageSection id="market" title={managing ? 'Areas and Shops' : shop?.name || 'Shops'}
        subtitle={managing ? 'Players only see the shops of the area the party is in.' : undefined}>
        {shop || managing ? <button className="market-all" type="button" onClick={() => window.navigateTo('market')}>All shops</button> : null}
        {body}
      </PageSection>
    );
  };
})();

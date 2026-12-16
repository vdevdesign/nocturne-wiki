// The Chat Boutique: spend gold won in House Games on how you look and arrive in Session Chat.
// Pick one item from each shelf to try them on together. Anything not owned yet goes in the cart,
// and nothing is bought or worn until the button is pressed.
(() => {
  const SHELVES = [
    ['color', 'Name colours'],
    ['glow', 'Name glows'],
    ['frame', 'Portrait frames'],
    ['title', 'Titles', 'Shown above your name in chat and below your picture on your profile.'],
    ['background', 'Profile backgrounds', 'Shown across the top of your profile when someone points at your name or picture.'],
    ['dice', 'Dice', 'Your rolls land on these, for everyone to see.'],
    ['entrance', 'Entrances', 'Plays for everyone on your first message in each new chat, and can be replayed from that message.']
  ];
  const { items: NAMES, nameClass, titleText, backgroundUrl, diceClass, dieSvg } = window.ChatIdentity;

  // What one shelf item looks like on its button.
  function Sample({ kind, id, name, image }) {
    if (kind === 'background') return <img className="shop-backdrop" src={backgroundUrl({ background: id })} alt="" loading="lazy" />;
    if (kind === 'frame') return <Avatar name={name} image={image} frame={id} />;
    if (kind === 'title') return <em className="shop-title-sample">{NAMES.title[id]}</em>;
    if (kind === 'dice') return <span className={`shop-die ${diceClass({ dice: id })}`} dangerouslySetInnerHTML={{ __html: dieSvg(20) }} />;
    if (kind === 'entrance') return <span className={`shop-entrance entrance-${id}`} aria-hidden="true">▶</span>;
    return <strong className={nameClass({ [kind]: id })}>{name}</strong>;
  }

  // The words that appear with an entrance. They are saved apart from the cart because they are free.
  const MAX_LINES = 5;
  function EntranceLines({ saved, onSaved }) {
    const [lines, setLines] = React.useState(saved);
    const [status, setStatus] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const savedKey = JSON.stringify(saved);
    React.useEffect(() => setLines(JSON.parse(savedKey)), [savedKey]);
    const shown = lines.length ? lines : [''];
    const written = lines.map(line => line.trim()).filter(Boolean);
    const change = next => { setLines(next); setStatus(null); };
    async function save(event) {
      event.preventDefault();
      setBusy(true);
      const { data, error } = await sb.rpc('set_entrance_lines', { p_lines: written });
      setBusy(false);
      if (error) {
        setStatus({ isError: true, text: error.code === 'PGRST202' ? 'Several entrance lines need the latest supabase-chat-boutique.sql. Ask the DM to run it.' : error.message });
        return;
      }
      onSaved(data);
      setLines(data.entrance_lines);
      setStatus({ text: 'Saved. They will be used from your next new chat.' });
    }
    return (
      <form className="shop-line" onSubmit={save}>
        <h4>Your entrance lines</h4>
        <p>Write up to {MAX_LINES}. Each entrance uses one at random, and changing them is free.</p>
        {shown.map((line, index) => (
          <div key={index}>
            <input className="input-control" type="text" maxLength={100} value={line} aria-label={`Entrance line ${index + 1}`}
              placeholder={index ? 'Another line' : 'The door was already open when I got here.'}
              onChange={event => change(shown.map((old, at) => (at === index ? event.target.value : old)))} />
            {shown.length > 1 ? <button className="btn btn-secondary" type="button" aria-label={`Remove entrance line ${index + 1}`} onClick={() => change(shown.filter((_, at) => at !== index))}>Remove</button> : null}
          </div>
        ))}
        <div className="shop-line-actions">
          {shown.length < MAX_LINES ? <button className="btn btn-secondary" type="button" onClick={() => change([...shown, ''])}>Add another line</button> : null}
          <button className="btn" type="submit" disabled={busy || JSON.stringify(written) === savedKey}>Save lines</button>
        </div>
        <p className={status?.isError ? 'error-msg' : undefined} role="status">{status?.text}</p>
      </form>
    );
  }

  // ChatIdentity builds plain DOM so the chat can use it too; this hosts one inside React.
  function Avatar({ name, image, frame }) {
    const host = React.useRef(null);
    React.useEffect(() => {
      host.current.replaceChildren(window.ChatIdentity.avatar({ name, image, frame, isDM: window.currentUserIsDM === true }));
    }, [name, image, frame]);
    return <span ref={host} style={{ display: 'contents' }} />;
  }

  window.GoldShopPage = function GoldShopPage() {
    const [stock, setStock] = React.useState([]);
    const [owned, setOwned] = React.useState(new Set());
    const [worn, setWorn] = React.useState({});
    const [balance, setBalance] = React.useState(null);
    const [picks, setPicks] = React.useState({}); // changes from what is worn, by kind; null takes that slot off
    const [busy, setBusy] = React.useState(false);
    const [message, setMessage] = React.useState(null);
    const [loadError, setLoadError] = React.useState('');

    const load = React.useCallback(async () => {
      const userId = window.currentUserId;
      if (!userId || userId === 'dev-user') return;
      const [items, purchases, style, wallet] = await Promise.all([
        sb.from('shop_items').select('*').order('sort'),
        sb.from('shop_purchases').select('item_id').eq('user_id', userId),
        sb.from('chat_styles').select('*').eq('user_id', userId).maybeSingle(),
        sb.from('gold_wallets').select('balance').eq('user_id', userId).maybeSingle()
      ]);
      if (userId !== window.currentUserId) return;
      const error = items.error || purchases.error || style.error || wallet.error;
      if (error) {
        setLoadError(['42P01', 'PGRST205'].includes(error.code)
          ? 'The boutique is not open yet. The DM needs to run supabase-chat-boutique.sql in the Supabase SQL editor.'
          : `The shop could not load: ${error.message}`);
        return;
      }
      setLoadError('');
      setStock(items.data.filter(item => NAMES[item.kind]?.[item.id]));
      // The DM owns the whole shop; wear_shop_item allows it.
      setOwned(new Set(window.currentUserIsDM === true ? items.data.map(item => item.id) : purchases.data.map(row => row.item_id)));
      setWorn(style.data || {});
      setBalance(wallet.data?.balance || 0);
    }, []);

    React.useEffect(() => {
      function reset() {
        setPicks({});
        setMessage(null);
        setStock([]);
        setBalance(null);
        load();
      }
      load();
      window.refreshGoldShop = load;
      window.addEventListener('nocturne-auth-changed', reset);
      return () => {
        window.refreshGoldShop = undefined;
        window.removeEventListener('nocturne-auth-changed', reset);
      };
    }, [load]);

    const name = window.currentUserIsDM ? 'DM' : (window.currentPlayerName || 'You');
    const image = window.getOwnChatPortrait?.() || '';
    const look = { ...worn, ...picks };
    const cart = SHELVES.map(([kind]) => stock.find(item => item.id === picks[kind])).filter(item => item && !owned.has(item.id));
    const total = cart.reduce((sum, item) => sum + item.price, 0);
    const missing = Math.max(0, total - (balance || 0));
    const changed = Object.keys(picks).length > 0;

    function setPick(kind, itemId) {
      setMessage(null);
      const next = { ...picks, [kind]: itemId };
      if (itemId === (worn[kind] || null)) delete next[kind];
      setPicks(next);
    }

    function preview(id) {
      window.ChatFlourish.stop();
      const lines = worn.entrance_lines || [];
      window.ChatFlourish.playEntrance({ style: id, line: lines[Math.floor(Math.random() * lines.length)] || '', name, look, image, isDM: window.currentUserIsDM === true, host: document.body });
    }

    // Pressing the chosen item again goes back to what is worn, or takes the worn item off.
    function pick({ kind, id }) {
      if (look[kind] !== id) {
        setPick(kind, id);
        if (kind === 'entrance') preview(id);
      }
      else setPick(kind, worn[kind] === id ? null : worn[kind] || null);
    }

    async function wear(kind, itemId) {
      const { data, error } = await sb.rpc('wear_shop_item', { p_kind: kind, p_item_id: itemId });
      if (error) throw error;
      setWorn(data);
      window.setChatStyle?.(data);
    }

    async function act() {
      setBusy(true);
      setMessage(null);
      try {
        if (cart.length) {
          const { data, error } = await sb.rpc('buy_shop_items', { p_item_ids: cart.map(item => item.id) });
          if (error) throw error;
          setOwned(new Set([...owned, ...cart.map(item => item.id)]));
          setBalance(data.balance);
        }
        for (const [kind, itemId] of Object.entries(picks)) await wear(kind, itemId);
        setPicks({});
        setMessage({ text: cart.length ? `Bought for ${total} gold, and you are wearing your new look.` : 'Your new look is on.' });
      } catch (error) {
        setMessage({ text: error.message, isError: true });
      }
      setBusy(false);
    }

    let hint = 'Pick one from each shelf to try them on together.';
    if (missing) hint = `You need ${missing} more gold for this cart.`;
    else if (changed) hint = 'Trying on your new look.';

    return (
      <PageSection id="shop" title="Chat Boutique" subtitle="Choose how you look, roll and arrive in Session Chat.">
        {loadError ? <p className="error-msg" role="alert">{loadError}</p> : null}
        {!loadError && balance === null ? <p className="empty-note">Opening the shop...</p> : null}
        {!loadError && balance !== null ? (
          <>
            <div className="shop-counter">
              <div className="shop-sample">
                {backgroundUrl(look) ? <img className="shop-backdrop" src={backgroundUrl(look)} alt="" /> : null}
                <span className="chat-who">
                  <Avatar name={name} image={image} frame={look.frame} />
                </span>
                <div className="chat-msg-text">
                  {titleText(look) ? <div className="chat-title">{titleText(look)}</div> : null}
                  <strong className={`${nameClass(look)}${window.currentUserIsDM ? ' dm' : ''}`}>{name}</strong>: I'd like to roll persuasion.
                  {look.dice ? <span className={`chat-roll-die ${diceClass(look)}`} dangerouslySetInnerHTML={{ __html: dieSvg(17) }} /> : null}
                </div>
              </div>
              {window.currentUserIsDM ? null : <div className="shop-purse">Your gold<strong>{balance}</strong></div>}
              {cart.length ? (
                <div className="shop-cart">
                  <h3>Your cart</h3>
                  <ul>
                    {cart.map(item => (
                      <li key={item.id}>
                        <span>{NAMES[item.kind][item.id]}</span>
                        <span>{item.price} gold</span>
                        <button type="button" disabled={busy} aria-label={`Remove ${NAMES[item.kind][item.id]} from cart`} onClick={() => setPick(item.kind, worn[item.kind] || null)}>×</button>
                      </li>
                    ))}
                  </ul>
                  <p><span>Total</span><strong>{total} gold</strong></p>
                </div>
              ) : null}
              <div className="shop-action">
                <p className={message?.isError || missing ? 'error' : undefined} role="status">{message?.text || hint}</p>
                {changed ? (
                  <div>
                    <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => { setPicks({}); setMessage(null); }}>Clear</button>
                    <button className="btn" type="button" disabled={busy || missing > 0} onClick={act}>{cart.length ? `Buy for ${total} gold` : 'Wear this look'}</button>
                  </div>
                ) : null}
              </div>
            </div>
            <p className="games-note">{window.currentUserIsDM ? 'Everything in the shop is free for the DM.' : 'Rune Duel wins and Ashborn escapes pay 10 gold each, up to 50 a day.'}</p>
            {SHELVES.map(([kind, heading, note]) => (
              <React.Fragment key={kind}>
                <h3>{heading}</h3>
                {note ? <p className="games-note">{note}</p> : null}
                <div className={`shop-shelf${kind === 'background' ? ' backgrounds' : ''}`}>
                  {stock.filter(item => item.kind === kind).map(item => (
                    <button className="shop-item" type="button" key={item.id} aria-pressed={look[kind] === item.id} disabled={busy} onClick={() => pick(item)}>
                      <Sample kind={kind} id={item.id} name={name} image={image} />
                      {kind === 'title' ? null : <span className="shop-item-title">{NAMES[kind][item.id]}</span>}
                      <span className={`shop-item-state${worn[kind] === item.id ? ' worn' : ''}`}>
                        {worn[kind] === item.id ? 'Wearing' : cart.includes(item) ? `In cart · ${item.price} gold` : owned.has(item.id) ? 'Owned' : `${item.price} gold`}
                      </span>
                    </button>
                  ))}
                </div>
                {kind === 'entrance' && stock.some(item => item.kind === kind && owned.has(item.id))
                  ? <EntranceLines saved={worn.entrance_lines || []} onSaved={data => { setWorn(data); window.setChatStyle?.(data); }} /> : null}
              </React.Fragment>
            ))}
          </>
        ) : null}
      </PageSection>
    );
  };
})();

// Player profiles in Session Chat. The Profile button opens your own, with the mini bio, portrait
// and owned Chat Boutique items to edit. The public bio is edited on the Players page. Pointing at or pressing a name or portrait in chat shows that
// player's mini profile, which leads to the full one.
// Bio and portrait live on the player's character, class tags come from their Academy schedule.
(() => {
  const { items: NAMES, nameClass, titleText, backgroundUrl } = window.ChatIdentity;
  const SLOTS = [['color', 'Name colour'], ['glow', 'Name glow'], ['frame', 'Portrait frame'],
    ['title', 'Title'], ['dice', 'Dice'], ['entrance', 'Entrance'], ['background', 'Profile background']];
  const usernameOf = profile => String(profile?.email || '').split('@')[0].trim().toLowerCase();

  // Leave out userId to open your own.
  window.openChatProfile = userId => window.dispatchEvent(new CustomEvent('nocturne-open-profile', { detail: userId || window.currentUserId }));

  function Avatar({ name, image, frame, isDM }) {
    const host = React.useRef(null);
    React.useEffect(() => {
      host.current.replaceChildren(window.ChatIdentity.avatar({ name, image, frame, isDM }));
    }, [name, image, frame, isDM]);
    return <span ref={host} />;
  }

  async function loadProfile(userId) {
    const own = userId === window.currentUserId;
    const account = await sb.from('profiles').select('id, email, role, house').eq('id', userId).maybeSingle();
    if (account.error) throw account.error;
    if (!account.data) throw new Error('That player could not be found.');
    const username = usernameOf(account.data);
    const isDM = String(account.data.role || '').trim().toLowerCase() === 'dm';
    const [character, schedule, style, purchases] = await Promise.all([
      window.readShared('characters', rows => rows.select('*').eq('id', username).maybeSingle()),
      isDM ? { data: null } : sb.from('player_course_schedules').select('schedule').eq('user_id', userId).maybeSingle(),
      sb.from('chat_styles').select('*').eq('user_id', userId).maybeSingle(),
      own ? sb.from('shop_purchases').select('item_id').eq('user_id', userId) : { data: [] }
    ]);
    if (character.error) throw character.error;
    const hidden = character.data?.visible_to_players === false && !own && window.currentUserIsDM !== true;
    const visible = hidden || isDM ? null : character.data;
    return {
      userId, own, isDM,
      name: isDM ? 'DM' : visible?.name || username.charAt(0).toUpperCase() + username.slice(1),
      house: account.data.house || '',
      character: visible,
      bio: hidden ? '' : character.data?.public_bio || character.data?.description || '',
      // The DM's picture is managed on the Players page, so it is only shown here.
      image: isDM ? window.getChatPortrait(userId, username) : visible?.image_url || '',
      courses: window.AcademyCourses.coursesOf(schedule.data?.schedule),
      coursesError: schedule.error?.message || '',
      style: style.data || {},
      // The DM owns the whole shop; wear_shop_item allows it.
      owned: own && isDM ? Object.values(NAMES).flatMap(Object.keys) : (purchases.data || []).map(row => row.item_id),
      // These tables are missing until supabase-chat-boutique.sql has been run.
      shopError: style.error || purchases.error ? 'Your shop items could not be loaded.' : ''
    };
  }

  function ClassTags({ profile }) {
    if (profile.coursesError) return <p className="error-msg">Classes could not be loaded: {profile.coursesError}</p>;
    if (!profile.courses.length) return <p className="empty-note">{profile.own ? 'You have not saved a class schedule yet.' : 'No classes to show.'}</p>;
    return (
      <ul className="profile-tags">
        {profile.courses.map(course => (
          <li key={course.id} className={course.major ? 'major' : undefined} title={course.perk}>{course.name}{course.major ? ' · Major' : ''}</li>
        ))}
      </ul>
    );
  }

  function StylePicker({ profile, onWear, busy }) {
    if (profile.shopError) return <p className="error-msg">{profile.shopError}</p>;
    const slots = SLOTS.map(([kind, label]) => [kind, label, profile.owned.filter(id => NAMES[kind][id])]).filter(slot => slot[2].length);
    if (!slots.length) return <p className="empty-note">You do not own any chat items yet. Gold from House Games buys them.</p>;
    return slots.map(([kind, label, ids]) => (
      <div className="profile-slot" key={kind} role="group" aria-label={label}>
        <span>{label}</span>
        <div>
          <button type="button" disabled={busy} aria-pressed={!profile.style[kind]} onClick={() => onWear(kind, null)}>None</button>
          {ids.map(id => (
            <button type="button" key={id} disabled={busy} aria-pressed={profile.style[kind] === id} onClick={() => onWear(kind, id)}>
              {!['color', 'glow'].includes(kind) ? NAMES[kind][id] : <span className={nameClass({ [kind]: id })}>{NAMES[kind][id]}</span>}
            </button>
          ))}
        </div>
      </div>
    ));
  }

  // Who someone is at a glance, beside their name or portrait in chat.
  window.MiniProfile = function MiniProfile() {
    const [shown, setShown] = React.useState(null); // { userId, anchor, pinned }
    const [profile, setProfile] = React.useState(null);
    const [error, setError] = React.useState('');
    const card = React.useRef(null);
    const open = React.useRef(null);
    open.current = shown;

    React.useEffect(() => {
      let timer;
      const hide = () => { clearTimeout(timer); setShown(null); };
      const later = (action, ms) => { clearTimeout(timer); timer = setTimeout(action, ms); };
      const find = target => {
        const anchor = target.closest?.('#chatMessages .chat-who, #chatMessages .chat-name');
        const userId = anchor?.closest('.chat-msg-row').dataset.senderId;
        return userId ? { anchor, userId } : null;
      };
      function onOver(event) {
        if (event.pointerType === 'touch') return;
        const found = find(event.target);
        if (found) {
          if (open.current?.anchor === found.anchor) clearTimeout(timer);
          else if (!open.current?.pinned) later(() => setShown(found), 250);
        } else if (card.current?.contains(event.target)) clearTimeout(timer);
        else if (!open.current) clearTimeout(timer);
        else if (!open.current.pinned) later(hide, 250); // long enough to move onto the card
      }
      function onClick(event) {
        const found = find(event.target);
        if (found) {
          clearTimeout(timer);
          setShown(open.current?.pinned && open.current.anchor === found.anchor ? null : { ...found, pinned: true });
        } else if (!card.current?.contains(event.target)) hide();
      }
      function onKey(event) {
        if (event.key !== 'Escape' || !open.current) return;
        event.stopPropagation(); // it would also leave the chat page
        if (card.current?.contains(document.activeElement)) open.current.anchor.focus();
        hide();
      }
      // An opened card follows its message until that scrolls out of the chat; a hovered one just closes.
      function onScroll(event) {
        if (!open.current || card.current?.contains(event.target)) return;
        const at = open.current.anchor.getBoundingClientRect();
        const chat = document.getElementById('chatMessages').getBoundingClientRect();
        if (open.current.pinned && at.bottom > chat.top && at.top < chat.bottom) setShown(current => current && { ...current });
        else hide();
      }
      document.addEventListener('pointerover', onOver);
      document.addEventListener('click', onClick);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('scroll', onScroll, true);
      window.addEventListener('resize', hide);
      window.addEventListener('nocturne-auth-changed', hide);
      window.addEventListener('nocturne-open-profile', hide);
      return () => {
        clearTimeout(timer);
        document.removeEventListener('pointerover', onOver);
        document.removeEventListener('click', onClick);
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('scroll', onScroll, true);
        window.removeEventListener('resize', hide);
        window.removeEventListener('nocturne-auth-changed', hide);
        window.removeEventListener('nocturne-open-profile', hide);
      };
    }, []);

    const userId = shown?.userId;
    React.useEffect(() => {
      setProfile(null);
      setError('');
      if (!userId) return undefined;
      let current = true;
      loadProfile(userId).then(
        loaded => { if (current) setProfile(loaded); },
        problem => { if (current) setError(`Could not load this profile: ${problem.message}`); }
      );
      return () => { current = false; };
    }, [userId]);

    // Beside the name when there is room, and always fully on screen, even as the card fills in and grows.
    React.useLayoutEffect(() => {
      const box = card.current;
      if (!shown || !box) return undefined;
      function place() {
        const at = shown.anchor.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = box;
        const bar = document.querySelector('.mobile-nav-bar');
        const ceiling = (bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0) + 10; // the phone header covers the top
        const beside = at.right + 10 + width <= window.innerWidth - 10;
        const top = beside ? at.top - 10 : at.bottom + 8 + height <= window.innerHeight - 10 ? at.bottom + 8 : at.top - height - 8;
        box.style.left = `${Math.max(10, Math.min(beside ? at.right + 10 : at.left, window.innerWidth - width - 10))}px`;
        box.style.top = `${Math.max(ceiling, Math.min(top, window.innerHeight - height - 10))}px`;
      }
      place();
      const sizes = new ResizeObserver(place);
      sizes.observe(box);
      return () => sizes.disconnect();
    }, [shown]);

    if (!shown) return null;
    const bio = profile ? profile.style.mini_bio || (profile.own ? 'You have not written a mini profile bio yet.' : '') : '';
    return (
      <div className="mini-profile" ref={card} role="dialog" aria-label={profile ? `Profile of ${profile.name}` : 'Profile'}>
        {!profile ? <p className={error ? 'error-msg' : undefined} role="status">{error || 'Loading profile...'}</p> : (
          <>
            <div className="mini-backdrop">{backgroundUrl(profile.style) ? <img className="profile-banner" src={backgroundUrl(profile.style)} alt="" /> : null}</div>
            <div className="mini-body">
              <div className="mini-head"><Avatar name={profile.name} image={profile.image} frame={profile.style.frame} isDM={profile.isDM} /></div>
              <div className="mini-name">
                <strong className={`${nameClass(profile.style)}${profile.isDM ? ' dm' : ''}`}>{profile.name}</strong>
                {titleText(profile.style) ? <span className="chat-title">{titleText(profile.style)}</span> : null}
                {profile.house ? <p className="mini-house">House {profile.house}</p> : null}
              </div>
              {bio ? <p className={profile.style.mini_bio ? 'mini-bio' : undefined}>{bio}</p> : null}
              {profile.isDM ? null : <ClassTags profile={profile} />}
              <button className="btn btn-sm btn-secondary" type="button" onClick={() => window.openChatProfile(profile.userId)}>{profile.own ? 'Edit profile' : 'View full profile'}</button>
            </div>
          </>
        )}
      </div>
    );
  };

  // The greeting on Home, in the look you chose for chat.
  window.HomeWelcome = function HomeWelcome() {
    const [profile, setProfile] = React.useState(null);
    React.useEffect(() => {
      let timer;
      let latest = 0;
      async function load() {
        const request = ++latest;
        const loaded = window.currentUserId ? await loadProfile(window.currentUserId).catch(() => null) : null;
        if (request === latest) setProfile(loaded);
      }
      const refresh = () => { clearTimeout(timer); timer = setTimeout(load, 150); };
      const restart = () => { latest++; setProfile(null); refresh(); };
      refresh();
      window.addEventListener('nocturne-auth-changed', restart);
      window.addEventListener('nocturne-looks-changed', refresh);
      return () => {
        clearTimeout(timer);
        latest++;
        window.removeEventListener('nocturne-auth-changed', restart);
        window.removeEventListener('nocturne-looks-changed', refresh);
      };
    }, []);
    if (!profile) return null;
    return (
      <div className="home-welcome">
        {backgroundUrl(profile.style) ? <img className="profile-banner" src={backgroundUrl(profile.style)} alt="" /> : null}
        <Avatar name={profile.name} image={profile.image} frame={profile.style.frame} isDM={profile.isDM} />
        <div className="home-welcome-text">
          <p>Welcome back,</p>
          <h3><span className={`${nameClass(profile.style)}${profile.isDM ? ' dm' : ''}`}>{profile.name}</span></h3>
          {titleText(profile.style) ? <div className="chat-title">{titleText(profile.style)}</div> : null}
        </div>
        <button className="btn btn-secondary" type="button" onClick={() => window.openChatProfile()}>Edit profile</button>
      </div>
    );
  };

  window.ChatProfileDialog = function ChatProfileDialog() {
    const [userId, setUserId] = React.useState(null);
    const [profile, setProfile] = React.useState(null);
    const [miniBio, setMiniBio] = React.useState('');
    const [portrait, setPortrait] = React.useState(undefined); // undefined: unchanged, '': removed
    const [busy, setBusy] = React.useState(false);
    const [message, setMessage] = React.useState(null);
    const dialog = React.useRef(null);
    const request = React.useRef(0);

    const load = React.useCallback(async id => {
      const current = ++request.current;
      try {
        const loaded = await loadProfile(id);
        if (current !== request.current) return;
        setProfile(loaded);
        setMiniBio(loaded.style.mini_bio || '');
        setPortrait(undefined);
      } catch (error) {
        if (current === request.current) setMessage({ text: `Could not load this profile: ${error.message}`, isError: true });
      }
    }, []);

    React.useEffect(() => {
      function open(event) {
        setProfile(null);
        setMessage(null);
        setUserId(event.detail);
        if (!dialog.current.open) dialog.current.showModal();
        load(event.detail);
      }
      const close = () => dialog.current?.close();
      window.addEventListener('nocturne-open-profile', open);
      window.addEventListener('nocturne-auth-changed', close);
      return () => {
        window.removeEventListener('nocturne-open-profile', open);
        window.removeEventListener('nocturne-auth-changed', close);
      };
    }, [load]);

    const character = profile?.character;
    const characterChanged = Boolean(character) && portrait !== undefined;
    const miniBioChanged = Boolean(profile) && miniBio.trim() !== (profile.style.mini_bio || '');
    const changed = characterChanged || miniBioChanged;

    function goTo(page) {
      dialog.current.close();
      window.navigateTo(page);
    }

    function requestClose() {
      if (!changed || !profile.own || window.confirm('Close without saving your profile changes?')) dialog.current.close();
    }

    function choosePicture(event) {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setMessage({ text: 'Choose an image file.', isError: true });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => compressImageDataUrl(String(reader.result), 900, 0.85, setPortrait);
      reader.readAsDataURL(file);
    }

    async function save() {
      setBusy(true);
      setMessage(null);
      if (miniBioChanged) {
        const { data, error } = await sb.rpc('set_mini_bio', { p_bio: miniBio });
        if (error) {
          setMessage({ text: error.code === 'PGRST202' ? 'The mini profile bio needs the latest supabase-chat-boutique.sql. Ask the DM to run it.' : error.message, isError: true });
          setBusy(false);
          return;
        }
        setProfile(current => ({ ...current, style: data }));
        setMiniBio(data.mini_bio || '');
        window.setChatStyle?.(data);
        if (!characterChanged) {
          setMessage({ text: 'Profile saved.' });
          setBusy(false);
          return;
        }
      }
      const values = {};
      // A new picture waits for the DM; the database keeps the approved one until then.
      if (portrait) values.image_url_pending = portrait;
      if (portrait === '') Object.assign(values, { image_url: null, image_url_pending: null });
      const { data, error } = await sb.from('characters').update(values).eq('id', character.id).select('id');
      if (error || !data.length) {
        setMessage({ text: `Could not save: ${error?.message || 'this account may not be allowed to edit the character.'}`, isError: true });
      } else {
        await load(userId);
        setMessage({ text: portrait ? 'Saved. Your new picture will show once the DM approves it.' : 'Profile saved.' });
        loadCharacters();
      }
      setBusy(false);
    }

    async function wear(kind, itemId) {
      setBusy(true);
      setMessage(null);
      const { data, error } = await sb.rpc('wear_shop_item', { p_kind: kind, p_item_id: itemId });
      if (error) {
        setMessage({ text: error.message, isError: true });
      } else {
        setProfile(current => ({ ...current, style: data }));
        window.setChatStyle?.(data);
        window.refreshGoldShop?.();
      }
      setBusy(false);
    }

    const image = portrait ?? (profile?.image || '');
    const editable = profile?.own && character;
    const pending = character?.image_url_pending && portrait === undefined;

    return (
      <dialog className="profile-dialog" ref={dialog} aria-labelledby="profile-name"
        onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); /* it would also leave the chat page */ }}
        onCancel={event => { event.preventDefault(); requestClose(); }}
        onMouseDown={event => { if (event.target === event.currentTarget) requestClose(); }}>
        <div className="profile-bar">
          <p className={message?.isError ? 'error-msg' : undefined} role="status">{profile ? message?.text : ''}</p>
          {profile?.own ? <button className="btn" type="button" disabled={busy || !changed} onClick={save}>Save profile</button> : null}
          <button className="profile-close" type="button" aria-label="Close profile" onClick={requestClose}>×</button>
        </div>
        <div className="profile-card">
          {!profile ? <p className={message ? 'error-msg' : 'empty-note'} id="profile-name">{message?.text || 'Loading profile...'}</p> : (
            <>
              {backgroundUrl(profile.style) ? <div className="profile-backdrop"><img className="profile-banner" src={backgroundUrl(profile.style)} alt="" /></div> : null}
              <div className="profile-head">
                <Avatar name={profile.name} image={image} frame={profile.style.frame} isDM={profile.isDM} />
                {editable ? (
                  <div className="profile-picture">
                    <label className="btn btn-sm btn-secondary">Change picture<input type="file" accept="image/*" disabled={busy} onChange={choosePicture} /></label>
                    {image || character.image_url_pending ? <button className="btn btn-sm btn-secondary" type="button" disabled={busy || portrait === ''} onClick={() => setPortrait('')}>Remove</button> : null}
                  </div>
                ) : null}
              </div>
              <div className="profile-name">
                <h3 id="profile-name"><span className={`${nameClass(profile.style)}${profile.isDM ? ' dm' : ''}`}>{profile.name}</span></h3>
                {titleText(profile.style) ? <span className="chat-title">{titleText(profile.style)}</span> : null}
                {profile.house ? <p className="profile-house">House {profile.house}</p> : null}
                {editable && pending ? <p className="profile-note">A new picture is waiting for DM approval.</p> : null}
              </div>

              {!profile.isDM ? (
                <div>
                  <div className="profile-heading">
                    <h4>Classes</h4>
                    {profile.own ? <button type="button" onClick={() => goTo('classes')}>{profile.courses.length ? 'Change classes' : 'Choose classes'}</button> : null}
                  </div>
                  <ClassTags profile={profile} />
                </div>
              ) : null}

              {profile.own ? (
                <div>
                  <h4><label htmlFor="profile-mini-bio">Mini profile bio</label></h4>
                  <textarea id="profile-mini-bio" className="input-control" rows={2} maxLength={160} value={miniBio} disabled={busy} placeholder="One or two lines about you" onChange={event => setMiniBio(event.target.value)} />
                  <p className="profile-note">Shown when someone points at your name in chat. {miniBio.length}/160</p>
                </div>
              ) : null}

              {!profile.own && (!profile.isDM || profile.bio) ? (
                <div>
                  <h4>Public bio</h4>
                  <div className="profile-bio" dangerouslySetInnerHTML={{ __html: renderMarkdown(profile.bio, 'No public bio yet.') }} />
                </div>
              ) : null}

              {profile.own ? (
                <div>
                  <div className="profile-heading">
                    <h4>Chat look</h4>
                    <button className="btn btn-sm btn-secondary profile-shop" type="button" onClick={() => goTo('shop')}><NavIcon name="shop" />Chat Boutique</button>
                  </div>
                  <StylePicker profile={profile} onWear={wear} busy={busy} />
                </div>
              ) : null}

              {profile.own ? null : (
                <div className="profile-foot">
                  <button className="btn" type="button" disabled={!window.__chatCanType} onClick={() => {
                    dialog.current.close();
                    window.setChatWhisperTarget({ id: profile.userId, name: profile.name });
                  }}>Whisper</button>
                </div>
              )}
            </>
          )}
        </div>
      </dialog>
    );
  };
})();

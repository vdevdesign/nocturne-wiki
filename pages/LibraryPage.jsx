const LIBRARY_STARTER_BOOKS = [
  { id: 'starter-arcane', title: 'Principles of the Arcane', author: 'Elthizar Adventurer Academy', collection: 'library', color: '#5a4290', body: 'An introduction to magical theory for first years.\n\nMagic is not a gift; it is a grammar. Every spell is a sentence spoken in the language beneath the world. This text covers the Weave, the schools of magic, spell levels, wild magic, ritual magic, and scribing spell scrolls.\n\nThe oldest sources leave gaps around the ninth school and the six who stood in the circle. A student note in the library copy reads: “Everything that’s missing is missing from the same hundred years.”' },
  { id: 'starter-beasts', title: 'Vanished Beasts', author: 'Orsolya Fenwright', collection: 'library', color: '#2b4a52', body: 'A catalogue of vanished creatures of Nocturne, with sketches by the author.\n\nThe Lanternwing Moth · The Tidecaller Whale · The Starhorn Elk · The Ashback Tortoise · The Glasswing Drake · The Riverglass Otter · The Hushwolf · The Mirrorscale Serpent · The Cloudstrider · The Hearthbird.\n\nThe creatures vanished in the same rough age. Their remains look far younger than they should, and every one appears in sailors’ tales of lands beyond the sea, lands that do not exist.' },
  { id: 'starter-primer', title: "A Child's Primer of Lullabies", author: 'Gathered by Wenna Hollis', collection: 'library', color: '#7c5f8f', body: 'Songs for small ones at the edge of sleep, gathered from the cradles of Nocturne.\n\nMoss for a pillow and moonlight for sheet,\ndew on the clover and dew on your feet.\nWings folded in, little one, wings folded tight,\nthe willows will watch you the whole of the night.\n\nThese songs come from fey cradles in Kirael, warm sand in Vardok, stilt houses on the Ember Isles, and the misty dormitories of Elthizar.' },
  { id: 'starter-ledger', title: 'The Wild Court Ledger', author: 'Volume the Ninth', collection: 'world', color: '#2f5a45', body: 'A true account of gifts given and received by the Court of Kirael, with notes on visits and courtesies.\n\nThe fey court records every gift, because among the fey a gift that goes unrecorded becomes a debt that goes unpaid. A promise is a gift. Write it down. What His Majesty asks to be left out is left out. The Office obeys.\n\nThe entries record gifts between King Oberon and Lord Azareth, a mortal noble of the western plains, and the promise to stand as guardian to Azareth’s daughter.' },
  { id: 'starter-tide', title: "The Captain's Log of the Gray Tide", author: 'Captain Odran Pell, master', collection: 'world', color: '#55656f', body: 'Out of Umbra, bound west, past the Last Buoy.\n\nThe log was found aboard a hull drifting off the Ember Isles. There was no crew. The book was dry. The shipwrights judged its timber over a hundred years old; the paint was fresh.\n\nThe captain sailed west for thirteen days and returned to the Ember Isles from the east. Each crossing brought him to a different year. His final entry reads: “There is no west. There is no east either, not really. There is only here.”' },
  { id: 'starter-remedies', title: 'Recipes and Remedies', author: 'The Herb Wives of Zenith', collection: 'world', color: '#7a5a33', body: 'For kitchen and stillroom. Third edition, revised and enlarged.\n\nIncludes honeyed moss bread, Sylph Woods tea for sleeplessness, frost-bite salve, fever-willow draught, calendula wash, and honey-ember chicken wings. The handwritten margins warn: “The cold comes up from BELOW. It doesn’t stop at the door.”\n\nA later note is signed C.W.: “I wrote all of this down last time too. I hope you read it sooner this time.”' },
  { id: 'starter-diary', title: 'A Worn Leather Journal', author: 'O.', collection: 'world', color: '#5a3b2a', body: 'If found, return to no one.\n\nThe journal tells of a house at the edge of nothing, a lost silver locket, time stopping for three breaths, and a voice that is “good company, which is the worst thing I can say about it.”\n\nIts last plea: “My love, if this finds you, I am sorry for all of it. Bring the moon home.”' },
  { id: 'starter-heroes', title: 'Heroes of the First Sealing', author: 'Aldous Wrenfield, chronicler', collection: 'library', color: '#4a357a', body: 'What is known, and what is not, of the six who stood in the circle.\n\nBefore the kingdoms, there was a thing that had no name. Under it, people woke, worked, ate and slept exactly as they were told. The six drew a circle and stood in it. When it was over, the thing was sealed, held, waiting.\n\nThe price of the sealing was the memory of it. The oldest rolls leave space for the six names. In every copy found, the space is empty.' },
  { id: 'starter-wild', title: 'On Wild Magic and Its Perils', author: 'Magistra Ilse Varrow', collection: 'library', color: '#3a2463', body: 'A practical guide for the gifted and those who live near them.\n\nMost magic is learned. Wild magic is had. It answers the caster’s heart before it answers their will. That is its gift, and its problem.\n\nLearn your triggers. Steady the body first: breath, then shoulders, then hands. Practise small spells often, and great spells rarely. Keep a friend nearby who knows what to do.' }
];
const LIBRARY_COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/tiff', 'image/heic', 'image/heif', 'image/svg+xml'];
function paginateLibraryText(body, limit = 950) {
  const pages = [];
  String(body || '').split(/\n\s*\n/).filter(Boolean).forEach(block => {
    if (block.length <= limit) {
      pages.push(block);
      return;
    }
    let remaining = block;
    while (remaining.length > limit) {
      let cut = remaining.lastIndexOf(' ', limit);
      if (cut < limit * 0.6) cut = limit;
      pages.push(remaining.slice(0, cut));
      remaining = remaining.slice(cut).trimStart();
    }
    if (remaining) pages.push(remaining);
  });
  return pages.length ? pages : ['This book has no written pages yet.'];
}
const LIBRARY_COVER_ART = {
  'starter-arcane': '<circle cx="50" cy="50" r="39"/><circle cx="50" cy="50" r="28"/><path d="M50 12L61 43L88 50L61 57L50 88L39 57L12 50L39 43Z"/><circle cx="50" cy="50" r="5" fill="currentColor"/>',
  'starter-beasts': '<path d="M50 76V51M50 54Q40 30 18 23M37 39L25 40M29 31L26 17M50 54Q60 30 82 23M63 39L75 40M71 31L74 17"/><path d="M40 77Q50 65 60 77L66 91H34Z"/>',
  'starter-primer': '<path d="M54 15A31 31 0 1 0 82 67A25 25 0 1 1 54 15Z"/><path d="M24 79Q50 91 76 79M28 79V86M72 79V86"/><path d="M77 21L80 28L87 31L80 34L77 41L74 34L67 31L74 28Z" fill="currentColor"/>',
  'starter-ledger': '<circle cx="50" cy="52" r="32"/><path d="M50 19C42 37 42 67 50 85M50 19C58 37 58 67 50 85M19 52H81M28 31Q50 43 72 31M28 73Q50 61 72 73"/><path d="M50 37L56 47L68 49L59 57L61 69L50 63L39 69L41 57L32 49L44 47Z"/>',
  'starter-tide': '<circle cx="50" cy="50" r="36"/><path d="M50 18V82M18 50H82M27 27L73 73M73 27L27 73"/><path d="M50 20L57 47L50 43L43 47Z" fill="currentColor"/><path d="M19 68Q30 60 41 68T63 68T85 68M19 78Q30 70 41 78T63 78T85 78"/>',
  'starter-remedies': '<path d="M30 55H70L66 78Q50 89 34 78Z"/><path d="M40 55Q37 43 50 39Q63 43 60 55M50 39V19M50 34Q37 32 34 22Q46 21 50 30M51 31Q58 20 70 22Q67 33 51 36"/><path d="M42 67H58"/>',
  'starter-diary': '<path d="M59 16A31 31 0 1 0 83 68A24 24 0 1 1 59 16Z"/><path d="M25 79Q47 64 69 44M29 77L24 69L37 70M48 59L52 69M57 51L66 55"/><circle cx="76" cy="25" r="2" fill="currentColor"/>',
  'starter-heroes': '<circle cx="50" cy="50" r="39"/><path d="M50 14L60 40L86 50L60 60L50 86L40 60L14 50L40 40Z M50 23L67 68L23 43H77L33 68Z"/><circle cx="50" cy="50" r="5" fill="currentColor"/>',
  'starter-wild': '<circle cx="50" cy="50" r="39"/><path d="M50 50C51 42 63 42 64 52C66 65 49 72 38 63C24 51 33 31 49 27C68 22 82 39 76 58C70 79 42 85 25 70"/><path d="M50 12L54 24L66 28L54 32L50 44L46 32L34 28L46 24Z"/>'
};
const libraryCoverArt = book => LIBRARY_COVER_ART[book.id] || '';

function NativeAlexiosLibrary() {
  const mountRef = React.useRef(null);
  const [loadError, setLoadError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    const styles = [];
    const links = [];
    const rootSelector = '#alexios-native-root';

    function scopeRules(rules) {
      Array.from(rules || []).forEach(rule => {
        if (rule.type === CSSRule.STYLE_RULE) {
          rule.selectorText = rule.selectorText.split(',').map(selector => {
            const trimmed = selector.trim();
            const root = trimmed.replace(/(^|[\s>+~])(?:html|body|:root)(?=$|[,\s.#:[>+~])/g, `$1${rootSelector}`);
            return root === trimmed ? `${rootSelector} ${trimmed}` : root;
          }).join(', ');
        } else if (rule.cssRules && rule.type !== CSSRule.KEYFRAMES_RULE) {
          scopeRules(rule.cssRules);
        }
      });
    }

    async function mountOriginalLibrary() {
      try {
        const response = await fetch('/Alexios%20Library.html');
        if (!response.ok) throw new Error('Could not load the original library.');
        const source = await response.text();
        if (!active || !mountRef.current) return;
        const parsed = new DOMParser().parseFromString(source, 'text/html');
        const root = mountRef.current;
        const script = parsed.querySelector('script');
        parsed.body.querySelectorAll('script').forEach(node => node.remove());
        root.replaceChildren(...Array.from(parsed.body.childNodes));

        parsed.head.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
          const copy = document.createElement('link');
          copy.rel = 'stylesheet';
          copy.href = link.href;
          document.head.appendChild(copy);
          links.push(copy);
        });
        parsed.querySelectorAll('style').forEach(style => {
          const copy = document.createElement('style');
          copy.textContent = style.textContent;
          document.head.appendChild(copy);
          styles.push(copy);
          try {
            scopeRules(copy.sheet.cssRules);
          } catch (error) {
            console.warn('Could not scope an Alexios Library style rule:', error);
          }
        });

        const layout = document.createElement('style');
        layout.textContent = `
          #alexios-native-root{display:block;width:100%;min-height:100%;background:var(--theme-main-bg,#140e24);color:var(--theme-text,#efe9f8)}
          #alexios-native-root #shelfView{width:100%;max-width:none;min-height:100%;margin:0;padding:clamp(22px,4vw,44px) max(3vw,16px) 48px}
          #alexios-native-root #readerView{width:100%;min-height:100dvh}
        `;
        document.head.appendChild(layout);
        styles.push(layout);

        if (!script) throw new Error('The original library script was not found.');
        new Function(script.textContent)();
      } catch (error) {
        console.error('Could not mount the original library:', error);
        if (active) setLoadError(error.message || 'Could not load the library.');
      }
    }

    mountOriginalLibrary();
    return () => {
      active = false;
      styles.forEach(style => style.remove());
      links.forEach(link => link.remove());
      if (mountRef.current) mountRef.current.replaceChildren();
    };
  }, []);

  return h('div', null,
    loadError && h('p', { className: 'empty-note', role: 'alert' }, loadError),
    h('div', { id: 'alexios-native-root', ref: mountRef })
  );
}

window.LibraryPage = function LibraryPage() {
  const [books, setBooks] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [status, setStatus] = React.useState('');
  const [reader, setReader] = React.useState(null);
  const [readerPage, setReaderPage] = React.useState(0);
  const [libraryFilter, setLibraryFilter] = React.useState('all');
  const [editor, setEditor] = React.useState(null);
  const [importName, setImportName] = React.useState('');
  const [importRevision, setImportRevision] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [coverPreview, setCoverPreview] = React.useState('');
  const [authorFromFile, setAuthorFromFile] = React.useState('');
  const isDM = !!window.currentUserIsDM;

  React.useEffect(() => {
    if (!editor) setCoverPreview('');
  }, [editor]);

  const loadBooks = React.useCallback(async () => {
    setLoading(true);
    const sb = window.sb;
    if (sb && window.currentUserId) {
      try {
        let query = sb.from('library_books')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false });
        if (!window.currentUserIsDM) query = query.eq('visible_to_players', true);
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          const titles = new Set(data.map(book => String(book.title || '').trim().toLowerCase()));
          setBooks([...data, ...LIBRARY_STARTER_BOOKS.filter(book => !titles.has(book.title.toLowerCase()))]);
          setLoading(false);
          return;
        }
        setStatus(error?.message || 'Could not load the library.');
      } catch (_) {
        setStatus('Could not load the library.');
      }
    }

    try {
      const local = JSON.parse(window.localStorage.getItem('nocturne-library-books') || '[]');
      const visibleLocal = isDM ? local : local.filter(book => book.visible_to_players !== false);
      const titles = new Set(visibleLocal.map(book => String(book.title || '').trim().toLowerCase()));
      setBooks([...visibleLocal, ...LIBRARY_STARTER_BOOKS.filter(book => !titles.has(book.title.toLowerCase()))]);
    } catch (_) {
      setBooks(LIBRARY_STARTER_BOOKS);
    }
    setLoading(false);
  }, [isDM]);

  React.useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  React.useEffect(() => {
    if (typeof window.syncNocturneLibraryBooks === 'function') window.syncNocturneLibraryBooks();
  }, [books]);

  async function importBookFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatus('Book files must be smaller than 2 MB.');
      event.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      const fallbackTitle = file.name.replace(/\.(md|markdown|txt)$/i, '').replace(/[_-]+/g, ' ').trim();
      // Read YAML-style front matter (--- \n title: ... \n author: ... \n ---) when present.
      const front = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(text);
      let meta = {};
      let bodyText = text;
      if (front) {
        front[1].split(/\r?\n/).forEach(line => {
          const match = /^([a-zA-Z_]+)\s*:\s*(.*)$/.exec(line);
          if (match) meta[match[1].toLowerCase()] = match[2].replace(/^["']|["']$/g, '').trim();
        });
        bodyText = text.slice(front[0].length);
      } else {
        // Fall back to the first “# Title” heading as the title.
        const heading = /^#\s+(.+)$/m.exec(text);
        if (heading) meta.title = heading[1].trim();
      }
      const nextAuthor = meta.author || '';
      setAuthorFromFile(nextAuthor);
      setEditor(current => ({
        ...current,
        title: String(current?.title || '').trim() || meta.title || fallbackTitle || 'Imported Book',
        author: String(current?.author || '').trim() || nextAuthor,
        body: bodyText.trim()
      }));
      setImportName(file.name);
      setImportRevision(revision => revision + 1);
      setStatus(`Imported ${file.name}. Review the text, then save the book.`);
    } catch (_) {
      setStatus('Could not read that book file.');
    } finally {
      event.target.value = '';
    }
  }

  function previewLibraryCover(event) {
    const file = event.target.files?.[0];
    if (!file) {
      setCoverPreview('');
      return;
    }
    if (!LIBRARY_COVER_TYPES.includes(file.type)) {
      setStatus('Unsupported cover type. Use JPEG, PNG, WebP, GIF, AVIF, BMP, TIFF, HEIC/HEIF, or SVG.');
      return;
    }
    setStatus('');
    const reader = new FileReader();
    reader.onload = () => setCoverPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  }

  React.useEffect(() => {
    if (!reader && !editor) return undefined;
    const closeOnEscape = event => {
      if (event.key === 'Escape') {
        setReader(null);
        setEditor(null);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [reader, editor]);

  async function saveBook(event) {
    event.preventDefault();
    if (!isDM) return;
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') || '').trim();
    const author = String(form.get('author') || '').trim();
    const body = String(form.get('body') || '').trim();
    const externalCoverUrl = String(form.get('cover_url') || '').trim();
    const visible = form.get('visible') === 'on';
    if (!title) {
      setStatus('Give the book a title.');
      return;
    }

    setSaving(true);
    setStatus('');
    const sb = window.sb;
    let coverUrl = editor?.cover_url || '';
    let coverPath = editor?.cover_path || null;
    const coverFile = form.get('cover_file');

    if (coverFile instanceof File && coverFile.size > 0 && !LIBRARY_COVER_TYPES.includes(coverFile.type)) {
      setStatus('Unsupported cover type. Use JPEG, PNG, WebP, GIF, AVIF, BMP, TIFF, HEIC/HEIF, or SVG.');
      setSaving(false);
      return;
    }
    if (coverFile instanceof File && coverFile.size > 10 * 1024 * 1024) {
      setStatus('Cover images must be smaller than 10 MB.');
      setSaving(false);
      return;
    }

    if (sb && coverFile instanceof File && coverFile.size > 0) {
      const extension = (coverFile.name.split('.').pop() || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase();
      const path = `covers/${crypto.randomUUID ? crypto.randomUUID() : Date.now()}.${extension}`;
      const { error: uploadError } = await sb.storage.from('library-covers').upload(path, coverFile, {
        cacheControl: '3600', upsert: false, contentType: coverFile.type
      });
      if (uploadError) {
        setStatus(`Cover upload failed: ${uploadError.message}`);
        setSaving(false);
        return;
      }
      coverUrl = sb.storage.from('library-covers').getPublicUrl(path).data.publicUrl;
      coverPath = path;
    } else if (externalCoverUrl) {
      coverUrl = externalCoverUrl;
      coverPath = editor?.cover_path || null;
    } else if (!externalCoverUrl && coverFile?.size === 0) {
      coverUrl = editor?.cover_url || '';
    }

    const row = {
      title,
      author,
      body,
      cover_url: coverUrl,
      cover_path: coverPath,
      visible_to_players: visible,
      sort_order: editor?.sort_order ?? 0,
      created_by: window.currentUserId || null
    };

    if (sb && window.currentUserId) {
      let result;
      if (editor?.id) result = await sb.from('library_books').update(row).eq('id', editor.id).select().maybeSingle();
      else result = await sb.from('library_books').insert(row).select().maybeSingle();
      if (result.error) {
        setStatus(result.error.message);
        setSaving(false);
        return;
      }
    } else {
      const local = JSON.parse(window.localStorage.getItem('nocturne-library-books') || '[]');
      if (editor?.id) {
        const index = local.findIndex(book => book.id === editor.id);
        if (index >= 0) local[index] = { ...local[index], ...row, id: editor.id, created_at: local[index].created_at };
      } else {
        local.unshift({ ...row, id: `local-${Date.now()}`, created_at: new Date().toISOString() });
      }
      window.localStorage.setItem('nocturne-library-books', JSON.stringify(local));
    }

    setEditor(null);
    setCoverPreview('');
    setSaving(false);
    setStatus(`Saved “${title}”.`);
    await loadBooks();
  }

  async function deleteBook(book) {
    if (!isDM || !book) return;
    if (!window.confirm(`Delete “${book.title}”?`)) return;
    const sb = window.sb;
    if (sb && window.currentUserId && !String(book.id).startsWith('local-')) {
      const { error } = await sb.from('library_books').delete().eq('id', book.id);
      if (error) {
        setStatus(error.message);
        return;
      }
      if (book.cover_path) await sb.storage.from('library-covers').remove([book.cover_path]);
    } else {
      const local = JSON.parse(window.localStorage.getItem('nocturne-library-books') || '[]');
      window.localStorage.setItem('nocturne-library-books', JSON.stringify(local.filter(item => item.id !== book.id)));
    }
    if (reader?.id === book.id) setReader(null);
    await loadBooks();
  }

  function renderBookBody(book) {
    if (window.marked && typeof window.marked.parse === 'function') {
      return h('div', { className: 'library-reader-markdown', dangerouslySetInnerHTML: { __html: window.marked.parse(book.body || '') } });
    }
    return h('div', { className: 'library-reader-text' }, book.body || 'This book has no written pages yet.');
  }

  return h(PageSection, { id: 'library', eyebrow: 'Campaign Resources', title: 'Library', subtitle: 'Lore, references, and books from across the realm.' },
    h('style', null, `
      #library>.eyebrow,#library>.title,#library>.subtitle{display:none}
      #library{width:100%;max-width:none;min-height:100%;margin:0;padding:0}
      #library .library-supabase-details{margin-top:22px;border-top:1px solid var(--border);padding-top:14px}
      #library .library-supabase-details>summary{cursor:pointer;color:var(--text);font-weight:600;padding:8px 0}
      @media(max-width:600px){#library .library-supabase-details{margin-top:16px}
    `),
    h(NativeAlexiosLibrary),
    h('details', { className: 'library-supabase-details' },
      h('summary', null, 'Manage Supabase books and cover uploads'),
    h('style', null, `
      #library .library-toolbar { display:flex; justify-content:flex-end; margin-bottom:18px; }
      #library .library-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:18px; }
      #library .library-card { position:relative; min-height:300px; padding:0; overflow:hidden; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text); text-align:left; cursor:pointer; }
      #library .library-card-cover { position:absolute; inset:0; background-size:cover; background-position:center; transition:transform .35s ease; }
      #library .library-card-cover::before { content:''; position:absolute; z-index:1; inset:6%; border:1px solid rgba(232,207,145,.72); box-shadow:inset 0 0 0 3px rgba(232,207,145,.12); pointer-events:none; }
      #library .library-card-cover::after { content:''; position:absolute; inset:0; background:linear-gradient(180deg,rgba(8,8,12,.08) 20%,rgba(8,8,12,.82) 72%,rgba(8,8,12,.96)); }
      #library .library-card:hover .library-card-cover { transform:scale(1.025); }
      #library .library-card-content { position:absolute; z-index:1; left:18px; right:18px; bottom:16px; }
      #library .library-card-title { margin:0 0 6px; color:#fff; font-size:1.22rem; line-height:1.18; text-shadow:0 2px 10px #000; }
      #library .library-card-author { margin:0; color:rgba(255,255,255,.78); font-size:.86rem; }
      #library .library-card-hidden { position:absolute; z-index:2; top:10px; left:10px; padding:4px 8px; border-radius:4px; background:#18151c; color:var(--text); font-size:.72rem; }
      #library .library-card-actions { position:absolute; z-index:3; top:8px; right:8px; display:flex; gap:6px; }
      #library .library-card-actions button { width:32px; height:32px; border:1px solid rgba(255,255,255,.25); border-radius:50%; background:rgba(10,10,14,.82); color:#fff; cursor:pointer; }
      #library .library-modal-backdrop { position:fixed; z-index:1000; inset:0; display:grid; place-items:center; padding:24px; background:rgba(5,5,8,.78); }
      #library .library-modal { width:min(760px,100%); max-height:calc(100vh - 48px); overflow:auto; border:1px solid var(--border); border-radius:8px; background:var(--surface); box-shadow:0 24px 70px rgba(0,0,0,.45); }
      #library .library-editor { width:min(620px,100%); padding:22px; }
      #library .library-reader { min-height:420px; }
      #library .library-reader-header { display:grid; grid-template-columns:180px 1fr; gap:22px; align-items:end; min-height:220px; padding:22px; background-size:cover; background-position:center; position:relative; }
      #library .library-reader-header::before { content:''; position:absolute; inset:0; background:linear-gradient(90deg,rgba(8,8,12,.92),rgba(8,8,12,.35)),linear-gradient(0deg,rgba(8,8,12,.94),transparent 70%); }
      #library .library-reader-header > * { position:relative; z-index:1; }
      #library .library-reader-header h3 { margin:0; color:#fff; font-size:2rem; }
      #library .library-reader-author { color:rgba(255,255,255,.8); }
      #library .library-reader-body { padding:28px; line-height:1.75; }
      #library .library-reader-markdown { max-width:68ch; margin:auto; }
      #library .library-reader-text { max-width:68ch; margin:auto; white-space:pre-wrap; }
      #library .library-form { display:grid; gap:14px; }
      #library .library-form label { display:grid; gap:6px; font-size:.86rem; }
      #library .library-form input, #library .library-form textarea { width:100%; box-sizing:border-box; }
      #library .library-form textarea { min-height:220px; resize:vertical; }
      #library .library-form-row { display:flex; justify-content:flex-end; gap:8px; }
      #library .library-cover-preview { display:flex; align-items:flex-end; gap:12px; }
      #library .library-cover-preview img { width:96px; aspect-ratio:2/3; object-fit:cover; border-radius:4px 7px 7px 4px; border:1px solid var(--gold-dim, #8a713a); background:var(--surface-2); }
      #library .library-visible-row { display:flex; align-items:center; gap:8px; }
      #library .library-visible-row input { width:auto; }
      @media (max-width:560px) { #library .library-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; } #library .library-card { min-height:235px; } #library .library-card-content { left:12px; right:12px; bottom:12px; } #library .library-reader-header { grid-template-columns:1fr; } }
    `),
    h('style', null, `
      #library .library-toolbar{justify-content:space-between;align-items:center;gap:12px}
      #library .alexios-hall{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin:-6px 0 8px}
      #library .alexios-hall-copy{max-width:720px}
      #library .alexios-hall-copy p{margin:6px 0 0;color:var(--text-muted,#b7abc9)}
      #library .library-filters{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 20px}
      #library .library-filter{border:1px solid #5b4b7e;border-radius:999px;background:#211838;color:#efe9f8;padding:8px 13px;min-height:38px}
      #library .library-filter.active{background:#d8b45c;border-color:#d8b45c;color:#241808}
      #library .library-grid{grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:34px 24px;padding:18px 4px 30px;border-bottom:14px solid #2b1f17;background:linear-gradient(to top,rgba(0,0,0,.22),transparent 50px);box-shadow:0 18px 22px -16px #000}
      #library .library-card{min-height:0;aspect-ratio:2/3;border:0;border-radius:4px 7px 7px 4px;background:radial-gradient(120% 90% at 60% 30%,#5a447d,#2b1c43);box-shadow:0 14px 26px rgba(0,0,0,.48),inset 0 0 0 1px rgba(255,255,255,.06);transition:transform .25s ease,box-shadow .25s ease}
      #library .library-card:hover{transform:translateY(-6px) rotate(-1deg);box-shadow:0 22px 30px rgba(0,0,0,.55)}
      #library .library-card-cover{background-size:cover;background-position:center}
      #library .library-card-cover::before{inset:5.5% 6%;border:3px double rgba(238,211,149,.8);border-radius:3px;box-shadow:inset 0 0 0 1px rgba(238,211,149,.2)}
      #library .library-cover-art{position:absolute;z-index:1;top:17%;left:25%;width:50%;height:34%;display:grid;place-items:center;color:#e5ca86;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4));pointer-events:none}
      #library .library-cover-art svg{width:100%;height:100%;overflow:visible}
      #library .library-cover-art svg *{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
      #library .library-cover-art svg [fill="currentColor"]{fill:currentColor}
      #library .library-card-cover::after{background:linear-gradient(180deg,rgba(8,8,12,.02),rgba(8,8,12,.12) 48%,rgba(8,8,12,.9))}
      #library .library-card-content{left:14px;right:14px;bottom:14px;text-align:center}
      #library .library-card-title{font-family:Georgia,'Times New Roman',serif;color:#f6efdc;font-size:1.1rem;letter-spacing:0}
      #library .library-card-author{font-family:Georgia,'Times New Roman',serif;color:#d8cba8}
      #library .alexios-reader-backdrop{position:fixed;z-index:1000;inset:0;display:flex;flex-direction:column;align-items:center;padding:14px 18px 20px;background:radial-gradient(120% 80% at 50% -10%,#3a2a63 0%,#1d1534 45%,#140e24 100%)}
      #library .alexios-reader-bar{width:min(1120px,100%);display:flex;align-items:center;gap:12px;margin-bottom:8px}
      #library .alexios-reader-bar h3{flex:1;margin:0;color:#f6efdc;font-family:Georgia,'Times New Roman',serif}
      #library .alexios-count{color:#b9adc9;font-size:.82rem}
      #library .alexios-stage{width:min(1120px,100%);flex:1;min-height:360px;display:grid;grid-template-columns:1fr 1fr;align-items:center}
      #library .alexios-page{height:min(66vh,720px);max-height:calc(100vh - 150px);overflow:hidden;background:radial-gradient(130% 90% at 30% 40%,#f3ead3 60%,#e9dcbc 100%);color:#2a2118;box-shadow:0 12px 34px rgba(0,0,0,.48);container-type:inline-size}
      #library .alexios-page.left{border-radius:4px 0 0 4px;border-right:1px solid #cbbd9b}
      #library .alexios-page.right{border-radius:0 4px 4px 0;border-left:1px solid #cbbd9b}
      #library .alexios-page-inner{height:100%;overflow:auto;padding:9cqw 8cqw 10cqw;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:clamp(15px,2.4cqw,22px);line-height:1.55;scrollbar-color:#b9a47a transparent;scrollbar-width:thin}
      #library .alexios-page-inner h2{font-family:Georgia,'Times New Roman',serif;color:#3b2a66;font-size:1.35em;margin:0 0 .7em}
      #library .alexios-page-inner h3{color:#3b2a66}
      #library .alexios-page-inner p{margin:0 0 1.15em}
      #library .alexios-cover-title{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;min-height:100%;gap:1em}
      #library .alexios-cover-title h2{font-size:2em;line-height:1.08}
      #library .alexios-cover-emblem{display:block;width:34%;height:28%;color:#9a762f}
      #library .alexios-cover-emblem svg{width:100%;height:100%}
      #library .alexios-cover-emblem svg *{fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
      #library .alexios-cover-emblem svg [fill="currentColor"]{fill:currentColor}
      #library .alexios-mobile-page{display:none}
      #library .alexios-reader-nav{display:flex;align-items:center;justify-content:center;gap:12px;padding-top:10px}
      #library .alexios-reader-nav button:disabled{opacity:.35}
      @media(max-width:760px){#library .alexios-stage{grid-template-columns:1fr}#library .alexios-page.left{display:none}#library .alexios-page.right{border:0;border-radius:4px;max-width:520px;width:100%;justify-self:center}#library .alexios-mobile-page{display:block}#library .alexios-desktop-page{display:none}#library .alexios-hall{align-items:center}}
    `),
    h('div', { className: 'library-toolbar' },
      h('div', { className: 'alexios-hall-copy' }, h('p', null, 'Choose a cover to open it, then turn the pages.')),
      isDM && h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { setImportName(''); setImportRevision(0); setEditor({ title: '', author: '', body: '', cover_url: '', visible_to_players: true }); } }, '+ Add book')
    ),
    status && h('p', { className: 'empty-note', role: 'status' }, status),
    h('div', { className: 'library-filters', role: 'toolbar', 'aria-label': 'Filter library books' },
      h('button', { type: 'button', className: `library-filter${libraryFilter === 'all' ? ' active' : ''}`, 'aria-pressed': libraryFilter === 'all', onClick: () => setLibraryFilter('all') }, 'All books'),
      h('button', { type: 'button', className: `library-filter${libraryFilter === 'library' ? ' active' : ''}`, 'aria-pressed': libraryFilter === 'library', onClick: () => setLibraryFilter('library') }, 'Alexios Library'),
      h('button', { type: 'button', className: `library-filter${libraryFilter === 'world' ? ' active' : ''}`, 'aria-pressed': libraryFilter === 'world', onClick: () => setLibraryFilter('world') }, 'Found in the world')
    ),
    loading
      ? h('p', { className: 'empty-note' }, 'Loading library...')
      : books.length === 0
        ? h('p', { className: 'empty-note' }, 'No books have been added yet.')
        : h('div', { className: 'library-grid' }, books
          .filter(book => libraryFilter === 'all' || (book.collection || (String(book.author || '').toLowerCase().includes('world') ? 'world' : 'library')) === libraryFilter)
          .map(book => h('div', {
            key: book.id, className: 'library-card', role: 'button', tabIndex: 0,
            onClick: () => { setReader(book); setReaderPage(0); }, onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setReader(book); setReaderPage(0); } },
            'aria-label': `Read ${book.title}`
          },
            h('span', { className: 'library-card-cover', style: book.cover_url
              ? { backgroundImage: `url(${JSON.stringify(book.cover_url).slice(1, -1)})` }
              : book.color ? { backgroundImage: `linear-gradient(145deg, ${book.color}, #171222)` } : undefined }),
            !book.cover_url && libraryCoverArt(book) && h('span', { className: 'library-cover-art', 'aria-hidden': true, dangerouslySetInnerHTML: { __html: `<svg viewBox="0 0 100 100">${libraryCoverArt(book)}</svg>` } }),
            !book.visible_to_players && h('span', { className: 'library-card-hidden' }, 'Hidden'),
            isDM && !book.id?.startsWith('starter-') && h('span', { className: 'library-card-actions' },
              h('button', { type: 'button', title: 'Edit book', 'aria-label': `Edit ${book.title}`, onClick: event => { event.stopPropagation(); setImportName(''); setImportRevision(0); setEditor(book); } }, '✎'),
              h('button', { type: 'button', title: 'Delete book', 'aria-label': `Delete ${book.title}`, onClick: event => { event.stopPropagation(); deleteBook(book); } }, '×')
            ),
            h('span', { className: 'library-card-content' },
              h('h3', { className: 'library-card-title' }, book.title),
              h('p', { className: 'library-card-author' }, book.author || 'Nocturne Archive')
            )
          ))),

    reader && (() => {
      const chunks = paginateLibraryText(reader.body);
      const maxPage = Math.ceil(chunks.length / 2);
      const spreadIndex = Math.max(0, readerPage - 1);
      const left = readerPage > 0 ? chunks[spreadIndex * 2] || '' : '';
      const right = readerPage > 0 ? chunks[spreadIndex * 2 + 1] || '' : '';
      const renderSpreadPage = text => window.marked && typeof window.marked.parse === 'function'
        ? h('div', { dangerouslySetInnerHTML: { __html: window.marked.parse(text) } })
        : h('div', null, text);
      return h('div', { className: 'alexios-reader-backdrop', role: 'presentation' },
        h('header', { className: 'alexios-reader-bar' },
          h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => setReader(null) }, 'Back to the shelf'),
          h('h3', null, reader.title),
          h('span', { className: 'alexios-count' }, `Page ${readerPage + 1} of ${Math.max(1, maxPage + 1)}`)
        ),
        h('div', { className: 'alexios-stage' },
          h('article', { className: 'alexios-page left' }, h('div', { className: 'alexios-page-inner' }, readerPage === 0 ? h('h2', null, reader.author || 'Nocturne Archive') : renderSpreadPage(left))),
          h('article', { className: 'alexios-page right', onClick: event => { if (event.target === event.currentTarget) setReaderPage(page => Math.min(maxPage, page + 1)); } },
            h('div', { className: 'alexios-page-inner' },
              readerPage === 0 ? h('div', { className: 'alexios-cover-title' },
                !reader.cover_url && libraryCoverArt(reader) && h('span', { className: 'alexios-cover-emblem', 'aria-hidden': true, dangerouslySetInnerHTML: { __html: `<svg viewBox="0 0 100 100">${libraryCoverArt(reader)}</svg>` } }),
                h('h2', null, reader.title), h('p', null, reader.author || 'Nocturne Archive')
              ) : h(React.Fragment, null,
                h('div', { className: 'alexios-desktop-page' }, renderSpreadPage(right)),
                h('div', { className: 'alexios-mobile-page' }, renderSpreadPage(left), renderSpreadPage(right))
              )
            )
          )
        ),
        h('nav', { className: 'alexios-reader-nav', 'aria-label': 'Turn book pages' },
          h('button', { type: 'button', className: 'btn', disabled: readerPage === 0, onClick: () => setReaderPage(page => Math.max(0, page - 1)) }, 'Previous page'),
          h('button', { type: 'button', className: 'btn solid', disabled: readerPage >= maxPage, onClick: () => setReaderPage(page => Math.min(maxPage, page + 1)) }, 'Turn the page')
        )
      );
    })(),

    editor && h('div', { className: 'library-modal-backdrop', role: 'presentation', onMouseDown: event => { if (event.target === event.currentTarget) setEditor(null); } },
      h('div', { className: 'library-modal library-editor', role: 'dialog', 'aria-modal': true, 'aria-label': editor.id ? 'Edit book' : 'Add book' },
        h('h3', null, editor.id ? 'Edit book' : 'Add book'),
        h('form', { key: `library-editor-${importRevision}`, className: 'library-form', onSubmit: saveBook },
          h('label', null, 'Import .md book file', h('input', { name: 'book_file', type: 'file', accept: '.md,.markdown,.txt,text/markdown,text/plain', onChange: importBookFile }), h('span', { className: 'empty-note' }, 'Reads Markdown (and optional --- front matter for title/author). Maximum 2 MB.'), importName && h('span', { className: 'empty-note' }, `Imported: ${importName}`)),
          h('label', null, 'Title', h('input', { name: 'title', className: 'input-field', defaultValue: editor.title || '', required: true, maxLength: 120 })),
          h('label', null, 'Author or source', h('input', { name: 'author', className: 'input-field', defaultValue: editor.author || '', maxLength: 120 })),
          h('label', null, 'Cover photo', h('input', { name: 'cover_file', type: 'file', accept: 'image/*,' + LIBRARY_COVER_TYPES.join(','), onChange: previewLibraryCover }), h('span', { className: 'empty-note' }, 'JPEG, PNG, WebP, GIF, AVIF, BMP, TIFF, HEIC/HEIF, or SVG. Maximum 10 MB.')),
          (coverPreview || editor.cover_url) && h('div', { className: 'library-cover-preview' }, h('img', { src: coverPreview || editor.cover_url, alt: 'Cover preview' }), h('span', { className: 'empty-note' }, coverPreview ? 'New cover preview — save to apply.' : 'Current cover')),
          h('label', null, 'Or cover image URL', h('input', { name: 'cover_url', className: 'input-field', type: 'url', defaultValue: editor.cover_url || '', placeholder: 'https://...' })),
          h('label', null, 'Book text (Markdown)', h('textarea', { name: 'body', className: 'input-field', defaultValue: editor.body || '', placeholder: 'Use Markdown for headings, bold text, lists, and links.' })),
          h('label', { className: 'library-visible-row' }, h('input', { name: 'visible', type: 'checkbox', defaultChecked: editor.visible_to_players !== false }), h('span', null, 'Visible to players')),
          h('div', { className: 'library-form-row' },
            h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setEditor(null) }, 'Cancel'),
            h('button', { type: 'submit', className: 'btn', disabled: saving }, saving ? 'Saving...' : 'Save book')
          )
        )
      )
    )
    )
  );
};

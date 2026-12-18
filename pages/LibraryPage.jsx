// The shelf and the page-turning reader live in library/library.js. This file
// decides which books are on the shelf and gives the DM the tools to manage them.
//
// Supabase is the only source of books, so "Private" is enforced by the
// library_books read policy rather than by this page. library/books.json only
// holds the styling for the original twelve, matched by title.
const LIBRARY_VERSION = '20261218-overview';
const LIBRARY_BUCKET = 'library-covers';
const LIBRARY_LOCAL_KEY = 'nocturne-library-books';
const LIBRARY_COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/tiff', 'image/heic', 'image/heif', 'image/svg+xml'];
const LIBRARY_MAX_IMAGE = 10 * 1024 * 1024;

const libraryTitleKey = title => String(title || '').trim().toLowerCase();
// index.html declares `const sb`, which is not a property of window.
const libraryClient = () => {
  const client = window.sb || (typeof sb !== 'undefined' ? sb : null);
  return client && window.currentUserId && window.currentUserId !== 'dev-user' ? client : null;
};

async function libraryFetch(path, kind) {
  // Relative on purpose: the live site is served from /nocturne-wiki/, not the domain root.
  const response = await fetch(`${path}?v=${LIBRARY_VERSION}`);
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status}).`);
  return kind === 'json' ? response.json() : response.text();
}

async function uploadLibraryImage(client, folder, file) {
  const extension = ((file.type.split('/')[1] || 'jpg').replace('svg+xml', 'svg').replace('jpeg', 'jpg')).replace(/[^a-z0-9]/gi, '');
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from(LIBRARY_BUCKET).upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
  if (error) throw new Error(`Picture upload failed: ${error.message}`);
  return { path, url: client.storage.from(LIBRARY_BUCKET).getPublicUrl(path).data.publicUrl };
}

function readLibraryFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

async function checkLibraryImage(file) {
  if (!LIBRARY_COVER_TYPES.includes(file.type)) throw new Error('Unsupported picture type. Use JPEG, PNG, WebP, GIF, AVIF, BMP, or SVG.');
  if (file.size > LIBRARY_MAX_IMAGE) throw new Error('Pictures must be smaller than 10 MB.');
  const url = await readLibraryFile(file);
  await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = resolve;
    image.onerror = () => reject(new Error('This browser cannot display that picture. Save it as a JPEG or PNG and try again.'));
    image.src = url;
  });
  return url;
}

// Pulls title, author, cover and embedded pictures out of an imported book file.
async function parseLibraryFile(file) {
  let text = await file.text();
  const meta = {};
  const front = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(text);
  if (front) {
    front[1].split(/\r?\n/).forEach(line => {
      const match = /^([a-zA-Z_]+)\s*:\s*(.*)$/.exec(line);
      if (match) meta[match[1].toLowerCase()] = match[2].replace(/^["']|["']$/g, '').trim();
    });
    text = text.slice(front[0].length);
  }
  const found = [];
  text = text.replace(/!\[([^\]]*)\]\((data:image\/[a-z0-9.+-]+;base64,[^)\s]+)\)/gi, (match, alt, data) => {
    found.push({ alt, data });
    return `![${alt}](picture-${found.length})`;
  });
  const pictures = {};
  let cover = null;
  for (let index = 0; index < found.length; index += 1) {
    const { alt, data } = found[index];
    const name = `picture-${index + 1}`;
    const blob = await (await fetch(data)).blob();
    if (!cover && /^cover\b/i.test(alt)) {
      cover = { file: blob, preview: data };
      text = text.replace(`![${alt}](${name})`, () => '');
    } else {
      pictures[name] = { file: blob, preview: data };
    }
  }
  const heading = /^#\s+(.+)$/m.exec(text);
  const fileName = file.name.replace(/\.(md|markdown|txt)$/i, '').replace(/_/g, ' ').trim();
  return { title: meta.title || (heading && heading[1].trim()) || fileName || 'Imported Book', author: meta.author || '', body: text.trim(), cover, pictures };
}

const fillLibraryPictures = (body, pictures, key) => body.replace(/\]\((picture-\d+)\)/g, (match, name) => pictures[name] ? `](${pictures[name][key]})` : match);

// Splits book Markdown into the sections the reader turns into pages (title page, then one per ## heading)
// and finds every picture, with its character range so the editor can jump to it.
function libraryOutline(body) {
  const sections = [];
  const lines = body.split('\n');
  let at = 0;
  let section = null;
  let inTitle = /^#\s/.test(body.trimStart());
  const open = (name, start, kind) => { section = { name, start, kind, words: 0, pictures: [] }; sections.push(section); };
  open(inTitle ? 'Title page' : 'Opening', 0, inTitle ? 'title' : 'text');
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (inTitle && (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed) || /^#{2,3}\s/.test(trimmed) || trimmed.startsWith('|'))) {
      inTitle = false;
      if (!/^##\s/.test(trimmed)) open('Opening', at, 'text');
    }
    if (/^##\s/.test(trimmed)) open(trimmed.replace(/^##\s+/, '').replace(/[*_`]/g, '') || 'Untitled page', at, 'text');
    const found = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
    let match;
    while ((match = found.exec(line))) {
      const alt = match[1] !== undefined ? match[1] : ((match[0].match(/\balt=["']([^"']*)["']/i) || [])[1] || '');
      section.pictures.push({ alt, src: match[2] || match[3], start: at + match.index, end: at + match.index + match[0].length, line: index + 1 });
    }
    if (!/^(#{1,6}\s|-{3,}$|\*{3,}$|_{3,}$)/.test(trimmed)) section.words += (line.replace(/!\[[^\]]*\]\([^)]*\)|<[^>]+>/g, '').match(/[\p{L}\p{N}'’-]+/gu) || []).length;
    at += line.length + 1;
  });
  return sections.filter((item, index) => index === 0 || item.kind !== 'text' || item.words || item.pictures.length || item.name !== 'Opening');
}

function scopeLibraryRules(rules, rootSelector) {
  Array.from(rules || []).forEach(rule => {
    if (rule.type === CSSRule.STYLE_RULE) {
      rule.selectorText = rule.selectorText.split(',').map(selector => {
        const trimmed = selector.trim();
        const root = trimmed.replace(/(^|[\s>+~])(?:html|body|:root)(?=$|[,\s.#:[>+~])/g, `$1${rootSelector}`);
        return root === trimmed ? `${rootSelector} ${trimmed}` : root;
      }).join(', ');
    } else if (rule.cssRules && rule.type !== CSSRule.KEYFRAMES_RULE) {
      scopeLibraryRules(rule.cssRules, rootSelector);
    }
  });
}

let libraryAssets = null;
function loadLibraryAssets() {
  if (!libraryAssets) {
    libraryAssets = (async () => {
      const [css, manifest] = await Promise.all([
        libraryFetch('library/library.css'),
        libraryFetch('library/books.json', 'json'),
        new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = `library/library.js?v=${LIBRARY_VERSION}`;
          script.onload = resolve;
          script.onerror = () => reject(new Error('Could not load the library reader.'));
          document.head.appendChild(script);
        })
      ]);
      const fonts = document.createElement('link');
      fonts.rel = 'stylesheet';
      fonts.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,500;1,600&family=Gelasio:ital,wght@0,400;0,600;1,400&family=IM+Fell+English:ital@0;1&family=Kalam:wght@400&display=swap';
      document.head.appendChild(fonts);
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
      scopeLibraryRules(style.sheet.cssRules, '#alexios-native-root');
      return manifest;
    })();
    libraryAssets.catch(() => { libraryAssets = null; });
  }
  return libraryAssets;
}

// The reader owns everything inside this element, so React must never re-render it.
const AlexiosShelf = React.memo(function AlexiosShelf({ rootRef }) {
  return h('div', { id: 'alexios-native-root', ref: rootRef });
}, () => true);

// originalCover: the picture the book shipped with (library/books.json), if it is one of the original twelve
function LibraryEditor({ book, originalCover, onClose, onSaved }) {
  const [title, setTitle] = React.useState(book.title || '');
  const [author, setAuthor] = React.useState(book.author || '');
  const [body, setBody] = React.useState(book.body || '');
  const [collection, setCollection] = React.useState(book.collection === 'world' ? 'world' : 'library');
  const [isPublic, setIsPublic] = React.useState(book.id ? book.visible_to_players !== false : false);
  // null = keep the current cover, { remove: true } = no cover, { original: true } = the shipped picture, otherwise a new file
  const [cover, setCover] = React.useState(null);
  // same shape for the back cover; with no picture the drawn cloth back is used
  const [backCover, setBackCover] = React.useState(null);
  const [pictures, setPictures] = React.useState({});
  const [view, setView] = React.useState('write'); // write, preview or overview
  const jumpRef = React.useRef(null); // text range to select once the writing box is back
  const [error, setError] = React.useState('');
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const textRef = React.useRef(null);
  const edit = setter => value => { setDirty(true); setter(value); };

  const requestClose = () => {
    if (saving) return;
    if (dirty && !window.confirm('Close without saving your changes?')) return;
    onClose();
  };
  React.useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function withFile(event, action) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setNote('');
    try {
      await action(file);
      setDirty(true);
    } catch (problem) {
      setError(problem.message || 'Could not read that file.');
    }
  }

  const importFile = event => withFile(event, async file => {
    if (file.size > 20 * 1024 * 1024) throw new Error('Book files must be smaller than 20 MB.');
    if (body.trim() && !window.confirm('Replace the contents of this book with the imported file?')) return;
    const parsed = await parseLibraryFile(file);
    setTitle(current => current.trim() || parsed.title);
    setAuthor(current => current.trim() || parsed.author);
    setBody(parsed.body);
    setPictures(parsed.pictures);
    if (parsed.cover) setCover(parsed.cover);
    setNote(`Imported ${file.name}. Review it, then save.`);
  });

  const pickCover = event => withFile(event, async file => setCover({ file, preview: await checkLibraryImage(file) }));
  const pickBackCover = event => withFile(event, async file => setBackCover({ file, preview: await checkLibraryImage(file) }));

  const addPicture = event => withFile(event, async file => {
    const preview = await checkLibraryImage(file);
    const used = [...Object.keys(pictures), ...(body.match(/picture-\d+/g) || [])].map(name => Number(name.slice(8)));
    const name = `picture-${Math.max(0, ...used) + 1}`;
    const at = textRef.current ? textRef.current.selectionStart : body.length;
    setPictures(current => ({ ...current, [name]: { file, preview } }));
    setBody(current => `${current.slice(0, at)}\n\n![Sketch](${name})\n\n${current.slice(at)}`);
  });

  async function save(event) {
    event.preventDefault();
    const client = libraryClient();
    if (!client || !window.currentUserIsDM) { setError('Sign in as the DM to save books.'); return; }
    if (!title.trim()) { setError('Give the book a title.'); return; }
    setSaving(true);
    setError('');
    const uploaded = [];
    try {
      const row = { title: title.trim(), author: author.trim(), collection, visible_to_players: isPublic };
      if (cover?.file) {
        const saved = await uploadLibraryImage(client, 'covers', cover.file);
        uploaded.push(saved.path);
        row.cover_url = saved.url;
        row.cover_path = saved.path;
      } else if (cover?.remove) {
        row.cover_url = null;
        row.cover_path = null;
      } else if (cover?.original) {
        row.cover_url = originalCover;
        row.cover_path = null;
      }
      // back-cover columns are only written when the back changes, so saving still works before they are added in Supabase
      if (backCover?.file) {
        const saved = await uploadLibraryImage(client, 'covers', backCover.file);
        uploaded.push(saved.path);
        row.back_cover_url = saved.url;
        row.back_cover_path = saved.path;
      } else if (backCover?.remove) {
        row.back_cover_url = null;
        row.back_cover_path = null;
      }
      const links = {};
      for (const [name, picture] of Object.entries(pictures)) {
        if (!body.includes(`](${name})`)) continue;
        const saved = await uploadLibraryImage(client, 'pictures', picture.file);
        uploaded.push(saved.path);
        links[name] = { url: saved.url };
      }
      row.body = fillLibraryPictures(body, links, 'url').trim();
      const table = client.from('library_books');
      const { data, error: saveError } = book.id
        ? await table.update(row).eq('id', book.id).select().maybeSingle()
        : await table.insert({ ...row, sort_order: book.sort_order || 0, created_by: window.currentUserId }).select().maybeSingle();
      if (saveError) throw new Error(/back_cover/.test(saveError.message) ? 'Back covers need two new columns. Run supabase-library-books.sql in the Supabase SQL editor, then save again.' : saveError.message);
      if (!data) throw new Error('Nothing was saved. Check that this account has the dm role in Supabase.');
      const replaced = [cover && book.cover_path, backCover && book.back_cover_path].filter(Boolean);
      if (replaced.length) await client.storage.from(LIBRARY_BUCKET).remove(replaced);
      onSaved(`Saved “${row.title}” as ${isPublic ? 'public' : 'private'}.`);
    } catch (problem) {
      if (uploaded.length) client.storage.from(LIBRARY_BUCKET).remove(uploaded).catch(() => {});
      setError(problem.message || 'Could not save the book.');
      setSaving(false);
    }
  }

  // after leaving the overview, select the chosen picture or heading in the writing box and scroll it into view
  React.useEffect(() => {
    const range = jumpRef.current;
    const box = textRef.current;
    if (view !== 'write' || !range || !box) return;
    jumpRef.current = null;
    box.focus();
    box.setSelectionRange(range.start, range.end);
    const lineHeight = parseFloat(getComputedStyle(box).lineHeight) || 20;
    box.scrollTop = Math.max(0, (body.slice(0, range.start).split('\n').length - 3) * lineHeight);
  }, [view]);
  const jumpTo = (start, end) => { jumpRef.current = { start, end }; setView('write'); };
  const removePicture = picture => {
    if (!window.confirm(`Take “${picture.alt || 'this picture'}” out of the book?`)) return;
    edit(setBody)(`${body.slice(0, picture.start)}${body.slice(picture.end)}`.replace(/\n{3,}/g, '\n\n'));
  };
  const pictureSrc = src => (pictures[src] ? pictures[src].preview : src);
  const outline = view === 'overview' ? libraryOutline(body) : [];
  const pictureCount = outline.reduce((sum, item) => sum + item.pictures.length, 0);

  const coverImage = cover ? cover.preview : book.cover_url;
  const backImage = backCover ? backCover.preview : book.back_cover_url;
  return h('div', { className: 'library-modal-backdrop' },
    h('div', { className: 'library-modal', role: 'dialog', 'aria-modal': true, 'aria-label': book.id ? 'Edit book' : 'New book' },
      // header stays pinned while the modal scrolls, so Save is always in reach
      h('div', { className: 'library-modal-head' },
        h('div', { className: 'library-modal-title' },
          h('h3', null, book.id ? `Edit “${book.title}”` : 'New book'),
          h('div', { className: 'library-form-row' },
            h('button', { type: 'button', className: 'btn btn-secondary', disabled: saving, onClick: requestClose }, 'Cancel'),
            h('button', { type: 'submit', form: 'library-book-form', className: 'btn', disabled: saving }, saving ? 'Saving…' : 'Save book'))),
        note && h('p', { className: 'library-note', role: 'status' }, note),
        error && h('p', { className: 'library-error', role: 'alert' }, error)
      ),
      h('form', { id: 'library-book-form', className: 'library-form', onSubmit: save },
        h('div', { className: 'library-form-top' },
          h('div', { className: 'library-covers' },
            h('div', { className: 'library-cover-box' },
              h('strong', null, 'Front cover'),
              coverImage ? h('img', { src: coverImage, alt: 'Front cover preview' }) : h('div', { className: 'library-no-cover' }, 'No cover. A plain one with the title will be drawn.'),
              h('label', { className: 'btn btn-sm library-file' }, coverImage ? 'Change front' : 'Upload front', h('input', { type: 'file', name: 'cover', accept: 'image/*', onChange: pickCover })),
              coverImage && h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => edit(setCover)({ remove: true }) }, 'Remove front'),
              originalCover && coverImage !== originalCover && h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => edit(setCover)({ original: true, preview: originalCover }) }, 'Reset to original cover')
            ),
            h('div', { className: 'library-cover-box' },
              h('strong', null, 'Back cover'),
              backImage ? h('img', { src: backImage, alt: 'Back cover preview' }) : h('div', { className: 'library-no-cover' }, 'No picture. The plain cloth back will be drawn.'),
              h('label', { className: 'btn btn-sm library-file' }, backImage ? 'Change back' : 'Upload back', h('input', { type: 'file', name: 'back_cover', accept: 'image/*', onChange: pickBackCover })),
              backImage && h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => edit(setBackCover)({ remove: true }) }, 'Remove back')
            )
          ),
          h('div', { className: 'library-fields' },
            h('label', null, 'Title', h('input', { name: 'title', className: 'input-field', value: title, required: true, maxLength: 120, onChange: event => edit(setTitle)(event.target.value) })),
            h('label', null, 'Author or source', h('input', { name: 'author', className: 'input-field', value: author, maxLength: 120, onChange: event => edit(setAuthor)(event.target.value) })),
            h('label', null, 'Where it was found', h('select', { name: 'collection', className: 'input-field', value: collection, onChange: event => edit(setCollection)(event.target.value) },
              h('option', { value: 'library' }, 'Alexios Library'), h('option', { value: 'world' }, 'Found in the world'))),
            h('fieldset', { className: 'library-visibility' }, h('legend', null, 'Who can read it'),
              h('label', null, h('input', { type: 'radio', name: 'visibility', checked: isPublic, onChange: () => edit(setIsPublic)(true) }), 'Public: every player'),
              h('label', null, h('input', { type: 'radio', name: 'visibility', checked: !isPublic, onChange: () => edit(setIsPublic)(false) }), 'Private: only the DM'))
          )
        ),
        h('div', { className: 'library-body-bar' },
          h('strong', null, 'Contents'),
          h('div', { className: 'library-views', role: 'group', 'aria-label': 'Show contents as' },
            [['write', 'Write'], ['preview', 'Preview'], ['overview', 'Overview']].map(([key, name]) =>
              h('button', { key, type: 'button', className: 'btn btn-secondary btn-sm', 'aria-pressed': view === key, onClick: () => setView(key) }, name))),
          view === 'write' && h('label', { className: 'btn btn-secondary btn-sm library-file' }, 'Insert picture', h('input', { type: 'file', name: 'picture', accept: 'image/*', onChange: addPicture })),
          h('label', { className: 'btn btn-secondary btn-sm library-file' }, 'Import .md file', h('input', { type: 'file', name: 'book_file', accept: '.md,.markdown,.txt,text/markdown,text/plain', onChange: importFile }))
        ),
        view === 'preview' && h('div', { className: 'library-preview', dangerouslySetInnerHTML: { __html: window.renderLibraryMarkdown(fillLibraryPictures(body, pictures, 'preview')) } }),
        view === 'overview' && h('div', { className: 'library-overview' },
          h('p', { className: 'library-overview-sum' },
            `${outline.length} ${outline.length === 1 ? 'section' : 'sections'}, ${pictureCount} ${pictureCount === 1 ? 'picture' : 'pictures'}. `,
            'Long sections run over several pages in the book. Choose a heading or picture to find it in the text.'),
          h('ol', { className: 'library-sections' }, outline.map((item, index) =>
            h('li', { key: `${index}-${item.start}`, className: 'library-section' },
              h('div', { className: 'library-section-head' },
                h('button', { type: 'button', className: 'library-link', onClick: () => jumpTo(item.start, item.start) }, item.name),
                h('span', null, `${item.words} ${item.words === 1 ? 'word' : 'words'}`)),
              item.pictures.length
                ? h('ul', { className: 'library-thumbs' }, item.pictures.map(picture =>
                  h('li', { key: picture.start },
                    h('button', { type: 'button', className: 'library-thumb', onClick: () => jumpTo(picture.start, picture.end), 'aria-label': `Show ${picture.alt || 'picture'} in the text, line ${picture.line}` },
                      h('img', { src: pictureSrc(picture.src), alt: '' })),
                    h('span', { className: 'library-thumb-name' }, picture.alt || 'No description'),
                    h('span', { className: 'library-thumb-line' }, `Line ${picture.line}${pictures[picture.src] ? ' · not saved yet' : ''}`),
                    h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => removePicture(picture) }, 'Remove'))))
                : h('p', { className: 'library-none' }, 'No pictures')))),
          !body.trim() && h('p', { className: 'library-none' }, 'The book has no text yet.')),
        view === 'write' && h(RichText, { sourceOnly: true, sourceRef: textRef, rows: 16, label: 'Book contents', value: body, onChange: edit(setBody) }),
        h('p', { className: 'library-hint' }, 'Markdown. Text above the first --- becomes the title page, and each ## heading starts a new page.')
      )
    )
  );
}

window.LibraryPage = function LibraryPage() {
  const rootRef = React.useRef(null);
  const shelfRef = React.useRef(null);
  const actionRef = React.useRef(null);
  const loadRef = React.useRef(0);
  const manifestRef = React.useRef([]);
  const rowsRef = React.useRef([]);
  const [isDM, setIsDM] = React.useState(false);
  const [ready, setReady] = React.useState(false); // true once books have loaded from Supabase
  const [status, setStatus] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [editor, setEditor] = React.useState(null);
  const [localBooks, setLocalBooks] = React.useState([]);

  const loadBooks = React.useCallback(async () => {
    const turn = ++loadRef.current;
    const current = () => turn === loadRef.current;
    try {
      const manifest = await loadLibraryAssets();
      if (!rootRef.current) return;
      manifestRef.current = manifest;
      if (!shelfRef.current) shelfRef.current = window.mountAlexiosLibrary(rootRef.current, (action, row) => actionRef.current(action, row));
      const client = libraryClient();
      const dm = !!client && !!window.currentUserIsDM;
      setIsDM(dm);
      if (!window.currentUserId) { // signed out: leave nothing from the last account behind
        rowsRef.current = [];
        setReady(false);
        setStatus('');
        setEditor(null);
        shelfRef.current.setBooks([]);
        return;
      }
      let rows = [];
      if (client) {
        const result = await client.from('library_books').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false });
        if (result.error) throw new Error(result.error.message);
        rows = result.data || [];
      }
      if (!current()) return;
      rowsRef.current = rows;
      setReady(!!client);

      const used = new Set();
      const styles = new Map(manifest.map(item => [libraryTitleKey(item.title), item]));
      const books = rows.map(row => {
        const style = styles.get(libraryTitleKey(row.title));
        const id = style && !used.has(style.id) ? style.id : `db-${row.id}`;
        used.add(id);
        return {
          ...(style || { c1: row.color || '#4a357a' }), id, title: row.title, author: row.author || '', body: row.body || '',
          coverUrl: row.cover_url || '', backCoverUrl: row.back_cover_url || '', tags: [row.collection === 'world' ? 'world' : 'lib'], isPublic: row.visible_to_players !== false, row
        };
      });
      books.sort((a, b) => b.isPublic - a.isPublic); // public books first; sort is stable, so the saved order holds within each group
      shelfRef.current.setBooks(books, { canManage: dm, emptyText: dm ? 'The shelves are empty. Choose “New book” to add one.' : 'The shelves are empty for now. Check back after the next session.' });

      let local = [];
      try { local = JSON.parse(window.localStorage.getItem(LIBRARY_LOCAL_KEY) || '[]'); } catch (_) { /* unreadable */ }
      setLocalBooks(dm && Array.isArray(local) ? local.filter(book => book && book.title) : []);
    } catch (error) {
      console.error('Library:', error);
      if (current()) setStatus(`The library could not be loaded: ${error.message || error}`);
    }
  }, []);

  React.useEffect(() => {
    loadBooks();
    window.addEventListener('nocturne-auth-changed', loadBooks);
    return () => window.removeEventListener('nocturne-auth-changed', loadBooks);
  }, [loadBooks]);

  async function run(task) {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      setStatus(await task(libraryClient()) || '');
    } catch (error) {
      setStatus(error.message || 'That did not work. Please try again.');
    }
    setBusy(false);
    await loadBooks();
  }

  // Earlier versions of this page could only save new books inside the DM's own browser.
  const moveLocalBooks = () => run(async client => {
    const rows = localBooks.map(book => ({ title: book.title, author: book.author || '', body: book.body || '', cover_url: book.cover_url || null, visible_to_players: false, created_by: window.currentUserId }));
    const { error } = await client.from('library_books').insert(rows);
    if (error) throw new Error(error.message);
    window.localStorage.removeItem(LIBRARY_LOCAL_KEY);
    return `Moved ${rows.length} ${rows.length === 1 ? 'book' : 'books'} into the library as private.`;
  });

  actionRef.current = (action, row) => {
    if (!isDM || busy) return;
    if (action === 'edit') { setStatus(''); setEditor(row); return; }
    if (action === 'visibility') {
      const makePublic = row.visible_to_players === false;
      run(async client => {
        const { data, error } = await client.from('library_books').update({ visible_to_players: makePublic }).eq('id', row.id).select('id');
        if (error) throw new Error(error.message);
        if (!data.length) throw new Error('Nothing changed. Check that this account has the dm role in Supabase.');
        return `“${row.title}” is now ${makePublic ? 'public' : 'private'}.`;
      });
    }
    if (action === 'delete' && window.confirm(`Delete “${row.title}”? This cannot be undone.`)) {
      run(async client => {
        const { data, error } = await client.from('library_books').delete().eq('id', row.id).select('id');
        if (error) throw new Error(error.message);
        if (!data.length) throw new Error('Nothing was deleted. Check that this account has the dm role in Supabase.');
        const files = [row.cover_path, row.back_cover_path].filter(Boolean);
        if (files.length) await client.storage.from(LIBRARY_BUCKET).remove(files);
        return `Deleted “${row.title}”.`;
      });
    }
  };

  return h(PageSection, { id: 'library', title: 'Library', subtitle: 'Lore, references, and books from across the realm.' },
    h('style', null, `
      #library>.title,#library>.subtitle{display:none}
      #library{width:100%;max-width:none;min-height:100%;margin:0;padding:0}
      #alexios-native-root{display:block;width:100%;min-height:100%;background:var(--theme-main-bg,#140e24);color:var(--theme-text,#efe9f8)}
      #alexios-native-root #shelfView{width:100%;max-width:none;min-height:100%;margin:0;padding:clamp(16px,2vw,24px) max(3vw,16px) 48px}
      #alexios-native-root .hall{padding-top:0;align-items:center}
      #alexios-native-root #readerView{width:100%;min-height:100dvh}
      #alexios-native-root [hidden]{display:none!important}
      #library .library-dm{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px max(3vw,16px);border-bottom:1px solid var(--line);background:var(--surface)}
      @media(min-width:769px){.has-top-bar.has-dm-controls #library .library-dm{padding-right:300px}}
      #library .library-dm p{flex:0 1 auto!important}
      #library .library-dm p{margin:0;flex:1 1 260px;color:var(--text)}
      #library .library-status{margin:0;padding:12px max(3vw,16px);color:var(--text);background:var(--surface-2)}
      #library .library-modal-backdrop{position:fixed;z-index:1000;inset:0;display:grid;place-items:center;padding:16px;background:rgba(5,5,8,.8)}
      #library .library-modal{width:min(860px,100%);max-height:calc(100dvh - 32px);overflow:auto;padding:22px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text)}
      #library .library-modal h3{margin:0}
      #library .library-modal-head{position:sticky;top:-22px;z-index:2;margin:-22px -22px 16px;padding:16px 22px 12px;background:var(--surface);border-bottom:1px solid var(--line)}
      #library .library-modal-title{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
      #library .library-modal-head .library-form-row{margin:0}
      #library .library-modal-head p{margin:10px 0 0}
      #library .library-form,#library .library-fields{display:grid;gap:14px;min-width:0}
      #library .library-form-top{display:grid;grid-template-columns:auto minmax(0,1fr);gap:20px}
      #library .library-covers{display:grid;grid-template-columns:repeat(2,140px);gap:14px;align-content:start}
      #library .library-fields>label{display:grid;gap:6px;font-size:.88rem}
      #library .library-form .input-field{width:100%;box-sizing:border-box}
      #library .library-form textarea.te-source{min-height:340px;resize:vertical;font-family:var(--font-mono,monospace);font-size:14px;line-height:1.55}
      #library .library-cover-box{display:grid;gap:8px;align-content:start}
      #library .library-cover-box img,#library .library-no-cover{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:3px 6px 6px 3px;background:var(--surface-2)}
      #library .library-no-cover{display:grid;place-items:center;padding:12px;box-sizing:border-box;text-align:center;font-size:.82rem;color:var(--text-dim);border:1px dashed var(--line)}
      #library .library-file{position:relative;overflow:hidden;text-align:center;cursor:pointer}
      #library .library-file input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
      #library .library-file:focus-within{outline:2px solid var(--gold);outline-offset:2px}
      #library .library-visibility{display:grid;gap:8px;margin:0;padding:10px 12px;border:1px solid var(--line);border-radius:6px;font-size:.9rem}
      #library .library-visibility label{display:flex;align-items:center;gap:8px}
      #library .library-visibility input{width:auto;margin:0}
      #library .library-body-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      #library .library-body-bar strong{flex:1 1 100px}
      #library .library-preview{min-height:340px;max-height:60vh;overflow:auto;padding:20px 24px;border-radius:6px;background:#f3ead3;color:#2a2118;font:17px/1.6 Gelasio,Georgia,serif}
      #library .library-preview :is(h1,h2,h3){color:#3b2a66;font-family:'Cormorant Garamond',Georgia,serif}
      #library .library-preview :is(p,li,td,th,em,strong){color:inherit}
      #library .library-preview img{display:block;max-width:min(100%,360px);height:auto;margin:12px auto}
      #library .library-views{display:flex;gap:4px}
      #library .library-views .btn[aria-pressed=true]{background:var(--theme-accent,var(--gold));color:var(--button-text,#22180a);border-color:var(--theme-accent,var(--gold))}
      #library .library-overview{min-height:340px;max-height:60vh;overflow:auto;padding:14px;border:1px solid var(--line);border-radius:6px;background:var(--surface-2)}
      #library .library-overview-sum{margin:0 0 12px;color:var(--text-dim);font-size:.88rem}
      #library .library-sections{list-style:none;margin:0;padding:0;display:grid;gap:10px;counter-reset:sec}
      #library .library-section{padding:10px 12px;border:1px solid var(--line);border-radius:6px;background:var(--surface);counter-increment:sec}
      #library .library-section-head{display:flex;align-items:baseline;gap:10px;justify-content:space-between}
      #library .library-section-head span{color:var(--text-dim);font-size:.8rem;white-space:nowrap}
      #library .library-link{border:0;background:none;padding:0;color:var(--gold);font:600 1rem 'Cormorant Garamond',Georgia,serif;text-align:left;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
      #library .library-link::before{content:counter(sec) '. ';color:var(--text-dim)}
      #library .library-thumbs{list-style:none;margin:10px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px}
      #library .library-thumbs li{display:grid;gap:4px;align-content:start}
      #library .library-thumb{padding:0;border:1px solid var(--line);border-radius:4px;background:#f3ead3;cursor:pointer;aspect-ratio:1;overflow:hidden}
      #library .library-thumb img{width:100%;height:100%;object-fit:contain;display:block}
      #library .library-thumb-name{font-size:.82rem;overflow-wrap:anywhere}
      #library .library-thumb-line{font-size:.74rem;color:var(--text-dim)}
      #library .library-none{margin:6px 0 0;color:var(--text-dim);font-size:.82rem}
      #library .library-hint{margin:0;color:var(--text-dim);font-size:.84rem}
      #library .library-note{margin:0;color:var(--gold)}
      #library .library-error{margin:0;padding:10px 12px;border:1px solid var(--rose);border-radius:6px}
      #library .library-form-row{display:flex;justify-content:flex-end;gap:8px}
      @media(max-width:560px){#library .library-form-top{grid-template-columns:1fr}#library .library-covers{grid-template-columns:repeat(2,minmax(0,140px))}#library .library-modal{padding:16px}#library .library-modal-head{top:-16px;margin:-16px -16px 14px;padding:12px 16px 10px}}
    `),
    isDM && ready && h('div', { className: 'library-dm' },
      h('p', null, 'Only you can see private books and these controls.'),
      h('button', { type: 'button', className: 'btn', disabled: busy, onClick: () => { setStatus(''); setEditor({}); } }, 'New book')),
    isDM && ready && localBooks.length > 0 && h('div', { className: 'library-dm' },
      h('p', null, `${localBooks.length} ${localBooks.length === 1 ? 'book was' : 'books were'} saved only in this browser: ${localBooks.map(book => book.title).join(', ')}.`),
      h('button', { type: 'button', className: 'btn btn-secondary', disabled: busy, onClick: moveLocalBooks }, 'Move into the library')),
    status && h('p', { className: 'library-status', role: 'status' }, status),
    h(AlexiosShelf, { rootRef }),
    editor && h(LibraryEditor, { key: editor.id || 'new', book: editor, originalCover: editor.id ? (manifestRef.current || []).find(item => libraryTitleKey(item.title) === libraryTitleKey(editor.title))?.cover || '' : '', onClose: () => setEditor(null), onSaved: message => { setEditor(null); setStatus(message); loadBooks(); } })
  );
};

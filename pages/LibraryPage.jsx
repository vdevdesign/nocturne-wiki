window.LibraryPage = function LibraryPage() {
  const [books, setBooks] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [status, setStatus] = React.useState('');
  const [reader, setReader] = React.useState(null);
  const [editor, setEditor] = React.useState(null);
  const [saving, setSaving] = React.useState(false);
  const isDM = !!window.currentUserIsDM;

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
          setBooks(data);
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
      setBooks(isDM ? local : local.filter(book => book.visible_to_players !== false));
    } catch (_) {
      setBooks([]);
    }
    setLoading(false);
  }, [isDM]);

  React.useEffect(() => {
    loadBooks();
  }, [loadBooks]);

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
    setSaving(false);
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
      #library .library-toolbar { display:flex; justify-content:flex-end; margin-bottom:18px; }
      #library .library-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:18px; }
      #library .library-card { position:relative; min-height:300px; padding:0; overflow:hidden; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text); text-align:left; cursor:pointer; }
      #library .library-card-cover { position:absolute; inset:0; background-size:cover; background-position:center; transition:transform .35s ease; }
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
      #library .library-visible-row { display:flex; align-items:center; gap:8px; }
      #library .library-visible-row input { width:auto; }
      @media (max-width:560px) { #library .library-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; } #library .library-card { min-height:235px; } #library .library-card-content { left:12px; right:12px; bottom:12px; } #library .library-reader-header { grid-template-columns:1fr; } }
    `),
    h('div', { className: 'library-toolbar' }, isDM && h('button', { type: 'button', className: 'btn btn-sm', onClick: () => setEditor({ title: '', author: '', body: '', cover_url: '', visible_to_players: true }) }, '+ Add book')),
    status && h('p', { className: 'empty-note', role: 'status' }, status),
    loading
      ? h('p', { className: 'empty-note' }, 'Loading library...')
      : books.length === 0
        ? h('p', { className: 'empty-note' }, 'No books have been added yet.')
        : h('div', { className: 'library-grid' }, books.map(book => h('div', {
            key: book.id, className: 'library-card', role: 'button', tabIndex: 0,
            onClick: () => setReader(book), onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setReader(book); } },
            'aria-label': `Read ${book.title}`
          },
            h('span', { className: 'library-card-cover', style: book.cover_url ? { backgroundImage: `url(${JSON.stringify(book.cover_url).slice(1, -1)})` } : undefined }),
            !book.visible_to_players && h('span', { className: 'library-card-hidden' }, 'Hidden'),
            isDM && h('span', { className: 'library-card-actions' },
              h('button', { type: 'button', title: 'Edit book', 'aria-label': `Edit ${book.title}`, onClick: event => { event.stopPropagation(); setEditor(book); } }, '✎'),
              h('button', { type: 'button', title: 'Delete book', 'aria-label': `Delete ${book.title}`, onClick: event => { event.stopPropagation(); deleteBook(book); } }, '×')
            ),
            h('span', { className: 'library-card-content' },
              h('h3', { className: 'library-card-title' }, book.title),
              h('p', { className: 'library-card-author' }, book.author || 'Nocturne Archive')
            )
          ))),

    reader && h('div', { className: 'library-modal-backdrop', role: 'presentation', onMouseDown: event => { if (event.target === event.currentTarget) setReader(null); } },
      h('article', { className: 'library-modal library-reader', role: 'dialog', 'aria-modal': true, 'aria-label': reader.title },
        h('header', { className: 'library-reader-header', style: reader.cover_url ? { backgroundImage: `url(${JSON.stringify(reader.cover_url).slice(1, -1)})` } : undefined },
          h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => setReader(null) }, 'Close'),
          h('div', null, h('h3', null, reader.title), h('p', { className: 'library-reader-author' }, reader.author || 'Nocturne Archive'))
        ),
        h('div', { className: 'library-reader-body' }, renderBookBody(reader))
      )
    ),

    editor && h('div', { className: 'library-modal-backdrop', role: 'presentation', onMouseDown: event => { if (event.target === event.currentTarget) setEditor(null); } },
      h('div', { className: 'library-modal library-editor', role: 'dialog', 'aria-modal': true, 'aria-label': editor.id ? 'Edit book' : 'Add book' },
        h('h3', null, editor.id ? 'Edit book' : 'Add book'),
        h('form', { className: 'library-form', onSubmit: saveBook },
          h('label', null, 'Title', h('input', { name: 'title', className: 'input-field', defaultValue: editor.title || '', required: true, maxLength: 120 })),
          h('label', null, 'Author or source', h('input', { name: 'author', className: 'input-field', defaultValue: editor.author || '', maxLength: 120 })),
          h('label', null, 'Cover image', h('input', { name: 'cover_file', type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' })),
          h('label', null, 'Or cover image URL', h('input', { name: 'cover_url', className: 'input-field', type: 'url', defaultValue: editor.cover_url || '', placeholder: 'https://...' })),
          h('label', null, 'Book text', h('textarea', { name: 'body', className: 'input-field', defaultValue: editor.body || '', placeholder: 'Use Markdown for headings, bold text, lists, and links.' })),
          h('label', { className: 'library-visible-row' }, h('input', { name: 'visible', type: 'checkbox', defaultChecked: editor.visible_to_players !== false }), h('span', null, 'Visible to players')),
          h('div', { className: 'library-form-row' },
            h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setEditor(null) }, 'Cancel'),
            h('button', { type: 'submit', className: 'btn', disabled: saving }, saving ? 'Saving...' : 'Save book')
          )
        )
      )
    )
  );
};

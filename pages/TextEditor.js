// The text editor used by every form on the site, plus safe Markdown display.
//   markdownEditor(id, value, rows, className, sourceAttributes, { compact }) returns the HTML for a form.
//   <RichText value onChange ... /> is the same editor for React forms.
//   <Markdown text /> and renderMarkdown(text) show what was written; markdownToText(text) strips it.
// Each editor is a formatted view (.te-body) that keeps a hidden textarea filled with Markdown, and the
// textarea is what gets saved. Every handler is on the document, because the edit forms are put back
// from saved HTML when someone cancels.
(() => {
  const PREFS_KEY = 'nocturne-text-editor';
  const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
  const keys = text => (MAC ? text.replace('Ctrl', '⌘') : text);

  /* ---------- Safe display ---------- */
  const SAFE_CLASS = /^(spoiler|spoiler-mask|empty-note|language-[\w-]+)$/;
  const UNSAFE_STYLE = /^(position|z-index|inset|top|right|bottom|left|transform|translate|scale|content|pointer-events|animation|transition|float|margin|display|width|height|min-|max-)/;
  window.DOMPurify?.addHook('uponSanitizeAttribute', (node, data) => {
    if (data.attrName === 'class') data.attrValue = data.attrValue.split(/\s+/).filter(name => SAFE_CLASS.test(name)).join(' ');
    if (data.attrName === 'style') {
      data.attrValue = data.attrValue.split(';').map(rule => rule.trim())
        .filter(rule => rule && !UNSAFE_STYLE.test(rule.toLowerCase()) && !/url\(|expression|\\/i.test(rule)).join('; ');
    }
    if ((data.attrName === 'class' || data.attrName === 'style') && !data.attrValue) data.keepAttr = false;
  });
  window.DOMPurify?.addHook('afterSanitizeAttributes', node => {
    if (node.tagName === 'A' && /^https?:/i.test(node.getAttribute('href') || '')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
  function safeHtml(html) {
    if (!window.DOMPurify) return escapeHtml(html);
    return DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea', 'svg', 'math', 'dialog'], FORBID_ATTR: ['id', 'name', 'popover', 'popovertarget'] });
  }
  if (window.marked) marked.setOptions({ breaks: true, gfm: true }); // Enter makes a line break

  function renderMarkdown(text, emptyLabel = 'No content available.') {
    if (!text) return `<p class="empty-note">${escapeHtml(emptyLabel)}</p>`;
    return window.marked ? safeHtml(marked.parse(String(text))) : escapeHtml(text);
  }
  function markdownToText(text) {
    const page = new DOMParser().parseFromString(renderMarkdown(text, '').replace(/<(br|\/p|\/li|\/h\d|\/td|hr)\b[^>]*>/g, '$& '), 'text/html');
    page.querySelectorAll('.spoiler, .spoiler-mask').forEach(node => { node.textContent = '(spoiler)'; });
    return page.body.textContent.replace(/\s+/g, ' ').trim();
  }

  /* ---------- Tools ---------- */
  const line = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  // [command, name, icon, shortcut]
  const TOOLS = [
    ['bold', 'Bold', '<b>B</b>', 'Ctrl+B'],
    ['italic', 'Italic', '<i>I</i>', 'Ctrl+I'],
    ['underline', 'Underline', '<u>U</u>', 'Ctrl+U'],
    ['strike', 'Strikethrough', '<s>S</s>', 'Ctrl+Shift+X'],
    ['color', 'Text colour', '<span class="te-ink">A</span>'],
    ['highlight', 'Highlight', '<span class="te-marker">A</span>'],
    ['bullets', 'Bulleted list', line('M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'), 'Ctrl+Shift+8'],
    ['numbers', 'Numbered list', line('M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v4M4 14h3l-3 4h3'), 'Ctrl+Shift+7'],
    ['outdent', 'Move list item out', line('M11 6h9M11 12h9M11 18h9M7 9l-3 3 3 3')],
    ['indent', 'Move list item in', line('M11 6h9M11 12h9M11 18h9M4 9l3 3-3 3')],
    ['center', 'Centre', line('M4 6h16M7 12h10M4 18h16')],
    ['link', 'Link', line('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'), 'Ctrl+K'],
    ['image', 'Picture', line('M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01')],
    ['table', 'Table', line('M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14M15 5v14')],
    ['rule', 'Dividing line', line('M4 12h16')],
    ['spoiler', 'Spoiler: hidden until clicked', line('M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM4 20 20 4')],
    ['clear', 'Clear formatting', line('M6 5h12M12 5l-2 9M5 19h9M16 15l4 4M20 15l-4 4')],
    ['undo', 'Undo', line('M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 11h-3'), 'Ctrl+Z'],
    ['redo', 'Redo', line('M16 5l4 4-4 4M20 9H10a6 6 0 0 0 0 11h3'), 'Ctrl+Shift+Z']
  ];
  const STYLES = [['p', 'Normal text'], ['h1', 'Big heading'], ['h2', 'Heading'], ['h3', 'Small heading'], ['blockquote', 'Quote'], ['pre', 'Plain block']];
  // Short notes show only these, whatever the toolbar is set to.
  const COMPACT = ['bold', 'italic', 'underline', 'strike', 'color', 'bullets', 'numbers', 'link', 'spoiler', 'undo', 'redo'];
  const INK = ['#e8b84a', '#e06c5f', '#e58fb8', '#a78bfa', '#6ea8fe', '#4fc3b5', '#7fbf6a', '#b0a8b9'];
  const MARKER = ['#e8b84a55', '#e06c5f55', '#e58fb855', '#a78bfa55', '#6ea8fe55', '#4fc3b555', '#7fbf6a55', '#b0a8b955'];

  function button(command, name, icon, shortcut) {
    const title = shortcut ? `${name} (${keys(shortcut)})` : name;
    return `<button type="button" data-te="${command}" title="${title}" aria-label="${name}">${icon}</button>`;
  }
  function markdownEditor(id, value, rows = 6, className = '', sourceAttributes = '', options = {}) {
    const safeId = escapeHtml(String(id));
    const text = value == null ? '' : String(value);
    const tools = options.compact ? TOOLS.filter(([command]) => COMPACT.includes(command)) : TOOLS;
    const label = escapeHtml(options.label || 'Text');
    return `<div class="text-editor${options.compact ? ' compact' : ''}${options.sourceOnly ? ' source-on source-only' : ''}" data-te-for="${safeId}">
      <div class="te-toolbar" role="toolbar" aria-label="Text formatting">
        <select data-te-style title="Text style" aria-label="Text style">${STYLES.map(([tag, name]) => `<option value="${tag}">${name}</option>`).join('')}</select>
        ${tools.map(tool => button(...tool)).join('')}
        <span class="te-toolbar-end">
          ${options.sourceOnly ? '' : button('source', 'Show the Markdown', line('M8 7l-5 5 5 5M16 7l5 5-5 5'))}
          ${options.compact ? '' : button('full', 'Full screen', line('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'))}
          ${button('settings', 'Choose which tools to show', line('M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4'))}
        </span>
      </div>
      <div class="te-panel" hidden></div>
      <div class="te-table-bar" role="group" aria-label="Table"><span>Table</span>
        <button type="button" data-te="row-add">Add row</button><button type="button" data-te="column-add">Add column</button>
        <button type="button" data-te="row-remove">Remove row</button><button type="button" data-te="column-remove">Remove column</button>
        <button type="button" data-te="table-remove">Remove table</button>
      </div>
      <div id="${safeId}-editor" class="te-body" data-markdown-editor-for="${safeId}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${label}" spellcheck="true" data-placeholder="${escapeHtml(options.placeholder || 'Start writing…')}" style="min-height:${Math.max(rows, 2) * 1.6}em">${text ? renderMarkdown(text, '') : ''}</div>
      <textarea id="${safeId}" rows="${rows}" class="te-source ${className}" aria-label="${label}, as Markdown" spellcheck="true" ${sourceAttributes}>${escapeHtml(text)}</textarea>
      <div class="te-foot"><span class="te-hint">Type # for a heading or - for a list. Select text to format it.</span><span class="te-count" aria-live="off"></span></div>
    </div>`;
  }

  /* ---------- Formatted text to Markdown ---------- */
  const BLOCK_TAGS = new Set(['P', 'DIV', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'HR', 'TABLE', 'SECTION', 'ARTICLE']);
  // "rgb(232, 184, 74)" back to "#e8b84a", as it was written.
  function hex(color) {
    const parts = String(color || '').match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
    if (!parts) return color;
    const two = number => Math.round(number).toString(16).padStart(2, '0');
    return `#${two(parts[1])}${two(parts[2])}${two(parts[3])}${parts[4] === undefined ? '' : two(parts[4] * 255)}`;
  }
  function markdownFromHtml(root) {
    const isElement = node => node.nodeType === Node.ELEMENT_NODE;
    const isList = node => isElement(node) && (node.tagName === 'UL' || node.tagName === 'OL');
    const isBlock = node => isElement(node) && BLOCK_TAGS.has(node.tagName);
    const inlineAll = nodes => Array.from(nodes).map(inline).join('');

    // Markdown ignores "**word **", so keep surrounding spaces outside the markers.
    function wrap(marker, content) {
      const [, before, text, after] = content.match(/^(\s*)([\s\S]*?)(\s*)$/);
      return text ? `${before}${marker}${text}${marker}${after}` : content;
    }
    function inline(node) {
      // A typed "<b" is text, not a tag.
      if (node.nodeType === Node.TEXT_NODE) return (node.nodeValue || '').replace(/​/g, '').replace(/<(?=[a-z/!?])/gi, '&lt;');
      if (!isElement(node)) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'style' || tag === 'script') return '';
      if (tag === 'br') return '\n';
      if (tag === 'code') return node.textContent ? `\`${node.textContent}\`` : '';
      const content = inlineAll(node.childNodes);
      if (tag === 'strong' || tag === 'b') return wrap('**', content);
      if (tag === 'em' || tag === 'i') return wrap('*', content);
      if (tag === 'del' || tag === 's' || tag === 'strike') return wrap('~~', content);
      if (tag === 'a') return content ? `[${content}](${node.getAttribute('href') || ''})` : '';
      if (tag === 'img') return `![${node.getAttribute('alt') || ''}](${node.getAttribute('src') || ''})`;
      if (tag === 'input' && node.type === 'checkbox') return node.hasAttribute('checked') ? '[x] ' : '[ ] ';
      if (['u', 'sup', 'sub', 'mark', 'small', 'kbd'].includes(tag)) return content ? `<${tag}>${content}</${tag}>` : '';
      if (tag === 'font' || tag === 'span') {
        if (!content) return '';
        const spoiler = ['spoiler', 'spoiler-mask'].find(name => node.classList.contains(name));
        if (spoiler) return `<span class="${spoiler}">${content}</span>`;
        const color = hex(node.style.color || node.getAttribute('color'));
        const back = hex(node.style.backgroundColor);
        const style = [color && color !== 'inherit' ? `color:${color}` : '', back && back !== 'transparent' ? `background-color:${back}` : ''].filter(Boolean).join(';');
        return style ? `<span style="${escapeHtml(style)}">${content}</span>` : content;
      }
      return content;
    }
    function listMarkdown(list, indent = '') {
      let number = list.tagName === 'OL' ? (list.start || 1) : 0;
      return Array.from(list.children).map(item => {
        // Browsers can nest an indented list directly inside its parent list.
        if (isList(item)) return listMarkdown(item, `${indent}${list.tagName === 'OL' ? '   ' : '  '}`);
        if (item.tagName !== 'LI') return '';
        const marker = list.tagName === 'OL' ? `${number++}.` : '-';
        const childIndent = indent + ' '.repeat(marker.length + 1);
        const children = Array.from(item.childNodes);
        const itemText = inlineAll(children.filter(child => !isList(child))).trim().replace(/\n+/g, `\n${childIndent}`);
        const nested = children.filter(isList).map(child => listMarkdown(child, childIndent)).join('');
        return `${indent}${marker} ${itemText}\n${nested}`;
      }).join('');
    }
    function tableMarkdown(table) {
      const rows = Array.from(table.rows).map(row => Array.from(row.cells).map(cell =>
        inlineAll(cell.childNodes).trim().replace(/\|/g, '\\|').replace(/\n+/g, '<br>')));
      if (!rows.length) return '';
      const row = cells => `| ${cells.join(' | ')} |`;
      return `${[row(rows[0]), row(rows[0].map(() => '---')), ...rows.slice(1).map(row)].join('\n')}\n\n`;
    }
    function block(node) {
      const tag = node.tagName.toLowerCase();
      if (node.classList.contains('empty-note')) return '';
      if (isList(node)) return `${listMarkdown(node)}\n`;
      const align = node.style.textAlign || node.getAttribute('align');
      if (/^(p|div|h[1-6])$/.test(tag) && /^(center|right)$/.test(align) && node.textContent.trim() && !Array.from(node.children).some(isBlock)) {
        // Markdown has no alignment, so these are kept as HTML.
        return `<${tag === 'div' ? 'p' : tag} style="text-align:${align}">${safeHtml(node.innerHTML).replace(/\n+/g, ' ')}</${tag === 'div' ? 'p' : tag}>\n\n`;
      }
      if (/^h[1-6]$/.test(tag)) {
        const heading = inlineAll(node.childNodes).trim().replace(/\n+/g, ' ');
        return heading ? `${'#'.repeat(Number(tag[1]))} ${heading}\n\n` : '';
      }
      if (tag === 'blockquote') {
        const quote = blocks(node.childNodes).trim();
        return quote ? `${quote.split('\n').map(text => `> ${text}`).join('\n')}\n\n` : '';
      }
      if (tag === 'pre') {
        const language = node.querySelector('code')?.className.match(/language-(\S+)/)?.[1] || '';
        const copy = node.cloneNode(true);
        copy.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
        return copy.textContent.trim() ? `\`\`\`${language}\n${copy.textContent.replace(/\n$/, '')}\n\`\`\`\n\n` : '';
      }
      if (tag === 'hr') return '---\n\n';
      if (tag === 'table') return tableMarkdown(node);
      return blocks(node.childNodes);
    }
    // Loose text sitting next to a block is its own paragraph; browsers create
    // that shape when a field is cleared and typed into again.
    function blocks(nodes) {
      let output = '';
      let run = '';
      const flush = () => {
        if (run.trim()) output += `${run.trim()}\n\n`;
        run = '';
      };
      Array.from(nodes).forEach(node => {
        if (isBlock(node)) { flush(); output += block(node); } else run += inline(node);
      });
      flush();
      return output;
    }
    return blocks(root.childNodes).replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\n+$/, '');
  }

  /* ---------- Shared pieces ---------- */
  const rootOf = node => (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('.text-editor') || null;
  const bodyOf = root => root.querySelector('.te-body');
  const sourceOf = root => root.querySelector('.te-source');
  const inSource = root => root.classList.contains('source-on');
  const saved = new WeakMap(); // where the caret was, for panels that take the focus

  function count(root) {
    const source = sourceOf(root);
    const limit = Number(source.getAttribute('maxlength')) || 0;
    const words = markdownToText(source.value.replace(/data:image[^)]*/g, '')).split(/\s+/).filter(Boolean).length;
    const badge = root.querySelector('.te-count');
    const over = limit && source.value.length > limit;
    badge.textContent = limit ? (over ? `${source.value.length - limit} characters too long` : `${source.value.length} / ${limit}`) : words ? `${words} ${words === 1 ? 'word' : 'words'}` : '';
    badge.classList.toggle('over', Boolean(over));
  }
  function changed(root) {
    count(root);
    sourceOf(root).dispatchEvent(new CustomEvent('te-change', { bubbles: true }));
  }
  // Browsers copy the theme's own colours and sizes into the text while editing. Only colours somebody
  // picked, or that were there to begin with, are kept.
  const picked = new Set();
  const probe = document.createElement('i');
  function canonical(color) {
    probe.style.color = '';
    probe.style.color = color || '';
    return probe.style.color;
  }
  function learnColors(body) {
    body.querySelectorAll('[style], font[color]').forEach(node => {
      [node.style.color, node.style.backgroundColor, node.getAttribute('color')].forEach(color => color && picked.add(canonical(color)));
    });
  }
  function tidy(body) {
    body.querySelectorAll('[style], font').forEach(node => {
      const spoiler = node.matches('.spoiler, .spoiler-mask');
      const color = canonical(node.style.color || node.getAttribute('color'));
      const back = canonical(node.style.backgroundColor);
      const align = node.style.textAlign;
      node.removeAttribute('style');
      if (!spoiler && picked.has(color)) node.style.color = color; else node.removeAttribute('color');
      if (!spoiler && picked.has(back)) node.style.backgroundColor = back;
      if (align === 'center' || align === 'right') node.style.textAlign = align;
      if (!node.getAttribute('style')) node.removeAttribute('style');
    });
  }
  const isBlank = body => !body.textContent.replace(/\u200b/g, '').trim() && !body.querySelector('img, hr, table, li');

  function sync(root) {
    const body = bodyOf(root);
    tidy(body);
    body.classList.toggle('empty', isBlank(body) && !body.querySelector('h1, h2, h3, blockquote, pre'));
    sourceOf(root).value = markdownFromHtml(body);
    changed(root);
  }
  function setValue(root, value) {
    sourceOf(root).value = value;
    const body = bodyOf(root);
    body.innerHTML = value ? renderMarkdown(value, '') : '';
    body.classList.toggle('empty', !value);
    count(root);
  }

  function currentRange(root) {
    const selection = window.getSelection();
    return selection.rangeCount && bodyOf(root).contains(selection.anchorNode) ? selection.getRangeAt(0) : null;
  }
  function remember(root) {
    const range = currentRange(root);
    if (range) saved.set(root, range.cloneRange());
  }
  function restore(root) {
    const body = bodyOf(root);
    const range = currentRange(root) || saved.get(root);
    body.focus();
    const selection = window.getSelection();
    if (range && body.contains(range.startContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
    } else if (!selection.rangeCount || !body.contains(selection.anchorNode)) {
      selection.selectAllChildren(body);
      selection.collapseToEnd();
    }
  }
  function around(root, selector) {
    const range = currentRange(root);
    const node = range?.commonAncestorContainer;
    const found = (node?.nodeType === 1 ? node : node?.parentElement)?.closest(selector);
    return found && bodyOf(root).contains(found) && found !== bodyOf(root) ? found : null;
  }
  const exec = (command, value) => document.execCommand(command, false, value);
  function withCss(command, value) {
    exec('styleWithCSS', true);
    exec(command, value);
    exec('styleWithCSS', false);
  }
  function unwrap(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    const first = element.firstChild;
    const last = element.lastChild;
    element.replaceWith(...element.childNodes);
    if (first && last) {
      range.setStartBefore(first);
      range.setEndAfter(last);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
  function caretIn(node) {
    const selection = window.getSelection();
    selection.selectAllChildren(node);
    selection.collapseToStart();
  }

  function setStyle(root, tag) {
    const quote = around(root, 'blockquote');
    if (quote && tag !== 'blockquote') exec('outdent');
    exec('formatBlock', `<${tag}>`);
  }
  // Tables and lines cannot sit inside a heading, quote or list, so they start below it.
  function freshLine(root) {
    const block = around(root, 'h1, h2, h3, h4, pre, blockquote, li') || around(root, 'p');
    if (block && (block.tagName !== 'P' || block.textContent.trim())) {
      let top = block;
      while (top.parentElement !== bodyOf(root)) top = top.parentElement;
      const next = document.createElement('p');
      next.innerHTML = '<br>';
      top.after(next);
      caretIn(next);
    }
    return false;
  }
  function toggleSpoiler(root) {
    const existing = around(root, '.spoiler, .spoiler-mask');
    if (existing) { unwrap(existing); return; }
    const range = currentRange(root);
    if (!range || range.collapsed) {
      exec('insertHTML', '<span class="spoiler-mask">hidden text</span>&nbsp;');
      return;
    }
    const holder = document.createElement('div');
    holder.append(range.cloneContents());
    holder.querySelectorAll('.spoiler, .spoiler-mask').forEach(node => node.replaceWith(...node.childNodes));
    const leaves = [...holder.querySelectorAll('p, li, h1, h2, h3, h4, td, th, div')].filter(node => !node.querySelector('p, li, h1, h2, h3, h4, td, th, div'));
    (leaves.length ? leaves : [holder]).forEach(node => {
      if (node.textContent.trim()) node.innerHTML = `<span class="spoiler-mask">${node.innerHTML}</span>`;
    });
    exec('insertHTML', holder.innerHTML);
  }

  /* ---------- Formatting the Markdown view ---------- */
  function sourceCommand(root, command, value) {
    const field = sourceOf(root);
    const { selectionStart: start, selectionEnd: end } = field;
    const text = field.value.slice(start, end);
    const put = (next, from, to) => {
      field.focus();
      field.setSelectionRange(from ?? start, to ?? end);
      // insertText keeps the browser's own undo working
      if (!exec('insertText', next)) field.setRangeText(next, from ?? start, to ?? end, 'end');
      return (from ?? start);
    };
    const wrap = (before, after = before) => {
      const at = put(before + text + after);
      field.setSelectionRange(at + before.length, at + before.length + text.length);
    };
    const lines = mark => {
      const from = field.value.lastIndexOf('\n', start - 1) + 1;
      const next = field.value.indexOf('\n', end);
      const to = next < 0 ? field.value.length : next;
      put(field.value.slice(from, to).split('\n').map((item, index) => mark(item.replace(/^(#{1,6} |> |- |\d+\. )/, ''), index)).join('\n'), from, to);
    };
    const simple = { bold: '**', italic: '*', strike: '~~' };
    if (simple[command]) wrap(simple[command]);
    else if (command === 'underline') wrap('<u>', '</u>');
    else if (command === 'spoiler') wrap('<span class="spoiler-mask">', '</span>');
    else if (command === 'color') wrap(`<span style="color:${value}">`, '</span>');
    else if (command === 'highlight') wrap(`<span style="background-color:${value}">`, '</span>');
    else if (command === 'center') wrap('<p style="text-align:center">', '</p>');
    else if (command === 'bullets') lines(item => `- ${item}`);
    else if (command === 'numbers') lines((item, index) => `${index + 1}. ${item}`);
    else if (command === 'style') lines(item => ({ h1: '# ', h2: '## ', h3: '### ', blockquote: '> ' }[value] || '') + item);
    else if (command === 'link') put(`[${value.text || text || value.url}](${value.url})`);
    else if (command === 'image') put(`![${value.text}](${value.url})`);
    else if (command === 'table') put('\n| Column | Column |\n| --- | --- |\n|  |  |\n');
    else if (command === 'rule') put('\n\n---\n\n');
    else if (command === 'clear') put(text.replace(/<\/?(span|u|mark|p)\b[^>]*>|\*\*|~~|[*_`]/g, ''));
    else if (command === 'undo' || command === 'redo') { field.focus(); exec(command); }
    else if (command === 'indent') lines(item => `  ${item}`);
    else if (command === 'outdent') lines(item => item.replace(/^ {1,2}/, ''));
    changed(root);
  }

  /* ---------- Running a tool ---------- */
  function run(root, command, value) {
    if (command === 'source') return toggleSource(root);
    if (command === 'full') return toggleFull(root);
    if (command === 'settings') return openPanel(root, 'settings');
    if (value === undefined && ['color', 'highlight', 'link', 'image'].includes(command)) return openPanel(root, command);
    if ((command === 'color' || command === 'highlight') && value) picked.add(canonical(value));
    if (inSource(root)) return sourceCommand(root, command, value);
    restore(root);
    exec('styleWithCSS', false);
    const simple = { bold: 'bold', italic: 'italic', underline: 'underline', strike: 'strikeThrough', bullets: 'insertUnorderedList', numbers: 'insertOrderedList', indent: 'indent', outdent: 'outdent', undo: 'undo', redo: 'redo' };
    if (simple[command]) {
      // Indenting outside a list would make a quote.
      if (command === 'indent' && !around(root, 'li')) return;
      exec(simple[command]);
    } else if (command === 'style') setStyle(root, value);
    else if (command === 'color') value ? exec('foreColor', value) : clearStyle(root, 'color');
    else if (command === 'highlight') value ? withCss('hiliteColor', value) : clearStyle(root, 'background-color');
    else if (command === 'center') exec(document.queryCommandState('justifyCenter') ? 'justifyLeft' : 'justifyCenter');
    else if (command === 'rule') freshLine(root) || exec('insertHTML', '<hr><p><br></p>');
    else if (command === 'table') freshLine(root) || exec('insertHTML', `<table><thead><tr><th>Heading</th><th>Heading</th></tr></thead><tbody>${'<tr><td><br></td><td><br></td></tr>'.repeat(2)}</tbody></table><p><br></p>`);
    else if (command === 'spoiler') toggleSpoiler(root);
    else if (command === 'clear') { exec('removeFormat'); exec('unlink'); }
    else if (command === 'link') putLink(root, value);
    else if (command === 'image') exec('insertHTML', `<img src="${escapeHtml(value.url)}" alt="${escapeHtml(value.text)}">`);
    else tableCommand(root, command);
    sync(root);
    showState(root);
  }
  function clearStyle(root, property) {
    const range = currentRange(root);
    if (!range) return;
    if (range.collapsed) {
      const styled = around(root, 'span[style], font');
      if (styled) unwrap(styled);
      return;
    }
    if (property === 'color') exec('foreColor', '#010203');
    else withCss('hiliteColor', '#010203');
    bodyOf(root).querySelectorAll('span[style], font').forEach(node => {
      if (node.getAttribute('color') === '#010203') node.removeAttribute('color');
      if (node.style.getPropertyValue(property) === 'rgb(1, 2, 3)') node.style.removeProperty(property);
    });
  }
  function putLink(root, { url, text }) {
    const existing = around(root, 'a');
    if (existing) {
      if (!url) unwrap(existing);
      else { existing.href = url; if (text) existing.textContent = text; }
      return;
    }
    if (url) {
      const range = currentRange(root);
      const plain = range && !range.collapsed && range.toString() === text;
      if (plain) exec('createLink', url);
      else exec('insertHTML', `<a href="${escapeHtml(url)}">${escapeHtml(text || url)}</a>&nbsp;`);
    }
  }
  function tableCommand(root, command) {
    const cell = around(root, 'td, th');
    const table = cell?.closest('table');
    if (!table) return;
    const row = cell.parentElement;
    const column = cell.cellIndex;
    if (command === 'row-add') {
      const next = document.createElement('tr');
      next.innerHTML = '<td><br></td>'.repeat(row.cells.length);
      if (row.closest('thead')) (table.tBodies[0] || table.createTBody()).prepend(next); else row.after(next);
      caretIn(next.cells[column]);
    } else if (command === 'column-add') {
      [...table.rows].forEach((item, index) => {
        const next = document.createElement(index ? 'td' : 'th');
        next.innerHTML = '<br>';
        item.cells[column]?.after(next);
      });
      caretIn(row.cells[column + 1]);
    } else if (command === 'table-remove' || (command === 'row-remove' && table.rows.length < 2) || (command === 'column-remove' && row.cells.length < 2)) {
      const after = document.createElement('p');
      after.innerHTML = '<br>';
      table.replaceWith(after);
      caretIn(after);
    } else if (command === 'row-remove') {
      const near = table.rows[row.rowIndex ? row.rowIndex - 1 : 1];
      row.remove();
      caretIn(near.cells[Math.min(column, near.cells.length - 1)]);
    } else if (command === 'column-remove') {
      [...table.rows].forEach(item => item.cells[column]?.remove());
      caretIn(row.cells[Math.max(0, column - 1)]);
    }
  }
  function toggleSource(root) {
    closePanel(root);
    if (inSource(root)) {
      setValue(root, sourceOf(root).value);
      root.classList.remove('source-on');
      bodyOf(root).focus();
    } else {
      root.classList.add('source-on');
      sourceOf(root).focus();
    }
    const toggle = root.querySelector('[data-te="source"]');
    const label = inSource(root) ? 'Back to formatted text' : 'Show the Markdown';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    showState(root);
  }
  function toggleFull(root, on = !root.classList.contains('full')) {
    document.querySelectorAll('.text-editor.full').forEach(other => other.classList.remove('full'));
    root.classList.toggle('full', on);
    document.documentElement.classList.toggle('te-full-open', on);
    const toggle = root.querySelector('[data-te="full"]');
    const label = on ? 'Leave full screen' : 'Full screen';
    toggle?.setAttribute('aria-label', label);
    if (toggle) toggle.title = label;
    if (!inSource(root)) restore(root);
    showState(root);
  }

  /* ---------- Panels: colours, link, picture, settings ---------- */
  function closePanel(root, focus = false) {
    const panel = root.querySelector('.te-panel');
    panel.hidden = true;
    panel.innerHTML = '';
    panel.dataset.kind = '';
    root.querySelectorAll('.te-toolbar [aria-expanded]').forEach(item => item.removeAttribute('aria-expanded'));
    if (focus && !inSource(root)) restore(root);
  }
  function openPanel(root, kind) {
    const panel = root.querySelector('.te-panel');
    if (!panel.hidden && panel.dataset.kind === kind) { closePanel(root, true); return; }
    remember(root);
    closePanel(root);
    panel.dataset.kind = kind;
    root.querySelector(`[data-te="${kind}"]`)?.setAttribute('aria-expanded', 'true');
    if (kind === 'color' || kind === 'highlight') {
      const shades = kind === 'color' ? INK : MARKER;
      panel.innerHTML = `${shades.map((shade, index) => `<button type="button" class="te-swatch" data-te-pick="${shade}" style="--shade:${shade.slice(0, 7)}" aria-label="${['Gold', 'Red', 'Pink', 'Purple', 'Blue', 'Teal', 'Green', 'Grey'][index]}"></button>`).join('')}
        <label class="te-custom">Any colour <input type="color" data-te-custom value="#e8b84a"></label>
        <button type="button" data-te-pick="">No ${kind === 'color' ? 'colour' : 'highlight'}</button>`;
    } else if (kind === 'link') {
      const link = inSource(root) ? null : around(root, 'a');
      const text = link ? link.textContent : inSource(root) ? '' : (currentRange(root)?.toString() || '');
      panel.innerHTML = `<label>Web address <input type="url" class="input-field" data-te-url value="${escapeHtml(link?.getAttribute('href') || '')}" placeholder="https://"></label>
        <label>Words to show <input type="text" class="input-field" data-te-text value="${escapeHtml(text)}"></label>
        <button type="button" class="btn btn-sm" data-te-apply>${link ? 'Update link' : 'Add link'}</button>${link ? '<button type="button" class="btn btn-sm btn-secondary" data-te-unlink>Remove link</button>' : ''}`;
    } else if (kind === 'image') {
      const limited = sourceOf(root).hasAttribute('maxlength') || root.classList.contains('source-only');
      panel.innerHTML = `<label>Web address <input type="url" class="input-field" data-te-url placeholder="https://"></label>
        ${limited ? '' : '<label>Or upload one <input type="file" accept="image/*" data-te-file></label>'}
        <label>Describe it <input type="text" class="input-field" data-te-text placeholder="For anyone who can't see it"></label>
        <button type="button" class="btn btn-sm" data-te-apply>Add picture</button>`;
    } else {
      const prefs = readPrefs();
      panel.innerHTML = `<fieldset><legend>Tools to show</legend>${TOOLS.map(([command, name]) => `<label><input type="checkbox" data-te-tool="${command}"${prefs.hidden.includes(command) ? '' : ' checked'}> ${name.split(':')[0]}</label>`).join('')}</fieldset>
        <label>Writing size <select class="input-field" data-te-size>${[['14', 'Small'], ['16', 'Normal'], ['18', 'Large'], ['21', 'Extra large']].map(([size, name]) => `<option value="${size}"${prefs.size === size ? ' selected' : ''}>${name}</option>`).join('')}</select></label>
        <button type="button" class="btn btn-sm btn-secondary" data-te-reset>Reset</button>
        <p>Saved on this device, for every text box.</p>`;
    }
    panel.hidden = false;
    panel.querySelector('[data-te-url]')?.focus();
  }
  function cleanUrl(value) {
    const url = value.trim();
    if (!url || /^(https?:|mailto:|#|\/|assets\/|data:image\/)/i.test(url)) return url;
    return /^[a-z][a-z0-9+.-]*:/i.test(url) ? '' : `https://${url}`;
  }
  function applyPanel(root) {
    const panel = root.querySelector('.te-panel');
    const kind = panel.dataset.kind;
    const field = panel.querySelector('[data-te-url]');
    const url = cleanUrl(field.value);
    const text = panel.querySelector('[data-te-text]').value.trim();
    if (!url) { field.setAttribute('aria-invalid', 'true'); field.focus(); return; }
    closePanel(root);
    run(root, kind, { url, text });
  }
  function addPictureFile(root, file, text = '') {
    if (!file?.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => compressImageDataUrl(reader.result, 1000, 0.8, url => {
      closePanel(root);
      run(root, 'image', { url, text });
    });
    reader.readAsDataURL(file);
  }

  /* ---------- Settings ---------- */
  function readPrefs() {
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
      return { hidden: Array.isArray(prefs.hidden) ? prefs.hidden.filter(command => TOOLS.some(tool => tool[0] === command)) : [], size: /^\d\d$/.test(prefs.size) ? prefs.size : '16' };
    } catch { return { hidden: [], size: '16' }; }
  }
  const prefStyle = document.createElement('style');
  document.head.append(prefStyle);
  function applyPrefs(prefs) {
    if (prefs) localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    const { hidden, size } = prefs || readPrefs();
    prefStyle.textContent = `${hidden.map(command => `.te-toolbar [data-te="${command}"]`).join(',') || '.te-none'}{display:none}.te-body,.te-source{--te-size:${size}px}`;
  }
  applyPrefs();

  /* ---------- What the toolbar shows ---------- */
  function showState(root) {
    const source = inSource(root);
    const press = (command, on) => root.querySelector(`.te-toolbar [data-te="${command}"]`)?.setAttribute('aria-pressed', String(Boolean(on)));
    press('source', source);
    press('full', root.classList.contains('full'));
    const inside = !source && Boolean(currentRange(root));
    const state = command => { try { return inside && document.queryCommandState(command); } catch { return false; } };
    press('bold', state('bold'));
    press('italic', state('italic'));
    press('underline', state('underline') && !around(root, 'a'));
    press('strike', state('strikeThrough'));
    press('bullets', state('insertUnorderedList'));
    press('numbers', state('insertOrderedList'));
    press('center', state('justifyCenter'));
    press('link', inside && around(root, 'a'));
    press('spoiler', inside && around(root, '.spoiler, .spoiler-mask'));
    root.classList.toggle('in-table', Boolean(inside && around(root, 'td, th')));
    if (inside) {
      const block = around(root, 'h1, h2, h3, h4, h5, h6, pre, blockquote')?.tagName.toLowerCase() || 'p';
      root.querySelector('[data-te-style]').value = /^h[4-6]$/.test(block) ? 'h3' : block;
    }
  }

  /* ---------- Events, all on the document ---------- */
  document.addEventListener('selectionchange', () => {
    const root = rootOf(window.getSelection().anchorNode);
    if (root && document.activeElement === bodyOf(root)) showState(root);
  });
  document.addEventListener('focusin', event => {
    const root = rootOf(event.target);
    if (!root) return;
    if (event.target.matches('.te-body')) {
      exec('defaultParagraphSeparator', 'p');
      exec('styleWithCSS', false);
      learnColors(event.target);
    }
    count(root);
  });
  document.addEventListener('focusout', event => { if (event.target.matches?.('.te-body')) remember(rootOf(event.target)); });
  // Keeps the selected words selected while a button is pressed.
  document.addEventListener('mousedown', event => {
    if (event.target.closest?.('.text-editor button')) event.preventDefault();
  });
  document.addEventListener('click', event => {
    const root = rootOf(event.target);
    if (!root) {
      // A <label> without a "for" cannot focus a formatted box, so help it along.
      const label = event.target.closest?.('label');
      const source = label?.htmlFor ? document.getElementById(label.htmlFor) : null;
      if (source?.matches('.te-source')) bodyOf(rootOf(source)).focus();
      else if (label?.matches('.form-group > label:not([for])')) label.parentElement.querySelector(':scope > .text-editor:not(.source-on) .te-body')?.focus();
      return;
    }
    const tool = event.target.closest('[data-te]');
    if (tool) { run(root, tool.dataset.te); return; }
    const kind = root.querySelector('.te-panel').dataset.kind;
    const pick = event.target.closest('[data-te-pick]');
    if (pick) {
      const shade = pick.dataset.tePick;
      closePanel(root);
      if (shade || !inSource(root)) run(root, kind, shade);
    } else if (event.target.closest('[data-te-apply]')) applyPanel(root);
    else if (event.target.closest('[data-te-unlink]')) { closePanel(root); run(root, 'link', { url: '' }); }
    else if (event.target.closest('[data-te-reset]')) { applyPrefs({ hidden: [], size: '16' }); closePanel(root); openPanel(root, 'settings'); }
    else if (event.target.closest('.te-body a') && (event.ctrlKey || event.metaKey)) window.open(event.target.closest('a').href, '_blank', 'noopener');
  });
  document.addEventListener('change', event => {
    const root = rootOf(event.target);
    if (!root) return;
    if (event.target.matches('[data-te-style]')) run(root, 'style', event.target.value);
    else if (event.target.matches('[data-te-custom]')) {
      const kind = root.querySelector('.te-panel').dataset.kind;
      const shade = event.target.value;
      closePanel(root);
      run(root, kind, kind === 'highlight' ? `${shade}66` : shade);
    } else if (event.target.matches('[data-te-file]')) addPictureFile(root, event.target.files[0], root.querySelector('[data-te-text]').value.trim());
    else if (event.target.matches('[data-te-tool], [data-te-size]')) {
      applyPrefs({
        hidden: [...root.querySelectorAll('[data-te-tool]')].filter(box => !box.checked).map(box => box.dataset.teTool),
        size: root.querySelector('[data-te-size]').value
      });
    }
  });
  document.addEventListener('input', event => {
    const root = rootOf(event.target);
    if (!root) return;
    if (event.target.matches('.te-body')) {
      // An emptied box starts again as normal text. Done as an edit, so undo still brings the words back.
      if (/^delete/.test(event.inputType || '') && isBlank(event.target)) {
        if (event.target.querySelector('blockquote')) exec('outdent');
        exec('formatBlock', '<p>');
        exec('removeFormat');
        ['bold', 'italic', 'underline', 'strikeThrough'].forEach(style => { if (document.queryCommandState(style)) exec(style); });
      }
      sync(root);
    }
    else if (event.target.matches('.te-source')) changed(root);
  });
  // The editor owns these keys while it has the focus, ahead of any dialog or page shortcut.
  document.addEventListener('keydown', event => {
    const root = rootOf(event.target);
    if (!root || event.isComposing) return;
    const typing = event.target.matches('.te-body, .te-source');
    const stop = () => { event.preventDefault(); event.stopPropagation(); };
    if (event.key === 'Escape') {
      if (!root.querySelector('.te-panel').hidden) { stop(); closePanel(root, true); }
      else if (root.classList.contains('full')) { stop(); toggleFull(root, false); }
      return;
    }
    if (event.key === 'Enter' && event.target.matches('.te-panel input')) { stop(); if (event.target.matches('[data-te-url], [data-te-text]')) applyPanel(root); return; }
    if (!typing) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      const command = event.shiftKey ? { x: 'strike', '&': 'numbers', 7: 'numbers', '*': 'bullets', 8: 'bullets' }[key] : { b: 'bold', i: 'italic', u: 'underline', k: 'link' }[key];
      if (command) { stop(); run(root, command); }
      return;
    }
    if (!event.target.matches('.te-body')) return;
    if (event.key === 'Tab') {
      const cell = around(root, 'td, th');
      if (cell) {
        const cells = [...cell.closest('table').querySelectorAll('td, th')];
        const next = cells[cells.indexOf(cell) + (event.shiftKey ? -1 : 1)];
        if (next) { stop(); caretIn(next); } else if (!event.shiftKey) { stop(); run(root, 'row-add'); }
      } else if (around(root, 'li')) { stop(); run(root, event.shiftKey ? 'outdent' : 'indent'); }
      return;
    }
    const range = currentRange(root);
    if (!range?.collapsed) return;
    const block = around(root, 'p, div, h1, h2, h3, h4, li, blockquote, pre, td, th') || bodyOf(root);
    if (event.key === 'Enter' && !event.shiftKey) {
      const empty = !block.textContent.trim();
      if (empty && around(root, 'blockquote')) { stop(); exec('outdent'); exec('formatBlock', '<p>'); sync(root); }
      else if (/^-{3}$/.test(block.textContent.trim()) && !around(root, 'pre, li, td, th')) {
        stop();
        window.getSelection().selectAllChildren(block);
        exec('insertHTML', '<hr><p><br></p>');
        sync(root);
      }
      return;
    }
    if (event.key !== ' ' || around(root, 'li, pre, td, th, h1, h2, h3')) return;
    const before = document.createRange();
    before.setStart(block, 0);
    before.setEnd(range.startContainer, range.startOffset);
    const typed = before.toString();
    const shortcut = { '#': 'h1', '##': 'h2', '###': 'h3', '>': 'blockquote', '-': 'bullets', '*': 'bullets', '1.': 'numbers' }[typed];
    if (!shortcut) return;
    stop();
    for (let index = 0; index < typed.length; index += 1) exec('delete');
    if (shortcut === 'bullets' || shortcut === 'numbers') run(root, shortcut); else run(root, 'style', shortcut);
  }, true);

  // Pasting keeps headings, lists, links, bold and tables, and drops the other site's fonts and colours.
  document.addEventListener('paste', event => {
    const root = rootOf(event.target);
    if (!root || !event.target.closest?.('.te-body')) return;
    const data = event.clipboardData;
    const limited = sourceOf(root).hasAttribute('maxlength');
    const picture = [...data.files].find(file => file.type.startsWith('image/'));
    event.preventDefault();
    if (picture && !data.getData('text/html')) { if (!limited) addPictureFile(root, picture); return; }
    const plain = data.getData('text/plain');
    const html = data.getData('text/html');
    if (around(root, 'pre, td, th') || !html) {
      if (around(root, 'pre, td, th')) exec('insertText', plain);
      else insertMarkdown(plain.replace(/<(?=[a-z/!?])/gi, '&lt;'));
    } else {
      const page = new DOMParser().parseFromString(DOMPurify.sanitize(html), 'text/html');
      page.querySelectorAll('b, strong').forEach(node => { if (/^(normal|[1-4]00)$/.test(node.style.fontWeight)) node.replaceWith(...node.childNodes); });
      page.querySelectorAll('span').forEach(node => {
        if (/^(bold|[6-9]00)$/.test(node.style.fontWeight)) node.innerHTML = `<b>${node.innerHTML}</b>`;
        if (node.style.fontStyle === 'italic') node.innerHTML = `<i>${node.innerHTML}</i>`;
      });
      page.querySelectorAll('[style]').forEach(node => node.removeAttribute('style'));
      page.querySelectorAll('font').forEach(node => node.removeAttribute('color'));
      if (limited) page.querySelectorAll('img').forEach(node => node.remove());
      insertMarkdown(markdownFromHtml(page.body));
    }
    sync(root);
  });
  function insertMarkdown(text) {
    const holder = document.createElement('div');
    holder.innerHTML = renderMarkdown(text, '');
    const only = holder.children.length === 1 && holder.firstElementChild.tagName === 'P' ? holder.firstElementChild : holder;
    if (only.innerHTML.trim()) exec('insertHTML', only.innerHTML.trim());
  }

  /* ---------- React ---------- */
  let nextId = 0;
  window.RichText = function RichText({ id, value, onChange, rows = 3, maxLength, placeholder, label, compact, sourceOnly, sourceRef, autoFocus }) {
    const holder = React.useRef(null);
    const latest = React.useRef(onChange);
    latest.current = onChange;
    const [html] = React.useState(() => ({
      __html: markdownEditor(id || `rich-text-${++nextId}`, value, rows, 'input-field', maxLength ? `maxlength="${maxLength}"` : '', { compact, sourceOnly, placeholder, label })
    }));
    React.useEffect(() => {
      const source = holder.current.querySelector('.te-source');
      if (sourceRef) sourceRef.current = source;
      // Straight away, so a quick click on Save never sends the text as it was a moment before.
      const listen = () => ReactDOM.flushSync(() => latest.current(source.value));
      source.addEventListener('te-change', listen);
      if (autoFocus) holder.current.querySelector(sourceOnly ? '.te-source' : '.te-body').focus();
      return () => {
        if (holder.current?.querySelector('.full')) document.documentElement.classList.remove('te-full-open');
        source.removeEventListener('te-change', listen);
      };
    }, []);
    // Only when the form itself changed the text, such as clearing it after sending.
    React.useEffect(() => {
      const root = holder.current.querySelector('.text-editor');
      if (sourceOf(root).value !== (value || '')) setValue(root, value || '');
    }, [value]);
    return React.createElement('div', { className: 'rich-text', ref: holder, dangerouslySetInnerHTML: html });
  };
  window.Markdown = function Markdown({ text, className }) {
    return React.createElement('div', { className: `markdown-text${className ? ` ${className}` : ''}`, dangerouslySetInnerHTML: { __html: renderMarkdown(text, '') } });
  };
  Object.assign(window, { renderMarkdown, markdownToText, markdownEditor, markdownFromHtml });
})();

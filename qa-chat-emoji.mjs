// QA for: emoji picker in session chat, password-reset dismiss button, and GIF picker.
// The headless probe cannot execute third-party CDN <script> tags, so this script
// fetches the libraries in-page and injects them before the inline app script is
// re-evaluated. It then boots the app in offline dev mode.

const CDN = {
  supabase: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js',
  marked: 'https://cdn.jsdelivr.net/npm/marked/marked.min.js',
  react: 'https://unpkg.com/react@18/umd/react.development.js',
  reactDom: 'https://unpkg.com/react-dom@18/umd/react-dom.development.js',
  babel: 'https://unpkg.com/@babel/standalone/babel.min.js'
};

async function loadScript(page, url) {
  return page.evaluate(async (src) => {
    const res = await fetch(src);
    if (!res.ok) throw new Error('fetch failed ' + res.status + ' ' + src);
    const code = await res.text();
    // eslint-disable-next-line no-new-func
    const fn = new Function(code + '\n//# sourceURL=' + src);
    fn.call(window);
    return true;
  }, url);
}

export default async function run(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });

  await page.addInitScript(() => { window.__devModeOverride = true; });
  await page.goto('http://127.0.0.1:5188/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(500);

  // 1. Load the third-party libs that this environment blocks as <script src>.
  await loadScript(page, CDN.supabase);
  await loadScript(page, CDN.marked);
  await loadScript(page, CDN.react);
  await loadScript(page, CDN.reactDom);
  await loadScript(page, CDN.babel);

  // 2. Re-run the inline app scripts now that globals exist.
  // The app's inline script is lexically scoped (const/let), so the only way to
  // re-run it in the page is to re-insert a fresh inline <script> element.
  // IMPORTANT: do it in the SAME evaluate as loading libs is not enough — the
  // script needs a tick to execute. We inject, then wait for window.enterDevMode.
  const replayed = await page.evaluate(() => {
    const s = [...document.scripts].find(sc => !sc.src && !sc.type && sc.textContent.includes('const SUPABASE_URL'));
    if (!s) return { ran: 0, err: 'inline app script not found' };
    return { found: true, len: s.textContent.length };
  });
  await page.evaluate(() => {
    const s = [...document.scripts].find(sc => !sc.src && !sc.type && sc.textContent.includes('const SUPABASE_URL'));
    const fresh = document.createElement('script');
    fresh.textContent = s.textContent;
    document.body.appendChild(fresh);
  });
  await page.waitForTimeout(500);

  const state = await page.evaluate(() => ({
    emojiBtn: !!document.getElementById('chatEmojiBtn'),
    emojiBtnDisabled: document.getElementById('chatEmojiBtn')?.disabled,
    emojiPanel: !!document.getElementById('chatEmojiPanel'),
    gifBtn: !!document.getElementById('chatGifBtn'),
    inputDisabled: document.getElementById('chatInput')?.disabled
  }));

  // 4. Enter dev mode (DM), navigate to session chats.
  await page.evaluate(() => window.enterDevMode());
  await page.waitForTimeout(400);
  await page.evaluate(() => window.navigateTo('session-chats'));
  await page.waitForTimeout(1200);

  const chatState = await page.evaluate(() => ({
    chatVisible: !!document.querySelector('#session-chats.active'),
    emojiBtnDisabled: document.getElementById('chatEmojiBtn')?.disabled,
    gifBtnDisabled: document.getElementById('chatGifBtn')?.disabled,
    inputDisabled: document.getElementById('chatInput')?.disabled
  }));

  // 5. Open emoji picker.
  await page.click('#chatEmojiBtn');
  await page.waitForTimeout(300);
  const panelState = await page.evaluate(() => ({
    display: getComputedStyle(document.getElementById('chatEmojiPanel')).display,
    count: document.querySelectorAll('#chatEmojiPanel .chat-emoji-item').length,
    expanded: document.getElementById('chatEmojiBtn').getAttribute('aria-expanded')
  }));

  // 6. Type text, put caret at end, click emoji -> inserted at caret.
  await page.fill('#chatInput', 'hello');
  await page.evaluate(() => {
    const i = document.getElementById('chatInput');
    i.focus(); i.setSelectionRange(5, 5);
  });
  await page.click('#chatEmojiPanel .chat-emoji-item:nth-child(15)'); // 😍
  await page.waitForTimeout(200);
  const inserted = await page.evaluate(() => ({
    value: document.getElementById('chatInput').value,
    caret: document.getElementById('chatInput').selectionStart,
    panelStillOpen: getComputedStyle(document.getElementById('chatEmojiPanel')).display
  }));

  // 7. Open GIF picker -> closes emoji panel, loads GIF grid from local manifest.
  await page.click('#chatGifBtn');
  await page.waitForTimeout(2000);
  const gifState = await page.evaluate(() => ({
    emojiDisplay: getComputedStyle(document.getElementById('chatEmojiPanel')).display,
    gifDisplay: getComputedStyle(document.getElementById('chatGifPanel')).display,
    items: document.querySelectorAll('#chatGifPanel .chat-gif-item').length,
    firstNames: [...document.querySelectorAll('#chatGifPanel .chat-gif-item')].slice(0, 3).map(b => b.title)
  }));

  // 8. Search for a newly-added GIF.
  await page.fill('#gifSearch', 'frog-wizard-elmrealm');
  await page.waitForTimeout(300);
  const searchState = await page.evaluate(() => [...document.querySelectorAll('#chatGifPanel .chat-gif-item')].map(b => b.title));

  await page.screenshot({ path: 'qa-chat-gif-panel.png' });

  // 9. Re-open emoji panel and screenshot.
  await page.click('#chatEmojiBtn');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'qa-chat-emoji-panel.png' });

  // 10. Click outside -> panels close.
  await page.click('#chatMessages');
  await page.waitForTimeout(200);
  const afterOutside = await page.evaluate(() => getComputedStyle(document.getElementById('chatEmojiPanel')).display);

  // 11. Password-reset dismiss: render the inbox manually with a mocked pending request.
  //     (loadPasswordRequests needs Supabase; call the handler with a stubbed sb row instead.)
  const dismissState = await page.evaluate(async () => {
    const inbox = document.getElementById('passwordInbox');
    if (!inbox) return { ok: false, reason: 'no inbox' };
    inbox.innerHTML = `<div class="password-request" id="password-request-999">
        <strong>TestUser</strong><br>
        <span>Requested just now</span>
        <input type="password" id="password-reset-999" placeholder="New password">
        <div class="password-request-actions">
          <button class="btn btn-sm btn-secondary" id="pwSetBtn">Set password</button>
          <button class="btn btn-sm btn-secondary" id="pwDismissBtn" onclick="dismissPasswordRequest('999')">Dismiss</button>
        </div>
      </div>`;
    let updated = null;
    const original = window.sb;
    // Monkey-patch just the update chain on password_reset_requests for this call.
    const realFrom = original.from.bind(original);
    original.from = (table) => {
      if (table !== 'password_reset_requests') return realFrom(table);
      return {
        update: (payload) => {
          updated = payload;
          return { eq: () => ({ eq: () => ({ select: async () => ({ data: [{ id: 999 }], error: null }) }) }) };
        }
      };
    };
    // loadPasswordRequests will re-render; stub it so we don't hit the network.
    const originalLoad = window.loadPasswordRequests;
    window.loadPasswordRequests = async () => { updated = updated || 'load-called'; };
    try {
      await window.dismissPasswordRequest('999');
    } finally {
      original.from = realFrom;
      window.loadPasswordRequests = originalLoad;
    }
    return { updated, buttonDisabled: document.getElementById('pwDismissBtn')?.disabled };
  });
  await page.waitForTimeout(300);

  return { replayed, state, chatState, panelState, inserted, gifState, searchState, afterOutside, dismissState, errors: errors.slice(0, 10) };
}

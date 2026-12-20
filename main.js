const { app, BrowserWindow, shell, Menu, session, dialog, net, nativeTheme, Notification, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');

const CURRENT_VERSION = app.getVersion();
const GITHUB_REPO = 'stefanminch/messenger-mac';
const STATS_URL = 'https://install-stats.looming.run/v1/event';
const MESSENGER_DOMAINS = ['messenger.com', 'facebook.com'];
// messenger.com was retired in April 2026; Messenger on the web lives here now
const MESSAGES_URL = 'https://www.facebook.com/messages/';
// Notifications, camera/microphone for calls, fullscreen video, copying to the clipboard,
// and choosing the call audio output. Everything else is denied.
const GRANTED_PERMISSIONS = {
  notifications: true,
  media: true,
  fullscreen: true,
  'clipboard-sanitized-write': true,
  'speaker-selection': true
};
// The "sidebar" on facebook.com/messages is the chat list: the navigation holding thread links.
// Selectors avoid aria-labels, which are translated into the user's Facebook language.
const CHAT_LIST_HIDDEN_CSS = '[role="navigation"]:has(a[href*="/t/"]) { display: none !important; }';
// View → Text Size presets, smallest first. Sizes apply to the text people read: Facebook
// marks user-written text (messages, the message box, chat names and previews) with dir="auto".
const TEXT_SIZES = [
  { id: 'default', label: 'Default', px: null },
  { id: 'large', label: 'Large', px: 18 },
  { id: 'larger', label: 'Larger', px: 22 },
  { id: 'largest', label: 'Largest', px: 28 }
];

// Set app data path explicitly
app.setPath('userData', path.join(app.getPath('appData'), 'MessengerApp'));

// Present as plain Chrome: drop the Electron and app tokens from the user agent
app.userAgentFallback = app.userAgentFallback.replace(new RegExp(` (Electron|${app.getName()})/\\S+`, 'g'), '');

// v1.3.0 and earlier appended every cookie change to this file without bound
fs.rm(path.join(app.getPath('userData'), 'cookies.log'), { force: true }, () => {});

let mainWindow;

// Settings file path
const settingsPath = path.join(app.getPath('userData'), 'settings.json');
const customCssPath = path.join(app.getPath('userData'), 'custom.css');

// Load settings
function loadSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      return JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    }
  } catch (e) {}
  return { chatListVisible: true, textSize: 'default', hasSeenWelcome: false, installId: crypto.randomUUID() };
}

// Save settings
function saveSettings(settings) {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  } catch (e) {}
}

let settings = loadSettings();
// The old sidebarVisible setting hid messenger.com's icon strip. On facebook.com the toggle
// hides the whole chat list, so it starts over as chatListVisible instead of inheriting it.
delete settings.sidebarVisible;
settings.chatListVisible ??= true;
if (!TEXT_SIZES.some((size) => size.id === settings.textSize)) settings.textSize = 'default';

// Anonymous usage stats (packaged builds only): one event per launch, one per further UTC
// day the app keeps running, plus one per install until the server accepts it. The install
// ID never leaves the machine; only sha256(installId + UTC day) is sent, so days cannot be linked.
function sendStatsEvent(event, onAccepted) {
  const day = new Date().toISOString().split('T')[0];
  const request = net.request({ method: 'POST', url: STATS_URL });
  request.setHeader('User-Agent', `MessengerApp/${CURRENT_VERSION}`);
  request.setHeader('Content-Type', 'application/json');
  request.on('response', (response) => {
    response.on('data', () => {});
    if (response.statusCode === 204 && onAccepted) onAccepted();
  });
  request.on('error', () => {});
  request.end(JSON.stringify({
    event,
    install_hash: crypto.createHash('sha256').update(settings.installId + day).digest('hex'),
    app_version: CURRENT_VERSION,
    os_version: process.getSystemVersion()
  }));
}

// UTC day this run last reported; the launch day is covered by app_started
let lastActiveDay = null;

// Apps often stay open for days: report each further day while running (app_active),
// so those days count as active without inflating launches
function reportActiveDay() {
  const day = new Date().toISOString().split('T')[0];
  if (day === lastActiveDay) return;
  lastActiveDay = day;
  sendStatsEvent('app_active');
}

function reportUsage() {
  if (!app.isPackaged) return;
  if (!settings.installId) {
    settings.installId = crypto.randomUUID();
    saveSettings(settings);
  }
  sendStatsEvent('app_started');
  lastActiveDay = new Date().toISOString().split('T')[0];
  setInterval(reportActiveDay, 60 * 60 * 1000);
  if (!settings.installRegistered) {
    sendStatsEvent('install_registered', () => {
      settings.installRegistered = true;
      saveSettings(settings);
    });
  }
}

// True when version a (e.g. "1.10.0") is newer than version b
function isNewerVersion(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

// Check for updates (only prompts for a release newer than the running version)
function checkForUpdates(silent = false) {
  // Without a parent window the dialog is app-modal and blocks the main process on macOS;
  // skip background checks while the window is closed, the next one catches up.
  if (silent && !mainWindow?.isVisible()) return;

  const request = net.request({
    method: 'GET',
    url: `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`
  });

  request.setHeader('User-Agent', `MessengerApp/${CURRENT_VERSION}`);

  request.on('response', (response) => {
    let data = '';
    response.on('data', (chunk) => { data += chunk; });
    response.on('end', () => {
      try {
        const release = JSON.parse(data);
        const latestVersion = release.tag_name.replace(/^v/, '');

        if (isNewerVersion(latestVersion, CURRENT_VERSION)) {
          dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'Update Available',
            message: `A new version (v${latestVersion}) is available!`,
            detail: `You have v${CURRENT_VERSION}. Would you like to download the update?`,
            buttons: ['Download', 'Later'],
            defaultId: 0
          }).then(({ response }) => {
            if (response === 0) {
              shell.openExternal(release.html_url);
            }
          });
        } else if (!silent) {
          dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'No Updates',
            message: 'You\'re up to date!',
            detail: `Version ${CURRENT_VERSION} is the latest.`
          });
        }
      } catch (e) {}
    });
  });

  request.on('error', () => {});
  request.end();
}

// Show welcome window on first launch
function showWelcomeWindow() {
  const welcomeWindow = new BrowserWindow({
    width: 500,
    height: 560,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  const welcomeHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background: linear-gradient(135deg, #0084ff 0%, #0062cc 100%);
          color: white;
          padding: 40px 30px 30px;
          -webkit-app-region: drag;
          user-select: none;
        }
        h1 { font-size: 24px; margin-bottom: 8px; }
        .subtitle { opacity: 0.9; margin-bottom: 25px; font-size: 14px; }
        .section { background: rgba(255,255,255,0.15); border-radius: 12px; padding: 16px; margin-bottom: 12px; }
        .section-title { font-weight: 600; margin-bottom: 10px; font-size: 14px; }
        .shortcut { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; font-size: 13px; }
        .key { background: rgba(255,255,255,0.25); padding: 4px 10px; border-radius: 6px; font-family: monospace; font-size: 12px; }
        .feature { display: flex; align-items: center; gap: 10px; padding: 6px 0; font-size: 13px; }
        .feature-icon { font-size: 18px; }
        button {
          -webkit-app-region: no-drag;
          background: white;
          color: #0084ff;
          border: none;
          padding: 12px 32px;
          border-radius: 20px;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          display: block;
          margin: 20px auto 0;
        }
        button:hover { background: #f0f0f0; }
      </style>
    </head>
    <body>
      <h1>Welcome to Messenger for Mac</h1>
      <p class="subtitle">Here are some features to help you get started</p>

      <div class="section">
        <div class="section-title">Keyboard Shortcuts</div>
        <div class="shortcut"><span>New Message</span><span class="key">Cmd + N</span></div>
        <div class="shortcut"><span>Switch Conversations</span><span class="key">Cmd + 1-9</span></div>
        <div class="shortcut"><span>Show/Hide Chat List</span><span class="key">Cmd + Shift + S</span></div>
        <div class="shortcut"><span>Text Size</span><span class="key">Cmd + Option + = / −</span></div>
      </div>

      <div class="section">
        <div class="section-title">Features</div>
        <div class="feature"><span class="feature-icon">⚡</span><span>Power Saving - Auto-throttles when in background</span></div>
        <div class="feature"><span class="feature-icon">💾</span><span>Persistent Login - Stay signed in between sessions</span></div>
        <div class="feature"><span class="feature-icon">🎨</span><span>Chat list and text size are remembered across restarts</span></div>
      </div>

      <button onclick="window.close()">Get Started</button>
    </body>
    </html>
  `;

  welcomeWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(welcomeHTML));

  welcomeWindow.on('closed', () => {
    settings.hasSeenWelcome = true;
    saveSettings(settings);
  });
}

// True for messenger.com, facebook.com and their subdomains
function isMessengerHost(hostname) {
  return MESSENGER_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

// Session-wide handlers, registered once rather than per window
function setupSession() {
  const ses = session.defaultSession;

  // Keep the login across restarts: make Facebook/Messenger session cookies persistent (1 year)
  ses.cookies.on('changed', (event, cookie, cause, removed) => {
    const host = cookie.domain.replace(/^\./, '');
    if (removed || !cookie.session || !isMessengerHost(host)) return;
    ses.cookies.set({
      url: `https://${host}${cookie.path}`,
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite || 'no_restriction',
      expirationDate: Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60
    }).catch(() => {});
  });

  // Grant only Messenger's permissions, and only to Messenger/Facebook frames
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    let host = '';
    try {
      host = new URL(details.requestingUrl).hostname;
    } catch (e) {}
    callback(Object.hasOwn(GRANTED_PERMISSIONS, permission) && isMessengerHost(host));
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 400,
    minHeight: 600,
    // Show once Messenger has painted, on a matching background, to avoid a white flash
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#242526' : '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      // Watches the chat list for the badge and notifications (see preload.js)
      preload: path.join(__dirname, 'preload.js'),
      // Cache compiled scripts on first run so later launches parse Messenger's JS faster
      v8CacheOptions: 'bypassHeatCheck'
    }
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.loadURL(MESSAGES_URL);

  // Inserted CSS does not survive a new document, so re-apply the page styles on each one
  mainWindow.webContents.on('dom-ready', () => applyPageStyles({ newDocument: true }));

  // Closing the window hides it, so Messenger keeps running for the badge and notifications;
  // Cmd+Q quits for real
  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

let isQuitting = false;
// Unread chats from the last report (link → preview)
let knownUnread = new Map();
// Keeps shown notifications referenced, so their click handlers survive garbage collection
const shownNotifications = new Set();

// Reports from preload.js; only the main window's page is trusted, and only plain strings kept
ipcMain.on('unread-chats', (event, report) => {
  if (!mainWindow || event.sender !== mainWindow.webContents || !Array.isArray(report?.chats)) return;
  const chats = report.chats
    .filter((chat) => typeof chat?.href === 'string' && chat.href.startsWith('/'))
    .slice(0, 50)
    .map((chat) => ({ href: chat.href, name: String(chat.name ?? '').slice(0, 100), preview: String(chat.preview ?? '').slice(0, 300) }));
  handleUnreadChats(chats, report.first === true);
});

// Dock badge = unread chats; a notification for each chat that became unread or got a new
// preview while the window is not in front. A page's first report is only the baseline.
function handleUnreadChats(chats, isFirstReport) {
  app.setBadgeCount(chats.length);
  const previous = knownUnread;
  knownUnread = new Map(chats.map((chat) => [chat.href, chat.preview]));
  if (isFirstReport || mainWindow.isFocused()) return;
  for (const chat of chats) {
    if (previous.get(chat.href) !== chat.preview) notifyNewMessage(chat);
  }
}

function notifyNewMessage({ href, name, preview }) {
  if (!Notification.isSupported()) return;
  const notification = new Notification({ title: name || 'Messenger', body: preview || 'New message' });
  shownNotifications.add(notification);
  notification.on('close', () => shownNotifications.delete(notification));
  notification.on('click', () => {
    shownNotifications.delete(notification);
    if (!mainWindow) return;
    mainWindow.show();
    mainWindow.focus();
    openChat(href);
  });
  notification.show();
}

// Open a chat from its chat-list link: click it in the page, or load its URL if not listed
function openChat(href) {
  const selector = `a[href=${JSON.stringify(href)}]`;
  mainWindow.webContents
    .executeJavaScript(`(() => { const link = document.querySelector(${JSON.stringify(selector)}); if (link) link.click(); return !!link; })()`)
    .then((clicked) => {
      const url = new URL(href, MESSAGES_URL).href;
      if (!clicked && isInternalUrl(url)) mainWindow.loadURL(url);
    })
    .catch(() => {});
}

// Facebook/Messenger pages stay in the app (chats, login, 2FA and captcha checkpoints, calls)
function isInternalUrl(url) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && isMessengerHost(hostname) &&
      hostname !== 'l.facebook.com' && hostname !== 'l.messenger.com';
  } catch (e) {
    return false;
  }
}

// Open a link in the default browser, unwrapping Facebook's l.facebook.com redirector.
// Only web and mail links: pages must not be able to launch other URL schemes.
function openInBrowser(url) {
  let target;
  try {
    target = new URL(url);
    if (target.hostname === 'l.facebook.com' || target.hostname === 'l.messenger.com') {
      const realUrl = target.searchParams.get('u');
      if (realUrl) target = new URL(realUrl);
    }
  } catch (e) {
    return;
  }
  if (['https:', 'http:', 'mailto:'].includes(target.protocol)) shell.openExternal(target.href);
}

// One link policy for every window, including the call windows Messenger opens
app.on('web-contents-created', (event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    // Calls open about:blank first, then navigate it to the call page
    if (url === 'about:blank' || isInternalUrl(url)) return { action: 'allow' };
    openInBrowser(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (isInternalUrl(url)) return;
    event.preventDefault();
    openInBrowser(url);
  });
});

// Toggle the chat list
function toggleChatList() {
  if (!mainWindow) return;
  settings.chatListVisible = !settings.chatListVisible;
  saveSettings(settings);
  applyPageStyles();
}

// Stylesheets injected into Messenger by slot (chat list, text size, custom CSS).
// Updates are chained so rapid changes cannot leave a stray stylesheet behind.
const insertedStyles = new Map();
let styleUpdate = Promise.resolve();

function wantedStyles() {
  const textSize = TEXT_SIZES.find((size) => size.id === settings.textSize);
  let customCss = '';
  try {
    customCss = fs.readFileSync(customCssPath, 'utf8');
  } catch (e) {}
  return {
    chatList: settings.chatListVisible ? '' : CHAT_LIST_HIDDEN_CSS,
    textSize: textSize.px ? `[dir="auto"] { font-size: ${textSize.px}px !important; line-height: 1.4 !important; }` : '',
    custom: customCss
  };
}

function applyPageStyles({ newDocument = false } = {}) {
  if (!mainWindow) return;
  const { webContents } = mainWindow;
  const wanted = wantedStyles();
  styleUpdate = styleUpdate.then(async () => {
    if (newDocument) insertedStyles.clear();
    for (const [slot, css] of Object.entries(wanted)) {
      const inserted = insertedStyles.get(slot);
      if ((inserted?.css ?? '') === css) continue;
      if (inserted) await webContents.removeInsertedCSS(inserted.key);
      insertedStyles.delete(slot);
      if (css) insertedStyles.set(slot, { css, key: await webContents.insertCSS(css) });
    }
  }).catch(() => {});
}

// Remembered across restarts; keeps the View → Text Size radio items in sync
function setTextSize(id) {
  settings.textSize = id;
  saveSettings(settings);
  const item = Menu.getApplicationMenu()?.getMenuItemById(`text-size-${id}`);
  if (item) item.checked = true;
  applyPageStyles();
}

function stepTextSize(step) {
  const index = TEXT_SIZES.findIndex((size) => size.id === settings.textSize);
  setTextSize(TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, index + step))].id);
}

const CUSTOM_CSS_TEMPLATE = `/* Custom CSS for Messenger for Mac, applied to facebook.com/messages
   after the app's own styles. Save this file, then press Cmd+R in the app.

   Example, bigger text everywhere:
   span, div, p, a { font-size: 20px !important; line-height: 1.4 !important; }
*/
`;

// Open custom.css in the default text editor, creating it with instructions first
function editCustomCss() {
  if (!fs.existsSync(customCssPath)) fs.writeFileSync(customCssPath, CUSTOM_CSS_TEMPLATE);
  execFile('open', ['-t', customCssPath], () => {});
}

// Bundled RELEASE_NOTES.md sections ("## v1.6.0 ..."), newest first
function readReleaseNotes() {
  try {
    return fs.readFileSync(path.join(__dirname, 'RELEASE_NOTES.md'), 'utf8')
      .split(/^## /m).slice(1)
      .map((text) => ({ version: text.match(/^v([\d.]+)/)?.[1], text }))
      .filter((section) => section.version);
  } catch (e) {
    return [];
  }
}

// Minimal Markdown for the release notes: ### headings, "- " list items, **bold**, `code`
function releaseNotesToHtml(text) {
  const inline = (s) => s
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
  const [title, ...lines] = text.trim().split('\n');
  let html = `<h2>${inline(title)}</h2>`;
  let inList = false;
  for (const line of lines) {
    if (line.startsWith('- ')) {
      if (!inList) html += '<ul>';
      inList = true;
      html += `<li>${inline(line.slice(2))}</li>`;
      continue;
    }
    if (inList) html += '</ul>';
    inList = false;
    if (line.startsWith('### ')) html += `<h3>${inline(line.slice(4))}</h3>`;
    else if (line.trim() && line.trim() !== '---') html += `<p>${inline(line)}</p>`;
  }
  return inList ? `${html}</ul>` : html;
}

// What's New: releases after sinceVersion up to this one (at most 3), or only this one
function showWhatsNew(sinceVersion) {
  const sections = readReleaseNotes()
    .filter(({ version }) => !isNewerVersion(version, CURRENT_VERSION) &&
      (sinceVersion ? isNewerVersion(version, sinceVersion) : version === CURRENT_VERSION))
    .slice(0, 3);
  if (!sections.length) return;

  const whatsNewWindow = new BrowserWindow({
    // A child window stays above the main window instead of opening behind it
    parent: mainWindow ?? undefined,
    width: 520,
    height: 600,
    minimizable: false,
    maximizable: false,
    titleBarStyle: 'hiddenInset',
    webPreferences: { nodeIntegration: false, contextIsolation: true }
  });
  const html = `<!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, sans-serif;
          background: linear-gradient(135deg, #0084ff 0%, #0062cc 100%);
          color: white;
          height: 100vh;
          display: flex;
          flex-direction: column;
          padding: 40px 30px 24px;
          -webkit-app-region: drag;
        }
        h1 { font-size: 24px; margin-bottom: 16px; }
        .notes { flex: 1; overflow-y: auto; -webkit-app-region: no-drag; }
        h2 { font-size: 15px; margin: 4px 0 8px; opacity: 0.85; }
        h3 { font-size: 14px; margin: 12px 0 6px; }
        ul { background: rgba(255,255,255,0.15); border-radius: 12px; padding: 10px 14px 10px 30px; margin-bottom: 8px; }
        li { font-size: 13px; line-height: 1.45; padding: 3px 0; }
        p { font-size: 13px; line-height: 1.45; margin-bottom: 6px; }
        code { background: rgba(255,255,255,0.25); padding: 1px 5px; border-radius: 4px; font-size: 12px; }
        button {
          -webkit-app-region: no-drag;
          background: white; color: #0084ff; border: none;
          padding: 12px 32px; border-radius: 20px;
          font-size: 15px; font-weight: 600; cursor: pointer;
          display: block; margin: 16px auto 0;
        }
      </style>
    </head>
    <body>
      <h1>What's New in Messenger for Mac</h1>
      <div class="notes">${sections.map(({ text }) => releaseNotesToHtml(text)).join('')}</div>
      <button onclick="window.close()">Got It</button>
    </body>
    </html>`;
  whatsNewWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
}

// Create new message
function createNewMessage() {
  if (!mainWindow) return;
  mainWindow.webContents.executeJavaScript(`
    (function() {
      // Find and click the new message/compose button
      const newMessageBtn = document.querySelector('[aria-label="New message"]') ||
                           document.querySelector('[aria-label="Start a new message"]') ||
                           document.querySelector('[aria-label="Compose"]');
      if (newMessageBtn) {
        newMessageBtn.click();
      }
    })();
  `).catch(() => {});
}

// Switch to nth conversation
function switchToConversation(n) {
  if (!mainWindow) return;
  mainWindow.webContents.executeJavaScript(`
    (function() {
      // Find all conversation rows and click the link inside
      const rows = document.querySelectorAll('[role="row"]');
      const conversationLinks = [];

      rows.forEach(row => {
        const link = row.querySelector('a[role="link"][href*="/t/"]');
        if (link) {
          conversationLinks.push(link);
        }
      });

      if (conversationLinks[${n}]) {
        conversationLinks[${n}].click();
      }
    })();
  `).catch(() => {});
}

// Create application menu
function createMenu() {
  const template = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        {
          label: 'Back',
          accelerator: 'CmdOrCtrl+[',
          click: () => mainWindow?.webContents.navigationHistory.canGoBack() && mainWindow.webContents.navigationHistory.goBack()
        },
        {
          label: 'Forward',
          accelerator: 'CmdOrCtrl+]',
          click: () => mainWindow?.webContents.navigationHistory.canGoForward() && mainWindow.webContents.navigationHistory.goForward()
        },
        { label: 'Messages', accelerator: 'CmdOrCtrl+Shift+M', click: () => mainWindow?.loadURL(MESSAGES_URL) },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        {
          label: 'Text Size',
          submenu: [
            ...TEXT_SIZES.map((size) => ({
              id: `text-size-${size.id}`,
              label: size.label,
              type: 'radio',
              checked: settings.textSize === size.id,
              click: () => setTextSize(size.id)
            })),
            { type: 'separator' },
            { label: 'Bigger', accelerator: 'CmdOrCtrl+Alt+=', click: () => stepTextSize(1) },
            { label: 'Smaller', accelerator: 'CmdOrCtrl+Alt+-', click: () => stepTextSize(-1) }
          ]
        },
        { label: 'Edit Custom CSS…', click: () => editCustomCss() },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'toggleDevTools', accelerator: 'CmdOrCtrl+Option+I' }
      ]
    },
    {
      label: 'Conversations',
      submenu: [
        { label: 'New Message', accelerator: 'CmdOrCtrl+N', click: () => createNewMessage() },
        { type: 'separator' },
        { label: 'Conversation 1', accelerator: 'CmdOrCtrl+1', click: () => switchToConversation(0) },
        { label: 'Conversation 2', accelerator: 'CmdOrCtrl+2', click: () => switchToConversation(1) },
        { label: 'Conversation 3', accelerator: 'CmdOrCtrl+3', click: () => switchToConversation(2) },
        { label: 'Conversation 4', accelerator: 'CmdOrCtrl+4', click: () => switchToConversation(3) },
        { label: 'Conversation 5', accelerator: 'CmdOrCtrl+5', click: () => switchToConversation(4) },
        { label: 'Conversation 6', accelerator: 'CmdOrCtrl+6', click: () => switchToConversation(5) },
        { label: 'Conversation 7', accelerator: 'CmdOrCtrl+7', click: () => switchToConversation(6) },
        { label: 'Conversation 8', accelerator: 'CmdOrCtrl+8', click: () => switchToConversation(7) },
        { label: 'Conversation 9', accelerator: 'CmdOrCtrl+9', click: () => switchToConversation(8) }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { label: 'Show/Hide Chat List', accelerator: 'CmdOrCtrl+Shift+S', click: () => toggleChatList() },
        { type: 'separator' },
        { role: 'front' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        { label: `What's New in v${CURRENT_VERSION}`, click: () => showWhatsNew(null) },
        { label: 'Keyboard Shortcuts', click: () => showWelcomeWindow() },
        { type: 'separator' },
        { label: 'Check for Updates...', click: () => checkForUpdates(false) }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

app.whenReady().then(() => {
  createMenu();
  setupSession();
  createWindow();
  reportUsage();

  // First launch: welcome window. After an update: what's new since the version last run
  // (unknown for updates from 1.5.2 and earlier, which then show this version's notes).
  const lastSeenVersion = settings.lastSeenVersion;
  if (!settings.hasSeenWelcome) {
    setTimeout(() => showWelcomeWindow(), 1500);
  } else if (lastSeenVersion !== CURRENT_VERSION) {
    // Wait until the main window is on screen: it shows only after Messenger first paints
    const open = () => setTimeout(() => showWhatsNew(lastSeenVersion), 500);
    if (mainWindow.isVisible()) open();
    else mainWindow.once('show', open);
  }
  if (lastSeenVersion !== CURRENT_VERSION) {
    settings.lastSeenVersion = CURRENT_VERSION;
    saveSettings(settings);
  }

  // Check for updates silently on startup, then daily: the app often stays open for weeks
  setTimeout(() => checkForUpdates(true), 5000);
  setInterval(() => checkForUpdates(true), 24 * 60 * 60 * 1000);

  app.on('activate', () => {
    if (mainWindow) mainWindow.show();
    else createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Clear the badge and flush cookies before quitting. Electron does not wait for async
// before-quit handlers, so hold the quit until the flush finishes, then quit again.
let cookiesFlushed = false;
app.on('before-quit', (event) => {
  isQuitting = true;
  if (cookiesFlushed) return;
  event.preventDefault();
  app.setBadgeCount(0);
  session.defaultSession.cookies.flushStore().finally(() => {
    cookiesFlushed = true;
    app.quit();
  });
});

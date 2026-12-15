const { app, BrowserWindow, shell, Menu, session, dialog, net, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const CURRENT_VERSION = app.getVersion();
const GITHUB_REPO = 'stefanminch/messenger-mac';
const STATS_URL = 'https://install-stats.looming.run/v1/event';
const MESSENGER_DOMAINS = ['messenger.com', 'facebook.com'];
// Notifications, camera/microphone for calls, fullscreen video, copying to the clipboard,
// and choosing the call audio output. Everything else is denied.
const GRANTED_PERMISSIONS = {
  notifications: true,
  media: true,
  fullscreen: true,
  'clipboard-sanitized-write': true,
  'speaker-selection': true
};
const SIDEBAR_HIDDEN_CSS = '[aria-label="Inbox switcher"] { display: none !important; }';

// Set app data path explicitly
app.setPath('userData', path.join(app.getPath('appData'), 'MessengerApp'));

// Present as plain Chrome: drop the Electron and app tokens from the user agent
app.userAgentFallback = app.userAgentFallback.replace(new RegExp(` (Electron|${app.getName()})/\\S+`, 'g'), '');

// v1.3.0 and earlier appended every cookie change to this file without bound
fs.rm(path.join(app.getPath('userData'), 'cookies.log'), { force: true }, () => {});

let mainWindow;

// Settings file path
const settingsPath = path.join(app.getPath('userData'), 'settings.json');

// Load settings
function loadSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      return JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    }
  } catch (e) {}
  return { sidebarVisible: true, hasSeenWelcome: false, installId: crypto.randomUUID() };
}

// Save settings
function saveSettings(settings) {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  } catch (e) {}
}

let settings = loadSettings();

// Anonymous usage stats (packaged builds only): one event per launch, plus one
// per install until the server accepts it. The install ID never leaves the
// machine; only sha256(installId + UTC day) is sent, so days cannot be linked.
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

function reportUsage() {
  if (!app.isPackaged) return;
  if (!settings.installId) {
    settings.installId = crypto.randomUUID();
    saveSettings(settings);
  }
  sendStatsEvent('app_started');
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
  if (silent && !mainWindow) return;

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
        <div class="shortcut"><span>Toggle Sidebar</span><span class="key">Cmd + Shift + S</span></div>
      </div>

      <div class="section">
        <div class="section-title">Features</div>
        <div class="feature"><span class="feature-icon">⚡</span><span>Power Saving - Auto-throttles when in background</span></div>
        <div class="feature"><span class="feature-icon">💾</span><span>Persistent Login - Stay signed in between sessions</span></div>
        <div class="feature"><span class="feature-icon">🎨</span><span>Sidebar visibility is remembered across restarts</span></div>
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
      // Cache compiled scripts on first run so later launches parse Messenger's JS faster
      v8CacheOptions: 'bypassHeatCheck'
    }
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Load Facebook Messenger
  mainWindow.loadURL('https://www.messenger.com');

  // Inserted CSS does not survive a new document, so re-apply the sidebar state on each one
  mainWindow.webContents.on('dom-ready', () => applySidebarState({ newDocument: true }));

  // Dock badge from the "(N)" unread count Messenger puts in the page title.
  // Event-driven only: no timers or page scripts wake the throttled background page.
  mainWindow.on('page-title-updated', (event, title) => {
    const match = title.match(/^\((\d+)\)/);
    app.setBadgeCount(match ? parseInt(match[1], 10) : 0);
  });

  // Check if URL is a Messenger/Facebook redirect link and extract real URL
  function getExternalUrl(url) {
    try {
      const parsed = new URL(url);
      // Handle l.messenger.com and l.facebook.com redirect links
      if (parsed.hostname === 'l.messenger.com' || parsed.hostname === 'l.facebook.com') {
        const realUrl = parsed.searchParams.get('u');
        if (realUrl) return realUrl;
      }
    } catch (e) {}
    return null;
  }

  // Check if URL should stay in app
  function isInternalUrl(url) {
    return url.includes('messenger.com') && !url.includes('l.messenger.com');
  }

  // Handle external links - open in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const externalUrl = getExternalUrl(url);
    if (externalUrl) {
      shell.openExternal(externalUrl);
      return { action: 'deny' };
    }
    if (!isInternalUrl(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Handle navigation to external sites
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const externalUrl = getExternalUrl(url);
    if (externalUrl) {
      event.preventDefault();
      shell.openExternal(externalUrl);
      return;
    }
    if (!isInternalUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Toggle left sidebar visibility
function toggleLeftSidebar() {
  if (!mainWindow) return;
  settings.sidebarVisible = !settings.sidebarVisible;
  saveSettings(settings);
  applySidebarState();
}

let sidebarCssKey = null;
let sidebarUpdate = Promise.resolve();

// Hide the sidebar with an inserted stylesheet, which survives Messenger re-rendering it.
// Updates are chained so rapid toggles cannot leave a stray stylesheet behind.
function applySidebarState({ newDocument = false } = {}) {
  if (!mainWindow) return;
  const { webContents } = mainWindow;
  sidebarUpdate = sidebarUpdate.then(async () => {
    if (newDocument) sidebarCssKey = null;
    if (!settings.sidebarVisible && !sidebarCssKey) {
      sidebarCssKey = await webContents.insertCSS(SIDEBAR_HIDDEN_CSS);
    } else if (settings.sidebarVisible && sidebarCssKey) {
      await webContents.removeInsertedCSS(sidebarCssKey);
      sidebarCssKey = null;
    }
  }).catch(() => {});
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
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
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
        { label: 'Toggle Sidebar', accelerator: 'CmdOrCtrl+Shift+S', click: () => toggleLeftSidebar() },
        { type: 'separator' },
        { role: 'front' }
      ]
    },
    {
      label: 'Help',
      submenu: [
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

  // Show welcome window on first launch
  if (!settings.hasSeenWelcome) {
    setTimeout(() => showWelcomeWindow(), 1500);
  }

  // Check for updates silently on startup, then daily: the app often stays open for weeks
  setTimeout(() => checkForUpdates(true), 5000);
  setInterval(() => checkForUpdates(true), 24 * 60 * 60 * 1000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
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
  if (cookiesFlushed) return;
  event.preventDefault();
  app.setBadgeCount(0);
  session.defaultSession.cookies.flushStore().finally(() => {
    cookiesFlushed = true;
    app.quit();
  });
});

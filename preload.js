// Runs in an isolated world: it shares Messenger's DOM, but Facebook's scripts cannot see or
// call it. Watches the chat list and sends the unread chats (Messenger shows their name and
// preview in bold) to the main process whenever they change. Driven by DOM changes, no timers.
const { ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', () => {
  let chatList = null;
  let lastReport = null;

  const scan = () => {
    const chats = [];
    for (const row of chatList.querySelectorAll('[role="row"]')) {
      const link = row.querySelector('a[href*="/t/"]');
      if (!link) continue;
      const isBold = [...link.querySelectorAll('span')]
        .some((s) => s.textContent.trim().length > 1 && Number(getComputedStyle(s).fontWeight) >= 600);
      if (!isBold) continue;
      // User-written text only ([dir="auto"]): name first, then the message preview
      const texts = [...link.querySelectorAll('[dir="auto"]')]
        .map((e) => e.textContent.trim())
        .filter((text, i, all) => text && all.indexOf(text) === i);
      chats.push({ href: link.getAttribute('href'), name: texts[0] || '', preview: texts[1] || '' });
    }
    const report = JSON.stringify(chats);
    if (report === lastReport) return;
    // The first report of a page is the baseline: chats already unread then do not notify
    ipcRenderer.send('unread-chats', { chats, first: lastReport === null });
    lastReport = report;
  };

  new MutationObserver((records) => {
    if (!chatList || !chatList.isConnected) {
      chatList = document.querySelector('[role="navigation"]:has(a[href*="/t/"])');
      if (chatList) scan();
    } else if (records.some((record) => chatList.contains(record.target))) {
      scan();
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
});

# Release Notes

## v1.8.0 (2026-12-30)

### New Features
- **Pure black dark mode** - View → Pure Black Dark Mode turns Facebook's dark gray backgrounds black, easier on the eyes on OLED and XDR displays. Menus and incoming messages stay slightly lighter so they still stand out. Works when Facebook's dark mode is on. (suggested in #7)
- **Choose how updates install** - Turn off MessengerApp → Install Updates Automatically and nothing downloads in the background: when a new version is out, the app tells you and you pick Install Update, View Release to read what changed on GitHub first, or Later. (suggested in #8)

### Improvements
- **Update progress** - While an update you asked for downloads, its progress shows on the Dock icon

---

## v1.7.0 (2026-12-20)

### New Features
- **Automatic updates** - From the next version on, updates download in the background. When one is ready you can restart right away, or it installs the next time you quit. This is the last update you install by hand.
- **Quick reply** - Answer a message right from its notification
- **Just your chats** - Facebook's top bar is hidden for more room. Bring it back with View → Show Facebook Top Bar.
- **Screen sharing** - Share your screen during calls
- **Menu bar icon** - Optional icon with the unread count (MessengerApp → Show in Menu Bar)
- **Open at login** - MessengerApp → Open at Login
- **Private notifications** - Turn off MessengerApp → Show Message Text in Notifications to show only who wrote
- **Shortcuts** - Cmd+K searches your chats, Cmd+Shift+] and Cmd+Shift+[ move to the next and previous chat
- **Downloads** - Saved photos and files go straight to your Downloads folder, with progress on the Dock icon
- **Report a bug or suggest a feature** - Help → Report a Bug… and Help → Suggest a Feature… open a GitHub issue with your app and macOS version already filled in

### Improvements
- **Remembers your window** - Messenger opens where you left it, at the same size
- **Cleaner links** - Links you open in the browser no longer carry tracking tags like fbclid or utm_source
- **New app icon** - A white macOS-style icon that fits in with your other apps

---

## v1.6.2 (2026-12-20)

### Bug Fixes
- **Notifications** - New messages show a macOS notification again, with the sender and the message. Click it to open the chat. The first time, macOS asks whether MessengerApp may send notifications: choose Allow. A Focus mode like Do Not Disturb still hides them. (#6)
- **Unread badge** - Updates reliably, even when you have more than 20 Facebook notifications

### Improvements
- **Always running** - Closing the window now keeps the app running in the background, so notifications and the badge keep working. Click the Dock icon to bring it back, or quit with Cmd+Q.

---

## v1.6.1 (2026-12-20)

### Bug Fixes
- **Calls** - The other person can now hear and see you. The app was missing the macOS permissions for the microphone and camera, so calls sent silence and no picture. macOS now also asks for camera access the first time you turn video on. (#6)

### Known Issues
- **Notifications** - New messages don't show a macOS notification yet. A fix is in progress. (#6)

---

## v1.6.0 (2026-12-16)

### New Features
- **Text Size** - View → Text Size makes messages, the message box and the chat list bigger without zooming the whole page. Cmd+Option+= and Cmd+Option+− step through the sizes, and your choice is remembered. (suggested in #5)
- **Custom CSS** - View → Edit Custom CSS… opens a stylesheet the app applies to Messenger, for full control over the look. Save it, then press Cmd+R.
- **What's New** - This window: it shows once after each update, and anytime from the Help menu.

---

## v1.5.2 (2026-12-16)

### Improvements
- **Usage stats** - Days the app stays open without being relaunched now count as active too: the app sends one anonymous event per day while running, in addition to the one at launch

---

## v1.5.1 (2026-12-15)

### Bug Fixes
- **Chat list missing** - If you had hidden the sidebar in an older version, the chat list stayed hidden after updating. It now shows by default; Cmd+Shift+S still hides it.

---

## v1.5.0 (2026-12-15)

### Bug Fixes
- **Works again after the messenger.com shutdown** - The app now opens facebook.com/messages, since Meta retired messenger.com in April 2026 (#2)
- **Login** - Captcha and two-factor verification steps now complete inside the app instead of getting stuck (#1, #4)
- **Calls** - Voice and video calls open in their own window instead of showing an "about:blank" error (#3)
- **Unread badge** - Counts unread chats only, not Facebook notifications
- **Toggle Sidebar** - Cmd+Shift+S now shows/hides the chat list

### New Features
- **Navigation** - Back (Cmd+[), Forward (Cmd+]) and Messages (Cmd+Shift+M) in the View menu

### Security
- Links open in your browser only when they are web or email links

---

## v1.4.0 (2026-12-15)

### Improvements
- **Native Apple Silicon** - Universal app for Apple Silicon and Intel Macs, no more Rosetta translation
- **Electron 45** - Updated engine (Chromium 156) for better performance and security
- **Lower Battery Use** - The unread badge no longer polls the page in the background
- **Faster Launch** - No white flash on startup, and Messenger's scripts are cached between launches
- **Sidebar Toggle** - Hidden sidebar stays hidden when Messenger redraws the page
- **Update Check** - Checks for new versions daily while the app is running, not only at launch

### Bug Fixes
- Login now persists reliably: cookies are saved before the app quits
- Removed a debug log that recorded every cookie change to disk
- Website permissions limited to what Messenger needs (notifications, camera and microphone for calls)

### Privacy
- Sends one anonymous launch event (app version, macOS version, daily-changing hash) to count active users. No accounts or personal data. Server code is in `stats-worker/`.

### Requirements
- macOS 13 Ventura or later

---

## v1.3.0 (2025-12-27)

### New Features
- **Native Title Bar** - Standard macOS title bar for better window management
- **External Links** - Shared/forwarded links now open in your default browser instead of inside the app

### Bug Fixes
- Fixed issue where forwarded links (via l.messenger.com) were opening inside Electron

---

## v1.2.0 (2025-12-26)

### New Features
- **Auto-Update Check** - Automatically checks for new versions on startup
- **Keyboard Shortcuts** - Cmd+N for new message, Cmd+1-9 for conversations
- **Toggle Sidebar** - Cmd+Shift+S to show/hide sidebar
- **Welcome Screen** - First-launch guide showing features and shortcuts
- **Power Saving** - Background throttling to reduce CPU/battery usage

---

## v1.1.0 (2025-12-25)

### New Features
- Persistent login sessions
- Native macOS notifications

---

## v1.0.0 (2025-12-24)

- Initial release
- Basic Messenger wrapper for macOS

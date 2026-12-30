# Messenger for Mac

A standalone desktop app for Facebook Messenger on macOS. Chat with friends without opening a browser.

**Why this exists:** Meta discontinued the official Messenger desktop app. This is a lightweight replacement that lets you use Messenger without keeping a browser tab open.

**Works after the messenger.com shutdown:** Meta retired messenger.com in April 2026. Since v1.5.0 the app opens [facebook.com/messages](https://www.facebook.com/messages/) instead: log in with your Facebook account and you land straight in your chats.

<img src="icon.png" width="128" alt="Messenger for Mac">

## Download

**[Download Messenger for Mac v1.8.0 (DMG)](https://github.com/stefanminch/messenger-mac/releases/download/v1.8.0/MessengerApp-1.8.0.dmg)** | macOS 13+ · Apple Silicon and Intel

[![GitHub Release](https://img.shields.io/github/v/release/stefanminch/messenger-mac)](https://github.com/stefanminch/messenger-mac/releases)

> Signed and notarized by Apple for your security.

## Features

- **Native macOS App** - Runs as a standalone application in your dock
- **No Browser Required** - Access Messenger without opening Chrome, Safari, or Firefox
- **Persistent Login** - Stay logged in between app restarts
- **Native Notifications** - A macOS notification with the sender and message for each new message while the app is in the background; click it to open the chat, or reply right from the notification
- **Always Running** - Closing the window keeps the app running for notifications and the unread badge; quit with Cmd+Q. Optional menu bar icon with the unread count, and Open at Login
- **Voice & Video Calls** - Call anyone from a chat; each call opens in its own window, with screen sharing
- **Just Your Chats** - Facebook's top bar is hidden for more room; bring it back with View → Show Facebook Top Bar
- **Text Size** - Make messages, the message box and the chat list bigger without zooming the whole page (View → Text Size)
- **Custom CSS** - Restyle Messenger with your own stylesheet (View → Edit Custom CSS…)
- **What's New** - See the latest changes after each update (also in the Help menu)
- **Lighter than a Browser Tab** - Messenger's page uses about half the memory it takes in Chrome (≈250 MB vs ≈490 MB, measured side by side on Apple Silicon)
- **Privacy Focused** - No accounts, no personal data. The app sends one anonymous event when it starts and once a day while it keeps running (app version, macOS version, and a hash that changes daily) so I can see how many people use it. The receiving server is in [`stats-worker/`](stats-worker/).
- **Dark Mode Support** - Follows your macOS appearance settings, with an optional pure black theme for OLED and XDR displays (View → Pure Black Dark Mode)
- **External Links** - Shared links open in your default browser, without Facebook's redirect and tracking tags
- **Downloads** - Photos and files you save go straight to your Downloads folder, with progress on the Dock icon
- **Power Saving Mode** - Automatically throttles when in background to reduce CPU/battery usage
- **Automatic Updates** - New versions download in the background and install with one click. Prefer to review releases first? Turn off MessengerApp → Install Updates Automatically and the app only tells you when a new version is out
- **Remembers Your Window** - Opens where you left it, at the same size
- **Keyboard Shortcuts** - Quick navigation with custom shortcuts
- **Feedback** - Help → Report a Bug… or Suggest a Feature… opens a GitHub issue with your app and macOS version filled in

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd + N` | New message |
| `Cmd + K` | Search chats |
| `Cmd + Shift + ]` / `Cmd + Shift + [` | Next / previous chat |
| `Cmd + 1-9` | Switch to conversation 1-9 |
| `Cmd + Shift + S` | Show/hide the chat list |
| `Cmd + [` / `Cmd + ]` | Back / forward |
| `Cmd + Shift + M` | Back to your chats |
| `Cmd + Option + =` / `Cmd + Option + -` | Bigger / smaller text |

All settings (chat list visibility, text size, top bar, window size and position) are persisted across app restarts. Notification text can be hidden under MessengerApp → Show Message Text in Notifications.

## Screenshots

| Chat View | Login |
|-----------|-------|
| Native macOS window | Secure Facebook login |

## Installation

1. Download the [DMG file](https://github.com/stefanminch/messenger-mac/releases/download/v1.8.0/MessengerApp-1.8.0.dmg)
2. Open the DMG
3. Drag **MessengerApp** to your **Applications** folder
4. Launch from Applications or Spotlight

## Build from Source

### Prerequisites

- Node.js 22.12+
- npm or yarn

### Steps

```bash
# Clone the repository
git clone https://github.com/stefanminch/messenger-mac.git
cd messenger-mac

# Install dependencies
npm install

# Run in development mode
npm start

# Build for production
npm run build
```

The built app will be in the `dist/` folder.

## Tech Stack

- [Electron](https://www.electronjs.org/) - Cross-platform desktop apps
- JavaScript/Node.js

## FAQ

### Is this the official Messenger app?
No, this is an unofficial wrapper around facebook.com/messages (Meta retired messenger.com in April 2026). It's not affiliated with Meta/Facebook.

### Is it safe?
Yes. The app is signed and notarized by Apple. It simply loads facebook.com/messages in a native window - no modifications to Messenger itself.

### Can I check a download was built from this source?
Yes, for releases after v1.8.0. They are built, signed and notarized by [GitHub Actions](.github/workflows/release.yml) from the tagged commit, with dependencies pinned by `package-lock.json`, and every file carries a build provenance attestation. With the [GitHub CLI](https://cli.github.com/):

```bash
gh attestation verify MessengerApp-X.Y.Z-arm64.dmg --repo stefanminch/messenger-mac
```

If you turn off MessengerApp → Install Updates Automatically, the app tells you about a new version and you can review the release before installing it.

### Why use this instead of the browser?
- Dedicated app in your dock
- Separate from browser tabs
- Stays logged in
- Cleaner experience
- Less resource usage than a full browser

### Does it support voice/video calls?
Yes, since v1.5.0. Open a chat and click the phone (voice) or camera (video) icon in the top-right corner; the call opens in its own window. The first time, macOS asks for microphone and camera access: click Allow. Screen sharing during calls isn't supported yet.

### My login isn't persisting?
Make sure to quit the app with `Cmd+Q` (not just close the window) to save your session.

## Keywords

Facebook Messenger Mac, Messenger Desktop App, Messenger macOS, Facebook Chat Mac App, Messenger without browser, Standalone Messenger Mac, Messenger Mac download, Facebook Messenger native app, Messenger Electron app, Mac Messenger client

## License

MIT License - feel free to modify and distribute.

## Disclaimer

This project is not affiliated with, authorized, maintained, sponsored, or endorsed by Meta/Facebook or any of its affiliates or subsidiaries. This is an independent and unofficial app. Use at your own risk.

---

**Star this repo if you find it useful!**

# MWA - Multi WhatsApp

A lightweight multi-account WhatsApp Web desktop client built with **Tauri v2** and vanilla JavaScript.

Rewritten from [MWA-Electron](https://github.com/fitri-hy/MWA-Electron) by [@fitri-hy](https://github.com/fitri-hy) — ported from Electron to Tauri for significantly better performance and smaller binary size.

![MWA Screenshot](src/assets/images/logo.png)

## Features

- **Multi-tab WhatsApp Web** — Run multiple WhatsApp accounts simultaneously, each with isolated sessions
- **Embedded webviews** — All tabs run inside a single window (no separate windows)
- **Session persistence** — Stay logged in across app restarts
- **Appearance** — Live light/dark themes across windows, with Forest, Mint, Ocean and Sunset accents
- **Named accounts** — Initials, visible names, account menus and custom rename/removal dialogs
- **Lock screen** — Startup lock keeps native account webviews hidden until authentication; password uses a salted Argon2 hash, while session data itself is not encrypted
- **Notes manager** — Built-in CRUD notes
- **System tray** — Minimize to tray, close-to-tray behavior
- **Keyboard shortcuts** — Ctrl+T (new tab), Ctrl+W (close), Ctrl+Tab (switch), Ctrl+1-9 (jump)
- **Data backup / restore** — Export and import all settings and data

## Tech Stack

- **Backend**: Rust + Tauri v2 (multiwebview unstable feature)
- **Frontend**: Vanilla HTML/CSS/JS (no framework, no build step)
- **Storage**: JSON files in `%APPDATA%/M-WA/`

## Prerequisites

- [Rust](https://rustup.rs/) (1.70+)
- [Node.js](https://nodejs.org/) (18+)
- [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (pre-installed on Windows 10/11)

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Build for production
npm run build
```

For a browser-only UI preview, serve `src` in a separate terminal:

```bash
python -m http.server 1420 --bind 127.0.0.1 --directory src
```

Open `http://127.0.0.1:1420/`, `/notes.html`, or `/settings.html`. Preview data uses separate `mwa-preview-*` localStorage keys. It does not connect to WhatsApp or access desktop backup/reset operations. Keep the server running for `npm run dev` (the configured dev URL uses port 1420).

The native content rectangle starts at sidebar **184px**, topbar **44px**. Keep Rust layout constants and CSS tokens synchronized. Account dialogs hide native webviews before opening; account menus and notifications stay inside the sidebar. Unread badges and legacy floating-menu controls are omitted because no working data source/implementation exists.

Backup and restore are available in Settings using absolute `.zip` paths. Store backups outside `%APPDATA%/M-WA/`. Close account tabs first; live session files may be locked, and session portability is not guaranteed. Archives may contain private account data. Restore stages and validates files before replacing local data; quit and reopen MWA after restore/reset.

The built executable will be at `src-tauri/target/release/mwa.exe`.

Installers are generated at:
- `src-tauri/target/release/bundle/msi/MWA_1.0.0_x64_en-US.msi`
- `src-tauri/target/release/bundle/nsis/MWA_1.0.0_x64-setup.exe`

## Project Structure

```
MWA/
├── src/                        # Frontend
│   ├── index.html              # Main shell (sidebar + topbar + content area)
│   ├── notes.html              # Notes manager window
│   ├── settings.html           # Settings window
│   └── assets/
│       ├── css/styles.css      # All styles (CSS custom properties, no build)
│       ├── js/app.js           # Main app logic (tabs, theme, lockscreen)
│       ├── js/ui.js            # Shared controls, appearance and isolated browser preview
│       ├── js/notes.js         # Notes CRUD logic
│       └── js/settings.js      # Settings logic
├── src-tauri/                  # Rust backend
│   ├── src/
│   │   ├── main.rs            # Entry point
│   │   ├── lib.rs             # Tauri commands + app setup
│   │   └── storage.rs         # JSON file storage + backup/restore
│   ├── Cargo.toml             # Rust dependencies
│   ├── tauri.conf.json        # Tauri configuration
│   ├── capabilities/          # Permission definitions
│   └── icons/                 # App icons
└── package.json               # Node.js config
```

## Credits

- Original project: [MWA-Electron](https://github.com/fitri-hy/MWA-Electron) by [fitri-hy](https://github.com/fitri-hy)
- Rewritten to Tauri v2 by [xfwil](https://github.com/xfwil)

## License

MIT

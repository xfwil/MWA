# MWA - Multi WhatsApp

A lightweight multi-account WhatsApp Web desktop client built with **Tauri v2** and vanilla JavaScript.

Rewritten from [MWA-Electron](https://github.com/fitri-hy/MWA-Electron) by [@fitri-hy](https://github.com/fitri-hy) — ported from Electron to Tauri for significantly better performance and smaller binary size.

![MWA Screenshot](src/assets/images/logo.png)

## Features

- **Multi-tab WhatsApp Web** — Run multiple WhatsApp accounts simultaneously, each with isolated sessions
- **Embedded webviews** — All tabs run inside a single window (no separate windows)
- **Session persistence** — Stay logged in across app restarts
- **Dark / Light mode** — Toggle with one click
- **Style variants** — Default (green), Ocean (blue), Sunset (orange)
- **Lock screen** — Password protection on startup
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

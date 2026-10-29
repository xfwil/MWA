# MWA — Multi WhatsApp · UI Export (untuk Redesign Total)

> Dokumen ini adalah ekspor lengkap UI yang ada sekarang: semua layar, komponen, state, interaksi, data, dan batasan teknis.
> Tujuan: **semua UI & komponen di-rework dari nol**. Fungsi/perilaku wajib dipertahankan, tampilan bebas diganti.

---

## 1. Ringkasan Aplikasi

- **Apa:** Desktop client WhatsApp Web multi-akun (beberapa akun WA sekaligus, sesi terisolasi per tab).
- **Stack:** Tauri v2 (Rust) + HTML/CSS/JS vanilla. **Tidak ada framework, tidak ada build step.**
- **Platform:** Windows (WebView2).
- **File frontend:**
  | File | Isi |
  |---|---|
  | `src/index.html` + `src/assets/js/app.js` | Window utama (sidebar, topbar, area WhatsApp, lockscreen) |
  | `src/notes.html` + `src/assets/js/notes.js` | Window Notes (CRUD catatan) |
  | `src/settings.html` + `src/assets/js/settings.js` | Window Settings |
  | `src/assets/css/styles.css` | Satu file CSS untuk semua halaman (~900 baris) |
  | `src/assets/images/logo.png` | Logo |

---

## 2. Window & Ukuran

| Window | Label | Ukuran default | Min | Dibuka dari |
|---|---|---|---|---|
| Main | `main` | 1024×768 | 860×650 | Startup |
| Notes | `notes` | 600×500 | – | Tombol Notes di sidebar |
| Settings | `settings` | 500×600 | – | Tombol Settings di sidebar |

- Notes & Settings adalah **window terpisah** (bukan modal). Kalau sudah terbuka → di-focus, tidak dibuat dobel.
- Window utama pakai dekorasi native Windows (title bar OS).
- Tutup window utama = **hide ke system tray**, bukan keluar.

---

## 3. ⚠️ Batasan Teknis Kritis (WAJIB dibaca desainer)

### 3.1 WhatsApp = native webview, bukan iframe
Setiap tab WhatsApp adalah **child webview native** yang ditempel di atas window utama oleh Rust (`src-tauri/src/lib.rs`):

```
posisi : x = SIDEBAR_W (64px), y = TOPBAR_H (52px)
ukuran : (lebar window − 64) × (tinggi window − 52)
```

Konsekuensi:
- **Tidak ada elemen HTML yang bisa tampil DI ATAS area WhatsApp.** Modal, dropdown, context menu, toast, overlay apa pun yang masuk ke area konten akan **tertutup** webview.
- Layout shell harus tetap: **sidebar kiri lebar tetap + topbar atas tinggi tetap**, sisanya untuk WhatsApp. Kalau ukuran sidebar/topbar diubah di desain baru, konstanta `SIDEBAR_W` / `TOPBAR_H` di `lib.rs` **dan** `--sidebar-w` / `--topbar-h` di CSS harus diubah bersamaan.
- Kalau desain baru butuh layout lain (mis. sidebar di kanan, tab di atas, sidebar bisa collapse), perhitungan posisi webview di `lib.rs` (`content_size`, `open_whatsapp_tab`, `resize_whatsapp_tabs`) harus ikut diubah.
- Modal/menu yang butuh muncul saat tab aktif → harus: (a) muat sepenuhnya di area sidebar/topbar, (b) sembunyikan webview dulu (`hide_all_whatsapp_tabs`) lalu tampilkan lagi, atau (c) dibuat sebagai window terpisah.

### 3.2 Bug UI yang ada sekarang (perbaiki saat rework)
1. **Lockscreen bocor:** saat lockscreen aktif, app tetap memanggil `selectTab()` → webview WhatsApp muncul **di atas** overlay lockscreen. Lockscreen harus menyembunyikan semua webview sampai unlock.
2. **Context menu tab terpotong** kalau melebar ke area konten (tertutup webview).
3. **Rename tab pakai `prompt()`** bawaan browser — jelek, perlu UI sendiri.
4. **Delete note pakai `confirm()`**, **Reset data pakai `confirm()`** — perlu dialog sendiri.
5. **Style "mint"** ada di daftar siklus JS (`default → mint → ocean → sunset`) tapi **tidak ada CSS-nya** (tampil sama dengan default).
6. **Badge notifikasi tab** (`.sidebar-tab-badge`) ada di markup & CSS tapi **tidak pernah diisi** (belum ada logika unread count).
7. **Floating Menu** di Settings menyimpan config, tapi **tidak ada floating menu di UI mana pun** (fitur warisan versi Electron, belum di-port).
8. **Backup/Restore** ada di backend (`export_backup`, `import_backup`) dan disebut di README, tapi **tidak ada tombol di UI**.
9. Tema/style di Notes & Settings hanya dibaca saat window dibuka — tidak ikut berubah live kalau diganti dari window utama.
10. Toggle tema/style tidak memengaruhi tampilan WhatsApp (WA punya tema sendiri).

---

## 4. Design Token Saat Ini (`styles.css`)

### 4.1 Warna — Dark (default)
| Token | Nilai | Pakai untuk |
|---|---|---|
| `--accent` | `#10b981` | Warna utama (hijau) |
| `--accent-dim` | `#059669` | Gradient / hover |
| `--accent-glow` | `rgba(16,185,129,.25)` | Shadow glow |
| `--bg-base` | `#0c0c0c` | Background app |
| `--bg-surface` | `#141414` | Sidebar, topbar, card |
| `--bg-elevated` | `#1a1a1a` | Input, elemen terangkat |
| `--bg-hover` | `#222222` | Hover |
| `--border` | `rgba(255,255,255,.08)` | Garis |
| `--border-accent` | `rgba(16,185,129,.3)` | Garis aktif/focus |
| `--text-primary` | `#f0f0f0` | Teks utama |
| `--text-secondary` | `rgba(255,255,255,.55)` | Teks sekunder |
| `--text-muted` | `rgba(255,255,255,.3)` | Placeholder/hint |
| `--danger` | `#ef4444` | Hapus/error |
| `--danger-dim` | `rgba(239,68,68,.15)` | Bg danger |

### 4.2 Warna — Light (`html:not(.dark)`)
`--bg-base #f5f5f5`, `--bg-surface #ffffff`, `--bg-elevated #f0f0f0`, `--bg-hover #e8e8e8`, `--border rgba(0,0,0,.08)`, `--text-primary #1a1a1a`, `--text-secondary rgba(0,0,0,.55)`, `--text-muted rgba(0,0,0,.25)`.

### 4.3 Style Variant (ganti accent saja)
| Class `<html>` | Accent | Accent dim |
|---|---|---|
| (default) | `#10b981` hijau | `#059669` |
| `style-mint` | ❌ belum ada | – |
| `style-ocean` | `#0ea5e9` biru | `#0284c7` |
| `style-sunset` | `#f97316` oranye | `#ea580c` |

### 4.4 Lainnya
- **Font:** system stack `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Radius:** sm 8 · md 12 · lg 16 · xl 20 (px)
- **Layout:** `--sidebar-w: 64px`, `--topbar-h: 52px`
- **Transisi:** `180ms cubic-bezier(.4,0,.2,1)`
- **Animasi:** `fadeIn`, `slideUp` (8px), `pulse`, `scaleIn` (0.95→1)
- **Ikon:** SVG inline gaya Heroicons outline (stroke 2). Ukuran class `.icon`, `.icon-sm`, `.icon-lg`.
- **Scrollbar:** 5px, thumb putih 15%.

### 4.5 Penyimpanan preferensi tampilan
- `localStorage['mwa-theme']` = `'dark' | 'light'` (default `dark`) → class `.dark` di `<html>`
- `localStorage['mwa-style']` = `'default' | 'mint' | 'ocean' | 'sunset'` → class `style-*` di `<html>`

---

## 5. Layar 1 — Window Utama (`index.html`)

### 5.1 Struktur
```
┌──────┬───────────────────────────────────────────────┐
│ [M]  │ <Judul tab aktif>            (● Online) 14:32 │ ← Topbar 52px
│      ├───────────────────────────────────────────────┤
│ [1]• │                                               │
│ [2]  │                                               │
│ [3]  │        AREA WHATSAPP (native webview)         │
│ [+]  │        atau Empty State kalau tidak ada tab   │
│      │                                               │
│      │                                               │
│ [✎]  │                                               │
│ [☾]  │                                               │
│ [🎨] │                                               │
│ [⚙]  │                                               │
└──────┴───────────────────────────────────────────────┘
 64px
```

### 5.2 Sidebar (atas → bawah)
| Elemen | ID / class | Isi | Aksi |
|---|---|---|---|
| Logo | `.logo-badge` | Kotak gradient accent berisi huruf **"M"** | – |
| Daftar tab | `#sidebar-tabs` > `.sidebar-tab` | Tombol 44×44 berisi **nomor urut** (1, 2, 3…), tooltip = nama tab. Aktif = class `.active` (ada indikator bar di kiri via `::before`). Badge unread `.sidebar-tab-badge` (tidak dipakai). | Klik = pindah tab. Klik kanan = context menu. Scroll vertikal kalau banyak. |
| Tambah tab | `#add-tab-btn` | Ikon **+** | Tambah akun WA baru (Ctrl+T) |
| Spacer | – | – | – |
| Notes | `#btn-notes` | Ikon pensil | Buka window Notes |
| Theme | `#btn-theme` | Ikon bulan | Toggle dark/light |
| Style | `#btn-style` | Ikon palet/kuas | Siklus warna accent + toast "Style: Ocean" |
| Settings | `#btn-settings` | Ikon gear | Buka window Settings |

### 5.3 Topbar
| Elemen | ID | Isi |
|---|---|---|
| Judul | `#active-tab-title` | Nama tab aktif; kalau tidak ada tab: "MWA - Multi WhatsApp" |
| Status jaringan | `#network-status` | Pill dengan titik + teks **Online** / **Offline** (class `.online` hijau berdenyut / `.offline` merah). Dari `navigator.onLine`. |
| Jam | `#clock` | `HH:MM`, update tiap detik |

### 5.4 Empty State (`#empty-state`) — tampil kalau 0 tab / tidak ada tab aktif
- Logo besar
- Judul **"Welcome to MWA"**
- Subjudul **"Multi WhatsApp Web Manager"**
- Tombol primary **"+ Add WhatsApp Account"** (`#empty-add-btn`)
- Hint shortcut: `Ctrl+T New tab` · `Ctrl+Tab Switch` · `Ctrl+W Close`

### 5.5 Context Menu Tab (klik kanan tab di sidebar)
Dibuat dinamis (`.context-menu`), posisi di kursor, di-clamp ke viewport. Tutup saat klik di luar.
| Item | Style | Aksi |
|---|---|---|
| ✎ **Rename** | normal | `prompt('Rename tab:')` → simpan nama baru |
| ─ divider ─ | | |
| 🗑 **Delete Tab** | `.danger` merah | Tutup webview + hapus tab (tanpa konfirmasi!) |

### 5.6 Lockscreen Overlay (`#lockscreen-overlay`)
Full-screen overlay, tampil saat startup jika lockscreen aktif di Settings.
- Card tengah: logo, judul **"MWA Locked"**, subjudul **"Enter your password to continue"**
- Input password + tombol mata (show/hide) `#lock-toggle-pw`
- Error **"Incorrect password"** (`#lock-error`, hidden default) → input dikosongkan & di-focus lagi
- Tombol primary full-width **"Unlock"**
- Selama terkunci semua shortcut keyboard dimatikan.

### 5.7 Toast (`#toast-container`)
- Tipe: `success` / `error` / `info` (warna beda per tipe)
- Hilang otomatis: 3s (main), 2s (notes), 2.5s (settings), fade 300ms
- ⚠️ Toast di window utama bisa tertutup webview kalau posisinya di area konten.

### 5.8 Keyboard Shortcut (window utama)
| Shortcut | Aksi |
|---|---|
| `Ctrl+T` | Tab baru |
| `Ctrl+W` | Tutup tab aktif |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Tab berikut / sebelumnya (wrap) |
| `Ctrl+1` … `Ctrl+9` | Lompat ke tab ke-N |

> Catatan: shortcut hanya jalan kalau focus di shell HTML, bukan di dalam webview WhatsApp.

### 5.9 Perilaku Tab
- Tab baru: id `wa_<random>`, nama default **"WhatsApp N"**, URL `https://web.whatsapp.com`.
- Tiap tab punya folder sesi sendiri: `%APPDATA%/M-WA/sessions/<tab_id>/` → login tersimpan.
- Startup: tab pertama otomatis aktif & dibuka; tab lain dibuka **lazy** saat diklik.
- Pindah tab = webview lain di-hide, yang dipilih di-show (tidak reload).
- Tutup tab aktif → pindah ke tab pertama yang tersisa, atau empty state.
- Resize window → semua webview di-resize (debounce 50ms).

---

## 6. Layar 2 — Notes (`notes.html`)

### 6.1 Struktur
```
┌──────────────────────────────────────────────┐
│ Notes                  [Search...] [+ Add]   │
├──────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────┐ │
│ │ Judul catatan               [⧉] [✎] [🗑] │ │
│ │ Isi catatan (terpotong)...               │ │
│ └──────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────┐ │
│ │ ...                                      │ │
└──────────────────────────────────────────────┘
```

### 6.2 Komponen
| Elemen | ID / class | Detail |
|---|---|---|
| Header | `.page-header` | Judul **"Notes"** |
| Search | `#note-search` | Placeholder "Search...", filter live (judul + isi, case-insensitive) |
| Tambah | `#add-note-btn` | **"+ Add"** → buka modal |
| List | `#notes-list` > `.note-card` | Judul (`.note-card-title`), isi (`.note-card-body`, dipotong), 3 aksi ikon |
| Aksi Copy | `[data-action=copy]` | Salin `judul\n\nisi` ke clipboard → toast **"Copied!"** |
| Aksi Edit | `[data-action=edit]` | Buka modal mode edit |
| Aksi Delete | `[data-action=delete]` `.danger` | `confirm('Delete this note?')` lalu hapus |
| Empty | `#notes-empty` | **"No notes yet"** / **"Click "+ Add" to create one"** (juga muncul kalau hasil search kosong — teksnya sama, perlu dibedakan) |

### 6.3 Modal Note (`#note-modal`)
- Judul modal: **"Add Note"** / **"Edit Note"**
- Field **Title** (input, wajib, placeholder "Note title")
- Field **Content** (textarea 5 baris, wajib, placeholder "Write something...")
- Tombol **Cancel** (ghost) · **Save** (primary)
- Klik backdrop = tutup. Belum ada tombol Esc.

### 6.4 Data Note
```json
{ "id": "1", "title": "string", "note": "string" }
```
Id = angka urut (max+1). Disimpan di `notes/note.json`. Tidak ada tanggal, warna, pin, atau kategori.

---

## 7. Layar 3 — Settings (`settings.html`)

### 7.1 Struktur
```
Settings

LOCK SCREEN
┌─────────────────────────────────────────┐
│ Enable Lock Screen                 [●─] │
│ Require password on startup             │
│ ┌ (muncul kalau toggle ON) ───────────┐ │
│ │ [New password        ] [👁]         │ │
│ │ [Confirm password    ]              │ │
│ │ Passwords do not match              │ │
│ │                    [Save Password]  │ │
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘

FLOATING MENU
┌─────────────────────────────────────────┐
│ Show Menu Items                    [●─] │
│ Action items in floating menu           │
├─────────────────────────────────────────┤
│ Show Notes Shortcut                [●─] │
│ Quick access to notes                   │
└─────────────────────────────────────────┘

DANGER ZONE
┌─────────────────────────────────────────┐
│ Reset All Data                          │
│ Remove all settings, notes, and tab data│
└─────────────────────────────────────────┘
```

### 7.2 Komponen & Perilaku
| Bagian | Elemen | Perilaku |
|---|---|---|
| Lock Screen | Toggle `#lockscreen-toggle` | ON → tampilkan form password. OFF → langsung simpan `enabled:false` + toast **"Lock screen disabled"** |
| | `#setting-password`, `#setting-password-confirm`, tombol mata `#toggle-pw` (toggle dua-duanya) | |
| | **Save Password** | Validasi: kosong → toast "Enter a password"; tidak sama → teks merah "Passwords do not match"; bukan alfanumerik → toast "Alphanumeric only". Sukses → simpan `{password, enabled:true}`, kosongkan input, toast "Password saved" |
| Floating Menu | 2 toggle (`floatingItem`, `floatingList`) | Auto-save saat diubah. **Tidak berpengaruh ke UI mana pun saat ini.** |
| Danger Zone | Tombol `#reset-data-btn` (`.danger-btn`, bentuk card berisi judul + deskripsi) | `confirm('Delete ALL data? This cannot be undone.')` → reset → toast "Data reset. Restart the app." |

> ⚠️ Catatan keamanan: password disimpan **plaintext** di `setting/setting.json`. Toggle ON tanpa klik Save tidak menyimpan apa pun (state toggle bisa menyesatkan).

### 7.3 Komponen Toggle
`<label class="toggle"><input type="checkbox"><span class="toggle-track"></span></label>` — switch pill, knob via `::after`, warna accent saat checked.

---

## 8. Komponen Bersama (Inventory)

| Komponen | Class | Dipakai di |
|---|---|---|
| Tombol primary | `.btn-primary` (+ `.btn-full`) | Semua |
| Tombol ghost | `.btn-ghost` | Modal note |
| Tombol danger | `.btn-danger` | (didefinisikan, belum dipakai) |
| Danger card button | `.danger-btn` | Settings |
| Input + toggle mata | `.input-group` + `.input-toggle` | Lockscreen, Settings |
| Form input | `.form-input`, `.form-label` | Notes modal, Settings |
| Search input | `.search-input` | Notes |
| Error text | `.input-error` | Lockscreen, Settings |
| Toggle switch | `.toggle` / `.toggle-track` | Settings |
| Card setting | `.settings-section`, `-title`, `.settings-card`, `.settings-row`, `.settings-row-info` | Settings |
| Note card | `.note-card*`, `.note-action-btn` | Notes |
| Modal | `.modal-overlay`, `.modal-card`, `.modal-title`, `.modal-form`, `.modal-actions` | Notes |
| Context menu | `.context-menu`, `-item`, `-divider`, `.danger` | Main |
| Toast | `.toast-container`, `.toast.success/.error/.info` | Semua |
| Status pill | `.status-pill.online/.offline`, `.status-dot` | Main |
| Empty state | `.empty-state`, `.empty-icon`, `.shortcuts-hint`, `kbd` | Main |
| Page shell | `body.page-shell`, `.page-container`, `.page-header`, `.page-header-actions` | Notes, Settings |
| Utility | `.hidden`, `.icon`, `.icon-sm`, `.icon-lg` | Semua |

---

## 9. API Backend (Tauri `invoke`) — kontrak yang dipakai UI

Dipanggil via `window.__TAURI__.core.invoke(name, args)`.

| Command | Args | Return | Dipakai |
|---|---|---|---|
| `open_whatsapp_tab` | `{tabId, title}` | – | Buat/tampilkan webview |
| `switch_whatsapp_tab` | `{tabId}` | – | Show satu, hide lainnya |
| `close_whatsapp_tab` | `{tabId}` | – | Tutup webview |
| `hide_all_whatsapp_tabs` | – | – | Sembunyikan semua webview |
| `resize_whatsapp_tabs` | – | – | Sesuaikan ukuran setelah resize |
| `load_tabs` / `save_tabs` | – / `{tabs}` | `Tab[]` | Persistensi tab |
| `clear_tabs` | – | – | (belum dipakai UI) |
| `load_notes` / `save_notes` | – / `{notes}` | `Note[]` | |
| `add_note` | `{title, note}` | `Note[]` | |
| `update_note` | `{id, title, note}` | `Note[]` | |
| `delete_note` | `{id}` | `Note[]` | |
| `load_settings` / `save_settings` | – / `{settings:{password, enabled}}` | `Settings` | |
| `load_floating` / `save_floating` | – / `{config:{floatingItem, floatingList}}` | `FloatingConfig` | |
| `verify_password` | `{password}` | `bool` | Lockscreen |
| `is_lockscreen_enabled` | – | `bool` | Startup |
| `export_backup` | `{destPath}` | `string` | **Belum ada UI** |
| `import_backup` | `{srcPath}` | – | **Belum ada UI** |
| `reset_all_data` | – | – | Settings |

Model data:
```ts
Tab            { id: string; title: string; url: string }
Note           { id: string; title: string; note: string }
Settings       { password: string; enabled: boolean }
FloatingConfig { floatingItem: boolean; floatingList: boolean }
```
Lokasi data: `%APPDATA%/M-WA/` (`tabs.json`, `notes/note.json`, `setting/setting.json`, `setting/floating.json`, `sessions/<tab_id>/`).

---

## 10. Fitur Non-UI yang Terkait

- **System tray:** ikon app, tooltip "MWA - Multi WhatsApp", menu **Show MWA** / **Quit**, double-click = tampilkan window.
- **Close-to-tray:** tombol X window utama hanya menyembunyikan.
- **CSP:** hanya `self` + `https:`; font/CDN eksternal harus diperhitungkan (atau bundel lokal).

---

## 11. Checklist Redesign (semua harus di-rework)

**Window utama**
- [ ] Sidebar (logo, item tab, tombol tambah, aksi bawah) — tab lebih informatif (nama/avatar/inisial, bukan cuma nomor)
- [ ] Indikator tab aktif + badge unread
- [ ] Topbar (judul, status jaringan, jam) — pertimbangkan aksi tab (reload, rename, mute)
- [ ] Empty state / onboarding
- [ ] Context menu tab (harus muat di area sidebar) + dialog Rename + konfirmasi Delete
- [ ] Lockscreen (+ fix: sembunyikan webview saat terkunci)
- [ ] Toast (posisi aman, tidak di area webview)
- [ ] Theme switcher & style picker (ganti siklus buta jadi pilihan yang terlihat; fix/hapus "mint")

**Notes**
- [ ] Header + search + tombol tambah
- [ ] Note card + aksi copy/edit/delete
- [ ] Empty state (bedakan "belum ada" vs "tidak ditemukan")
- [ ] Modal add/edit (+ Esc untuk tutup)
- [ ] Dialog konfirmasi hapus

**Settings**
- [ ] Layout section/card/row
- [ ] Lock screen + form password
- [ ] Floating Menu (implementasikan atau hapus)
- [ ] Backup / Restore (tambahkan UI)
- [ ] Appearance (tema + style) — pindahkan/duplikasi ke sini
- [ ] Danger zone + dialog konfirmasi reset

**Sistem desain**
- [ ] Token warna dark/light + semua variant accent
- [ ] Tipografi, spacing, radius, shadow, motion
- [ ] Set ikon konsisten
- [ ] Komponen dasar: button (primary/ghost/danger/icon), input, toggle, card, modal/dialog, menu, toast, pill, kbd

**Constraint yang tidak boleh dilanggar**
- [ ] Area WhatsApp = persegi panjang di kanan-bawah sidebar & topbar; ukuran sidebar/topbar sinkron dengan `lib.rs`
- [ ] Tidak ada overlay HTML di atas area WhatsApp saat tab aktif
- [ ] Tetap vanilla HTML/CSS/JS tanpa build step (kecuali sengaja migrasi)
- [ ] Semua `id` yang dipakai JS dipertahankan atau JS ikut di-update

// ═══════════════════════════════════════════════════════════════
// MWA - Multi WhatsApp | Main Application
// Uses Tauri multiwebview (embedded child webviews in single window)
// ═══════════════════════════════════════════════════════════════

const { invoke } = window.__TAURI__.core;
const { WebviewWindow } = window.__TAURI__.webviewWindow;

// ── State ────────────────────────────────────────────────────
let tabs = [];
let activeTabId = null;
let isLocked = false;

// ── DOM ──────────────────────────────────────────────────────
const $ = (sel) => document.querySelector(sel);
const sidebarTabs = $('#sidebar-tabs');
const addTabBtn = $('#add-tab-btn');
const emptyState = $('#empty-state');
const activeTabTitle = $('#active-tab-title');
const networkStatus = $('#network-status');
const clockEl = $('#clock');
const lockOverlay = $('#lockscreen-overlay');
const lockForm = $('#lockscreen-form');
const lockPassword = $('#lock-password');
const lockError = $('#lock-error');
const lockTogglePw = $('#lock-toggle-pw');
const toastContainer = $('#toast-container');

// ── Init ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    initStyle();
    await checkLockscreen();
    await loadTabs();
    initClock();
    initNetwork();
    initKeyboard();
    initSidebarActions();
    initResizeHandler();

    // Restore UI from saved tabs
    if (tabs.length > 0) {
        activeTabId = tabs[0].id;
    }
    renderSidebar();
    updateView();

    // Lazily open the first tab's webview (don't block init)
    if (activeTabId) {
        selectTab(activeTabId);
    }
});

// ── Lockscreen ───────────────────────────────────────────────
async function checkLockscreen() {
    try {
        const enabled = await invoke('is_lockscreen_enabled');
        if (enabled) {
            isLocked = true;
            lockOverlay.classList.remove('hidden');
        }
    } catch (e) { console.error('Lockscreen check:', e); }
}

lockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = lockPassword.value;
    if (!pw) return;
    try {
        const valid = await invoke('verify_password', { password: pw });
        if (valid) {
            isLocked = false;
            lockOverlay.classList.add('hidden');
            lockPassword.value = '';
            lockError.classList.add('hidden');
        } else {
            lockError.classList.remove('hidden');
            lockPassword.value = '';
            lockPassword.focus();
        }
    } catch (e) { console.error('Verify:', e); }
});

lockTogglePw.addEventListener('click', () => {
    const isPw = lockPassword.type === 'password';
    lockPassword.type = isPw ? 'text' : 'password';
});

// ── Tab Management ───────────────────────────────────────────
async function loadTabs() {
    try {
        tabs = await invoke('load_tabs');
    } catch (e) {
        console.error('Load tabs:', e);
        tabs = [];
    }
}

async function saveTabs() {
    try { await invoke('save_tabs', { tabs }); } catch (e) { console.error('Save tabs:', e); }
}

async function addTab() {
    const id = 'wa_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const title = `WhatsApp ${tabs.length + 1}`;
    const tab = { id, title, url: 'https://web.whatsapp.com' };

    tabs.push(tab);
    await saveTabs();

    // Create the embedded WhatsApp webview via Rust
    try {
        await invoke('open_whatsapp_tab', { tabId: id, title });
    } catch (e) {
        console.error('Open tab:', e);
        toast('Failed to open tab: ' + e, 'error');
    }

    activeTabId = id;

    // Switch to the new tab (hides others, shows this one)
    try {
        await invoke('switch_whatsapp_tab', { tabId: id });
    } catch (e) { console.error('Switch tab:', e); }

    renderSidebar();
    updateView();
}

async function closeTab(id) {
    // Close the embedded webview
    try {
        await invoke('close_whatsapp_tab', { tabId: id });
    } catch (e) { console.error('Close tab:', e); }

    tabs = tabs.filter(t => t.id !== id);
    await saveTabs();

    if (activeTabId === id) {
        activeTabId = tabs.length > 0 ? tabs[0].id : null;
    }

    // Show the new active tab or hide all
    if (activeTabId) {
        try {
            await invoke('switch_whatsapp_tab', { tabId: activeTabId });
        } catch (e) { console.error('Switch after close:', e); }
    }

    renderSidebar();
    updateView();
}

async function selectTab(id) {
    activeTabId = id;

    // Open the webview if it doesn't exist yet, then switch to it
    const tab = tabs.find(t => t.id === id);
    try {
        await invoke('open_whatsapp_tab', {
            tabId: id,
            title: tab?.title || 'WhatsApp'
        });
        await invoke('switch_whatsapp_tab', { tabId: id });
    } catch (e) { console.error('Select tab:', e); }

    renderSidebar();
    updateView();
}

// ── Sidebar Rendering ────────────────────────────────────────
function renderSidebar() {
    sidebarTabs.innerHTML = '';
    tabs.forEach((tab, idx) => {
        const btn = document.createElement('button');
        btn.className = 'sidebar-tab' + (tab.id === activeTabId ? ' active' : '');
        btn.title = tab.title;
        btn.innerHTML = `
            <span class="sidebar-tab-label">${idx + 1}</span>
            <span class="sidebar-tab-badge" id="badge-${tab.id}"></span>
        `;
        btn.addEventListener('click', () => selectTab(tab.id));
        btn.addEventListener('contextmenu', (e) => showTabContextMenu(e, tab));
        sidebarTabs.appendChild(btn);
    });
}

function updateView() {
    if (tabs.length === 0 || !activeTabId) {
        // No tabs or no active tab: show empty state, hide all webviews
        emptyState.classList.remove('hidden');
        activeTabTitle.textContent = 'MWA - Multi WhatsApp';
        invoke('hide_all_whatsapp_tabs').catch(() => {});
    } else {
        // Tab is active: hide empty state (WhatsApp webview is layered on top)
        emptyState.classList.add('hidden');
        const tab = tabs.find(t => t.id === activeTabId);
        if (tab) {
            activeTabTitle.textContent = tab.title;
        }
    }
}

// ── Context Menu ─────────────────────────────────────────────
function showTabContextMenu(e, tab) {
    e.preventDefault();
    // Remove existing
    document.querySelectorAll('.context-menu').forEach(m => m.remove());

    const menu = document.createElement('div');
    menu.className = 'context-menu';
    menu.innerHTML = `
        <button class="context-menu-item" data-action="rename">
            <svg class="icon-sm" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
            Rename
        </button>
        <div class="context-menu-divider"></div>
        <button class="context-menu-item danger" data-action="close">
            <svg class="icon-sm" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            Delete Tab
        </button>
    `;

    document.body.appendChild(menu);

    // Clamp position so menu stays inside viewport
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    const x = Math.min(e.clientX, window.innerWidth - mw - 4);
    const y = Math.min(e.clientY, window.innerHeight - mh - 4);
    menu.style.left = Math.max(0, x) + 'px';
    menu.style.top = Math.max(0, y) + 'px';

    menu.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', () => {
            menu.remove();
            switch (btn.dataset.action) {
                case 'rename': renameTab(tab); break;
                case 'close': closeTab(tab.id); break;
            }
        });
    });

    // Close on click outside
    setTimeout(() => {
        document.addEventListener('click', function handler() {
            menu.remove();
            document.removeEventListener('click', handler);
        });
    }, 10);
}

function renameTab(tab) {
    const name = prompt('Rename tab:', tab.title);
    if (name && name.trim()) {
        tab.title = name.trim();
        saveTabs();
        renderSidebar();
        updateView();
    }
}

// ── Sidebar Actions ──────────────────────────────────────────
function initSidebarActions() {
    addTabBtn.addEventListener('click', addTab);
    $('#empty-add-btn').addEventListener('click', addTab);
    $('#btn-notes').addEventListener('click', openNotesWindow);
    $('#btn-settings').addEventListener('click', openSettingsWindow);
    $('#btn-theme').addEventListener('click', toggleTheme);
    $('#btn-style').addEventListener('click', cycleStyle);
}

// ── Window Resize Handler ────────────────────────────────────
function initResizeHandler() {
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            invoke('resize_whatsapp_tabs').catch(e => console.error('Resize tabs:', e));
        }, 50);
    });
}

// ── Window Openers ───────────────────────────────────────────
async function openNotesWindow() {
    try {
        const existing = await WebviewWindow.getByLabel('notes');
        if (existing) { await existing.show(); await existing.setFocus(); return; }
        new WebviewWindow('notes', {
            url: 'notes.html', title: 'MWA - Notes',
            width: 600, height: 500, center: true, resizable: true,
        });
    } catch (e) { console.error('Notes window:', e); }
}

async function openSettingsWindow() {
    try {
        const existing = await WebviewWindow.getByLabel('settings');
        if (existing) { await existing.show(); await existing.setFocus(); return; }
        new WebviewWindow('settings', {
            url: 'settings.html', title: 'MWA - Settings',
            width: 500, height: 600, center: true, resizable: true,
        });
    } catch (e) { console.error('Settings window:', e); }
}

// ── Theme ────────────────────────────────────────────────────
function initTheme() {
    const theme = localStorage.getItem('mwa-theme') || 'dark';
    document.documentElement.classList.toggle('dark', theme === 'dark');
}

function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('mwa-theme', isDark ? 'dark' : 'light');
}

// ── Style ────────────────────────────────────────────────────
const STYLES = ['default', 'mint', 'ocean', 'sunset'];

function initStyle() {
    const style = localStorage.getItem('mwa-style') || 'default';
    applyStyle(style);
}

function cycleStyle() {
    const current = localStorage.getItem('mwa-style') || 'default';
    const next = STYLES[(STYLES.indexOf(current) + 1) % STYLES.length];
    applyStyle(next);
    localStorage.setItem('mwa-style', next);
    toast(`Style: ${next.charAt(0).toUpperCase() + next.slice(1)}`, 'info');
}

function applyStyle(style) {
    STYLES.forEach(s => document.documentElement.classList.remove('style-' + s));
    if (style !== 'default') document.documentElement.classList.add('style-' + style);
}

// ── Clock ────────────────────────────────────────────────────
function initClock() {
    const update = () => {
        clockEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };
    update();
    setInterval(update, 1000);
}

// ── Network ──────────────────────────────────────────────────
function initNetwork() {
    const update = () => {
        const online = navigator.onLine;
        networkStatus.className = 'status-pill ' + (online ? 'online' : 'offline');
        networkStatus.querySelector('.status-text').textContent = online ? 'Online' : 'Offline';
    };
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
}

// ── Keyboard ─────────────────────────────────────────────────
function initKeyboard() {
    document.addEventListener('keydown', (e) => {
        if (isLocked) return;
        if (e.ctrlKey && e.key === 't') { e.preventDefault(); addTab(); }
        if (e.ctrlKey && e.key === 'w') { e.preventDefault(); if (activeTabId) closeTab(activeTabId); }
        if (e.ctrlKey && e.key === 'Tab') {
            e.preventDefault();
            if (tabs.length < 2) return;
            const idx = tabs.findIndex(t => t.id === activeTabId);
            const next = e.shiftKey ? (idx - 1 + tabs.length) % tabs.length : (idx + 1) % tabs.length;
            selectTab(tabs[next].id);
        }
        if (e.ctrlKey && e.key >= '1' && e.key <= '9') {
            e.preventDefault();
            const idx = parseInt(e.key) - 1;
            if (idx < tabs.length) selectTab(tabs[idx].id);
        }
    });
}

// ── Toast ────────────────────────────────────────────────────
function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3000);
}

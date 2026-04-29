const { invoke } = window.__TAURI__.core;

const lockToggle = document.getElementById('lockscreen-toggle');
const passwordSection = document.getElementById('password-section');
const passwordInput = document.getElementById('setting-password');
const passwordConfirm = document.getElementById('setting-password-confirm');
const pwError = document.getElementById('pw-error');
const togglePw = document.getElementById('toggle-pw');
const savePasswordBtn = document.getElementById('save-password-btn');
const floatingItemToggle = document.getElementById('floating-item-toggle');
const floatingListToggle = document.getElementById('floating-list-toggle');
const resetDataBtn = document.getElementById('reset-data-btn');

document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    await loadSettings();
    await loadFloating();
    initEvents();
});

function initTheme() {
    const theme = localStorage.getItem('mwa-theme') || 'dark';
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const style = localStorage.getItem('mwa-style') || 'default';
    if (style !== 'default') document.documentElement.classList.add('style-' + style);
}

async function loadSettings() {
    try {
        const s = await invoke('load_settings');
        lockToggle.checked = s.enabled;
        passwordSection.style.display = s.enabled ? '' : 'none';
    } catch (e) { console.error(e); }
}

async function loadFloating() {
    try {
        const c = await invoke('load_floating');
        floatingItemToggle.checked = c.floatingItem;
        floatingListToggle.checked = c.floatingList;
    } catch (e) { console.error(e); }
}

function initEvents() {
    lockToggle.addEventListener('change', async () => {
        passwordSection.style.display = lockToggle.checked ? '' : 'none';
        if (!lockToggle.checked) {
            try {
                const cur = await invoke('load_settings');
                await invoke('save_settings', { settings: { password: cur.password, enabled: false } });
                toast('Lock screen disabled', 'success');
            } catch (e) { console.error(e); }
        }
    });

    savePasswordBtn.addEventListener('click', async () => {
        const pw = passwordInput.value.trim();
        const confirm = passwordConfirm.value.trim();
        if (!pw) { toast('Enter a password', 'error'); return; }
        if (pw !== confirm) { pwError.classList.remove('hidden'); return; }
        pwError.classList.add('hidden');
        if (!/^[a-zA-Z0-9]+$/.test(pw)) { toast('Alphanumeric only', 'error'); return; }
        try {
            await invoke('save_settings', { settings: { password: pw, enabled: true } });
            passwordInput.value = '';
            passwordConfirm.value = '';
            toast('Password saved', 'success');
        } catch (e) { toast('Failed to save', 'error'); }
    });

    togglePw.addEventListener('click', () => {
        const isPw = passwordInput.type === 'password';
        passwordInput.type = isPw ? 'text' : 'password';
        passwordConfirm.type = isPw ? 'text' : 'password';
    });

    floatingItemToggle.addEventListener('change', saveFloating);
    floatingListToggle.addEventListener('change', saveFloating);

    resetDataBtn.addEventListener('click', async () => {
        if (!confirm('Delete ALL data? This cannot be undone.')) return;
        try {
            await invoke('reset_all_data');
            toast('Data reset. Restart the app.', 'success');
        } catch (e) { toast('Reset failed', 'error'); }
    });
}

async function saveFloating() {
    try {
        await invoke('save_floating', {
            config: { floatingItem: floatingItemToggle.checked, floatingList: floatingListToggle.checked }
        });
    } catch (e) { console.error(e); }
}

function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 2500);
}

const { invoke } = window.__TAURI__.core;

let notes = [];
const notesList = document.getElementById('notes-list');
const notesEmpty = document.getElementById('notes-empty');
const noteSearch = document.getElementById('note-search');
const addNoteBtn = document.getElementById('add-note-btn');
const noteModal = document.getElementById('note-modal');
const modalTitle = document.getElementById('modal-title');
const noteForm = document.getElementById('note-form');
const noteIdInput = document.getElementById('note-id');
const noteTitleInput = document.getElementById('note-title');
const noteContentInput = document.getElementById('note-content');
const modalCancel = document.getElementById('modal-cancel');

document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    await loadNotes();
    addNoteBtn.addEventListener('click', () => openModal());
    modalCancel.addEventListener('click', closeModal);
    noteModal.addEventListener('click', (e) => { if (e.target === noteModal) closeModal(); });
    noteForm.addEventListener('submit', handleSave);
    noteSearch.addEventListener('input', (e) => renderNotes(e.target.value.toLowerCase()));
});

function initTheme() {
    const theme = localStorage.getItem('mwa-theme') || 'dark';
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const style = localStorage.getItem('mwa-style') || 'default';
    if (style !== 'default') document.documentElement.classList.add('style-' + style);
}

async function loadNotes() {
    try { notes = await invoke('load_notes'); } catch (e) { notes = []; }
    renderNotes();
}

function renderNotes(filter = '') {
    const list = filter
        ? notes.filter(n => n.title.toLowerCase().includes(filter) || n.note.toLowerCase().includes(filter))
        : notes;

    notesList.innerHTML = '';
    notesEmpty.classList.toggle('hidden', list.length > 0);

    list.forEach(note => {
        const card = document.createElement('div');
        card.className = 'note-card';
        card.innerHTML = `
            <div class="note-card-header">
                <div>
                    <div class="note-card-title">${esc(note.title)}</div>
                    <div class="note-card-body">${esc(note.note)}</div>
                </div>
                <div class="note-card-actions">
                    <button class="note-action-btn" data-action="copy" title="Copy">
                        <svg class="icon-sm" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
                    </button>
                    <button class="note-action-btn" data-action="edit" title="Edit">
                        <svg class="icon-sm" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </button>
                    <button class="note-action-btn danger" data-action="delete" title="Delete">
                        <svg class="icon-sm" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    </button>
                </div>
            </div>
        `;
        card.querySelector('[data-action="copy"]').addEventListener('click', () => copyNote(note));
        card.querySelector('[data-action="edit"]').addEventListener('click', () => openModal(note));
        card.querySelector('[data-action="delete"]').addEventListener('click', () => deleteNote(note.id));
        notesList.appendChild(card);
    });
}

function openModal(note = null) {
    modalTitle.textContent = note ? 'Edit Note' : 'Add Note';
    noteIdInput.value = note?.id || '';
    noteTitleInput.value = note?.title || '';
    noteContentInput.value = note?.note || '';
    noteModal.classList.remove('hidden');
    noteTitleInput.focus();
}

function closeModal() {
    noteModal.classList.add('hidden');
    noteForm.reset();
}

async function handleSave(e) {
    e.preventDefault();
    const id = noteIdInput.value;
    const title = noteTitleInput.value.trim();
    const content = noteContentInput.value.trim();
    if (!title || !content) return;
    try {
        notes = id
            ? await invoke('update_note', { id, title, note: content })
            : await invoke('add_note', { title, note: content });
        renderNotes();
        closeModal();
    } catch (e) { console.error('Save note:', e); }
}

async function deleteNote(id) {
    if (!confirm('Delete this note?')) return;
    try { notes = await invoke('delete_note', { id }); renderNotes(); } catch (e) { console.error(e); }
}

async function copyNote(note) {
    try {
        await navigator.clipboard.writeText(`${note.title}\n\n${note.note}`);
        toast('Copied!', 'success');
    } catch (e) { console.error(e); }
}

function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 2000);
}

function esc(str) { const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }

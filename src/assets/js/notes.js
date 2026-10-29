(() => {
  "use strict";

  const { invoke, icon, toast } = window.UI;
  const byId = (id) => document.getElementById(id);
  const list = byId("notes-list");
  const empty = byId("notes-empty");
  const count = byId("notes-count");
  const search = byId("note-search");
  const add = byId("add-note-btn");
  const stateTitle = byId("notes-state-title");
  const stateMessage = byId("notes-state-message");
  const stateAction = byId("notes-state-action");
  const modal = byId("note-modal");
  const form = byId("note-form");
  const titleInput = byId("note-title");
  const contentInput = byId("note-content");
  const save = byId("note-save");
  const cancel = byId("modal-cancel");
  const close = byId("modal-close");
  const saveError = byId("note-save-error");
  let notes = [];
  let status = "loading";
  let editingId = null;
  let saving = false;
  let deleting = false;
  let opener = null;

  document.querySelectorAll("[data-icon]").forEach((element) => {
    element.innerHTML = icon(element.dataset.icon);
  });

  function showState(title, message, action) {
    empty.classList.remove("hidden");
    stateTitle.textContent = title;
    stateMessage.textContent = message;
    stateAction.classList.toggle("hidden", !action);
    stateAction.textContent = action || "";
  }

  function render() {
    list.replaceChildren();
    list.setAttribute("aria-busy", String(status === "loading"));
    add.disabled = status !== "ready" || deleting;
    search.disabled = status !== "ready";
    if (status === "loading") {
      count.textContent = "Loading your notes…";
      showState("Loading notes", "Your saved notes will appear here.");
      return;
    }
    if (status === "error") {
      count.textContent = "Notes unavailable";
      showState(
        "Could not load notes",
        "Your notes have not been changed. Try loading them again.",
        "Try again",
      );
      return;
    }
    const query = search.value.trim().toLocaleLowerCase();
    const visible = query
      ? notes.filter(
          (note) =>
            note.title.toLocaleLowerCase().includes(query) ||
            note.note.toLocaleLowerCase().includes(query),
        )
      : notes;
    const total = `${notes.length} ${notes.length === 1 ? "note" : "notes"}`;
    count.textContent = query
      ? `${visible.length} of ${total}`
      : `${total} · Saved on this device`;
    empty.classList.toggle("hidden", visible.length > 0);
    if (!notes.length) {
      showState(
        "No notes yet",
        "Keep useful messages and details close at hand.",
        "Add your first note",
      );
    } else if (!visible.length) {
      showState(
        "No matching notes",
        "Try a different title or a few words from the content.",
        "Clear search",
      );
    }
    const fragment = document.createDocumentFragment();
    visible.forEach((note) => {
      const card = document.createElement("article");
      card.className = "note-card";
      const header = document.createElement("div");
      header.className = "note-card-header";
      const heading = document.createElement("h2");
      heading.className = "note-card-title";
      heading.textContent = note.title;
      const body = document.createElement("p");
      body.className = "note-card-body";
      body.textContent = note.note;
      const actions = document.createElement("div");
      actions.className = "note-actions";
      for (const [action, glyph, label] of [
        ["copy", "copy", "Copy"],
        ["edit", "edit", "Edit"],
        ["delete", "trash", "Delete"],
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `icon-button${action === "delete" ? " danger" : ""}`;
        button.dataset.action = action;
        button.title = `${label} note`;
        button.setAttribute("aria-label", `${label} ${note.title}`);
        button.innerHTML = icon(glyph);
        button.disabled = deleting;
        button.addEventListener("click", () => {
          if (action === "copy") copyNote(note);
          else if (action === "edit") openEditor(note);
          else deleteNote(note);
        });
        actions.append(button);
      }
      header.append(heading, actions);
      card.append(header, body);
      fragment.append(card);
    });
    list.append(fragment);
  }

  async function loadNotes() {
    status = "loading";
    render();
    try {
      notes = await invoke("load_notes");
      status = "ready";
    } catch {
      status = "error";
    }
    render();
  }

  function openEditor(note = null) {
    if (saving || deleting || status !== "ready") return;
    opener = document.activeElement;
    editingId = note ? note.id : null;
    byId("modal-title").textContent = note ? "Edit note" : "Add note";
    titleInput.value = note?.title || "";
    contentInput.value = note?.note || "";
    titleInput.setCustomValidity("");
    contentInput.setCustomValidity("");
    saveError.classList.add("hidden");
    saveError.textContent = "";
    modal.showModal();
    titleInput.focus();
  }

  function closeEditor() {
    if (!saving) modal.close();
  }

  function setSaving(value) {
    saving = value;
    save.disabled = value;
    cancel.disabled = value;
    close.disabled = value;
    titleInput.readOnly = value;
    contentInput.readOnly = value;
    form.setAttribute("aria-busy", String(value));
    save.textContent = value ? "Saving…" : "Save note";
  }

  async function saveNote(event) {
    event.preventDefault();
    if (saving) return;
    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    titleInput.setCustomValidity(title ? "" : "Enter a title.");
    contentInput.setCustomValidity(content ? "" : "Enter note content.");
    if (!form.reportValidity()) return;
    setSaving(true);
    saveError.classList.add("hidden");
    try {
      notes =
        editingId !== null
          ? await invoke("update_note", { id: editingId, title, note: content })
          : await invoke("add_note", { title, note: content });
      render();
      modal.close();
      toast("Note saved", "success");
    } catch {
      saveError.textContent =
        "Could not save this note. Your changes are still here; try again.";
      saveError.classList.remove("hidden");
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote(note) {
    if (deleting) return;
    deleting = true;
    try {
      const confirmed = await window.UI.confirm({
        title: "Delete note?",
        message: `“${note.title}” will be permanently deleted. This cannot be undone.`,
        confirmText: "Delete note",
        danger: true,
      });
      if (!confirmed) return;
      render();
      notes = await invoke("delete_note", { id: note.id });
      toast("Note deleted", "success");
    } catch {
      toast("Could not delete this note. Try again.", "error");
    } finally {
      deleting = false;
      render();
      search.focus();
    }
  }

  async function copyNote(note) {
    try {
      await navigator.clipboard.writeText(`${note.title}\n\n${note.note}`);
      toast("Note copied", "success");
    } catch {
      toast(
        "Could not copy the note. Check clipboard access and try again.",
        "error",
      );
    }
  }

  add.addEventListener("click", () => openEditor());
  search.addEventListener("input", render);
  stateAction.addEventListener("click", () => {
    if (status === "error") loadNotes();
    else if (!notes.length) openEditor();
    else {
      search.value = "";
      render();
      search.focus();
    }
  });
  cancel.addEventListener("click", closeEditor);
  close.addEventListener("click", closeEditor);
  modal.addEventListener("cancel", (event) => {
    if (saving) event.preventDefault();
  });
  modal.addEventListener("click", (event) => {
    if (event.target !== modal) return;
    const bounds = modal.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      closeEditor();
  });
  modal.addEventListener("close", () => {
    form.reset();
    if (opener?.isConnected) opener.focus();
    else add.focus();
  });
  titleInput.addEventListener("input", () => titleInput.setCustomValidity(""));
  contentInput.addEventListener("input", () =>
    contentInput.setCustomValidity(""),
  );
  form.addEventListener("submit", saveNote);
  loadNotes();
})();

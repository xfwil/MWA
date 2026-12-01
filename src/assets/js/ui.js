(() => {
  "use strict";
  const paths = {
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    search: "m20 20-4-4M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
    note: "M8 3H5v18h14V8l-5-5H8m6 0v5h5M8 12h8m-8 4h6",
    settings:
      "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4",
    moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11",
    sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
    palette:
      "M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h4a4 4 0 0 0 4-4c0-3-5-6-9-6M7 9h.01M10 6h.01M15 7h.01",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    edit: "m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6",
    trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
    copy: "M9 9h12v12H9zM15 5V3H3v12h2",
    close: "m6 6 12 12M6 18 18 6",
    check: "m5 12 4 4L19 6",
    lock: "M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4m-4 5v2",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12m13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
    upload: "M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5",
    chevron: "m9 5 7 7-7 7",
    sidebar: "M4 4h16v16H4zM9 4v16",
  };
  function icon(name) {
    return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.note}"/></svg>`;
  }
  const preview = !window.__TAURI__;
  const theme = () => localStorage.getItem("mwa-theme") || "light";
  const style = () => localStorage.getItem("mwa-style") || "default";
  function apply() {
    document.documentElement.classList.toggle("dark", theme() === "dark");
    ["default", "mint", "ocean", "sunset"].forEach((s) =>
      document.documentElement.classList.toggle("style-" + s, style() === s),
    );
    document
      .querySelectorAll("[data-theme]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.theme === theme())),
      );
    document
      .querySelectorAll("[data-style]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.style === style())),
      );
  }
  function setTheme(value) {
    localStorage.setItem("mwa-theme", value);
    apply();
  }
  function setStyle(value) {
    localStorage.setItem("mwa-style", value);
    apply();
  }
  function appearance(container) {
    container.innerHTML =
      '<div class="appearance-label">Theme</div><div class="choice-row">' +
      ["light", "dark"]
        .map(
          (t) =>
            `<button type="button" class="choice" data-theme="${t}">${icon(t === "light" ? "sun" : "moon")}${t === "light" ? "Light" : "Dark"}</button>`,
        )
        .join("") +
      '</div><div class="appearance-label">Accent</div><div class="swatch-row">' +
      ["default", "mint", "ocean", "sunset"]
        .map(
          (s, i) =>
            `<button type="button" class="swatch ${s}" data-style="${s}" aria-label="${["Forest", "Mint", "Ocean", "Sunset"][i]}" title="${["Forest", "Mint", "Ocean", "Sunset"][i]}"><span></span>${["Forest", "Mint", "Ocean", "Sunset"][i]}</button>`,
        )
        .join("") +
      "</div>";
    container
      .querySelectorAll("[data-theme]")
      .forEach((b) => (b.onclick = () => setTheme(b.dataset.theme)));
    container
      .querySelectorAll("[data-style]")
      .forEach((b) => (b.onclick = () => setStyle(b.dataset.style)));
    apply();
  }
  function toast(message, type = "info") {
    let host = document.getElementById("toast-container");
    if (!host) {
      host = document.createElement("div");
      host.id = "toast-container";
      host.className = "toast-container";
      document.body.append(host);
    }
    const el = document.createElement("div");
    el.className = "toast " + type;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    el.textContent = message;
    host.replaceChildren(el);
    setTimeout(() => el.remove(), 5000);
  }
  function confirmDialog({
    title,
    message,
    confirmText = "Confirm",
    danger = false,
  }) {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "modal-card";
      dialog.innerHTML =
        '<form method="dialog"><h2></h2><p class="dialog-description"></p><div class="modal-actions"><button class="btn-ghost" value="cancel" autofocus>Cancel</button><button value="confirm"></button></div></form>';
      dialog.querySelector("h2").textContent = title;
      dialog.querySelector("p").textContent = message;
      const yes = dialog.querySelector("[value=confirm]");
      yes.textContent = confirmText;
      yes.className = danger ? "btn-danger" : "btn-primary";
      dialog.addEventListener("click", (e) => {
        if (
          e.target === dialog &&
          (e.clientX < dialog.getBoundingClientRect().left ||
            e.clientX > dialog.getBoundingClientRect().right ||
            e.clientY < dialog.getBoundingClientRect().top ||
            e.clientY > dialog.getBoundingClientRect().bottom)
        )
          dialog.close();
      });
      dialog.addEventListener(
        "close",
        () => {
          resolve(dialog.returnValue === "confirm");
          dialog.remove();
        },
        { once: true },
      );
      document.body.append(dialog);
      dialog.showModal();
    });
  }
  // Browser-only preview data is isolated from the desktop app and never simulates a WhatsApp login.
  async function demoInvoke(command, args = {}) {
    const get = (key, fallback) =>
      JSON.parse(
        localStorage.getItem("mwa-preview-" + key) || JSON.stringify(fallback),
      );
    const put = (key, value) =>
      localStorage.setItem("mwa-preview-" + key, JSON.stringify(value));
    let notes = get("notes", []);
    switch (command) {
      case "load_tabs":
        return get("tabs", []);
      case "save_tabs":
        put("tabs", args.tabs);
        return;
      case "load_notes":
        return notes;
      case "add_note":
        notes.push({
          id: crypto.randomUUID(),
          title: args.title,
          note: args.note,
        });
        break;
      case "update_note":
        notes = notes.map((n) =>
          n.id === args.id ? { ...n, title: args.title, note: args.note } : n,
        );
        break;
      case "delete_note":
        notes = notes.filter((n) => n.id !== args.id);
        break;
      case "load_settings":
        return get("settings", { enabled: false, password: "" });
      case "save_settings":
        put("settings", args.settings);
        return;
      case "is_lockscreen_enabled":
        return get("settings", {}).enabled === true;
      case "verify_password":
        return args.password === get("settings", {}).password;
      case "open_whatsapp_tab":
      case "switch_whatsapp_tab":
      case "close_whatsapp_tab":
      case "hide_all_whatsapp_tabs":
      case "resize_whatsapp_tabs":
        return;
      case "export_backup":
      case "import_backup":
      case "reset_all_data":
        throw new Error(
          "Available only in the desktop app. Preview cannot access your files.",
        );
      default:
        throw new Error("Unsupported preview action: " + command);
    }
    put("notes", notes);
    return notes;
  }
  window.UI = {
    icon,
    toast,
    confirm: confirmDialog,
    appearance,
    setTheme,
    setStyle,
    preview,
    invoke: (command, args) =>
      preview
        ? demoInvoke(command, args)
        : window.__TAURI__.core.invoke(command, args),
  };
  apply();
  window.addEventListener("storage", apply);
  document.addEventListener("DOMContentLoaded", () => {
    document
      .querySelectorAll("[data-icon]")
      .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
    if (preview) {
      const marker = document.createElement("div");
      marker.className = "preview-label";
      marker.textContent = "Browser preview · local demo data";
      document.body.append(marker);
    }
  });
})();

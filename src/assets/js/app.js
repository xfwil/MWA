(() => {
  "use strict";
  const { invoke, icon, toast } = UI;
  const $ = (s) => document.querySelector(s);
  let tabs = [],
    activeId = null,
    locked = true,
    busy = false,
    overlay = false,
    renameId = null;
  const run = async (action) => {
    if (busy || locked || overlay) return;
    busy = true;
    try {
      await action();
    } catch (e) {
      toast(String(e), "error");
    } finally {
      busy = false;
    }
  };
  function render() {
    $("#sidebar-tabs").replaceChildren();
    $("#account-count").textContent = tabs.length;
    tabs.forEach((tab, index) => {
      const row = document.createElement("div");
      row.className = "account-row" + (tab.id === activeId ? " active" : "");
      const button = document.createElement("button");
      button.className = "account-button";
      button.setAttribute("aria-current", String(tab.id === activeId));
      button.title = tab.title;
      const avatar = document.createElement("span");
      avatar.className = "account-avatar";
      avatar.textContent = tab.title.trim().slice(0, 2).toUpperCase();
      const text = document.createElement("span");
      text.className = "account-label";
      const name = document.createElement("strong");
      name.textContent = tab.title;
      const hint = document.createElement("small");
      hint.textContent =
        tab.id === activeId ? "Selected account" : `Account ${index + 1}`;
      text.append(name, hint);
      button.append(avatar, text);
      button.onclick = () => run(() => select(tab.id));
      const menu = document.createElement("button");
      menu.className = "account-menu-button";
      menu.innerHTML = icon("more");
      menu.setAttribute("aria-label", "Manage " + tab.title);
      menu.onclick = (e) => showMenu(e, tab);
      row.oncontextmenu = (e) => showMenu(e, tab);
      row.append(button, menu);
      $("#sidebar-tabs").append(row);
    });
    $("#active-tab-title").textContent =
      tabs.find((t) => t.id === activeId)?.title || "Your workspace";
    $("#empty-state").classList.toggle("hidden", !!activeId);
    $("#account-state").classList.toggle("hidden", !activeId);
    $("#rename-active").classList.toggle("hidden", !activeId);
    $("#zoom-controls").classList.toggle("hidden", !activeId);
    showZoom();
  }
  // ── Per-account zoom (saved across restarts) ──
  const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  let zooms = {};
  try {
    zooms = JSON.parse(localStorage.getItem("mwa-zoom") || "{}") || {};
  } catch {}
  const getZoom = (id) => Number(zooms[id]) || 1;
  function saveZoom(id, zoom) {
    if (zoom === 1) delete zooms[id];
    else zooms[id] = zoom;
    try {
      localStorage.setItem("mwa-zoom", JSON.stringify(zooms));
    } catch {}
  }
  function showZoom() {
    $("#zoom-reset").textContent =
      Math.round((activeId ? getZoom(activeId) : 1) * 100) + "%";
  }
  async function setZoom(zoom) {
    if (!activeId || locked || overlay) return;
    zoom = Math.round(Math.min(5, Math.max(0.25, zoom)) * 100) / 100;
    saveZoom(activeId, zoom);
    showZoom();
    await invoke("set_whatsapp_zoom", { tabId: activeId, zoom });
  }
  function stepZoom(direction) {
    const current = getZoom(activeId);
    const next =
      direction > 0
        ? ZOOM_STEPS.find((z) => z > current + 0.001)
        : [...ZOOM_STEPS].reverse().find((z) => z < current - 0.001);
    return setZoom(next ?? current);
  }
  async function select(id) {
    if (locked || overlay) return;
    const tab = tabs.find((t) => t.id === id);
    if (!tab) return;
    const previousBusy = busy;
    busy = true;
    activeId = id;
    render();
    $("#retry-account").classList.add("hidden");
    $("#account-state-title").textContent = UI.preview
      ? "Your account lives here"
      : "Opening your account…";
    $("#account-state-description").textContent = UI.preview
      ? "Browser preview does not connect to WhatsApp. Open the desktop app to scan your QR code."
      : "Your saved session will appear here.";
    try {
      await invoke("hide_all_whatsapp_tabs");
      await invoke("open_whatsapp_tab", {
        tabId: id,
        title: tab.title,
        zoom: getZoom(id),
      });
      await invoke("switch_whatsapp_tab", { tabId: id });
    } catch (e) {
      $("#account-state-title").textContent = "Could not open this account";
      $("#account-state-description").textContent = String(e);
      $("#retry-account").classList.remove("hidden");
      throw e;
    } finally {
      busy = previousBusy;
    }
  }
  async function add() {
    const tab = {
      id: "wa_" + crypto.randomUUID().replaceAll("-", ""),
      title: "WhatsApp " + (tabs.length + 1),
      url: "https://web.whatsapp.com",
    };
    const next = [...tabs, tab];
    await invoke("save_tabs", { tabs: next });
    tabs = next;
    await select(tab.id);
  }
  async function protectedDialog(action) {
    if (locked || busy || overlay) return;
    overlay = true;
    removeMenu();
    try {
      await invoke("hide_all_whatsapp_tabs");
      $("#workspace").inert = true;
      await action();
    } catch (e) {
      toast(String(e), "error");
    } finally {
      $("#workspace").inert = false;
      overlay = false;
      if (activeId && !locked) {
        try {
          await select(activeId);
        } catch (e) {
          toast(String(e), "error");
        }
      }
    }
  }
  function rename(tab) {
    return protectedDialog(
      () =>
        new Promise((resolve) => {
          renameId = tab.id;
          const dialog = $("#rename-dialog");
          $("#account-name").value = tab.title;
          dialog.addEventListener("close", resolve, { once: true });
          dialog.showModal();
          $("#account-name").select();
        }),
    );
  }
  $("#rename-form").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("#account-name").value.trim();
    if (!name) return;
    const save = e.submitter;
    save.disabled = true;
    try {
      const next = tabs.map((t) =>
        t.id === renameId ? { ...t, title: name } : t,
      );
      await invoke("save_tabs", { tabs: next });
      tabs = next;
      render();
      $("#rename-dialog").close();
    } catch (error) {
      toast(String(error), "error");
    } finally {
      save.disabled = false;
    }
  };
  $("#cancel-rename").onclick = () => $("#rename-dialog").close();
  function closeAccount(tab) {
    return protectedDialog(async () => {
      if (
        !(await UI.confirm({
          title: "Remove " + tab.title + "?",
          message:
            "This removes the account from your workspace. Its saved session stays on this device.",
          confirmText: "Remove account",
          danger: true,
        }))
      )
        return;
      await invoke("close_whatsapp_tab", { tabId: tab.id });
      const next = tabs.filter((t) => t.id !== tab.id);
      await invoke("save_tabs", { tabs: next });
      tabs = next;
      saveZoom(tab.id, 1);
      if (activeId === tab.id) activeId = tabs[0]?.id || null;
      render();
    });
  }
  function removeMenu() {
    document.querySelector(".context-menu")?.remove();
  }
  function showMenu(e, tab) {
    e.preventDefault();
    e.stopPropagation();
    if (locked || busy || overlay) return;
    removeMenu();
    const menu = document.createElement("div");
    menu.className = "context-menu";
    menu.setAttribute("role", "menu");
    for (const [label, name, action] of [
      ["Rename", "edit", () => rename(tab)],
      ["Remove account", "trash", () => closeAccount(tab)],
    ]) {
      const b = document.createElement("button");
      b.className = "context-menu-item" + (name === "trash" ? " danger" : "");
      b.setAttribute("role", "menuitem");
      b.innerHTML = icon(name);
      b.title = label;
      const text = document.createElement("span");
      text.className = "nav-label";
      text.textContent = label;
      b.append(text);
      b.onclick = () => {
        removeMenu();
        action();
      };
      menu.append(b);
    }
    document.body.append(menu);
    menu.style.top =
      Math.max(8, Math.min(e.clientY, innerHeight - menu.offsetHeight - 8)) +
      "px";
    menu.querySelector("button").focus();
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".context-menu")) removeMenu();
  });
  async function openWindow(name) {
    if (UI.preview) {
      window.open(name + ".html", name);
      return;
    }
    const { WebviewWindow } = window.__TAURI__.webviewWindow;
    const existing = await WebviewWindow.getByLabel(name);
    if (existing) {
      await existing.show();
      await existing.setFocus();
      return;
    }
    const w = new WebviewWindow(name, {
      url: name + ".html",
      title: "MWA · " + name,
      width: name === "notes" ? 600 : 500,
      height: name === "notes" ? 500 : 600,
      center: true,
      resizable: true,
    });
    w.once("tauri://error", (e) => toast(String(e.payload), "error"));
  }
  $("#add-tab-btn").onclick = $("#empty-add-btn").onclick = () => run(add);
  $("#retry-account").onclick = () => run(() => select(activeId));
  $("#rename-active").onclick = () =>
    rename(tabs.find((t) => t.id === activeId));
  $("#btn-notes").onclick = () => run(() => openWindow("notes"));
  $("#btn-settings").onclick = () => run(() => openWindow("settings"));
  UI.appearance($("#appearance-panel"));
  // ── Collapsible sidebar ──
  let collapsed = false;
  try {
    collapsed = localStorage.getItem("mwa-sidebar-collapsed") === "1";
  } catch {}
  function setAppearanceOpen(open) {
    $("#appearance-panel").classList.toggle("hidden", !open);
    $("#btn-style").setAttribute("aria-expanded", String(open));
  }
  function applySidebar() {
    document.documentElement.classList.toggle("sidebar-collapsed", collapsed);
    const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
    const btn = $("#toggle-sidebar");
    btn.setAttribute("aria-label", label);
    btn.setAttribute("aria-expanded", String(!collapsed));
    btn.title = label + " (Ctrl+B)";
    if (collapsed) setAppearanceOpen(false);
    removeMenu();
    // Native WhatsApp webviews sit beside the sidebar; tell Rust the new width.
    const width = Math.round($(".sidebar").getBoundingClientRect().width);
    return invoke("resize_whatsapp_tabs", { sidebarWidth: width });
  }
  function toggleSidebar(force) {
    collapsed = typeof force === "boolean" ? force : !collapsed;
    try {
      localStorage.setItem("mwa-sidebar-collapsed", collapsed ? "1" : "0");
    } catch {}
    return applySidebar().catch((e) => toast(String(e), "error"));
  }
  const zoomAction = (fn) => () => fn().catch((e) => toast(String(e), "error"));
  $("#zoom-in").onclick = zoomAction(() => stepZoom(1));
  $("#zoom-out").onclick = zoomAction(() => stepZoom(-1));
  $("#zoom-reset").onclick = zoomAction(() => setZoom(1));
  // Ctrl+scroll / Ctrl +/-/0 inside WhatsApp change zoom natively; keep it saved.
  window.__TAURI__?.event?.listen("wa-zoom-changed", ({ payload }) => {
    const zoom = Math.round(payload.zoom * 100) / 100;
    if (!tabs.some((t) => t.id === payload.tabId)) return;
    saveZoom(payload.tabId, zoom);
    if (payload.tabId === activeId) showZoom();
  });
  $("#toggle-sidebar").onclick = () => {
    if (!locked && !overlay) toggleSidebar();
  };
  $("#btn-style").onclick = async () => {
    if (collapsed) {
      await toggleSidebar(false);
      setAppearanceOpen(true);
      return;
    }
    setAppearanceOpen($("#appearance-panel").classList.contains("hidden"));
  };
  $("#lock-toggle-pw").onclick = () => {
    const input = $("#lock-password");
    input.type = input.type === "password" ? "text" : "password";
    $("#lock-toggle-pw").setAttribute(
      "aria-label",
      input.type === "password" ? "Show password" : "Hide password",
    );
  };
  $("#lockscreen-form").onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    try {
      if (
        !(await invoke("verify_password", {
          password: $("#lock-password").value,
        }))
      )
        throw new Error("Incorrect password. Please try again.");
      locked = false;
      $("#lock-password").value = "";
      $("#lock-error").classList.add("hidden");
      $("#lockscreen-overlay").classList.add("hidden");
      $("#workspace").inert = false;
      // select() already shows its own error + retry in the account area
      if (activeId) select(activeId).catch((err) => toast(String(err), "error"));
    } catch (error) {
      $("#lock-error").textContent = String(error).replace(/^Error: /, "");
      $("#lock-error").classList.remove("hidden");
      $("#lock-password").value = "";
      $("#lock-password").focus();
    } finally {
      e.submitter.disabled = false;
    }
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") removeMenu();
    if (locked || overlay || busy || e.target.matches("input,textarea,select"))
      return;
    if (!e.ctrlKey) return;
    const key = e.key.toLowerCase();
    if (["t", "w", "b", "tab", "=", "+", "-", "0"].includes(key) || /^[1-9]$/.test(key))
      e.preventDefault();
    if (key === "=" || key === "+") stepZoom(1).catch((e) => toast(String(e), "error"));
    if (key === "-") stepZoom(-1).catch((e) => toast(String(e), "error"));
    if (key === "0") setZoom(1).catch((e) => toast(String(e), "error"));
    if (key === "b") toggleSidebar();
    if (key === "t") run(add);
    if (key === "w" && activeId)
      closeAccount(tabs.find((t) => t.id === activeId));
    if (key === "tab" && tabs.length) {
      const i = tabs.findIndex((t) => t.id === activeId);
      run(() =>
        select(
          tabs[(i + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length].id,
        ),
      );
    }
    if (/^[1-9]$/.test(key) && tabs[Number(key) - 1])
      run(() => select(tabs[Number(key) - 1].id));
  });
  const clock = () => {
    $("#clock").textContent = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };
  clock();
  setInterval(clock, 30000);
  const network = () => {
    $("#network-status").classList.toggle("offline", !navigator.onLine);
    $("#network-status .status-text").textContent = navigator.onLine
      ? "Online"
      : "Offline";
  };
  network();
  window.addEventListener("online", network);
  window.addEventListener("offline", network);
  let resize;
  window.addEventListener("resize", () => {
    clearTimeout(resize);
    resize = setTimeout(
      () =>
        invoke("resize_whatsapp_tabs").catch((e) => toast(String(e), "error")),
      50,
    );
  });
  async function init() {
    $("#workspace").inert = true;
    try {
      await applySidebar();
      await invoke("hide_all_whatsapp_tabs");
      const enabled = await invoke("is_lockscreen_enabled");
      tabs = await invoke("load_tabs");
      activeId = tabs[0]?.id || null;
      render();
      locked = enabled;
      if (locked) {
        $("#lockscreen-overlay").classList.remove("hidden");
        $("#lock-password").focus();
      } else {
        $("#workspace").inert = false;
        if (activeId) await select(activeId);
      }
    } catch (e) {
      toast("Workspace could not load: " + e, "error");
      $("#workspace").inert = false;
      $("#account-state").classList.remove("hidden");
      $("#empty-state").classList.add("hidden");
      $("#account-state-title").textContent = "Workspace unavailable";
      $("#account-state-description").textContent =
        "Accounts remain hidden until settings can be loaded.";
      // stays locked (fail-closed); retry re-runs init from scratch
      $("#retry-account").onclick = () => location.reload();
      $("#retry-account").classList.remove("hidden");
    }
  }
  init();
})();

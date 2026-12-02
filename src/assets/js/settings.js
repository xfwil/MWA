(() => {
  const { invoke } = window.UI;
  const get = (id) => document.getElementById(id);
  const lockToggle = get("lockscreen-toggle");
  const passwordForm = get("password-section");
  const password = get("setting-password");
  const confirmation = get("setting-password-confirm");
  const passwordError = get("pw-error");
  let savedSettings = null;
  let busy = false;
  let restartRequired = false;

  get("lock-security-note").textContent = UI.preview
    ? "Browser preview keeps demo settings in local storage. In the desktop app, the lock password is stored as a salted Argon2 hash. The startup lock does not encrypt your WhatsApp sessions or protect data from other users who can access your computer account."
    : "The lock password is stored as a salted Argon2 hash. This startup lock does not encrypt your WhatsApp sessions or protect data from other users who can access your computer account.";

  function errorText(error) {
    return error instanceof Error ? error.message : String(error);
  }

  function showError(element, message) {
    element.textContent = message;
    element.classList.toggle("hidden", !message);
  }

  function updateControls() {
    document
      .querySelectorAll(
        ".settings-page input, .settings-page button, .settings-page select",
      )
      .forEach((control) => {
        control.disabled = busy || restartRequired;
      });
    lockToggle.disabled = busy || restartRequired || !savedSettings;
    passwordForm.querySelectorAll("input, button").forEach((control) => {
      control.disabled = busy || restartRequired || !savedSettings;
    });
    document
      .querySelector(".settings-page")
      .setAttribute("aria-busy", String(busy));
  }

  function updateLockStatus() {
    if (!savedSettings) return;
    get("lock-status").textContent = savedSettings.enabled
      ? "Enabled · saved on this computer"
      : lockToggle.checked
        ? "Disabled · save a password to enable"
        : "Disabled · saved on this computer";
    passwordForm.classList.toggle("hidden", !lockToggle.checked);
  }

  function requireRestart() {
    restartRequired = true;
    get("restart-notice").classList.remove("hidden");
    get("restart-notice").focus();
  }

  async function loadSettings() {
    if (busy || restartRequired) return;
    busy = true;
    updateControls();
    get("retry-settings").classList.add("hidden");
    get("lock-status").textContent = "Loading saved status…";
    try {
      savedSettings = await invoke("load_settings");
      lockToggle.checked = savedSettings.enabled;
      updateLockStatus();
    } catch (error) {
      get("lock-status").textContent =
        `Could not load settings: ${errorText(error)}`;
      get("retry-settings").classList.remove("hidden");
    } finally {
      busy = false;
      updateControls();
    }
  }

  lockToggle.addEventListener("change", async () => {
    if (busy || restartRequired || !savedSettings) return;
    showError(passwordError, "");
    if (lockToggle.checked || !savedSettings.enabled) {
      updateLockStatus();
      if (lockToggle.checked) password.focus();
      return;
    }
    busy = true;
    updateControls();
    get("lock-status").textContent = "Disabling lock screen…";
    try {
      const next = { ...savedSettings, enabled: false };
      await invoke("save_settings", { settings: { enabled: false } });
      savedSettings = next;
      password.value = "";
      confirmation.value = "";
      UI.toast("Lock screen disabled.", "success");
    } catch (error) {
      lockToggle.checked = savedSettings.enabled;
      showError(
        passwordError,
        `Could not disable the lock: ${errorText(error)}`,
      );
    } finally {
      busy = false;
      updateLockStatus();
      updateControls();
    }
  });

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || restartRequired || !savedSettings || !lockToggle.checked)
      return;
    showError(passwordError, "");
    password.removeAttribute("aria-invalid");
    confirmation.removeAttribute("aria-invalid");
    const value = password.value.trim();
    if (value.length < 8 || !/^[a-zA-Z0-9]+$/.test(value)) {
      showError(
        passwordError,
        "Use at least 8 letters or numbers for the lock password.",
      );
      password.setAttribute("aria-invalid", "true");
      password.focus();
      return;
    }
    if (value !== confirmation.value.trim()) {
      showError(
        passwordError,
        "Passwords do not match. Enter the same password in both fields.",
      );
      confirmation.setAttribute("aria-invalid", "true");
      confirmation.focus();
      return;
    }
    busy = true;
    updateControls();
    get("save-password-btn").textContent = "Saving…";
    try {
      await invoke("set_lock_password", { password: value });
      savedSettings = { enabled: true };
      password.value = "";
      confirmation.value = "";
      password.type = confirmation.type = "password";
      get("toggle-pw").setAttribute("aria-label", "Show passwords");
      get("toggle-pw").setAttribute("aria-pressed", "false");
      UI.toast("Password saved. Startup lock enabled.", "success");
    } catch (error) {
      showError(passwordError, `Password was not saved: ${errorText(error)}`);
    } finally {
      busy = false;
      get("save-password-btn").textContent = "Save password";
      updateLockStatus();
      updateControls();
    }
  });

  get("toggle-pw").innerHTML = UI.icon("eye");
  get("toggle-pw").addEventListener("click", () => {
    const show = password.type === "password";
    password.type = confirmation.type = show ? "text" : "password";
    get("toggle-pw").setAttribute(
      "aria-label",
      show ? "Hide passwords" : "Show passwords",
    );
    get("toggle-pw").setAttribute("aria-pressed", String(show));
  });
  [password, confirmation].forEach((input) =>
    input.addEventListener("input", () => {
      showError(passwordError, "");
      input.removeAttribute("aria-invalid");
    }),
  );
  get("retry-settings").addEventListener("click", loadSettings);

  function backupPath(input) {
    const value = input.value.trim();
    input.removeAttribute("aria-invalid");
    if (
      !(
        /^[a-zA-Z]:[\\/]/.test(value) ||
        /^\\\\[^\\]+\\[^\\]+\\/.test(value) ||
        value.startsWith("/")
      ) ||
      !/\.zip$/i.test(value)
    ) {
      showError(
        get("backup-error"),
        "Enter a full absolute file path ending in .zip, not a folder or relative path.",
      );
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return null;
    }
    return value;
  }

  async function transferBackup(event, importing) {
    event.preventDefault();
    if (busy || restartRequired) return;
    showError(get("backup-error"), "");
    get("backup-status").textContent = "";
    const path = backupPath(get(importing ? "import-path" : "export-path"));
    if (!path) return;
    busy = true;
    updateControls();
    const button = get(importing ? "import-btn" : "export-btn");
    try {
      const approved = await UI.confirm(
        importing
          ? {
              title: "Restore this backup?",
              message:
                "Matching local files will be overwritten. Close all account tabs first. Only restore an MWA backup you trust. WhatsApp sessions may need a new sign-in. Quit and reopen MWA after restoring.",
              confirmText: "Restore backup",
              danger: true,
            }
          : {
              title: "Export this backup?",
              message: `Save a ZIP to ${path}? If a file already exists there, it will be overwritten. Keep the backup private.`,
              confirmText: "Export backup",
            },
      );
      if (!approved) return;
      button.textContent = importing ? "Restoring…" : "Exporting…";
      if (importing) {
        await invoke("import_backup", { srcPath: path });
        get("backup-status").textContent =
          "Backup restored. Quit and reopen MWA before continuing.";
        requireRestart();
      } else {
        const destination = await invoke("export_backup", { destPath: path });
        get("backup-status").textContent =
          `Backup exported to ${destination || path}`;
        UI.toast("Backup exported.", "success");
      }
    } catch (error) {
      showError(
        get("backup-error"),
        `${importing ? "Restore" : "Export"} failed: ${errorText(error)}${importing ? " Some files may already have changed. Close account tabs and retry with a valid backup." : " Check the path, folder permissions and whether account tabs are closed."}`,
      );
    } finally {
      busy = false;
      button.textContent = importing ? "Restore backup" : "Export backup";
      updateControls();
    }
  }

  get("export-form").addEventListener("submit", (event) =>
    transferBackup(event, false),
  );
  get("import-form").addEventListener("submit", (event) =>
    transferBackup(event, true),
  );
  get("reset-data-btn").addEventListener("click", async () => {
    if (busy || restartRequired) return;
    busy = true;
    updateControls();
    showError(get("reset-error"), "");
    try {
      if (
        !(await UI.confirm({
          title: "Reset all local data?",
          message:
            "This permanently deletes local settings, notes and account data. It cannot be undone. Close account tabs first and export a backup if you need it. You must quit and reopen MWA afterward.",
          confirmText: "Reset all data",
          danger: true,
        }))
      )
        return;
      get("reset-data-btn").textContent = "Resetting…";
      await invoke("reset_all_data");
      requireRestart();
    } catch (error) {
      showError(
        get("reset-error"),
        `Reset failed: ${errorText(error)} Some files may already have been removed. Close account tabs before retrying.`,
      );
    } finally {
      busy = false;
      get("reset-data-btn").textContent = "Reset all data";
      updateControls();
    }
  });

  UI.appearance(get("appearance-controls"));
  loadSettings();
})();

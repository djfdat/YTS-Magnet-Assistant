(function (global) {
  const YTSMA = global.YTSMA = global.YTSMA || {};
  YTSMA.ui = YTSMA.ui || {};

  const constants = YTSMA.core && YTSMA.core.constants;
  const settingsStore = YTSMA.core && YTSMA.core.settings;

  if (!constants || !settingsStore) {
    throw new Error("YTSMA: core/constants.js and core/settings.js are required for ui/options.js");
  }

  const DEFAULTS = constants.SETTINGS_DEFAULTS;
  const KEYS = constants.STORAGE_KEYS;

  const SECTION_FIELDS = {
    domain: [KEYS.preferredDomain],
    display: [
      KEYS.hideNativeDownloads,
      KEYS.showTorrentButton,
      KEYS.showFileSize,
      KEYS.showCodecAudio
    ],
    api: [
      KEYS.enableApiEnrichment,
      KEYS.apiSource,
      KEYS.showSeedsPeers,
      KEYS.showMovieMeta,
      KEYS.showUploadTooltip
    ]
  };

  const API_DEPENDENT_FIELDS = [
    KEYS.apiSource,
    KEYS.showSeedsPeers,
    KEYS.showMovieMeta,
    KEYS.showUploadTooltip
  ];

  let saveStatusTimeout = null;

  function isBooleanKey(key) {
    return typeof DEFAULTS[key] === "boolean";
  }

  function readInputValue(key) {
    const input = document.getElementById(key);
    if (!input) {
      return DEFAULTS[key];
    }
    return isBooleanKey(key) ? Boolean(input.checked) : input.value;
  }

  function writeInputValue(key, value) {
    const input = document.getElementById(key);
    if (!input) {
      return;
    }
    if (isBooleanKey(key)) {
      input.checked = Boolean(value);
    } else {
      input.value = String(value);
    }
  }

  function readAllFromForm() {
    const values = {};
    Object.keys(DEFAULTS).forEach((key) => {
      values[key] = readInputValue(key);
    });
    return values;
  }

  function syncApiDependentState() {
    const apiEnabled = Boolean(readInputValue(KEYS.enableApiEnrichment));
    const subContainer = document.getElementById("api-sub-options");
    if (subContainer) {
      if (apiEnabled) {
        subContainer.classList.remove("is-disabled");
      } else {
        subContainer.classList.add("is-disabled");
      }
    }

    API_DEPENDENT_FIELDS.forEach((fieldKey) => {
      const input = document.getElementById(fieldKey);
      if (input) {
        input.disabled = !apiEnabled;
      }
    });
  }

  function refreshResetButtons() {
    Object.keys(SECTION_FIELDS).forEach((sectionName) => {
      const fields = SECTION_FIELDS[sectionName];
      const isSectionModified = fields.some((key) => readInputValue(key) !== DEFAULTS[key]);
      const sectionBtn = document.querySelector(`.section-reset[data-section="${sectionName}"]`);
      if (sectionBtn) {
        sectionBtn.disabled = !isSectionModified;
      }
    });

    const resetAllButton = document.getElementById("resetAll");
    if (resetAllButton) {
      const isAnyModified = Object.keys(DEFAULTS).some((key) => readInputValue(key) !== DEFAULTS[key]);
      resetAllButton.disabled = !isAnyModified;
    }
  }

  function syncAllInputs(values) {
    Object.keys(DEFAULTS).forEach((key) => {
      writeInputValue(key, values[key]);
    });
    syncApiDependentState();
    refreshResetButtons();
  }

  function showSaveStatus(message) {
    const statusElement = document.getElementById("saveStatus");
    if (!statusElement) {
      return;
    }

    if (saveStatusTimeout) {
      clearTimeout(saveStatusTimeout);
    }

    statusElement.textContent = message;
    saveStatusTimeout = setTimeout(() => {
      statusElement.textContent = "";
    }, 2200);
  }

  async function initializeOptions() {
    const settings = await settingsStore.loadSettings();
    syncAllInputs(settings);
  }

  async function saveSettings() {
    const formValues = readAllFromForm();
    const saved = await settingsStore.saveSettings(formValues);
    syncAllInputs(saved);
    showSaveStatus("Settings saved!");
  }

  function resetSection(sectionName) {
    const fields = SECTION_FIELDS[sectionName];
    if (!fields) {
      return;
    }
    fields.forEach((key) => {
      writeInputValue(key, DEFAULTS[key]);
    });
    syncApiDependentState();
    refreshResetButtons();
  }

  function resetToDefaults() {
    syncAllInputs(DEFAULTS);
  }

  function openYts() {
    const domain = constants.normalizeYtsDomain(readInputValue(KEYS.preferredDomain));
    global.open(`https://${domain}/`, "_blank", "noopener");
  }

  function bindEvents() {
    Object.keys(DEFAULTS).forEach((key) => {
      const input = document.getElementById(key);
      if (!input) {
        return;
      }
      input.addEventListener("change", () => {
        if (key === KEYS.enableApiEnrichment) {
          syncApiDependentState();
        }
        refreshResetButtons();
      });
    });

    const saveButton = document.getElementById("save");
    if (saveButton) {
      saveButton.addEventListener("click", saveSettings);
    }

    const openButton = document.getElementById("openYts");
    if (openButton) {
      openButton.addEventListener("click", openYts);
    }

    const resetAllButton = document.getElementById("resetAll");
    if (resetAllButton) {
      resetAllButton.addEventListener("click", resetToDefaults);
    }

    document.querySelectorAll(".section-reset").forEach((button) => {
      button.addEventListener("click", () => {
        const sectionName = button.dataset.section;
        if (sectionName) {
          resetSection(sectionName);
        }
      });
    });
  }

  let initialized = false;

  async function init() {
    if (initialized) {
      await initializeOptions();
      return;
    }

    initialized = true;
    bindEvents();
    await initializeOptions();
  }

  YTSMA.ui.options = {
    SECTION_FIELDS,
    API_DEPENDENT_FIELDS,
    init
  };
})(window);

(function (global) {
  const YTSMA = global.YTSMA = global.YTSMA || {};
  YTSMA.core = YTSMA.core || {};

  const constants = YTSMA.core.constants;
  const browserApi = YTSMA.platform && YTSMA.platform.browserApi;

  if (!constants || !browserApi) {
    throw new Error("YTSMA: core/constants.js and platform/browser-api.js must be loaded before core/settings.js");
  }

  const BOOLEAN_SETTING_KEYS = [
    constants.STORAGE_KEYS.hideNativeDownloads,
    constants.STORAGE_KEYS.showTorrentButton,
    constants.STORAGE_KEYS.showFileSize,
    constants.STORAGE_KEYS.showCodecAudio,
    constants.STORAGE_KEYS.enableApiEnrichment,
    constants.STORAGE_KEYS.showSeedsPeers,
    constants.STORAGE_KEYS.showMovieMeta,
    constants.STORAGE_KEYS.showUploadTooltip
  ];

  function normalizeSettingValue(key, rawValue) {
    if (key === constants.STORAGE_KEYS.preferredDomain) {
      return constants.normalizeYtsDomain(rawValue);
    }
    if (key === constants.STORAGE_KEYS.apiSource) {
      return constants.normalizeApiSource(rawValue);
    }
    if (BOOLEAN_SETTING_KEYS.includes(key)) {
      return constants.normalizeBoolean(rawValue, constants.SETTINGS_DEFAULTS[key]);
    }
    return rawValue;
  }

  function normalizeSettings(rawSettings) {
    const source = rawSettings || {};
    const normalized = {};

    Object.keys(constants.SETTINGS_DEFAULTS).forEach((key) => {
      const value = source[key] !== undefined
        ? source[key]
        : constants.SETTINGS_DEFAULTS[key];
      normalized[key] = normalizeSettingValue(key, value);
    });

    return normalized;
  }

  async function loadSettings() {
    const keys = Object.keys(constants.SETTINGS_DEFAULTS);
    const store = await browserApi.storage.get(keys);
    const settings = {};
    const migrated = {};

    keys.forEach((key) => {
      const hasStored = store[key] !== undefined;
      const rawValue = hasStored ? store[key] : constants.SETTINGS_DEFAULTS[key];
      const normalized = normalizeSettingValue(key, rawValue);

      if (hasStored && normalized !== rawValue) {
        migrated[key] = normalized;
      }

      settings[key] = normalized;
    });

    if (Object.keys(migrated).length > 0) {
      await browserApi.storage.set(migrated);
    }

    return settings;
  }

  async function saveSettings(nextSettings) {
    const normalized = normalizeSettings(nextSettings);
    await browserApi.storage.set(normalized);
    return normalized;
  }

  YTSMA.core.settings = {
    BOOLEAN_SETTING_KEYS,
    normalizeSettings,
    loadSettings,
    saveSettings
  };
})(window);

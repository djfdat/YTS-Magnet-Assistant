const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CONSTANTS_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "constants.js"), "utf8");
const SETTINGS_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "settings.js"), "utf8");
const MANIFEST = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "manifest.json"), "utf8"));
const OPTIONS_HTML = fs.readFileSync(path.resolve(__dirname, "..", "options.html"), "utf8");

function loadSettingsHarness(initialStore = {}) {
  const store = { ...initialStore };
  const browserApi = {
    storage: {
      async get(keys) {
        const result = {};
        const keyList = Array.isArray(keys) ? keys : [keys];
        keyList.forEach((k) => {
          if (Object.prototype.hasOwnProperty.call(store, k)) {
            result[k] = store[k];
          }
        });
        return result;
      },
      async set(values) {
        Object.assign(store, values);
      }
    }
  };

  const context = vm.createContext({
    window: {
      YTSMA: {
        platform: { browserApi }
      }
    },
    Array,
    String,
    Object,
    Boolean
  });

  vm.runInContext(CONSTANTS_SOURCE, context, { filename: "core/constants.js" });
  vm.runInContext(SETTINGS_SOURCE, context, { filename: "core/settings.js" });

  return {
    constants: context.window.YTSMA.core.constants,
    settings: context.window.YTSMA.core.settings,
    store
  };
}

test("loadSettings applies defaults and migrates invalid stored values", async () => {
  const harness = loadSettingsHarness({
    preferredDomain: "fake.yts.clone",
    apiSource: "invalid-source",
    hideNativeDownloads: "true",
    enableApiEnrichment: "false"
  });

  const loaded = await harness.settings.loadSettings();

  assert.equal(loaded.preferredDomain, "yts.pw");
  assert.equal(loaded.apiSource, "auto");
  assert.equal(loaded.hideNativeDownloads, true);
  assert.equal(loaded.enableApiEnrichment, false);
  assert.equal(loaded.showTorrentButton, true);
  assert.equal(harness.store.preferredDomain, "yts.pw");
  assert.equal(harness.store.apiSource, "auto");
  assert.equal(harness.store.hideNativeDownloads, true);
  assert.equal(harness.store.enableApiEnrichment, false);
});

test("saveSettings persists all customized options accurately", async () => {
  const harness = loadSettingsHarness();
  const saved = await harness.settings.saveSettings({
    preferredDomain: "yts.bz",
    hideNativeDownloads: true,
    showTorrentButton: false,
    showFileSize: false,
    showCodecAudio: true,
    enableApiEnrichment: false,
    apiSource: "accel",
    showSeedsPeers: false,
    showMovieMeta: false,
    showUploadTooltip: false
  });

  assert.equal(saved.preferredDomain, "yts.bz");
  assert.equal(saved.hideNativeDownloads, true);
  assert.equal(saved.showTorrentButton, false);
  assert.equal(saved.enableApiEnrichment, false);
  assert.equal(saved.apiSource, "accel");
  assert.equal(harness.store.preferredDomain, "yts.bz");
  assert.equal(harness.store.enableApiEnrichment, false);
});

test("manifest matches, icons, constants domains, and options.html stay aligned", () => {
  const { constants } = loadSettingsHarness();
  assert.deepEqual(MANIFEST.content_scripts[0].matches, Array.from(constants.YTS_MATCH_PATTERNS));

  constants.YTS_DOMAINS.forEach((domain) => {
    assert.ok(
      OPTIONS_HTML.includes(`value="${domain}"`),
      `options.html should include domain option for ${domain}`
    );
  });

  constants.VALID_API_SOURCES.forEach((source) => {
    assert.ok(
      OPTIONS_HTML.includes(`value="${source}"`),
      `options.html should include apiSource option for ${source}`
    );
  });

  Object.keys(constants.SETTINGS_DEFAULTS).forEach((settingKey) => {
    assert.ok(
      OPTIONS_HTML.includes(`id="${settingKey}"`),
      `options.html should include control with id="${settingKey}"`
    );
  });

  MANIFEST.content_scripts[0].js.forEach((file) => {
    assert.ok(
      fs.existsSync(path.resolve(__dirname, "..", file)),
      `manifest content script ${file} must exist`
    );
  });

  MANIFEST.content_scripts[0].css.forEach((file) => {
    assert.ok(
      fs.existsSync(path.resolve(__dirname, "..", file)),
      `manifest stylesheet ${file} must exist`
    );
  });

  Object.values(MANIFEST.icons).forEach((iconPath) => {
    assert.ok(
      fs.existsSync(path.resolve(__dirname, "..", iconPath)),
      `manifest icon ${iconPath} must exist`
    );
  });
});

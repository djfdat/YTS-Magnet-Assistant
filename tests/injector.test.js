const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CONSTANTS_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "constants.js"), "utf8");
const MAGNET_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "magnet.js"), "utf8");
const PARSER_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "parser.js"), "utf8");
const API_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "api.js"), "utf8");
const SETTINGS_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "settings.js"), "utf8");
const INJECTOR_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "ui", "injector.js"), "utf8");

class FakeClassList {
  constructor(el) {
    this.el = el;
    this.set = new Set();
  }
  syncFromString(str) {
    this.set = new Set(String(str || "").split(/\s+/).filter(Boolean));
  }
  syncToString() {
    this.el._className = Array.from(this.set).join(" ");
  }
  add(...names) {
    names.forEach((n) => this.set.add(n));
    this.syncToString();
  }
  remove(...names) {
    names.forEach((n) => this.set.delete(n));
    this.syncToString();
  }
  contains(name) {
    return this.set.has(name);
  }
}

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.listeners = {};
    this.textContent = "";
    this.href = "";
    this.title = "";
    this.type = "";
    this.id = "";
    this._className = "";
    this.classList = new FakeClassList(this);
  }
  get className() {
    return this._className;
  }
  set className(val) {
    this._className = String(val || "");
    this.classList.syncFromString(this._className);
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === "id") this.id = String(value);
    if (name === "href") this.href = String(value);
  }
  getAttribute(name) {
    if (name === "href" && this.href) return this.href;
    return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
  }
  appendChild(child) {
    if (child.parentNode) {
      child.remove();
    }
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  insertBefore(newNode, refNode) {
    if (newNode.parentNode) {
      newNode.remove();
    }
    const idx = this.children.indexOf(refNode);
    newNode.parentNode = this;
    if (idx === -1) {
      this.children.push(newNode);
    } else {
      this.children.splice(idx, 0, newNode);
    }
    return newNode;
  }
  remove() {
    if (!this.parentNode) return;
    const idx = this.parentNode.children.indexOf(this);
    if (idx !== -1) this.parentNode.children.splice(idx, 1);
    this.parentNode = null;
  }
  addEventListener(type, fn) {
    this.listeners[type] = this.listeners[type] || [];
    this.listeners[type].push(fn);
  }
  async dispatchClick() {
    const handlers = this.listeners.click || [];
    for (const fn of handlers) {
      await fn({
        preventDefault() {},
        stopPropagation() {}
      });
    }
  }
  matchesSelector(selector) {
    const sel = selector.trim();
    if (sel === "a") return this.tagName === "A";
    if (sel === "a[href*='/torrent/download/']") {
      return this.tagName === "A" && String(this.href || "").includes("/torrent/download/");
    }
    if (sel === ".ytsma-groups-host") return this.classList.contains("ytsma-groups-host");
    if (sel === ".ytsma-group") return this.classList.contains("ytsma-group");
    if (sel === ".ytsma-group-3d") return this.classList.contains("ytsma-group-3d");
    if (sel === ".ytsma-3d-divider") return this.classList.contains("ytsma-3d-divider");
    if (sel === ".ytsma-icon-group") return this.classList.contains("ytsma-icon-group");
    if (sel === ".ytsma-icon-btn") return this.classList.contains("ytsma-icon-btn");
    if (sel === ".ytsma-quality-link") return this.classList.contains("ytsma-quality-link");
    if (sel === ".ytsma-quality-label") return this.classList.contains("ytsma-quality-label");
    if (sel === ".ytsma-btn-magnet") return this.classList.contains("ytsma-btn-magnet");
    if (sel === ".ytsma-btn-copy") return this.classList.contains("ytsma-btn-copy");
    if (sel === ".ytsma-btn-append") return this.classList.contains("ytsma-btn-append");
    if (sel === ".ytsma-inline-health") return this.classList.contains("ytsma-inline-health");
    if (sel === ".ytsma-inline-size") return this.classList.contains("ytsma-inline-size");
    if (sel === ".ytsma-meta-bar") return this.classList.contains("ytsma-meta-bar");
    if (sel === ".ytsma-status-text") return this.classList.contains("ytsma-status-text");
    if (sel === ".ytsma-movie-meta") return this.classList.contains("ytsma-movie-meta");
    if (sel === ".ytsma-parents-guide-link") return this.classList.contains("ytsma-parents-guide-link");
    if (sel === "a[href*='imdb.com/title/']") {
      return this.tagName === "A" && String(this.href || "").includes("imdb.com/title/");
    }
    if (sel === ".rating-row") return this.classList.contains("rating-row");
    if (sel === "p.hidden-xs.hidden-sm") {
      return this.tagName === "P" && this.classList.contains("hidden-xs") && this.classList.contains("hidden-sm");
    }
    if (sel === ".bottom-info") return this.classList.contains("bottom-info");
    return false;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      node.children.forEach((child) => {
        if (child.matchesSelector(selector)) out.push(child);
        walk(child);
      });
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function createHarness({ settingsOverrides = {}, pageData, apiResponse = null } = {}) {
  let clipboardBuffer = "";
  let apiCallCount = 0;

  const store = { ...settingsOverrides };
  const fakeBrowserApi = {
    storage: {
      async get(keys) {
        const result = {};
        (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
          if (Object.prototype.hasOwnProperty.call(store, k)) result[k] = store[k];
        });
        return result;
      },
      async set(values) {
        Object.assign(store, values);
      }
    },
    clipboard: {
      async writeText(text) { clipboardBuffer = text; },
      async readText() { return clipboardBuffer; }
    }
  };

  // Build mock YTS movie DOM matching "Available in:" native buttons
  const movieInfo = new FakeElement("div");
  movieInfo.id = "movie-info";
  movieInfo.setAttribute("data-movie-id", String((pageData && pageData.movieId) || 50203));

  const titleWrap = new FakeElement("div");
  titleWrap.className = "hidden-xs";
  movieInfo.appendChild(titleWrap);

  const desktopP = new FakeElement("p");
  desktopP.className = "hidden-xs hidden-sm";
  const emNode = new FakeElement("em");
  emNode.textContent = "Available in:";

  const native3dA = new FakeElement("a");
  native3dA.href = "https://yts.pw/torrent/download/347ECF8C4C01477014229AA4C6690DD0298AED3B";
  native3dA.textContent = "3D.BluRay";

  const native1080A = new FakeElement("a");
  native1080A.href = "https://yts.pw/torrent/download/FECC1D64E482445C20776A3D0ACC71C5D8D4FD36";
  native1080A.textContent = "1080p.BluRay";

  const native2160A = new FakeElement("a");
  native2160A.href = "https://yts.pw/torrent/download/C9F2620B2183B14806F19B51924BC94B004EB1E4";
  native2160A.textContent = "2160p.WEB.x265";

  const brNode = new FakeElement("br");
  const subtitlesA = new FakeElement("a");
  subtitlesA.href = "https://yifysubtitles.ch/movie-imdb/tt1630029";
  subtitlesA.className = "button";
  subtitlesA.textContent = "Download Subtitles";

  desktopP.appendChild(emNode);
  desktopP.appendChild(native3dA);
  desktopP.appendChild(native1080A);
  desktopP.appendChild(native2160A);
  desktopP.appendChild(brNode);
  desktopP.appendChild(subtitlesA);
  movieInfo.appendChild(desktopP);

  const bottomInfo = new FakeElement("div");
  bottomInfo.className = "bottom-info";

  const imdbRatingRow = new FakeElement("div");
  imdbRatingRow.className = "rating-row";
  const imdbAnchor = new FakeElement("a");
  imdbAnchor.className = "icon";
  imdbAnchor.href = "https://www.imdb.com/title/tt1630029/";
  const imdbRatingValue = new FakeElement("span");
  imdbRatingValue.textContent = "7.5";
  imdbRatingRow.appendChild(imdbAnchor);
  imdbRatingRow.appendChild(imdbRatingValue);
  bottomInfo.appendChild(imdbRatingRow);

  movieInfo.appendChild(bottomInfo);

  const posterDownloadBtn = new FakeElement("a");
  posterDownloadBtn.className = "torrent-modal-download button-green-download2-big";

  const fakeDocument = {
    createElement(tag) {
      return new FakeElement(tag);
    },
    importNode(node) {
      return node;
    },
    querySelector(selector) {
      if (selector === "#movie-info") return movieInfo;
      if (selector === ".ytsma-groups-host") return movieInfo.querySelector(".ytsma-groups-host");
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "#movie-poster a.torrent-modal-download") return [posterDownloadBtn];
      if (selector === "#movie-info > p.hidden-xs.hidden-sm" || selector === "#movie-info > p") return [desktopP];
      if (selector === "#movie-info a[href*='imdb.com/title/']") {
        return movieInfo.querySelectorAll("a[href*='imdb.com/title/']");
      }
      return [];
    }
  };

  class FakeDOMParser {
    parseFromString() {
      return { documentElement: new FakeElement("svg") };
    }
  }

  const fakeFetch = async () => {
    apiCallCount += 1;
    if (!apiResponse) {
      return { ok: false, status: 500 };
    }
    return {
      ok: true,
      async json() {
        return apiResponse;
      }
    };
  };

  const context = vm.createContext({
    window: {
      DOMParser: FakeDOMParser,
      location: { origin: "https://yts.pw" },
      fetch: fakeFetch,
      setTimeout: () => 1,
      clearTimeout: () => {},
      AbortController,
      YTSMA: {
        platform: { browserApi: fakeBrowserApi }
      }
    },
    document: fakeDocument,
    URLSearchParams,
    encodeURIComponent,
    setTimeout: () => 1,
    clearTimeout: () => {},
    Set,
    Map,
    Array,
    String,
    Object,
    Number,
    Boolean,
    Math,
    parseInt,
    parseFloat,
    console
  });

  vm.runInContext(CONSTANTS_SOURCE, context, { filename: "core/constants.js" });
  vm.runInContext(SETTINGS_SOURCE, context, { filename: "core/settings.js" });
  vm.runInContext(MAGNET_SOURCE, context, { filename: "core/magnet.js" });
  vm.runInContext(PARSER_SOURCE, context, { filename: "core/parser.js" });
  vm.runInContext(API_SOURCE, context, { filename: "core/api.js" });

  // Override DOM extractor with deterministic fixture data
  context.window.YTSMA.core.parser.extractMoviePageData = () => pageData;

  vm.runInContext(INJECTOR_SOURCE, context, { filename: "ui/injector.js" });

  return {
    injector: context.window.YTSMA.ui.injector,
    document: fakeDocument,
    movieInfo,
    desktopP,
    emNode,
    native3dA,
    native1080A,
    native2160A,
    brNode,
    subtitlesA,
    imdbRatingRow,
    imdbAnchor,
    posterDownloadBtn,
    getClipboard: () => clipboardBuffer,
    setClipboard: (v) => { clipboardBuffer = v; },
    getApiCallCount: () => apiCallCount
  };
}

const SAMPLE_PAGE_DATA = {
  movieId: 50203,
  title: "Avatar: The Way of Water",
  year: 2022,
  trackers: ["udp://tracker.opentrackr.org:1337/announce"],
  torrents: [
    {
      hash: "347ECF8C4C01477014229AA4C6690DD0298AED3B",
      quality: "3D",
      is3D: true,
      type: "bluray",
      typeLabel: "BluRay",
      videoCodec: "",
      bitDepth: "",
      audioChannels: "",
      isRepack: false,
      size: "3.67 GB",
      sizeBytes: 3940632494,
      seeds: null,
      peers: null,
      dateUploaded: "",
      torrentUrl: "https://yts.pw/torrent/download/347ECF8C4C01477014229AA4C6690DD0298AED3B",
      displayName: "Avatar: The Way of Water (2022) [3D] [YTS]",
      trackers: ["udp://tracker.opentrackr.org:1337/announce"]
    },
    {
      hash: "FECC1D64E482445C20776A3D0ACC71C5D8D4FD36",
      quality: "1080p",
      is3D: false,
      type: "bluray",
      typeLabel: "BluRay",
      videoCodec: "",
      bitDepth: "",
      audioChannels: "",
      isRepack: false,
      size: "3.55 GB",
      sizeBytes: 3811783475,
      seeds: null,
      peers: null,
      dateUploaded: "",
      torrentUrl: "https://yts.pw/torrent/download/FECC1D64E482445C20776A3D0ACC71C5D8D4FD36",
      displayName: "Avatar: The Way of Water (2022) [1080p] [YTS]",
      trackers: ["udp://tracker.opentrackr.org:1337/announce"]
    },
    {
      hash: "C9F2620B2183B14806F19B51924BC94B004EB1E4",
      quality: "2160p",
      is3D: false,
      type: "web",
      typeLabel: "WEB",
      videoCodec: "x265",
      bitDepth: "10",
      audioChannels: "",
      isRepack: false,
      size: "8.59 GB",
      sizeBytes: 9223442000,
      seeds: null,
      peers: null,
      dateUploaded: "",
      torrentUrl: "https://yts.pw/torrent/download/C9F2620B2183B14806F19B51924BC94B004EB1E4",
      displayName: "Avatar: The Way of Water (2022) [2160p] [YTS]",
      trackers: ["udp://tracker.opentrackr.org:1337/announce"]
    }
  ]
};

test("init integrates icon groups directly into native quality buttons, sorts highest-to-lowest with 3D separated, hydrates API data, and is idempotent", async () => {
  const harness = createHarness({
    pageData: SAMPLE_PAGE_DATA,
    apiResponse: {
      status: "ok",
      data: {
        movie: {
          id: 50203,
          runtime: 192,
          mpa_rating: "PG-13",
          torrents: [
            { hash: "C9F2620B2183B14806F19B51924BC94B004EB1E4", quality: "2160p", type: "web", video_codec: "x265", bit_depth: "10", audio_channels: "5.1", seeds: 100, peers: 40, size: "8.59 GB", size_bytes: 9223442000, date_uploaded: "2023-06-12" },
            { hash: "FECC1D64E482445C20776A3D0ACC71C5D8D4FD36", quality: "1080p", type: "bluray", video_codec: "x264", bit_depth: "8", audio_channels: "5.1", seeds: 92, peers: 14, size: "3.55 GB", size_bytes: 3811783475, date_uploaded: "2023-06-12" },
            { hash: "347ECF8C4C01477014229AA4C6690DD0298AED3B", quality: "3D", type: "bluray", video_codec: "x264", bit_depth: "8", audio_channels: "5.1", seeds: 31, peers: 18, size: "3.67 GB", size_bytes: 3940632494, date_uploaded: "2023-11-16" }
          ]
        }
      }
    }
  });

  const first = await harness.injector.init();
  assert.equal(first, true);
  assert.equal(harness.getApiCallCount(), 1);

  // Groups host is mounted directly inside YTS's existing desktop "Available in:" paragraph
  const host = harness.desktopP.querySelector(".ytsma-groups-host");
  assert.ok(host);

  // Single shared status text & movie meta populated from API
  assert.equal(harness.movieInfo.querySelectorAll(".ytsma-status-text").length, 1);
  assert.equal(harness.movieInfo.querySelector(".ytsma-movie-meta").textContent, "3h 12m · PG-13");

  // Sorted highest -> lowest standard qualities, followed by divider and 3D group
  const groups = host.querySelectorAll(".ytsma-group");
  assert.deepEqual(
    groups.map((g) => g.getAttribute("data-quality")),
    ["2160p", "1080p", "3D"]
  );
  assert.equal(host.querySelectorAll(".ytsma-3d-divider").length, 1);
  assert.equal(host.querySelectorAll(".ytsma-group-3d").length, 1);

  // Original native <a> elements are reused directly inside their connected pill groups
  assert.equal(groups[0].querySelector(".ytsma-quality-link"), harness.native2160A);
  assert.equal(groups[1].querySelector(".ytsma-quality-link"), harness.native1080A);
  assert.equal(groups[2].querySelector(".ytsma-quality-link"), harness.native3dA);

  // Labels preserved cleanly even after API re-render
  assert.deepEqual(
    groups.map((g) => g.querySelector(".ytsma-quality-label").textContent),
    ["2160p.WEB.x265", "1080p.BluRay", "3D.BluRay"]
  );

  // Connected 3-icon groups (Magnet, Copy, Append) attached to each quality button
  assert.equal(host.querySelectorAll(".ytsma-icon-group").length, 3);
  assert.equal(host.querySelectorAll(".ytsma-btn-magnet").length, 3);
  assert.equal(host.querySelectorAll(".ytsma-btn-copy").length, 3);
  assert.equal(host.querySelectorAll(".ytsma-btn-append").length, 3);

  // Inline API seeder health rendered
  assert.equal(host.querySelectorAll(".ytsma-inline-health").length, 3);

  // Download Subtitles remains untouched inside desktopP
  assert.equal(harness.subtitlesA.parentNode, harness.desktopP);
  assert.equal(harness.subtitlesA.classList.contains("ytsma-hidden-native"), false);

  // Idempotent on second run
  const second = await harness.injector.init();
  assert.equal(second, false);
});

test("disabling enableApiEnrichment skips all API network calls", async () => {
  const harness = createHarness({
    pageData: SAMPLE_PAGE_DATA,
    settingsOverrides: { enableApiEnrichment: false }
  });

  const ok = await harness.injector.init();
  assert.equal(ok, true);
  assert.equal(harness.getApiCallCount(), 0);

  assert.equal(harness.desktopP.querySelectorAll(".ytsma-inline-health").length, 0);
  assert.equal(harness.movieInfo.querySelector(".ytsma-movie-meta").textContent, "");
});

test("hideNativeDownloads hides poster modal button while keeping integrated quality buttons and Subtitles visible", async () => {
  const harness = createHarness({
    pageData: SAMPLE_PAGE_DATA,
    settingsOverrides: {
      hideNativeDownloads: true,
      enableApiEnrichment: false
    }
  });

  await harness.injector.init();

  assert.equal(harness.posterDownloadBtn.classList.contains("ytsma-hidden-native"), true);
  assert.equal(harness.emNode.classList.contains("ytsma-hidden-native"), false);
  assert.equal(harness.native1080A.classList.contains("ytsma-hidden-native"), false);
  assert.equal(harness.subtitlesA.classList.contains("ytsma-hidden-native"), false);
  assert.equal(harness.desktopP.classList.contains("ytsma-hidden-native"), false);
});

test("copy and append across quality pill groups share one status text and detect duplicates", async () => {
  const harness = createHarness({
    pageData: SAMPLE_PAGE_DATA,
    settingsOverrides: { enableApiEnrichment: false }
  });
  const controller = harness.injector.mountInlineController(harness.document, SAMPLE_PAGE_DATA, {
    showTorrentButton: true,
    showFileSize: true,
    showCodecAudio: true,
    enableApiEnrichment: false,
    showSeedsPeers: false,
    showMovieMeta: false,
    showUploadTooltip: false
  });

  const groups = controller.getGroups();
  assert.equal(groups.length, 3);

  // Copy highest quality (2160p WEB x265)
  await groups[0].copyButton.dispatchClick();
  assert.equal(harness.getClipboard(), groups[0].magnetLink);
  assert.equal(controller.statusText.textContent, "Copied 2160p WEB x265!");

  // Duplicate check on same quality
  await groups[0].appendButton.dispatchClick();
  assert.equal(controller.statusText.textContent, "Duplicate!");

  // Append second quality (1080p BluRay)
  await groups[1].appendButton.dispatchClick();
  assert.equal(harness.getClipboard(), `${groups[0].magnetLink}\n${groups[1].magnetLink}`);
  assert.equal(controller.statusText.textContent, "Appended 1080p BluRay!");
});

test("showTorrentButton=false turns quality links into direct magnet links with Copy and Append icons attached", async () => {
  const harness = createHarness({
    pageData: SAMPLE_PAGE_DATA,
    settingsOverrides: {
      enableApiEnrichment: false,
      showTorrentButton: false
    }
  });

  await harness.injector.init();
  const host = harness.desktopP.querySelector(".ytsma-groups-host");
  const qualityLinks = host.querySelectorAll(".ytsma-quality-link");

  assert.equal(qualityLinks.length, 3);
  qualityLinks.forEach((link) => {
    assert.ok(link.href.startsWith("magnet:?xt=urn:btih:"));
  });

  // No separate magnet icon button needed; only Copy + Append remain attached
  assert.equal(host.querySelectorAll(".ytsma-btn-magnet").length, 0);
  assert.equal(host.querySelectorAll(".ytsma-icon-btn").length, 6);
});

test("init injects IMDb Parents Guide link beside the IMDb rating button and stays idempotent", async () => {
  const harness = createHarness({
    pageData: SAMPLE_PAGE_DATA,
    settingsOverrides: { enableApiEnrichment: false }
  });

  await harness.injector.init();

  const guideLinks = harness.imdbRatingRow.querySelectorAll(".ytsma-parents-guide-link");
  assert.equal(guideLinks.length, 1);
  assert.equal(guideLinks[0].href, "https://www.imdb.com/title/tt1630029/parentalguide");
  assert.equal(guideLinks[0].getAttribute("target"), "_blank");
  assert.equal(guideLinks[0].getAttribute("rel"), "noopener noreferrer");

  // Calling injectParentsGuideLinks again does not duplicate the link
  const secondRun = harness.injector.injectParentsGuideLinks(harness.document);
  assert.equal(secondRun.length, 0);
  assert.equal(harness.imdbRatingRow.querySelectorAll(".ytsma-parents-guide-link").length, 1);
});

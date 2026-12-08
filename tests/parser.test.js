const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CONSTANTS_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "constants.js"), "utf8");
const MAGNET_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "magnet.js"), "utf8");
const PARSER_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "parser.js"), "utf8");

function loadParserModule() {
  const context = vm.createContext({
    window: {},
    URLSearchParams,
    encodeURIComponent,
    Set,
    Map,
    Array,
    String,
    Object,
    Number,
    Boolean,
    Math,
    parseInt,
    parseFloat
  });

  vm.runInContext(CONSTANTS_SOURCE, context, { filename: "core/constants.js" });
  vm.runInContext(MAGNET_SOURCE, context, { filename: "core/magnet.js" });
  vm.runInContext(PARSER_SOURCE, context, { filename: "core/parser.js" });

  return {
    constants: context.window.YTSMA.core.constants,
    parser: context.window.YTSMA.core.parser
  };
}

function createModalTorrentNode({ quality, sourceText, sizeText, hash, trackers = [] }) {
  const trQuery = trackers.map((t) => `&tr=${encodeURIComponent(t)}`).join("");
  const magnetHref = `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(`Avatar (2022) [${quality}] [YTS]`)}&dk=token123${trQuery}`;
  const torrentHref = `https://yts.pw/torrent/download/${hash}`;

  const magnetAnchor = {
    href: magnetHref,
    getAttribute(name) { return name === "href" ? magnetHref : null; }
  };
  const torrentAnchor = {
    href: torrentHref,
    getAttribute(name) { return name === "href" ? torrentHref : null; }
  };
  const qualitySpan = { textContent: quality };
  const pNodes = [
    { textContent: sourceText },
    { textContent: sizeText }
  ];

  return {
    querySelector(selector) {
      if (selector.includes("magnet")) return magnetAnchor;
      if (selector.includes("download-torrent") || selector.includes("/torrent/download/")) return torrentAnchor;
      if (selector.includes("modal-quality")) return qualitySpan;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "p.quality-size") return pNodes;
      return [];
    }
  };
}

function createMockDocument({ movieId = "50203", title = "Avatar: The Way of Water", year = "2022", modalNodes = [], fallbackLinks = [] } = {}) {
  const movieInfoNode = {
    getAttribute(name) { return name === "data-movie-id" ? movieId : null; }
  };
  const titleNode = { textContent: title };
  const yearNode = { textContent: year };

  const mapAll = {
    "#movie-info": [movieInfoNode],
    "#movie-info h1": [titleNode],
    "#movie-info h2": [yearNode],
    ".modal-download .modal-torrent": modalNodes,
    ".modal-torrent": modalNodes,
    "#movie-info a[href*='/torrent/download/']": fallbackLinks
  };

  return {
    querySelector(selector) {
      const list = mapAll[selector] || [];
      return list[0] || null;
    },
    querySelectorAll(selector) {
      return mapAll[selector] || [];
    }
  };
}

test("extractMoviePageData parses movie_id, title, year, and modal torrents with trackers", () => {
  const { parser } = loadParserModule();
  const modalNodes = [
    createModalTorrentNode({
      quality: "3D",
      sourceText: "BluRay ",
      sizeText: "3.67 GB",
      hash: "347ECF8C4C01477014229AA4C6690DD0298AED3B",
      trackers: ["udp://tracker.opentrackr.org:1337/announce"]
    }),
    createModalTorrentNode({
      quality: "2160p",
      sourceText: "WEB.x265.10bit",
      sizeText: "8.59 GB",
      hash: "C9F2620B2183B14806F19B51924BC94B004EB1E4",
      trackers: ["udp://tracker.opentrackr.org:1337/announce"]
    })
  ];

  const doc = createMockDocument({ modalNodes });
  const data = parser.extractMoviePageData(doc, "https://yts.pw");

  assert.equal(data.movieId, 50203);
  assert.equal(data.title, "Avatar: The Way of Water");
  assert.equal(data.year, 2022);
  assert.equal(data.torrents.length, 2);

  const uhd = data.torrents.find((t) => t.quality === "2160p");
  assert.equal(uhd.type, "web");
  assert.equal(uhd.typeLabel, "WEB");
  assert.equal(uhd.videoCodec, "x265");
  assert.equal(uhd.bitDepth, "10");
  assert.equal(uhd.size, "8.59 GB");
  assert.equal(uhd.torrentUrl, "https://yts.pw/torrent/download/C9F2620B2183B14806F19B51924BC94B004EB1E4");
  assert.deepEqual(Array.from(uhd.trackers), ["udp://tracker.opentrackr.org:1337/announce"]);
});

test("groupAndSortTorrents separates 3D and sorts standard qualities highest-to-lowest with x265 preferred over x264", () => {
  const { parser } = loadParserModule();
  const input = [
    { hash: "1111111111111111111111111111111111111111", quality: "720p", type: "web", typeLabel: "WEB", videoCodec: "x264", bitDepth: "8", sizeBytes: 1000 },
    { hash: "2222222222222222222222222222222222222222", quality: "3D", type: "bluray", typeLabel: "BluRay", videoCodec: "x264", bitDepth: "8", sizeBytes: 3600 },
    { hash: "3333333333333333333333333333333333333333", quality: "1080p", type: "web", typeLabel: "WEB", videoCodec: "x264", bitDepth: "8", sizeBytes: 3500 },
    { hash: "4444444444444444444444444444444444444444", quality: "1080p", type: "web", typeLabel: "WEB", videoCodec: "x265", bitDepth: "10", sizeBytes: 3200 },
    { hash: "5555555555555555555555555555555555555555", quality: "1080p", type: "bluray", typeLabel: "BluRay", videoCodec: "x264", bitDepth: "8", sizeBytes: 3600 },
    { hash: "6666666666666666666666666666666666666666", quality: "2160p", type: "web", typeLabel: "WEB", videoCodec: "x265", bitDepth: "10", sizeBytes: 8500 },
    { hash: "7777777777777777777777777777777777777777", quality: "720p", type: "bluray", typeLabel: "BluRay", videoCodec: "x264", bitDepth: "8", sizeBytes: 1700 },
    { hash: "8888888888888888888888888888888888888888", quality: "3D", type: "web", typeLabel: "WEB", videoCodec: "x264", bitDepth: "8", sizeBytes: 3400 }
  ];

  const grouped = parser.groupAndSortTorrents(input);

  assert.deepEqual(
    Array.from(grouped.standard.map((t) => `${t.quality} ${t.typeLabel} ${t.videoCodec}`)),
    [
      "2160p WEB x265",
      "1080p BluRay x264",
      "1080p WEB x265",
      "1080p WEB x264",
      "720p BluRay x264",
      "720p WEB x264"
    ]
  );

  assert.deepEqual(
    Array.from(grouped.threeD.map((t) => `${t.quality} ${t.typeLabel}`)),
    [
      "3D BluRay",
      "3D WEB"
    ]
  );
});

test("parseSizeToBytes ignores codec bit-depth tokens like 10bit", () => {
  const { parser } = loadParserModule();
  assert.equal(parser.parseSizeToBytes("WEB.x265.10bit"), 0);
  assert.equal(parser.parseSizeToBytes("8.59 GB") > 0, true);
});

test("extractMoviePageData falls back to native torrent download links when modal is absent", () => {
  const { parser, constants } = loadParserModule();
  const fallbackLinks = [
    {
      href: "https://yts.pw/torrent/download/FECC1D64E482445C20776A3D0ACC71C5D8D4FD36",
      textContent: "1080p.BluRay.BluRay",
      getAttribute(name) {
        if (name === "href") return this.href;
        if (name === "title") return "Download Movie 1080p Torrent";
        return null;
      }
    }
  ];

  const doc = createMockDocument({ modalNodes: [], fallbackLinks });
  const data = parser.extractMoviePageData(doc, "https://yts.pw");

  assert.equal(data.torrents.length, 1);
  assert.equal(data.torrents[0].quality, "1080p");
  assert.equal(data.torrents[0].typeLabel, "BluRay");
  assert.equal(data.torrents[0].trackers.length, constants.DEFAULT_TRACKERS.length);
});

test("extractImdbId and buildImdbParentsGuideUrl normalize IMDb URLs and IDs", () => {
  const { parser } = loadParserModule();

  assert.equal(parser.extractImdbId("https://www.imdb.com/title/tt1630029/"), "tt1630029");
  assert.equal(parser.extractImdbId("https://m.imdb.com/title/TT0111161/?ref_=nv_sr_1"), "tt0111161");
  assert.equal(parser.extractImdbId("tt1630029"), "tt1630029");
  assert.equal(parser.extractImdbId("not-an-imdb-id"), "");

  assert.equal(
    parser.buildImdbParentsGuideUrl("https://www.imdb.com/title/tt1630029/"),
    "https://www.imdb.com/title/tt1630029/parentalguide"
  );
  assert.equal(
    parser.buildImdbParentsGuideUrl("TT0111161"),
    "https://www.imdb.com/title/tt0111161/parentalguide"
  );
  assert.equal(parser.buildImdbParentsGuideUrl(""), "");
});

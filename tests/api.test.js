const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CONSTANTS_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "constants.js"), "utf8");
const MAGNET_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "magnet.js"), "utf8");
const PARSER_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "parser.js"), "utf8");
const API_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "api.js"), "utf8");

function loadApiModule() {
  const context = vm.createContext({
    window: {
      setTimeout,
      clearTimeout,
      AbortController
    },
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
  vm.runInContext(API_SOURCE, context, { filename: "core/api.js" });

  return {
    constants: context.window.YTSMA.core.constants,
    api: context.window.YTSMA.core.api
  };
}

test("buildApiUrls respects auto, origin, and accel endpoint strategies", () => {
  const { api } = loadApiModule();

  assert.deepEqual(
    Array.from(api.buildApiUrls(50203, { origin: "https://yts.pw", apiSource: "auto" })),
    [
      "https://yts.pw/api/v2/movie_details.json?movie_id=50203",
      "https://movies-api.accel.li/api/v2/movie_details.json?movie_id=50203"
    ]
  );

  assert.deepEqual(
    Array.from(api.buildApiUrls(50203, { origin: "https://yts.pw", apiSource: "origin" })),
    ["https://yts.pw/api/v2/movie_details.json?movie_id=50203"]
  );

  assert.deepEqual(
    Array.from(api.buildApiUrls(50203, { origin: "https://yts.pw", apiSource: "accel" })),
    ["https://movies-api.accel.li/api/v2/movie_details.json?movie_id=50203"]
  );
});

test("fetchMovieDetails falls back to movies-api.accel.li when origin API fails", async () => {
  const { api } = loadApiModule();
  const attempted = [];

  const mockFetch = async (url) => {
    attempted.push(url);
    if (url.startsWith("https://yts.pw")) {
      return { ok: false, status: 503 };
    }
    return {
      ok: true,
      async json() {
        return {
          status: "ok",
          data: {
            movie: {
              id: 50203,
              title: "Avatar: The Way of Water",
              year: 2022,
              runtime: 192,
              mpa_rating: "PG-13",
              torrents: [
                {
                  hash: "C9F2620B2183B14806F19B51924BC94B004EB1E4",
                  quality: "2160p",
                  type: "web",
                  video_codec: "x265",
                  bit_depth: "10",
                  audio_channels: "5.1",
                  is_repack: "1",
                  seeds: 100,
                  peers: 40,
                  size: "8.59 GB",
                  size_bytes: 9223442000,
                  date_uploaded: "2023-06-12 16:00:00"
                }
              ]
            }
          }
        };
      }
    };
  };

  const result = await api.fetchMovieDetails(50203, {
    origin: "https://yts.pw",
    apiSource: "auto",
    fetchImpl: mockFetch
  });

  assert.equal(attempted.length, 2);
  assert.equal(result.runtime, 192);
  assert.equal(result.mpaRating, "PG-13");
  assert.equal(result.torrents.length, 1);
  assert.equal(result.torrents[0].isRepack, true);
  assert.equal(result.torrents[0].seeds, 100);
});

test("mergeApiData enriches DOM torrents by hash and appends API-only torrents", () => {
  const { api } = loadApiModule();
  const domData = {
    movieId: 50203,
    title: "Avatar: The Way of Water",
    year: 2022,
    trackers: ["udp://tracker.opentrackr.org:1337/announce"],
    torrents: [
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
      }
    ]
  };

  const apiMovie = {
    id: 50203,
    title: "Avatar: The Way of Water",
    year: 2022,
    runtime: 192,
    mpaRating: "PG-13",
    language: "en",
    imdbCode: "tt1630029",
    rating: 7.5,
    torrents: [
      {
        hash: "FECC1D64E482445C20776A3D0ACC71C5D8D4FD36",
        quality: "1080p",
        is3D: false,
        type: "bluray",
        typeLabel: "BluRay",
        videoCodec: "x264",
        bitDepth: "8",
        audioChannels: "5.1",
        isRepack: false,
        size: "3.55 GB",
        sizeBytes: 3811783475,
        seeds: 100,
        peers: 14,
        dateUploaded: "2023-06-12 15:39:48",
        torrentUrl: "https://yts.pw/torrent/download/FECC1D64E482445C20776A3D0ACC71C5D8D4FD36"
      },
      {
        hash: "C9F2620B2183B14806F19B51924BC94B004EB1E4",
        quality: "2160p",
        is3D: false,
        type: "web",
        typeLabel: "WEB",
        videoCodec: "x265",
        bitDepth: "10",
        audioChannels: "5.1",
        isRepack: false,
        size: "8.59 GB",
        sizeBytes: 9223442000,
        seeds: 100,
        peers: 40,
        dateUploaded: "2023-06-12 16:00:00",
        torrentUrl: "https://yts.pw/torrent/download/C9F2620B2183B14806F19B51924BC94B004EB1E4"
      }
    ]
  };

  const merged = api.mergeApiData(domData, apiMovie, "https://yts.pw");
  assert.equal(merged.torrents.length, 2);
  assert.equal(merged.movieMeta.runtime, 192);
  assert.equal(merged.movieMeta.mpaRating, "PG-13");

  const hd = merged.torrents.find((t) => t.hash === "FECC1D64E482445C20776A3D0ACC71C5D8D4FD36");
  assert.equal(hd.videoCodec, "x264");
  assert.equal(hd.audioChannels, "5.1");
  assert.equal(hd.seeds, 100);

  const uhd = merged.torrents.find((t) => t.hash === "C9F2620B2183B14806F19B51924BC94B004EB1E4");
  assert.deepEqual(Array.from(uhd.trackers), ["udp://tracker.opentrackr.org:1337/announce"]);
});

test("formatRuntime formats hours and minutes cleanly", () => {
  const { api } = loadApiModule();
  assert.equal(api.formatRuntime(192), "3h 12m");
  assert.equal(api.formatRuntime(120), "2h");
  assert.equal(api.formatRuntime(45), "45m");
  assert.equal(api.formatRuntime(0), "");
});

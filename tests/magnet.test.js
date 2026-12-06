const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CONSTANTS_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "constants.js"), "utf8");
const MAGNET_SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "core", "magnet.js"), "utf8");

function loadMagnetModule() {
  const context = vm.createContext({
    window: {},
    URLSearchParams,
    encodeURIComponent,
    Set,
    Array,
    String,
    Object
  });

  vm.runInContext(CONSTANTS_SOURCE, context, { filename: "core/constants.js" });
  vm.runInContext(MAGNET_SOURCE, context, { filename: "core/magnet.js" });

  return {
    constants: context.window.YTSMA.core.constants,
    magnet: context.window.YTSMA.core.magnet
  };
}

test("buildMagnetLink uppercases infohash, encodes title and trackers, and deduplicates trackers", () => {
  const { magnet } = loadMagnetModule();
  const hash = "c9f2620b2183b14806f19b51924bc94b004eb1e4";
  const link = magnet.buildMagnetLink({
    hash: `  ${hash}  `,
    title: "Avatar: The Way of Water (2022) [2160p]",
    trackers: [
      "udp://tracker.opentrackr.org:1337/announce",
      "UDP://tracker.opentrackr.org:1337/announce",
      "https://tracker.moeblog.cn:443/announce",
      "invalid-tracker",
      ""
    ]
  });

  assert.equal(
    link,
    `magnet:?xt=urn:btih:${hash.toUpperCase()}`
      + `&dn=${encodeURIComponent("Avatar: The Way of Water (2022) [2160p]")}`
      + `&tr=${encodeURIComponent("udp://tracker.opentrackr.org:1337/announce")}`
      + `&tr=${encodeURIComponent("https://tracker.moeblog.cn:443/announce")}`
  );
});

test("parseMagnetLink strips YTS dk tracking parameter and preserves clean fields", () => {
  const { magnet } = loadMagnetModule();
  const hash = "347ECF8C4C01477014229AA4C6690DD0298AED3B";
  const uri = `magnet:?xt=urn:btih:${hash}`
    + "&dn=Avatar%3A+The+Way+of+Water+%282022%29+%5B3D%5D+%5BYTS.GG%5D"
    + "&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce"
    + "&dk=nEOjxNk6YJGEBiFKnxmO-mIeNEdB89JT1pPGve93ZYjGfZxH4Eg"
    + "&tr=https%3A%2F%2Ftracker.zhuqiy.com%3A443%2Fannounce";

  const parsed = magnet.parseMagnetLink(uri);
  assert.deepEqual(JSON.parse(JSON.stringify(parsed)), {
    hash,
    title: "Avatar: The Way of Water (2022) [3D] [YTS.GG]",
    trackers: [
      "udp://tracker.opentrackr.org:1337/announce",
      "https://tracker.zhuqiy.com:443/announce"
    ]
  });

  const rebuilt = magnet.buildMagnetLink(parsed);
  assert.equal(rebuilt.includes("dk="), false);
});

test("isValidInfoHash validates 40-char hex and 32-char base32 hashes", () => {
  const { magnet } = loadMagnetModule();
  assert.equal(magnet.isValidInfoHash("FECC1D64E482445C20776A3D0ACC71C5D8D4FD36"), true);
  assert.equal(magnet.isValidInfoHash("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"), true);
  assert.equal(magnet.isValidInfoHash("short"), false);
  assert.equal(magnet.isValidInfoHash(""), false);
});

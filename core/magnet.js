(function (global) {
  const YTSMA = global.YTSMA = global.YTSMA || {};
  YTSMA.core = YTSMA.core || {};

  const constants = YTSMA.core.constants;

  if (!constants) {
    throw new Error("YTSMA: core/constants.js must be loaded before core/magnet.js");
  }

  const HEX_INFO_HASH_PATTERN = /^[a-fA-F0-9]{40}$/;
  const BASE32_INFO_HASH_PATTERN = /^[a-zA-Z2-7]{32}$/;
  const TRACKER_URL_PATTERN = /^(?:udp|https?|wss?):\/\/\S+$/i;

  function isValidInfoHash(value) {
    const trimmed = String(value || "").trim();
    return HEX_INFO_HASH_PATTERN.test(trimmed) || BASE32_INFO_HASH_PATTERN.test(trimmed);
  }

  function normalizeInfoHash(value) {
    const trimmed = String(value || "").trim();
    if (!isValidInfoHash(trimmed)) {
      return "";
    }
    return trimmed.toUpperCase();
  }

  function normalizeTrackers(trackers) {
    if (!Array.isArray(trackers)) {
      return [];
    }

    const seen = new Set();
    const normalized = [];

    trackers.forEach((raw) => {
      const value = String(raw || "").trim();
      if (!value || !TRACKER_URL_PATTERN.test(value)) {
        return;
      }

      const dedupeKey = value.toLowerCase();
      if (seen.has(dedupeKey)) {
        return;
      }

      seen.add(dedupeKey);
      normalized.push(value);
    });

    return normalized;
  }

  function normalizeMetadata(metadata) {
    const source = metadata || {};
    const hash = normalizeInfoHash(source.hash);
    const title = String(source.title || constants.TITLE_FALLBACK).trim() || constants.TITLE_FALLBACK;
    const trackers = normalizeTrackers(source.trackers);

    return { hash, title, trackers };
  }

  function parseMagnetLink(uri) {
    const raw = String(uri || "").trim();
    if (!raw.toLowerCase().startsWith("magnet:?")) {
      return null;
    }

    const queryString = raw.slice(raw.indexOf("?") + 1);
    const params = new URLSearchParams(queryString);
    const xtValues = params.getAll("xt");
    let hash = "";

    for (const xt of xtValues) {
      const match = /^urn:btih:([a-zA-Z0-9]+)$/i.exec(String(xt || "").trim());
      if (match && isValidInfoHash(match[1])) {
        hash = normalizeInfoHash(match[1]);
        break;
      }
    }

    if (!hash) {
      return null;
    }

    // Intentionally extract only standard BEP-0009 fields (xt, dn, tr),
    // automatically stripping YTS's non-standard `dk=` tracking parameter.
    const title = params.get("dn") || constants.TITLE_FALLBACK;
    const trackers = params.getAll("tr");

    return normalizeMetadata({ hash, title, trackers });
  }

  function buildMagnetLink(metadata) {
    const normalized = normalizeMetadata(metadata);
    const base = `${constants.MAGNET_URI_SCHEME}${normalized.hash}&dn=${encodeURIComponent(normalized.title)}`;
    const tr = normalized.trackers.length > 0
      ? normalized.trackers.map((tracker) => `&tr=${encodeURIComponent(tracker)}`).join("")
      : "";
    return base + tr;
  }

  YTSMA.core.magnet = {
    isValidInfoHash,
    normalizeInfoHash,
    normalizeTrackers,
    normalizeMetadata,
    parseMagnetLink,
    buildMagnetLink
  };
})(window);

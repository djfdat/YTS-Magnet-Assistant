(function (global) {
  const YTSMA = global.YTSMA = global.YTSMA || {};
  YTSMA.core = YTSMA.core || {};

  const constants = YTSMA.core.constants;
  const magnet = YTSMA.core.magnet;

  if (!constants || !magnet) {
    throw new Error("YTSMA: core/constants.js and core/magnet.js must be loaded before core/parser.js");
  }

  const TORRENT_HASH_URL_REGEX = /\/torrent\/download\/([a-fA-F0-9]{40}|[a-zA-Z2-7]{32})/i;
  const IMDB_ID_REGEX = /\b(tt\d{5,})\b/i;
  const FILE_SIZE_REGEX = /\b(\d+(?:\.\d+)?)\s*(B|KB|MB|GB|TB)\b/i;
  const QUALITY_REGEX = /\b(2160p|1440p|1080p|720p|480p|3D)\b/i;

  const SIZE_MULTIPLIERS = {
    B: 1,
    KB: 1024,
    MB: 1024 ** 2,
    GB: 1024 ** 3,
    TB: 1024 ** 4
  };

  function queryFirst(root, selectors) {
    for (const selector of selectors) {
      const node = root.querySelector(selector);
      if (node) {
        return node;
      }
    }
    return null;
  }

  function queryAll(root, selectors) {
    const seen = new Set();
    const nodes = [];
    selectors.forEach((selector) => {
      root.querySelectorAll(selector).forEach((node) => {
        if (!seen.has(node)) {
          seen.add(node);
          nodes.push(node);
        }
      });
    });
    return nodes;
  }

  function parseSizeToBytes(sizeText) {
    const match = FILE_SIZE_REGEX.exec(String(sizeText || ""));
    if (!match) {
      return 0;
    }
    const numeric = parseFloat(match[1]);
    const unit = match[2].toUpperCase();
    return Number.isFinite(numeric) && SIZE_MULTIPLIERS[unit]
      ? Math.round(numeric * SIZE_MULTIPLIERS[unit])
      : 0;
  }

  function normalizeQuality(rawQuality) {
    const text = String(rawQuality || "").trim();
    if (/^3d$/i.test(text)) {
      return "3D";
    }
    const resMatch = /^(\d{3,4})p$/i.exec(text);
    if (resMatch) {
      return `${resMatch[1]}p`;
    }
    const embedded = QUALITY_REGEX.exec(text);
    if (embedded) {
      return /^3d$/i.test(embedded[1]) ? "3D" : embedded[1].toLowerCase();
    }
    return text || "Unknown";
  }

  function normalizeSourceType(rawText) {
    const text = String(rawText || "").toLowerCase();
    if (text.includes("bluray") || text.includes("blu-ray") || /\bblu\b/.test(text)) {
      return { key: "bluray", label: "BluRay" };
    }
    if (text.includes("web-dl") || text.includes("webdl")) {
      return { key: "web", label: "WEB" };
    }
    if (text.includes("webrip")) {
      return { key: "webrip", label: "WEBRip" };
    }
    if (text.includes("web")) {
      return { key: "web", label: "WEB" };
    }
    if (text.includes("hdrip")) {
      return { key: "hdrip", label: "HDRip" };
    }
    if (text.includes("dvdrip") || text.includes("dvd")) {
      return { key: "dvdrip", label: "DVDRip" };
    }
    return { key: "", label: "" };
  }

  function normalizeCodec(rawText) {
    const text = String(rawText || "").toLowerCase();
    if (text.includes("av1")) {
      return "AV1";
    }
    if (text.includes("x265") || text.includes("h265") || text.includes("h.265") || text.includes("hevc")) {
      return "x265";
    }
    if (text.includes("x264") || text.includes("h264") || text.includes("h.264") || text.includes("avc")) {
      return "x264";
    }
    return "";
  }

  function normalizeBitDepth(rawText) {
    const match = /(\d{1,2})\s*-?\s*bit/i.exec(String(rawText || ""));
    if (match) {
      return match[1];
    }
    const plain = /^\s*(8|10|12)\s*$/.exec(String(rawText || ""));
    return plain ? plain[1] : "";
  }

  function parseAudioScore(audioChannels) {
    const match = /(\d+)\.(\d+)/.exec(String(audioChannels || ""));
    if (!match) {
      return 0;
    }
    return (parseInt(match[1], 10) * 10) + parseInt(match[2], 10);
  }

  function getResolutionRank(quality) {
    const match = /^(\d{3,4})p$/i.exec(String(quality || "").trim());
    if (match) {
      return parseInt(match[1], 10);
    }
    return 0;
  }

  function getSourceRank(sourceKey) {
    const key = String(sourceKey || "").toLowerCase();
    return constants.SOURCE_TYPE_RANK[key] || 0;
  }

  function getCodecRank(codec) {
    const key = String(codec || "").toLowerCase();
    return constants.CODEC_RANK[key] || 0;
  }

  function extractHashFromTorrentUrl(url) {
    const match = TORRENT_HASH_URL_REGEX.exec(String(url || ""));
    return match ? magnet.normalizeInfoHash(match[1]) : "";
  }

  function extractImdbId(rawValue) {
    const match = IMDB_ID_REGEX.exec(String(rawValue || "").trim());
    return match ? match[1].toLowerCase() : "";
  }

  function buildImdbParentsGuideUrl(imdbIdOrUrl) {
    const imdbId = extractImdbId(imdbIdOrUrl);
    return imdbId ? `https://www.imdb.com/title/${imdbId}/parentalguide` : "";
  }

  function buildTorrentDownloadUrl(hash, origin) {
    const normalizedHash = magnet.normalizeInfoHash(hash);
    if (!normalizedHash) {
      return "";
    }
    const base = origin && /^https?:\/\//i.test(origin)
      ? origin.replace(/\/+$/, "")
      : `https://${constants.DEFAULT_YTS_DOMAIN}`;
    return `${base}/torrent/download/${normalizedHash}`;
  }

  function extractMovieId(doc) {
    const infoNode = queryFirst(doc, constants.SELECTORS.movieInfo);
    if (!infoNode || typeof infoNode.getAttribute !== "function") {
      return null;
    }
    const rawId = String(infoNode.getAttribute("data-movie-id") || "").trim();
    return /^\d+$/.test(rawId) ? parseInt(rawId, 10) : null;
  }

  function extractMovieTitle(doc) {
    const node = queryFirst(doc, constants.SELECTORS.titleCandidates);
    const text = node ? String(node.textContent || "").trim() : "";
    return text || constants.TITLE_FALLBACK;
  }

  function extractMovieYear(doc) {
    const nodes = queryAll(doc, constants.SELECTORS.yearCandidates);
    for (const node of nodes) {
      const match = /\b((?:19|20)\d{2})\b/.exec(String(node.textContent || ""));
      if (match) {
        return parseInt(match[1], 10);
      }
    }
    return null;
  }

  function buildFallbackDisplayName(movieTitle, movieYear, quality, sourceLabel) {
    const parts = [movieTitle || constants.TITLE_FALLBACK];
    if (movieYear) {
      parts.push(`(${movieYear})`);
    }
    if (quality && quality !== "Unknown") {
      parts.push(`[${quality}]`);
    }
    if (sourceLabel) {
      parts.push(`[${sourceLabel}]`);
    }
    parts.push("[YTS]");
    return parts.join(" ");
  }

  function extractTorrentsFromModal(doc, movieTitle, movieYear, origin) {
    const modalNodes = queryAll(doc, constants.SELECTORS.modalTorrents);
    const results = [];

    modalNodes.forEach((node) => {
      const magnetAnchor = node.querySelector("a.magnet-download[href^='magnet:?'], a[href^='magnet:?']");
      const torrentAnchor = node.querySelector("a.download-torrent[href*='/torrent/download/'], a[href*='/torrent/download/']");

      const magnetHref = magnetAnchor
        ? (magnetAnchor.getAttribute("href") || magnetAnchor.href || "")
        : "";
      const parsedMagnet = magnetHref ? magnet.parseMagnetLink(magnetHref) : null;

      const torrentHref = torrentAnchor
        ? (torrentAnchor.getAttribute("href") || torrentAnchor.href || "")
        : "";
      const hashFromTorrentUrl = extractHashFromTorrentUrl(torrentHref);
      const hash = (parsedMagnet && parsedMagnet.hash) || hashFromTorrentUrl;

      if (!hash) {
        return;
      }

      const qualityNode = node.querySelector(".modal-quality span, .modal-quality");
      const rawQuality = qualityNode
        ? String(qualityNode.textContent || "").trim()
        : (parsedMagnet ? parsedMagnet.title : "");
      const quality = normalizeQuality(rawQuality);

      const qualitySizeNodes = Array.from(node.querySelectorAll("p.quality-size"));
      let sourceText = "";
      let sizeText = "";

      qualitySizeNodes.forEach((pNode) => {
        const text = String(pNode.textContent || "").trim();
        if (!sizeText && FILE_SIZE_REGEX.test(text)) {
          sizeText = text;
        } else if (!sourceText && text) {
          sourceText = text;
        }
      });

      const sourceInfo = normalizeSourceType(sourceText);
      const videoCodec = normalizeCodec(sourceText);
      const bitDepth = normalizeBitDepth(sourceText);
      const trackers = parsedMagnet && parsedMagnet.trackers.length > 0
        ? parsedMagnet.trackers
        : constants.DEFAULT_TRACKERS.slice();
      const displayName = (parsedMagnet && parsedMagnet.title && parsedMagnet.title !== constants.TITLE_FALLBACK)
        ? parsedMagnet.title
        : buildFallbackDisplayName(movieTitle, movieYear, quality, sourceInfo.label);

      results.push({
        hash,
        quality,
        is3D: quality === "3D",
        type: sourceInfo.key,
        typeLabel: sourceInfo.label,
        videoCodec,
        bitDepth,
        audioChannels: "",
        isRepack: false,
        size: sizeText,
        sizeBytes: parseSizeToBytes(sizeText),
        seeds: null,
        peers: null,
        dateUploaded: "",
        torrentUrl: torrentHref || buildTorrentDownloadUrl(hash, origin),
        displayName,
        trackers
      });
    });

    return results;
  }

  function extractTorrentsFromFallbackLinks(doc, movieTitle, movieYear, origin) {
    const links = queryAll(doc, constants.SELECTORS.nativeTorrentLinks);
    const results = [];

    links.forEach((anchor) => {
      const href = anchor.getAttribute("href") || anchor.href || "";
      const hash = extractHashFromTorrentUrl(href);
      if (!hash) {
        return;
      }

      const labelText = `${anchor.textContent || ""} ${anchor.getAttribute("title") || ""}`.trim();
      const quality = normalizeQuality(labelText);
      const sourceInfo = normalizeSourceType(labelText);
      const videoCodec = normalizeCodec(labelText);
      const bitDepth = normalizeBitDepth(labelText);

      results.push({
        hash,
        quality,
        is3D: quality === "3D",
        type: sourceInfo.key,
        typeLabel: sourceInfo.label,
        videoCodec,
        bitDepth,
        audioChannels: "",
        isRepack: false,
        size: "",
        sizeBytes: 0,
        seeds: null,
        peers: null,
        dateUploaded: "",
        torrentUrl: href || buildTorrentDownloadUrl(hash, origin),
        displayName: buildFallbackDisplayName(movieTitle, movieYear, quality, sourceInfo.label),
        trackers: constants.DEFAULT_TRACKERS.slice()
      });
    });

    return results;
  }

  function deduplicateTorrents(torrents) {
    const byHash = new Map();
    torrents.forEach((torrent) => {
      const hash = magnet.normalizeInfoHash(torrent && torrent.hash);
      if (!hash) {
        return;
      }
      if (!byHash.has(hash)) {
        byHash.set(hash, { ...torrent, hash });
      }
    });
    return Array.from(byHash.values());
  }

  function compareTorrents(a, b) {
    // 1. Resolution descending (2160p > 1080p > 720p > 480p)
    const resDiff = getResolutionRank(b.quality) - getResolutionRank(a.quality);
    if (resDiff !== 0) {
      return resDiff;
    }

    // 2. Source type descending (BluRay > WEB > HDRip > DVDRip)
    const sourceDiff = getSourceRank(b.type || b.typeLabel) - getSourceRank(a.type || a.typeLabel);
    if (sourceDiff !== 0) {
      return sourceDiff;
    }

    // 3. Video codec descending (AV1 > x265 > x264)
    const codecDiff = getCodecRank(b.videoCodec) - getCodecRank(a.videoCodec);
    if (codecDiff !== 0) {
      return codecDiff;
    }

    // 4. Bit depth descending (10-bit > 8-bit)
    const bitDiff = (parseInt(b.bitDepth, 10) || 0) - (parseInt(a.bitDepth, 10) || 0);
    if (bitDiff !== 0) {
      return bitDiff;
    }

    // 5. Audio channels descending (5.1 > 2.0)
    const audioDiff = parseAudioScore(b.audioChannels) - parseAudioScore(a.audioChannels);
    if (audioDiff !== 0) {
      return audioDiff;
    }

    // 6. File size descending
    const sizeDiff = (b.sizeBytes || 0) - (a.sizeBytes || 0);
    if (sizeDiff !== 0) {
      return sizeDiff;
    }

    // 7. Seeds descending
    const seedsDiff = (typeof b.seeds === "number" ? b.seeds : -1)
      - (typeof a.seeds === "number" ? a.seeds : -1);
    if (seedsDiff !== 0) {
      return seedsDiff;
    }

    // 8. Deterministic hash fallback
    return String(a.hash || "").localeCompare(String(b.hash || ""));
  }

  function groupAndSortTorrents(torrents) {
    const standard = [];
    const threeD = [];

    (Array.isArray(torrents) ? torrents : []).forEach((torrent) => {
      if (torrent.is3D || /^3d$/i.test(String(torrent.quality || ""))) {
        threeD.push({ ...torrent, is3D: true, quality: "3D" });
      } else {
        standard.push({ ...torrent, is3D: false });
      }
    });

    standard.sort(compareTorrents);
    threeD.sort(compareTorrents);

    return { standard, threeD };
  }

  function formatShortQualityLabel(torrent) {
    const parts = [torrent.quality || "Torrent"];
    if (torrent.typeLabel) {
      parts.push(torrent.typeLabel);
    }
    if (torrent.videoCodec && torrent.videoCodec.toLowerCase() === "x265") {
      parts.push("x265");
    }
    return parts.join(" ");
  }

  function extractMoviePageData(doc, origin) {
    const movieId = extractMovieId(doc);
    const title = extractMovieTitle(doc);
    const year = extractMovieYear(doc);

    let torrents = extractTorrentsFromModal(doc, title, year, origin);
    if (torrents.length === 0) {
      torrents = extractTorrentsFromFallbackLinks(doc, title, year, origin);
    }

    torrents = deduplicateTorrents(torrents);
    const trackers = torrents.length > 0 && torrents[0].trackers.length > 0
      ? torrents[0].trackers.slice()
      : constants.DEFAULT_TRACKERS.slice();

    return {
      movieId,
      title,
      year,
      trackers,
      torrents
    };
  }

  YTSMA.core.parser = {
    parseSizeToBytes,
    normalizeQuality,
    normalizeSourceType,
    normalizeCodec,
    normalizeBitDepth,
    extractHashFromTorrentUrl,
    extractImdbId,
    buildImdbParentsGuideUrl,
    buildTorrentDownloadUrl,
    extractMovieId,
    extractMovieTitle,
    extractMovieYear,
    compareTorrents,
    groupAndSortTorrents,
    formatShortQualityLabel,
    extractMoviePageData
  };
})(window);

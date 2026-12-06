(function (global) {
  const YTSMA = global.YTSMA = global.YTSMA || {};
  YTSMA.core = YTSMA.core || {};

  const constants = YTSMA.core.constants;
  const magnet = YTSMA.core.magnet;
  const parser = YTSMA.core.parser;

  if (!constants || !magnet || !parser) {
    throw new Error("YTSMA: core/constants.js, core/magnet.js, and core/parser.js must be loaded before core/api.js");
  }

  function buildApiUrls(movieId, options = {}) {
    const numericId = Number(movieId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return [];
    }

    const query = `?movie_id=${encodeURIComponent(String(numericId))}`;
    const apiSource = constants.normalizeApiSource(options.apiSource);
    const origin = typeof options.origin === "string" && /^https?:\/\//i.test(options.origin)
      ? options.origin.replace(/\/+$/, "")
      : "";

    const originUrl = origin ? `${origin}${constants.API_MOVIE_DETAILS_PATH}${query}` : "";
    const accelUrl = `${constants.ACCEL_API_BASE_URL}/movie_details.json${query}`;

    if (apiSource === constants.API_SOURCES.ORIGIN) {
      return originUrl ? [originUrl] : [];
    }
    if (apiSource === constants.API_SOURCES.ACCEL) {
      return [accelUrl];
    }

    // Auto mode: prefer same-origin first, then fall back to YTS's official movies-api.accel.li host.
    const urls = [];
    if (originUrl) {
      urls.push(originUrl);
    }
    if (!urls.includes(accelUrl)) {
      urls.push(accelUrl);
    }
    return urls;
  }

  function normalizeApiTorrent(rawTorrent, origin) {
    if (!rawTorrent || typeof rawTorrent !== "object") {
      return null;
    }

    const hash = magnet.normalizeInfoHash(rawTorrent.hash);
    if (!hash) {
      return null;
    }

    const quality = parser.normalizeQuality(rawTorrent.quality);
    const sourceInfo = parser.normalizeSourceType(rawTorrent.type);
    const videoCodec = parser.normalizeCodec(rawTorrent.video_codec);
    const bitDepth = parser.normalizeBitDepth(rawTorrent.bit_depth);
    const size = String(rawTorrent.size || "").trim();
    const sizeBytes = Number.isFinite(Number(rawTorrent.size_bytes)) && Number(rawTorrent.size_bytes) > 0
      ? Number(rawTorrent.size_bytes)
      : parser.parseSizeToBytes(size);
    const seeds = Number.isFinite(Number(rawTorrent.seeds)) ? Math.max(0, Number(rawTorrent.seeds)) : null;
    const peers = Number.isFinite(Number(rawTorrent.peers)) ? Math.max(0, Number(rawTorrent.peers)) : null;
    const isRepack = rawTorrent.is_repack === true
      || rawTorrent.is_repack === 1
      || String(rawTorrent.is_repack || "").trim() === "1";

    return {
      hash,
      quality,
      is3D: quality === "3D",
      type: sourceInfo.key,
      typeLabel: sourceInfo.label,
      videoCodec,
      bitDepth,
      audioChannels: String(rawTorrent.audio_channels || "").trim(),
      isRepack,
      size,
      sizeBytes,
      seeds,
      peers,
      dateUploaded: String(rawTorrent.date_uploaded || "").trim(),
      torrentUrl: String(rawTorrent.url || "").trim() || parser.buildTorrentDownloadUrl(hash, origin)
    };
  }

  function normalizeApiMovie(payload, origin) {
    if (!payload || payload.status !== "ok" || !payload.data || !payload.data.movie) {
      return null;
    }

    const movie = payload.data.movie;
    const runtime = Number.isFinite(Number(movie.runtime)) && Number(movie.runtime) > 0
      ? Math.round(Number(movie.runtime))
      : null;
    const rating = Number.isFinite(Number(movie.rating)) && Number(movie.rating) > 0
      ? Number(movie.rating)
      : null;

    const torrents = Array.isArray(movie.torrents)
      ? movie.torrents.map((t) => normalizeApiTorrent(t, origin)).filter(Boolean)
      : [];

    return {
      id: Number.isFinite(Number(movie.id)) ? Number(movie.id) : null,
      title: String(movie.title || movie.title_english || "").trim(),
      year: Number.isFinite(Number(movie.year)) && Number(movie.year) > 0 ? Number(movie.year) : null,
      runtime,
      mpaRating: String(movie.mpa_rating || "").trim(),
      language: String(movie.language || "").trim(),
      imdbCode: String(movie.imdb_code || "").trim(),
      rating,
      torrents
    };
  }

  async function fetchJsonWithTimeout(url, timeoutMs, fetchImpl) {
    const controller = typeof global.AbortController === "function"
      ? new global.AbortController()
      : null;
    const timer = controller
      ? global.setTimeout(() => controller.abort(), timeoutMs)
      : null;

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller ? controller.signal : undefined
      });

      if (!response || !response.ok) {
        return null;
      }

      return await response.json();
    } catch (_err) {
      return null;
    } finally {
      if (timer !== null) {
        global.clearTimeout(timer);
      }
    }
  }

  async function fetchMovieDetails(movieId, options = {}) {
    const fetchImpl = options.fetchImpl || global.fetch;
    if (typeof fetchImpl !== "function") {
      return null;
    }

    const timeoutMs = Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0
      ? Number(options.timeoutMs)
      : constants.API_TIMEOUT_MS;
    const urls = buildApiUrls(movieId, options);

    for (const url of urls) {
      const payload = await fetchJsonWithTimeout(url, timeoutMs, fetchImpl);
      const normalized = normalizeApiMovie(payload, options.origin);
      if (normalized) {
        return normalized;
      }
    }

    return null;
  }

  function mergeApiData(pageData, apiMovie, origin) {
    const base = pageData || {
      movieId: null,
      title: constants.TITLE_FALLBACK,
      year: null,
      trackers: constants.DEFAULT_TRACKERS.slice(),
      torrents: []
    };

    if (!apiMovie) {
      return {
        ...base,
        movieMeta: null
      };
    }

    const byHash = new Map();
    const baseTrackers = Array.isArray(base.trackers) && base.trackers.length > 0
      ? base.trackers.slice()
      : constants.DEFAULT_TRACKERS.slice();

    (base.torrents || []).forEach((torrent) => {
      const hash = magnet.normalizeInfoHash(torrent.hash);
      if (hash) {
        byHash.set(hash, { ...torrent, hash });
      }
    });

    (apiMovie.torrents || []).forEach((apiTorrent) => {
      const existing = byHash.get(apiTorrent.hash);
      if (existing) {
        byHash.set(apiTorrent.hash, {
          ...existing,
          quality: apiTorrent.quality !== "Unknown" ? apiTorrent.quality : existing.quality,
          is3D: apiTorrent.is3D || existing.is3D,
          type: apiTorrent.type || existing.type,
          typeLabel: apiTorrent.typeLabel || existing.typeLabel,
          videoCodec: apiTorrent.videoCodec || existing.videoCodec,
          bitDepth: apiTorrent.bitDepth || existing.bitDepth,
          audioChannels: apiTorrent.audioChannels || existing.audioChannels,
          isRepack: Boolean(apiTorrent.isRepack || existing.isRepack),
          size: apiTorrent.size || existing.size,
          sizeBytes: apiTorrent.sizeBytes || existing.sizeBytes,
          seeds: apiTorrent.seeds !== null ? apiTorrent.seeds : existing.seeds,
          peers: apiTorrent.peers !== null ? apiTorrent.peers : existing.peers,
          dateUploaded: apiTorrent.dateUploaded || existing.dateUploaded,
          torrentUrl: existing.torrentUrl || apiTorrent.torrentUrl || parser.buildTorrentDownloadUrl(apiTorrent.hash, origin)
        });
      } else {
        const title = base.title || apiMovie.title || constants.TITLE_FALLBACK;
        const year = base.year || apiMovie.year;
        const displayNameParts = [title];
        if (year) {
          displayNameParts.push(`(${year})`);
        }
        if (apiTorrent.quality && apiTorrent.quality !== "Unknown") {
          displayNameParts.push(`[${apiTorrent.quality}]`);
        }
        if (apiTorrent.typeLabel) {
          displayNameParts.push(`[${apiTorrent.typeLabel}]`);
        }
        displayNameParts.push("[YTS]");

        byHash.set(apiTorrent.hash, {
          ...apiTorrent,
          displayName: displayNameParts.join(" "),
          trackers: baseTrackers.slice(),
          torrentUrl: apiTorrent.torrentUrl || parser.buildTorrentDownloadUrl(apiTorrent.hash, origin)
        });
      }
    });

    return {
      ...base,
      title: base.title || apiMovie.title || constants.TITLE_FALLBACK,
      year: base.year || apiMovie.year,
      torrents: Array.from(byHash.values()),
      movieMeta: {
        runtime: apiMovie.runtime,
        mpaRating: apiMovie.mpaRating,
        language: apiMovie.language,
        imdbCode: apiMovie.imdbCode,
        rating: apiMovie.rating
      }
    };
  }

  function formatRuntime(minutes) {
    const total = Number(minutes);
    if (!Number.isFinite(total) || total <= 0) {
      return "";
    }
    const hrs = Math.floor(total / 60);
    const mins = Math.round(total % 60);
    if (hrs > 0 && mins > 0) {
      return `${hrs}h ${mins}m`;
    }
    if (hrs > 0) {
      return `${hrs}h`;
    }
    return `${mins}m`;
  }

  YTSMA.core.api = {
    buildApiUrls,
    normalizeApiTorrent,
    normalizeApiMovie,
    fetchMovieDetails,
    mergeApiData,
    formatRuntime
  };
})(window);

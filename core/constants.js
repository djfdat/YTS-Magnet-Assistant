(function (global) {
  const YTSMA = global.YTSMA = global.YTSMA || {};
  YTSMA.core = YTSMA.core || {};

  // Canonical official operational YTS domains (verified via yifystatus.com & ytsproxies.com).
  // Drives manifest match patterns, settings normalization, and the options UI.
  const YTS_DOMAINS = [
    "yts.pw",
    "yts.gg",
    "yts.bz",
    "yts.lt",
    "yts.am",
    "yts.ag"
  ];

  // Derived movie-page match patterns mirror manifest.json content_scripts.matches.
  const YTS_MATCH_PATTERNS = YTS_DOMAINS.map((domain) => `*://*.${domain}/movies/*`);

  const MAGNET_URI_SCHEME = "magnet:?xt=urn:btih:";
  const TITLE_FALLBACK = "Movie";
  const DEFAULT_YTS_DOMAIN = YTS_DOMAINS[0];

  // Official recommended trackers from YTS /api docs, used only as fallback if DOM modal links lack trackers.
  const DEFAULT_TRACKERS = [
    "udp://tracker.opentrackr.org:1337/announce",
    "udp://tracker.torrent.eu.org:451/announce",
    "udp://tracker.dler.org:6969/announce",
    "udp://open.stealth.si:80/announce",
    "udp://open.demonii.com:1337/announce",
    "https://tracker.moeblog.cn:443/announce",
    "udp://open.dstud.io:6969/announce",
    "udp://tracker.srv00.com:6969/announce",
    "https://tracker.zhuqiy.com:443/announce",
    "https://tracker.pmman.tech:443/announce"
  ];

  // YTS API v2 configuration (supports both same-origin API and the official movies-api.accel.li host).
  const API_SOURCES = {
    AUTO: "auto",
    ORIGIN: "origin",
    ACCEL: "accel"
  };

  const VALID_API_SOURCES = Object.values(API_SOURCES);
  const ACCEL_API_BASE_URL = "https://movies-api.accel.li/api/v2";
  const API_MOVIE_DETAILS_PATH = "/api/v2/movie_details.json";
  const API_TIMEOUT_MS = 6000;

  const STORAGE_KEYS = {
    preferredDomain: "preferredDomain",
    hideNativeDownloads: "hideNativeDownloads",
    showTorrentButton: "showTorrentButton",
    showFileSize: "showFileSize",
    showCodecAudio: "showCodecAudio",
    enableApiEnrichment: "enableApiEnrichment",
    apiSource: "apiSource",
    showSeedsPeers: "showSeedsPeers",
    showMovieMeta: "showMovieMeta",
    showUploadTooltip: "showUploadTooltip"
  };

  const SETTINGS_DEFAULTS = {
    preferredDomain: DEFAULT_YTS_DOMAIN,
    hideNativeDownloads: false,
    showTorrentButton: true,
    showFileSize: true,
    showCodecAudio: true,
    enableApiEnrichment: true,
    apiSource: API_SOURCES.AUTO,
    showSeedsPeers: true,
    showMovieMeta: true,
    showUploadTooltip: true
  };

  // Quality sorting priority tables (higher number = higher priority).
  const SOURCE_TYPE_RANK = {
    bluray: 40,
    blu: 40,
    web: 30,
    webrip: 25,
    webdl: 30,
    hdrip: 20,
    dvdrip: 10
  };

  // x265 is preferred over x264 at the same resolution and source type.
  const CODEC_RANK = {
    av1: 35,
    x265: 30,
    h265: 30,
    hevc: 30,
    x264: 20,
    h264: 20,
    avc: 20
  };

  function normalizeYtsDomain(domain) {
    return YTS_DOMAINS.includes(domain)
      ? domain
      : DEFAULT_YTS_DOMAIN;
  }

  function normalizeApiSource(source) {
    return VALID_API_SOURCES.includes(source)
      ? source
      : API_SOURCES.AUTO;
  }

  function normalizeBoolean(value, fallback) {
    if (typeof value === "boolean") {
      return value;
    }
    if (value === "true") {
      return true;
    }
    if (value === "false") {
      return false;
    }
    return Boolean(fallback);
  }

  const SELECTORS = {
    moviePageRoot: ["#movie-info", "#movie-content"],
    movieInfo: ["#movie-info"],
    movieBottomInfo: ["#movie-info .bottom-info"],
    titleCandidates: [
      "#movie-info h1",
      "#mobile-movie-info h1",
      "h1[itemprop='name']",
      "h1"
    ],
    yearCandidates: [
      "#movie-info h2",
      "#mobile-movie-info h2"
    ],
    modalTorrents: [
      ".modal-download .modal-torrent",
      ".modal-torrent"
    ],
    nativeTorrentLinks: [
      "#movie-info a[href*='/torrent/download/']"
    ],
    nativePosterDownload: [
      "#movie-poster a.torrent-modal-download"
    ],
    nativeDesktopDownloadBlock: [
      "#movie-info > p.hidden-xs.hidden-sm",
      "#movie-info > p"
    ],
    nativeMobileDownloadBlock: [
      "#movie-info .bottom-info > p.hidden-md.hidden-lg",
      "#movie-info .bottom-info > p"
    ],
    imdbLinks: [
      "#movie-info a[href*='imdb.com/title/']",
      "#mobile-movie-info a[href*='imdb.com/title/']"
    ]
  };

  YTSMA.core.constants = {
    YTS_DOMAINS,
    YTS_MATCH_PATTERNS,
    MAGNET_URI_SCHEME,
    TITLE_FALLBACK,
    DEFAULT_YTS_DOMAIN,
    DEFAULT_TRACKERS,
    API_SOURCES,
    VALID_API_SOURCES,
    ACCEL_API_BASE_URL,
    API_MOVIE_DETAILS_PATH,
    API_TIMEOUT_MS,
    STORAGE_KEYS,
    SETTINGS_DEFAULTS,
    SOURCE_TYPE_RANK,
    CODEC_RANK,
    SELECTORS,
    normalizeYtsDomain,
    normalizeApiSource,
    normalizeBoolean
  };
})(window);

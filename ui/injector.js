(function (global) {
  const YTSMA = global.YTSMA = global.YTSMA || {};
  YTSMA.ui = YTSMA.ui || {};

  const constants = YTSMA.core && YTSMA.core.constants;
  const settingsStore = YTSMA.core && YTSMA.core.settings;
  const magnet = YTSMA.core && YTSMA.core.magnet;
  const parser = YTSMA.core && YTSMA.core.parser;
  const api = YTSMA.core && YTSMA.core.api;
  const browserApi = YTSMA.platform && YTSMA.platform.browserApi;

  if (!constants || !settingsStore || !magnet || !parser || !api || !browserApi) {
    throw new Error("YTSMA: Required modules are unavailable before loading ui/injector.js");
  }

  // Compact inline SVG icons sized to sit crisply inside attached ~24px icon buttons.
  const SVG_ICONS = {
    magnet: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15\"/><path d=\"m5 8 4 4\"/><path d=\"m12 15 4 4\"/></svg>",
    copy: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"12\" height=\"12\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/><rect x=\"8\" y=\"2\" width=\"8\" height=\"4\" rx=\"1\" ry=\"1\"/></svg>",
    append: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"12\" height=\"12\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9.5\"/><line x1=\"12\" y1=\"8\" x2=\"12\" y2=\"16\"/><line x1=\"8\" y1=\"12\" x2=\"16\" y2=\"12\"/></svg>",
    parentsGuide: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"11\" height=\"11\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z\"/><line x1=\"12\" y1=\"8\" x2=\"12\" y2=\"12\"/><line x1=\"12\" y1=\"16\" x2=\"12.01\" y2=\"16\"/></svg>"
  };

  function parseSvgElement(svgString) {
    // Parse trusted static SVG strings via DOMParser instead of innerHTML.
    const domParser = new global.DOMParser();
    const svgDoc = domParser.parseFromString(svgString, "image/svg+xml");
    const svgRoot = svgDoc.documentElement;
    return typeof document.importNode === "function"
      ? document.importNode(svgRoot, true)
      : svgRoot;
  }

  function clearChildren(node) {
    while (node.children && node.children.length > 0) {
      const child = node.children[node.children.length - 1];
      if (typeof child.remove === "function") {
        child.remove();
      } else if (typeof node.removeChild === "function") {
        node.removeChild(child);
      } else {
        break;
      }
    }
    if (typeof node.textContent === "string" && (!node.children || node.children.length === 0)) {
      node.textContent = "";
    }
  }

  function detachNode(node) {
    if (!node) {
      return;
    }
    if (typeof node.remove === "function") {
      node.remove();
    } else if (node.parentNode && typeof node.parentNode.removeChild === "function") {
      node.parentNode.removeChild(node);
    }
  }

  function formatSeedCount(seeds) {
    if (typeof seeds !== "number") {
      return "";
    }
    return seeds >= 100 ? "100+" : String(seeds);
  }

  function getHealthTierClass(seeds) {
    if (typeof seeds !== "number") {
      return "";
    }
    if (seeds >= 50) {
      return "ytsma-health-high";
    }
    if (seeds >= 10) {
      return "ytsma-health-med";
    }
    return "ytsma-health-low";
  }

  function formatYtsNativeLabel(torrent) {
    const parts = [torrent.quality || "Torrent"];
    if (torrent.typeLabel) {
      parts.push(torrent.typeLabel);
    }
    if (torrent.videoCodec && torrent.videoCodec.toLowerCase() === "x265") {
      parts.push("x265");
    } else if (torrent.videoCodec && torrent.videoCodec.toLowerCase() === "av1") {
      parts.push("AV1");
    }
    return parts.join(".");
  }

  function buildTooltip(actionPrefix, torrent, settings) {
    const lines = [`${actionPrefix}: ${torrent.displayName || parser.formatShortQualityLabel(torrent)}`];
    const specs = [];

    if (torrent.size) {
      specs.push(torrent.size);
    }
    if (torrent.videoCodec) {
      specs.push(torrent.bitDepth === "10" ? `${torrent.videoCodec} 10-bit` : torrent.videoCodec);
    }
    if (torrent.audioChannels) {
      specs.push(`${torrent.audioChannels}ch`);
    }
    if (torrent.isRepack) {
      specs.push("REPACK");
    }
    if (specs.length > 0) {
      lines.push(specs.join(" · "));
    }

    if (settings.enableApiEnrichment && settings.showUploadTooltip) {
      if (torrent.dateUploaded) {
        lines.push(`Uploaded: ${torrent.dateUploaded}`);
      }
      if (typeof torrent.seeds === "number") {
        const peerText = typeof torrent.peers === "number" ? ` / Peers: ${torrent.peers}` : "";
        lines.push(`Seeds: ${formatSeedCount(torrent.seeds)}${peerText}`);
      }
    }

    if (torrent.hash) {
      lines.push(`Hash: ${torrent.hash}`);
    }

    return lines.join("\n");
  }

  function flashButton(button, className = "ytsma-btn-flash") {
    if (!button || !button.classList) {
      return;
    }
    button.classList.remove("ytsma-btn-flash", "ytsma-btn-flash-warn");
    button.classList.add(className);
    setTimeout(() => {
      button.classList.remove(className);
    }, 1100);
  }

  function populateQualityAnchor(anchor, nativeLabel, torrent, magnetLink, settings) {
    clearChildren(anchor);
    detachNode(anchor);

    anchor.classList.add("ytsma-quality-link");
    anchor.classList.remove("ytsma-quality-link-magnet");

    const useTorrentDownload = Boolean(settings.showTorrentButton && torrent.torrentUrl);
    if (useTorrentDownload) {
      anchor.href = torrent.torrentUrl;
      anchor.setAttribute("rel", "nofollow");
      anchor.title = buildTooltip("Download .torrent", torrent, settings);
      anchor.setAttribute("aria-label", `Download .torrent ${parser.formatShortQualityLabel(torrent)}`);
    } else {
      anchor.href = magnetLink;
      anchor.classList.add("ytsma-quality-link-magnet");
      anchor.title = buildTooltip("Magnet Download", torrent, settings);
      anchor.setAttribute("aria-label", `Magnet Download ${parser.formatShortQualityLabel(torrent)}`);
    }

    const labelSpan = document.createElement("span");
    labelSpan.className = "ytsma-quality-label";
    labelSpan.textContent = nativeLabel;
    anchor.appendChild(labelSpan);

    const lowerLabel = nativeLabel.toLowerCase();

    if (settings.showCodecAudio) {
      if (
        torrent.videoCodec
        && (torrent.videoCodec.toLowerCase() === "x265" || torrent.videoCodec.toLowerCase() === "av1")
        && !lowerLabel.includes(torrent.videoCodec.toLowerCase())
      ) {
        const codecTag = document.createElement("span");
        codecTag.className = "ytsma-inline-tag ytsma-inline-codec";
        codecTag.textContent = torrent.videoCodec;
        anchor.appendChild(codecTag);
      }

      if (torrent.isRepack && !lowerLabel.includes("repack")) {
        const repackTag = document.createElement("span");
        repackTag.className = "ytsma-inline-tag ytsma-inline-repack";
        repackTag.textContent = "REPACK";
        anchor.appendChild(repackTag);
      }
    }

    if (settings.showFileSize && torrent.size) {
      const sizeSpan = document.createElement("span");
      sizeSpan.className = "ytsma-inline-size";
      sizeSpan.textContent = torrent.size;
      anchor.appendChild(sizeSpan);
    }

    if (settings.enableApiEnrichment && settings.showSeedsPeers && typeof torrent.seeds === "number") {
      const healthSpan = document.createElement("span");
      healthSpan.className = `ytsma-inline-health ${getHealthTierClass(torrent.seeds)}`;
      healthSpan.textContent = formatSeedCount(torrent.seeds);
      anchor.appendChild(healthSpan);
    }

    return useTorrentDownload;
  }

  function createQualityGroup(torrent, settings, updateStatus, nativeEntry = null) {
    const magnetLink = magnet.buildMagnetLink({
      hash: torrent.hash,
      title: torrent.displayName,
      trackers: torrent.trackers
    });
    const shortLabel = parser.formatShortQualityLabel(torrent);
    const nativeLabel = (nativeEntry && nativeEntry.label) || formatYtsNativeLabel(torrent);

    const group = document.createElement("span");
    group.className = torrent.is3D ? "ytsma-group ytsma-group-3d" : "ytsma-group";
    group.setAttribute("data-hash", torrent.hash);
    group.setAttribute("data-quality", torrent.quality);

    // Reuse the existing YTS quality <a> when available, or create a matching compact quality link.
    const qualityLink = (nativeEntry && nativeEntry.anchor) || document.createElement("a");
    const hasSeparateTorrentDownload = populateQualityAnchor(
      qualityLink,
      nativeLabel,
      torrent,
      magnetLink,
      settings
    );
    group.appendChild(qualityLink);

    // Connected little icon group attached directly to the quality button.
    const iconGroup = document.createElement("span");
    iconGroup.className = "ytsma-icon-group";
    iconGroup.setAttribute("role", "group");
    iconGroup.setAttribute("aria-label", `Magnet actions for ${shortLabel}`);

    // Magnet icon button (attached when quality button stays as .torrent download).
    let magnetBtn = null;
    if (hasSeparateTorrentDownload) {
      magnetBtn = document.createElement("a");
      magnetBtn.className = "ytsma-icon-btn ytsma-btn-magnet";
      magnetBtn.href = magnetLink;
      magnetBtn.title = buildTooltip("Magnet Download", torrent, settings);
      magnetBtn.setAttribute("aria-label", `Magnet Download ${shortLabel}`);
      magnetBtn.appendChild(parseSvgElement(SVG_ICONS.magnet));
      iconGroup.appendChild(magnetBtn);
    }

    // Copy Magnet icon button
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "ytsma-icon-btn ytsma-btn-copy";
    copyButton.title = `Copy Magnet (${shortLabel})`;
    copyButton.setAttribute("aria-label", `Copy Magnet ${shortLabel}`);
    copyButton.appendChild(parseSvgElement(SVG_ICONS.copy));

    copyButton.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        await browserApi.clipboard.writeText(magnetLink);
        updateStatus(`Copied ${shortLabel}!`);
        flashButton(copyButton);
      } catch (_err) {
        updateStatus("Error!", true);
      }
    });

    // Append Magnet icon button
    const appendButton = document.createElement("button");
    appendButton.type = "button";
    appendButton.className = "ytsma-icon-btn ytsma-btn-append";
    appendButton.title = `Append Magnet to Clipboard (${shortLabel})`;
    appendButton.setAttribute("aria-label", `Append Magnet ${shortLabel}`);
    appendButton.appendChild(parseSvgElement(SVG_ICONS.append));

    appendButton.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        const current = await browserApi.clipboard.readText().catch(() => "");
        if (current.includes(magnetLink)) {
          updateStatus("Duplicate!");
          flashButton(appendButton, "ytsma-btn-flash-warn");
          return;
        }
        await browserApi.clipboard.writeText(current ? `${current}\n${magnetLink}` : magnetLink);
        updateStatus(`Appended ${shortLabel}!`);
        flashButton(appendButton);
      } catch (_err) {
        updateStatus("Error!", true);
      }
    });

    iconGroup.appendChild(copyButton);
    iconGroup.appendChild(appendButton);
    group.appendChild(iconGroup);

    return {
      element: group,
      magnetLink,
      qualityLink,
      magnetBtn: magnetBtn || qualityLink,
      torrentButton: hasSeparateTorrentDownload ? qualityLink : null,
      copyButton,
      appendButton,
      torrent
    };
  }

  function createMetaBar() {
    const bar = document.createElement("div");
    bar.className = "ytsma-meta-bar";

    const movieMetaEl = document.createElement("span");
    movieMetaEl.className = "ytsma-movie-meta";

    const statusText = document.createElement("span");
    statusText.setAttribute("aria-live", "polite");
    statusText.className = "ytsma-status-text";

    bar.appendChild(movieMetaEl);
    bar.appendChild(statusText);

    let feedbackTimeout = null;
    let clearTextTimeout = null;
    const updateStatus = (message, isError = false) => {
      if (feedbackTimeout) {
        clearTimeout(feedbackTimeout);
      }
      if (clearTextTimeout) {
        clearTimeout(clearTextTimeout);
      }

      statusText.classList.remove("ytsma-fade-out", "ytsma-status-error");
      if (isError) {
        statusText.classList.add("ytsma-status-error");
      }

      statusText.textContent = message;
      statusText.classList.add("ytsma-status-visible");

      feedbackTimeout = setTimeout(() => {
        statusText.classList.add("ytsma-fade-out");
        statusText.classList.remove("ytsma-status-visible");

        clearTextTimeout = setTimeout(() => {
          if (!statusText.classList.contains("ytsma-status-visible")) {
            statusText.textContent = "";
            statusText.classList.remove("ytsma-fade-out", "ytsma-status-error");
          }
        }, 600);
      }, 2600);
    };

    function updateMovieMeta(data, settings) {
      const metaParts = [];
      if (settings.enableApiEnrichment && settings.showMovieMeta && data && data.movieMeta) {
        const formattedRuntime = api.formatRuntime(data.movieMeta.runtime);
        if (formattedRuntime) {
          metaParts.push(formattedRuntime);
        }
        if (data.movieMeta.mpaRating) {
          metaParts.push(data.movieMeta.mpaRating);
        }
      }

      movieMetaEl.textContent = metaParts.join(" · ");
      if (metaParts.length > 0) {
        movieMetaEl.classList.add("ytsma-movie-meta-visible");
        bar.classList.add("ytsma-meta-bar-has-meta");
      } else {
        movieMetaEl.classList.remove("ytsma-movie-meta-visible");
        bar.classList.remove("ytsma-meta-bar-has-meta");
      }
    }

    return {
      element: bar,
      movieMetaEl,
      statusText,
      updateStatus,
      updateMovieMeta
    };
  }

  function findNativeDownloadBlocks(doc) {
    const blocks = [];
    [
      ...constants.SELECTORS.nativeDesktopDownloadBlock,
      ...constants.SELECTORS.nativeMobileDownloadBlock
    ].forEach((selector) => {
      doc.querySelectorAll(selector).forEach((node) => {
        if (blocks.includes(node)) {
          return;
        }
        const links = node.querySelectorAll("a[href*='/torrent/download/']");
        if (links && links.length > 0) {
          blocks.push(node);
        }
      });
    });
    return blocks;
  }

  function prepareBlockHost(block) {
    const nativeLinks = Array.from(block.querySelectorAll("a[href*='/torrent/download/']"));
    const nativeByHash = new Map();

    nativeLinks.forEach((anchor) => {
      const href = anchor.getAttribute("href") || anchor.href || "";
      const hash = parser.extractHashFromTorrentUrl(href);
      const label = String(anchor.textContent || "").trim();
      if (hash && !nativeByHash.has(hash)) {
        nativeByHash.set(hash, {
          anchor,
          label,
          href
        });
      }
    });

    const host = document.createElement("span");
    host.className = "ytsma-groups-host";

    if (nativeLinks.length > 0 && nativeLinks[0].parentNode === block) {
      block.insertBefore(host, nativeLinks[0]);
    } else {
      block.appendChild(host);
    }

    // Remove native torrent anchors from their old positions (they are remounted inside groups).
    nativeLinks.forEach((anchor) => detachNode(anchor));
    block.classList.add("ytsma-enhanced-block");

    return {
      block,
      host,
      nativeByHash
    };
  }

  function createFallbackBlock(doc) {
    const movieInfo = doc.querySelector("#movie-info");
    if (!movieInfo) {
      return null;
    }

    const block = document.createElement("p");
    block.className = "ytsma-fallback-block ytsma-enhanced-block";

    const label = document.createElement("em");
    label.className = "ytsma-fallback-label";
    label.textContent = "Available in: ";
    block.appendChild(label);

    const host = document.createElement("span");
    host.className = "ytsma-groups-host";
    block.appendChild(host);

    const bottomInfo = movieInfo.querySelector(".bottom-info");
    if (bottomInfo && bottomInfo.parentNode === movieInfo) {
      movieInfo.insertBefore(block, bottomInfo);
    } else {
      movieInfo.appendChild(block);
    }

    return {
      block,
      host,
      nativeByHash: new Map()
    };
  }

  function renderBlockGroups(blockState, torrents, settings, updateStatus) {
    const { host, nativeByHash } = blockState;
    clearChildren(host);

    const torrentList = Array.isArray(torrents) ? torrents.slice() : [];
    const knownHashes = new Set(torrentList.map((t) => t.hash));

    // Never drop a native YTS torrent link even if it wasn't present in modal/API results.
    nativeByHash.forEach((entry, hash) => {
      if (!knownHashes.has(hash)) {
        const quality = parser.normalizeQuality(entry.label);
        const sourceInfo = parser.normalizeSourceType(entry.label);
        torrentList.push({
          hash,
          quality,
          is3D: quality === "3D",
          type: sourceInfo.key,
          typeLabel: sourceInfo.label,
          videoCodec: parser.normalizeCodec(entry.label),
          bitDepth: parser.normalizeBitDepth(entry.label),
          audioChannels: "",
          isRepack: false,
          size: "",
          sizeBytes: 0,
          seeds: null,
          peers: null,
          dateUploaded: "",
          torrentUrl: entry.href,
          displayName: entry.label || quality,
          trackers: constants.DEFAULT_TRACKERS.slice()
        });
      }
    });

    const grouped = parser.groupAndSortTorrents(torrentList);
    const renderedGroups = [];

    grouped.standard.forEach((torrent) => {
      const nativeEntry = nativeByHash.get(torrent.hash) || null;
      const groupUi = createQualityGroup(torrent, settings, updateStatus, nativeEntry);
      host.appendChild(groupUi.element);
      renderedGroups.push(groupUi);
    });

    if (grouped.threeD.length > 0) {
      if (grouped.standard.length > 0) {
        const divider = document.createElement("span");
        divider.className = "ytsma-3d-divider";
        divider.setAttribute("aria-hidden", "true");
        host.appendChild(divider);
      }

      grouped.threeD.forEach((torrent) => {
        const nativeEntry = nativeByHash.get(torrent.hash) || null;
        const groupUi = createQualityGroup(torrent, settings, updateStatus, nativeEntry);
        host.appendChild(groupUi.element);
        renderedGroups.push(groupUi);
      });
    }

    return renderedGroups;
  }

  function hideNativeDownloads(doc) {
    // Only hide the redundant poster Download modal button; keep integrated "Available in:" buttons & Subtitles visible.
    constants.SELECTORS.nativePosterDownload.forEach((selector) => {
      doc.querySelectorAll(selector).forEach((node) => {
        node.classList.add("ytsma-hidden-native");
      });
    });
  }

  function createParentsGuideLink(imdbId) {
    const url = parser.buildImdbParentsGuideUrl(imdbId);
    if (!url) {
      return null;
    }

    const link = document.createElement("a");
    link.className = "ytsma-parents-guide-link";
    link.href = url;
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
    link.title = `IMDb Parents Guide (${imdbId})`;
    link.setAttribute("aria-label", `Open IMDb Parents Guide for ${imdbId}`);

    link.appendChild(parseSvgElement(SVG_ICONS.parentsGuide));

    const label = document.createElement("span");
    label.textContent = "Parents Guide";
    link.appendChild(label);

    return link;
  }

  function injectParentsGuideLinks(doc, fallbackImdbCode = "") {
    const selectors = (constants.SELECTORS && constants.SELECTORS.imdbLinks) || [];
    const seenAnchors = new Set();
    const injected = [];

    selectors.forEach((selector) => {
      doc.querySelectorAll(selector).forEach((anchor) => {
        if (!anchor || seenAnchors.has(anchor)) {
          return;
        }
        seenAnchors.add(anchor);

        if (anchor.classList && anchor.classList.contains("ytsma-parents-guide-link")) {
          return;
        }

        const href = anchor.getAttribute("href") || anchor.href || "";
        if (/\/parentalguide/i.test(href)) {
          return;
        }

        const parent = anchor.parentNode;
        if (!parent) {
          return;
        }

        if (typeof parent.querySelector === "function" && parent.querySelector(".ytsma-parents-guide-link")) {
          return;
        }

        const imdbId = parser.extractImdbId(href) || parser.extractImdbId(fallbackImdbCode);
        const guideLink = createParentsGuideLink(imdbId);
        if (!guideLink) {
          return;
        }

        const isRatingRow = parent.classList && parent.classList.contains("rating-row");
        if (isRatingRow) {
          parent.appendChild(guideLink);
        } else {
          let nextNode = anchor.nextSibling || null;
          if (!nextNode && Array.isArray(parent.children)) {
            const idx = parent.children.indexOf(anchor);
            if (idx !== -1 && idx + 1 < parent.children.length) {
              nextNode = parent.children[idx + 1];
            }
          }
          if (typeof parent.insertBefore === "function") {
            parent.insertBefore(guideLink, nextNode);
          } else {
            parent.appendChild(guideLink);
          }
        }

        injected.push(guideLink);
      });
    });

    return injected;
  }

  function findMetaBarTarget(doc, blockStates) {
    const movieInfo = doc.querySelector("#movie-info");
    if (!movieInfo) {
      return null;
    }

    if (blockStates && blockStates.length > 0 && blockStates[0].block.parentNode === movieInfo) {
      return { parent: movieInfo, beforeNode: blockStates[0].block };
    }

    const desktopDownloadP = movieInfo.querySelector("p.hidden-xs.hidden-sm");
    if (desktopDownloadP && desktopDownloadP.parentNode === movieInfo) {
      return { parent: movieInfo, beforeNode: desktopDownloadP };
    }

    const bottomInfo = movieInfo.querySelector(".bottom-info");
    if (bottomInfo && bottomInfo.parentNode === movieInfo) {
      return { parent: movieInfo, beforeNode: bottomInfo };
    }

    return { parent: movieInfo, beforeNode: null };
  }

  function isMovieDetailPage() {
    return Boolean(document.querySelector("#movie-info"));
  }

  function mountInlineController(doc, initialData, settings) {
    const nativeBlocks = findNativeDownloadBlocks(doc);
    let blockStates = nativeBlocks.map((block) => prepareBlockHost(block));

    if (blockStates.length === 0) {
      const fallback = createFallbackBlock(doc);
      if (!fallback) {
        return null;
      }
      blockStates = [fallback];
    }

    const metaBar = createMetaBar();
    const metaTarget = findMetaBarTarget(doc, blockStates);
    if (metaTarget) {
      metaTarget.parent.insertBefore(metaBar.element, metaTarget.beforeNode);
    }

    let primaryGroups = [];

    function render(data) {
      metaBar.updateMovieMeta(data, settings);
      const torrents = (data && data.torrents) || [];
      primaryGroups = [];

      blockStates.forEach((state, index) => {
        const rendered = renderBlockGroups(state, torrents, settings, metaBar.updateStatus);
        if (index === 0) {
          primaryGroups = rendered;
        }
      });

      return primaryGroups;
    }

    render(initialData);

    return {
      metaBar,
      statusText: metaBar.statusText,
      movieMetaEl: metaBar.movieMetaEl,
      updateStatus: metaBar.updateStatus,
      blockStates,
      render,
      getGroups: () => primaryGroups
    };
  }

  async function init() {
    // Guard against running outside movie detail pages or injecting twice.
    if (!isMovieDetailPage() || document.querySelector(".ytsma-groups-host")) {
      return false;
    }

    const origin = global.location && global.location.origin ? global.location.origin : "";
    const pageData = parser.extractMoviePageData(document, origin);
    const settings = await settingsStore.loadSettings();

    // Add IMDb Parents Guide link right beside YTS's native IMDb button (works offline / zero-API).
    injectParentsGuideLinks(document);

    // If DOM had no torrents and API enrichment is disabled or no movieId exists, bail gracefully.
    if (pageData.torrents.length === 0 && (!settings.enableApiEnrichment || !pageData.movieId)) {
      return false;
    }

    let controller = null;
    if (pageData.torrents.length > 0) {
      controller = mountInlineController(document, pageData, settings);
      if (controller && settings.hideNativeDownloads) {
        hideNativeDownloads(document);
      }
    }

    // Optional YTS API v2 enrichment (skipped completely when disabled in settings).
    if (settings.enableApiEnrichment && pageData.movieId) {
      const apiMovie = await api.fetchMovieDetails(pageData.movieId, {
        origin,
        apiSource: settings.apiSource
      });

      if (apiMovie) {
        if (apiMovie.imdbCode) {
          injectParentsGuideLinks(document, apiMovie.imdbCode);
        }

        const enriched = api.mergeApiData(pageData, apiMovie, origin);
        if (enriched.torrents.length > 0) {
          if (controller) {
            controller.render(enriched);
          } else {
            controller = mountInlineController(document, enriched, settings);
            if (controller && settings.hideNativeDownloads) {
              hideNativeDownloads(document);
            }
          }
        }
      }
    }

    return Boolean(controller);
  }

  YTSMA.ui.injector = {
    formatYtsNativeLabel,
    createQualityGroup,
    mountInlineController,
    hideNativeDownloads,
    createParentsGuideLink,
    injectParentsGuideLinks,
    findNativeDownloadBlocks,
    init
  };
})(window);

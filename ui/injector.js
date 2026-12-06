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

  // Inline SVG icons keep the content script self-contained and sharp on HiDPI displays.
  const SVG_ICONS = {
    magnet: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15\"/><path d=\"m5 8 4 4\"/><path d=\"m12 15 4 4\"/></svg>",
    torrent: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"7 10 12 15 17 10\"/><line x1=\"12\" y1=\"15\" x2=\"12\" y2=\"3\"/></svg>",
    copy: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/><rect x=\"8\" y=\"2\" width=\"8\" height=\"4\" rx=\"1\" ry=\"1\"/></svg>",
    append: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"12\" y1=\"8\" x2=\"12\" y2=\"16\"/><line x1=\"8\" y1=\"12\" x2=\"16\" y2=\"12\"/></svg>"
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

  function buildRowTooltip(torrent, settings) {
    const lines = [`Magnet Download: ${torrent.displayName || parser.formatShortQualityLabel(torrent)}`];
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

  function createQualityRow(torrent, settings, updateStatus) {
    const magnetLink = magnet.buildMagnetLink({
      hash: torrent.hash,
      title: torrent.displayName,
      trackers: torrent.trackers
    });
    const shortLabel = parser.formatShortQualityLabel(torrent);

    const row = document.createElement("div");
    row.className = "ytsma-row";
    row.setAttribute("data-hash", torrent.hash);
    row.setAttribute("data-quality", torrent.quality);

    // Primary Magnet Download link
    const magnetBtn = document.createElement("a");
    magnetBtn.className = "ytsma-btn ytsma-btn-magnet";
    magnetBtn.href = magnetLink;
    magnetBtn.title = buildRowTooltip(torrent, settings);
    magnetBtn.setAttribute("aria-label", `Magnet Download ${shortLabel}`);

    const iconBadge = document.createElement("span");
    iconBadge.className = "ytsma-icon";
    iconBadge.appendChild(parseSvgElement(SVG_ICONS.magnet));

    const infoBlock = document.createElement("span");
    infoBlock.className = "ytsma-row-info";

    const primaryGroup = document.createElement("span");
    primaryGroup.className = "ytsma-primary-group";

    const qualitySpan = document.createElement("span");
    qualitySpan.className = "ytsma-quality";
    qualitySpan.textContent = torrent.quality;
    primaryGroup.appendChild(qualitySpan);

    if (torrent.typeLabel) {
      const sourceSpan = document.createElement("span");
      sourceSpan.className = "ytsma-source";
      sourceSpan.textContent = torrent.typeLabel;
      primaryGroup.appendChild(sourceSpan);
    }

    if (settings.showCodecAudio) {
      if (torrent.videoCodec) {
        const codecChip = document.createElement("span");
        codecChip.className = `ytsma-chip ${torrent.videoCodec.toLowerCase() === "x265" ? "ytsma-chip-x265" : "ytsma-chip-codec"}`;
        codecChip.textContent = torrent.bitDepth && Number(torrent.bitDepth) >= 10
          ? `${torrent.videoCodec} ${torrent.bitDepth}bit`
          : torrent.videoCodec;
        primaryGroup.appendChild(codecChip);
      }

      if (torrent.audioChannels) {
        const audioChip = document.createElement("span");
        audioChip.className = "ytsma-chip ytsma-chip-audio";
        audioChip.textContent = torrent.audioChannels;
        primaryGroup.appendChild(audioChip);
      }

      if (torrent.isRepack) {
        const repackChip = document.createElement("span");
        repackChip.className = "ytsma-chip ytsma-chip-repack";
        repackChip.textContent = "REPACK";
        primaryGroup.appendChild(repackChip);
      }
    }

    infoBlock.appendChild(primaryGroup);

    const metaGroup = document.createElement("span");
    metaGroup.className = "ytsma-meta-group";

    if (settings.showFileSize && torrent.size) {
      const sizeSpan = document.createElement("span");
      sizeSpan.className = "ytsma-size";
      sizeSpan.textContent = torrent.size;
      metaGroup.appendChild(sizeSpan);
    }

    if (settings.enableApiEnrichment && settings.showSeedsPeers && typeof torrent.seeds === "number") {
      const healthSpan = document.createElement("span");
      healthSpan.className = `ytsma-health ${getHealthTierClass(torrent.seeds)}`;
      const seedLabel = `S:${formatSeedCount(torrent.seeds)}`;
      const peerLabel = typeof torrent.peers === "number" ? ` P:${torrent.peers}` : "";
      healthSpan.textContent = `${seedLabel}${peerLabel}`;
      metaGroup.appendChild(healthSpan);
    }

    if (metaGroup.children.length > 0) {
      infoBlock.appendChild(metaGroup);
    }

    magnetBtn.appendChild(iconBadge);
    magnetBtn.appendChild(infoBlock);
    row.appendChild(magnetBtn);

    // Optional .torrent file download button
    let torrentButton = null;
    if (settings.showTorrentButton && torrent.torrentUrl) {
      torrentButton = document.createElement("a");
      torrentButton.className = "ytsma-btn ytsma-btn-action ytsma-btn-torrent";
      torrentButton.href = torrent.torrentUrl;
      torrentButton.setAttribute("rel", "nofollow");
      torrentButton.title = `Download .torrent File (${shortLabel})`;
      torrentButton.setAttribute("aria-label", `Download .torrent File ${shortLabel}`);
      torrentButton.appendChild(parseSvgElement(SVG_ICONS.torrent));
      row.appendChild(torrentButton);
    }

    // Copy Magnet action button
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "ytsma-btn ytsma-btn-action ytsma-btn-copy";
    copyButton.title = `Copy Magnet (${shortLabel})`;
    copyButton.setAttribute("aria-label", `Copy Magnet ${shortLabel}`);
    copyButton.appendChild(parseSvgElement(SVG_ICONS.copy));

    copyButton.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        await browserApi.clipboard.writeText(magnetLink);
        updateStatus(`Copied ${shortLabel}!`);
      } catch (_err) {
        updateStatus("Error!", true);
      }
    });

    // Append Magnet action button
    const appendButton = document.createElement("button");
    appendButton.type = "button";
    appendButton.className = "ytsma-btn ytsma-btn-action ytsma-btn-append";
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
          return;
        }
        await browserApi.clipboard.writeText(current ? `${current}\n${magnetLink}` : magnetLink);
        updateStatus(`Appended ${shortLabel}!`);
      } catch (_err) {
        updateStatus("Error!", true);
      }
    });

    row.appendChild(copyButton);
    row.appendChild(appendButton);

    return {
      element: row,
      magnetLink,
      magnetBtn,
      torrentButton,
      copyButton,
      appendButton,
      torrent
    };
  }

  function createMagnetPanel(initialData, settings) {
    const panel = document.createElement("section");
    panel.className = "ytsma-panel";
    panel.setAttribute("aria-label", "YTS Magnet Downloads");

    // Shared top header with movie metadata on the left and ONE status text above all qualities.
    const header = document.createElement("div");
    header.className = "ytsma-header";

    const headerLeft = document.createElement("div");
    headerLeft.className = "ytsma-header-left";

    const heading = document.createElement("span");
    heading.className = "ytsma-heading";
    heading.textContent = "Magnet Downloads";
    headerLeft.appendChild(heading);

    const movieMetaEl = document.createElement("span");
    movieMetaEl.className = "ytsma-movie-meta";
    headerLeft.appendChild(movieMetaEl);

    const statusText = document.createElement("span");
    statusText.setAttribute("aria-live", "polite");
    statusText.className = "ytsma-status-text";

    header.appendChild(headerLeft);
    header.appendChild(statusText);

    const body = document.createElement("div");
    body.className = "ytsma-body";

    panel.appendChild(header);
    panel.appendChild(body);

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

    let renderedRows = [];

    function render(data) {
      clearChildren(body);
      renderedRows = [];

      // Populate optional movie-level API metadata in header (runtime, MPA rating).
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
      } else {
        movieMetaEl.classList.remove("ytsma-movie-meta-visible");
      }

      const grouped = parser.groupAndSortTorrents((data && data.torrents) || []);

      if (grouped.standard.length > 0) {
        const standardList = document.createElement("div");
        standardList.className = "ytsma-list ytsma-list-standard";

        grouped.standard.forEach((torrent) => {
          const rowUi = createQualityRow(torrent, settings, updateStatus);
          standardList.appendChild(rowUi.element);
          renderedRows.push(rowUi);
        });

        body.appendChild(standardList);
      }

      // Separate 3D releases into their own clearly labeled sub-section.
      if (grouped.threeD.length > 0) {
        const section3d = document.createElement("div");
        section3d.className = "ytsma-section-3d";

        const subHeader = document.createElement("div");
        subHeader.className = "ytsma-sub-header";

        const subBadge = document.createElement("span");
        subBadge.className = "ytsma-sub-badge";
        subBadge.textContent = "3D";

        const subTitle = document.createElement("span");
        subTitle.className = "ytsma-sub-title";
        subTitle.textContent = "3D Releases";

        subHeader.appendChild(subBadge);
        subHeader.appendChild(subTitle);
        section3d.appendChild(subHeader);

        const list3d = document.createElement("div");
        list3d.className = "ytsma-list ytsma-list-3d";

        grouped.threeD.forEach((torrent) => {
          const rowUi = createQualityRow(torrent, settings, updateStatus);
          list3d.appendChild(rowUi.element);
          renderedRows.push(rowUi);
        });

        section3d.appendChild(list3d);
        body.appendChild(section3d);
      }

      return renderedRows;
    }

    render(initialData);

    return {
      element: panel,
      statusText,
      movieMetaEl,
      updateStatus,
      render,
      getRows: () => renderedRows
    };
  }

  function hideNativeTorrentBlock(paragraph) {
    if (!paragraph || !paragraph.querySelector) {
      return;
    }

    const torrentLinks = Array.from(paragraph.querySelectorAll("a[href*='/torrent/download/']"));
    if (torrentLinks.length === 0) {
      return;
    }

    const allLinks = Array.from(paragraph.querySelectorAll("a"));
    const nonTorrentLinks = allLinks.filter((link) => !torrentLinks.includes(link));

    // If the paragraph has no preserved controls (like Download Subtitles), hide the whole block cleanly.
    if (nonTorrentLinks.length === 0) {
      paragraph.classList.add("ytsma-hidden-native");
      return;
    }

    // Otherwise hide only torrent-specific elements while preserving Download Subtitles.
    torrentLinks.forEach((link) => link.classList.add("ytsma-hidden-native"));

    const childNodes = Array.from(paragraph.children || []);
    let reachedPreservedLink = false;

    childNodes.forEach((child) => {
      if (nonTorrentLinks.includes(child)) {
        reachedPreservedLink = true;
        return;
      }

      const tag = String(child.tagName || "").toUpperCase();
      if (tag === "EM") {
        child.classList.add("ytsma-hidden-native");
      } else if (tag === "SPAN" && !reachedPreservedLink) {
        child.classList.add("ytsma-hidden-native");
      } else if (tag === "BR" && !reachedPreservedLink) {
        child.classList.add("ytsma-hidden-native");
      }
    });
  }

  function hideNativeDownloads(doc) {
    constants.SELECTORS.nativePosterDownload.forEach((selector) => {
      doc.querySelectorAll(selector).forEach((node) => {
        node.classList.add("ytsma-hidden-native");
      });
    });

    const blocks = [];
    [
      ...constants.SELECTORS.nativeDesktopDownloadBlock,
      ...constants.SELECTORS.nativeMobileDownloadBlock
    ].forEach((selector) => {
      doc.querySelectorAll(selector).forEach((node) => {
        if (!blocks.includes(node)) {
          blocks.push(node);
        }
      });
    });

    blocks.forEach((block) => hideNativeTorrentBlock(block));
  }

  function findInjectionTarget(doc) {
    const movieInfo = doc.querySelector("#movie-info");
    if (!movieInfo) {
      return null;
    }

    // Prefer inserting directly above YTS's desktop "Available in:" paragraph, or above .bottom-info.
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

  async function init() {
    // Guard against running outside movie detail pages or injecting twice.
    if (!isMovieDetailPage() || document.querySelector(".ytsma-panel")) {
      return false;
    }

    const origin = global.location && global.location.origin ? global.location.origin : "";
    const pageData = parser.extractMoviePageData(document, origin);
    const settings = await settingsStore.loadSettings();

    // If DOM had no torrents and API enrichment is disabled or no movieId exists, bail gracefully.
    if (pageData.torrents.length === 0 && (!settings.enableApiEnrichment || !pageData.movieId)) {
      return false;
    }

    const target = findInjectionTarget(document);
    if (!target) {
      return false;
    }

    let panel = null;
    if (pageData.torrents.length > 0) {
      panel = createMagnetPanel(pageData, settings);
      target.parent.insertBefore(panel.element, target.beforeNode);

      if (settings.hideNativeDownloads) {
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
        const enriched = api.mergeApiData(pageData, apiMovie, origin);
        if (enriched.torrents.length > 0) {
          if (panel) {
            panel.render(enriched);
          } else {
            panel = createMagnetPanel(enriched, settings);
            target.parent.insertBefore(panel.element, target.beforeNode);
            if (settings.hideNativeDownloads) {
              hideNativeDownloads(document);
            }
          }
        }
      }
    }

    return Boolean(panel);
  }

  YTSMA.ui.injector = {
    createQualityRow,
    createMagnetPanel,
    hideNativeDownloads,
    findInjectionTarget,
    init
  };
})(window);

# YTS Magnet Assistant

Surface sorted magnet and `.torrent` download controls directly on YTS movie detail pages, with one-click **Copy**, **Append to Clipboard**, **separated 3D releases**, and customizable **YTS API v2 enrichment**.

Inspired by [1337x-Magnet-Assistant](https://github.com/djfdat/1337x-Magnet-Assistant) and [AudioBookBay-Magnet-Assistant](https://github.com/djfdat/AudioBookBay-Magnet-Assistant).

---

## Key Features

- **Surfaced Multi-Quality Controls:** Brings every available torrent quality directly onto the main movie info panel (`#movie-info`) — no modal popup required.
- **Highest-to-Lowest Quality Sorting:** Automatically orders standard releases from highest to lowest quality (`2160p` → `1080p` → `720p` → `480p`), preferring `BluRay` over `WEB`, `x265` over `x264`, higher bit depth (`10-bit`), higher audio channels (`5.1` over `2.0`), larger file size, and higher seed counts.
- **Separated 3D Section:** Automatically separates `3D` torrents into their own clearly labeled **3D Releases** sub-section below standard 2D qualities.
- **Per-Quality Actions & Single Shared Status Header:**
  - **Magnet Download:** Direct `magnet:` link using live page trackers (cleanly stripping YTS's `dk=` tracking token) with official YTS fallback trackers.
  - **`.torrent` File Download:** Optional direct `.torrent` download button on every quality row.
  - **Copy & Append to Clipboard:** One-click copy or newline-delimited append with automatic duplicate detection, feeding a **single shared status indicator above** the list (`Copied 2160p WEB x265!`, `Appended 1080p BluRay!`, `Duplicate!`).
- **Hide Native Download Links (Optional):** Settings toggle to hide YTS's original "Available in:" torrent links and poster Download button while preserving the **Download Subtitles** button.
- **Customizable YTS API v2 Enrichment:**
  - Optionally queries `/api/v2/movie_details.json` (with automatic fallback to YTS's official `https://movies-api.accel.li/api/v2/` host) to display color-coded **Seeds/Peers**, **video codec / 10-bit / audio channels / REPACK** badges, **movie runtime & MPA rating**, and **upload date tooltips**.
  - Every metadata option can be individually toggled, or API enrichment can be **disabled altogether** for zero-network HTML-only operation.

---

## Supported Official Domains

Verified against YTS's official status portals (`yifystatus.com` / `ytsproxies.com`):

- `yts.pw` (default)
- `yts.gg`
- `yts.bz`
- `yts.lt`
- `yts.am`
- `yts.ag`

---

## Installation (Unpacked / Developer Mode)

### Chrome / Edge / Brave
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer Mode**.
3. Click **Load unpacked** and select this repository folder.

### Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...** and select `manifest.json`.

---

## Development & Tests

Run the zero-dependency Node test suite:

```bash
node --test
```

To inspect the multi-quality UI locally without visiting YTS, open `docs/screenshot-fixtures/movie-demo.html` in any browser.

---

## License

MIT License — see [LICENSE](LICENSE).

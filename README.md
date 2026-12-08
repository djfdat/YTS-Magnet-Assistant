# YTS Magnet Assistant

Integrates compact connected **Magnet**, **Copy**, and **Append to Clipboard** icon button groups directly onto YTS's existing `"Available in:"` torrent download quality buttons, with highest-to-lowest quality sorting and optional **YTS API v2 enrichment**.

Inspired by [1337x-Magnet-Assistant](https://github.com/djfdat/1337x-Magnet-Assistant) and [AudioBookBay-Magnet-Assistant](https://github.com/djfdat/AudioBookBay-Magnet-Assistant).

---

## Key Features

- **Integrated Compact Quality Button Groups:** Enhances YTS's existing `"Available in:"` quality pills in place — attaching a compact 24px icon group (`Magnet`, `Copy`, `Append`) directly onto each quality button with zero bulky panels or duplicated rows.
- **Highest-to-Lowest Quality Sorting:** Automatically orders standard releases from highest to lowest quality (`2160p` → `1080p` → `720p` → `480p`), preferring `BluRay` over `WEB`, `x265` over `x264`, higher bit depth (`10-bit`), higher audio channels (`5.1` over `2.0`), larger file size, and higher seed counts, with `3D` releases cleanly separated and tinted blue.
- **Connected Per-Quality Actions & Shared Status Toast:**
  - **Native `.torrent` Download (or Direct Magnet):** Clicking the quality label preserves native `.torrent` download by default (or switches to direct `magnet:` links when disabled in settings).
  - **Magnet Icon Button:** Direct `magnet:` link using live page trackers (cleanly stripping YTS's `dk=` tracking token) with official YTS fallback trackers.
  - **Copy & Append Icon Buttons:** One-click copy or newline-delimited append with automatic duplicate detection, tactile button flash, and a single shared status indicator (`Copied 2160p WEB x265!`, `Appended 1080p BluRay!`, `Duplicate!`).
- **IMDb Parents Guide Link:** Automatically places a compact **Parents Guide** button right next to YTS's native IMDb rating button (`https://www.imdb.com/title/<imdb_id>/parentalguide`), working even without API calls.
- **Hide Poster Download Modal Button (Optional):** Settings toggle to hide YTS's green poster Download button while preserving the integrated quality buttons and **Download Subtitles** button.
- **Customizable YTS API v2 Enrichment:**
  - Optionally queries `/api/v2/movie_details.json` (with automatic fallback to YTS's official `https://movies-api.accel.li/api/v2/` host) to display compact inline **seeder health**, **codec/REPACK tags**, subtle **movie runtime & MPA rating**, and detailed **hover tooltips** (audio channels, bit depth, upload date, seeds/peers).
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

## Packaging for Distribution

Build store-ready Chromium (`.zip`) and Firefox (`.xpi`) archives plus SHA-256 checksums in `dist/`:

```bash
python3 scripts/package.py
```

This validates `manifest.json`, includes only runtime extension assets (excluding `tests/`, `docs/`, and development files), strips `browser_specific_settings` from the Chromium manifest to avoid unrecognized-key warnings, and preserves `browser_specific_settings.gecko` in the Firefox `.xpi` package.

---

## License

MIT License — see [LICENSE](LICENSE).

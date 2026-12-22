# Third-party notices

This plugin now includes required-only auto-study modules adapted from the reference project below: media playback control, rendered exercise snapshots, trusted option clicks, inline blank filling, submission, and optional AI/STT helpers. It still does not include the reference project's forged official-answer retrieval helper, and it never processes non-required (optional) items.

Parts of the CDP transport, browser/session flow, and study automation were adapted from:

- **ucampus-auto** — <https://github.com/66Union/ucampus-auto>
- Copyright © 2026 66Union
- MIT License; the full license text is in [`LICENSE`](LICENSE).

Adapted source areas:

- `lib/cdp.mjs` — minimal Chrome DevTools Protocol client.
- `lib/browser.mjs` and `lib/launch-edge.ps1` — managed dedicated-profile Edge startup and tab helpers.
- `lib/app.mjs` — U Campus session detection, course list endpoint, and response normalization.
- `lib/player.mjs` — task-tree flattening (filtered to required items only), progress API use, tutorial URL construction, rendered snapshot navigation, media playback control, trusted option clicks, blank filling, submission, and reading dwell.
- `lib/mouse.mjs` — trusted mouse trajectory over CDP Input events.
- `lib/pages/player.js` — page-side snapshot, option targets, blank filling, notice dismissal, and media control.
- `lib/ai.mjs` — optional OpenAI-compatible answer solver prompt/response handling.
- `lib/stt.mjs` — optional OpenAI-compatible speech-to-text helper.

This plugin is not affiliated with or endorsed by Unipus, FLTRP, Microsoft, DeepSeek, or any school. Use it only with your own account and in accordance with your institution's academic integrity rules and the platform's terms of service.

# EzEyeGaze

A free, open-source, **serverless** eye-gaze communication board (AAC) that runs in the browser. Build talking screens for children who communicate with their eyes.

No account, no ads, no tracking, no backend. Everything stays on the device. Translatable into any language, with right-to-left support.

## Try it now

**https://scriptcoil.github.io/ezeyegaze/** - open it in any browser, nothing to install.

## Run it

It is static files only. Pick one:

```bash
python3 -m http.server 8000     # then open http://localhost:8000
```
or host the folder on GitHub Pages / Netlify / any static host. On first visit over http(s) it registers a service worker so it works offline and can be installed ("Add to home screen" / "Install app").

> Opening `index.html` directly from disk (`file://`) works for the boards, but the component store and offline mode need a web server.

## Camera eye gaze (beta)

No eye tracker? A laptop webcam can be set up as one (calibration with dots, fixing dots one by one, manual tuning). It is far less precise than real hardware, works best with big cells, and the video never leaves the device. See [docs/CAMERA.md](docs/CAMERA.md). The vendored MediaPipe files (about 18 MB, Apache-2.0) are in `vendor/mediapipe/`.

## Features

| | |
|---|---|
| **Eye gaze** | Dwell selection (look at a cell; a bar fills, then it activates). Works with any tracker that moves the mouse pointer (Tobii etc.). Mouse/touch also work. Adjustable dwell time. |
| **Main menu** | The first screen: **Talk, Calls, Games, Books**. Every tile is an ordinary editable cell (text, size, colour, picture, position). |
| **Boards** | Per-board columns/rows, spacing, corner roundness, background colour or image, optional sentence bar. Boards link to each other (folders), with Home/Back. |
| **Cells** | Per-cell width/height, position, colours, text size and position (above/below/hidden), emoji icon, picture size and fit. **Drag to move, drag ◢ to resize**, or type exact numbers. |
| **Phone calls** | A cell can hold a `tel:`, `sms:`, WhatsApp or video-call link. The phone's own app places the call (a browser cannot), and the child is asked “Call Mom?” first. |
| **Voice** | Browser text-to-speech (any installed voice; Hebrew text auto-selects a Hebrew voice), or **record your own voice** per cell. Sentence bar with Speak / Backspace / Clear. |
| **Free symbols** | One-click search of the free [ARASAAC](https://arasaac.org) pictogram library, per cell or **auto-fill a whole board**. |
| **Smart AI (optional)** | Bring your own key for Claude, ChatGPT, Grok, Gemini, or any OpenAI-compatible endpoint (e.g. local Ollama). Suggests next words; generates whole boards from a description ("kitchen words for a 4-year-old"). |
| **Games & books** | Balloons, memory, find-the-animal/colour/fruit, counting, magic sparkles, piano and a talking book. Every game has a start screen (Start / Exit) and an end screen (Play again / Exit). Wrong answers never punish. |
| **Components** | Games, books and tools are sandboxed mini-apps loaded from open repositories. See [docs/COMPONENTS.md](docs/COMPONENTS.md). |
| **Any language** | English and Hebrew (full right-to-left) built in. Add any language in the app (AI-assisted or from a file) or via a pull request: see [docs/TRANSLATING.md](docs/TRANSLATING.md). |
| **Data safety** | Saved on-device (IndexedDB) with persistent-storage request, automatic safety copies (restore previous versions), backup reminder, **Export all / Import** (boards, recordings, pictures, components, settings) to move to another device. Optional edit PIN. |

## Privacy and safety

* Nothing is sent anywhere unless you turn on AI (your sentence/board vocabulary goes to the provider you chose, with the key you supplied) or use symbol search (the search word goes to arasaac.org).
* The API key is stored only in this browser. It is **not** included in exports unless you tick the box. For a multi-user deployment, put a small proxy in front instead of shipping keys to browsers.
* Components run in a sandboxed iframe with a strict Content-Security-Policy: no network, no access to boards, keys or storage.

## Hebrew voices

Browsers rarely have a Hebrew voice, so EzEyeGaze has a girl and a boy of its own that run in the page (about 100 MB the first time, then offline). See [docs/HEBREW-VOICE.md](docs/HEBREW-VOICE.md).

## Symbols licence

ARASAAC pictograms are by Sergio Palao, property of the Government of Aragón, licence [CC BY-NC-SA](https://arasaac.org/terms-of-use). They are fetched on demand, not bundled. Keep the attribution shown in Settings; non-commercial use only.

## Project layout

```
index.html              the whole app (HTML + CSS + JS, no build step)
locales/                translations: index.json (language list), <code>.json, template.json (generated)
components/             built-in games and books + registry.json
tools/extract-i18n.mjs  extracts UI strings → locales/template.json, checks translations
sw.js, manifest.webmanifest, icon.svg    offline / installable
docs/                   COMPONENTS.md (write games), TRANSLATING.md (add a language)
tests/                  end-to-end tests (Playwright)
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Good first areas: more languages ([docs/TRANSLATING.md](docs/TRANSLATING.md)), more games and books, accessibility, switch-scanning access, more AI providers.

## Roadmap ideas

Webcam-only gaze tracking (needs an in-browser model; kept out of the core for privacy and size), switch scanning, board sharing gallery, word prediction without AI, multi-user profiles, Android/iOS wrapper.

## Disclaimer

Not a medical device. Please involve a speech-language therapist when setting up a communication system for a child.

## Licence

MIT, see [LICENSE](LICENSE).

---

## עברית

**EzEyeGaze** היא תוכנה חינמית בקוד פתוח לתקשורת בעזרת מבט (AAC) שרצה בדפדפן, ללא שרת וללא חשבון. אפשר לבנות לוחות תקשורת לילדים: משבצות בגודל ובצבע שבוחרים, תמונות וסמלים חינמיים, קול מוקלט של ההורה, קישור בין מסכים, ספרים ומשחקים, ובינה מלאכותית אופציונלית. הממשק תומך בעברית וביישור מימין לשמאל. כל המידע נשמר במכשיר, וניתן לייצא ולייבא אותו למכשיר אחר (⚙️ ← ייצוא הכול).

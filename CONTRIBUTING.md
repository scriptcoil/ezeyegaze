# Contributing

Thanks for helping children communicate! Everything is plain HTML/CSS/JS with **no build step**, so you can edit `index.html` and refresh.

## Setup

```bash
python3 -m http.server 8000        # serve the folder
cd tests && npm install            # test dependencies (playwright-core)
```
Tests need a Chromium. Either `npx playwright install chromium`, or set `CHROME_PATH` to an existing Chrome/Chromium binary. With the server running:

```bash
cd tests && npm test               # BASE_URL defaults to http://localhost:8000
                                   # (checks translations, then UI, games, languages and data-safety)
```

## Guidelines

* **Eye-gaze first**: large targets, no tiny controls for the child, nothing that can be triggered accidentally. Settings/edit controls must not use `data-dwell`.
* **Privacy first**: no analytics, no third-party scripts, no network calls except those the user explicitly enables. New network features must be opt-in and documented in the README.
* **Keep it serverless and dependency-free.** Avoid adding a build system or runtime libraries unless there is a strong reason.
* **Never lose user data.** Changes to the data format must keep import of older exports working (see `importData`).
* **RTL/Hebrew** must keep working: use logical CSS (`inset-inline-end`), test with the Hebrew UI.
* **Translations**: every user-visible string is looked up by its English text. Wrap strings made in JavaScript in `tr('…')` (use `{name}` placeholders, never string concatenation), then run `node tools/extract-i18n.mjs` and add the new strings to `locales/he.json`. `npm run i18n` fails if a built-in language is incomplete. See [docs/TRANSLATING.md](docs/TRANSLATING.md).
* **Games and books** go in `components/<name>/` and must be listed in `components/registry.json`. They must use the start/end screens (`Ez.start` / `Ez.end`), gaze-sized buttons (`data-dwell`), and never punish a wrong answer. See `docs/COMPONENTS.md`.

## Pull requests

Describe what changed and how you tested it. UI changes: include a screenshot (English and Hebrew if layout is affected).

# Translating EzEyeGaze

Every user-visible string is looked up by its **English text**. A translation is one flat JSON file:

```json
{
  "✏️ Edit": "✏️ Éditer",
  "Call {name}?": "Appeler {name} ?",
  "seed:dog": "chien"
}
```

* Keep `{placeholders}`, emoji and HTML tags (`<b>…</b>`) exactly as they are.
* Keys starting with `seed:` are everyday words and sentences used on the starter boards and in the games (`seed:red`, `seed:The end.`). Translate them naturally.
* Missing keys simply show in English, so a partial translation already works.

## Option 1: in the app (no tools)

⚙️ Settings → **🌐 Add or edit a translation…**

* Fill in the language name (in that language), a code (`fr`), direction, speech and symbol language codes.
* **✨ Translate with AI** uses your own API key (Claude, ChatGPT, Grok, Gemini or any OpenAI-compatible service) and translates all strings in a few requests.
* Or **Import file…** to load a JSON file, **Empty template** to download the list of strings to translate by hand.
* The language is stored on the device. **Export this language** saves the file so you can share it.

Please have a native speaker review AI translations, especially short words on the children's boards.

## Option 2: contribute it to the project

1. Run `node tools/extract-i18n.mjs` to refresh `locales/template.json`.
2. Copy it to `locales/<code>.json` and fill in the values (or export it from the app).
3. Add the language to `locales/index.json`:
   ```json
   { "code": "fr", "name": "Français", "dir": "ltr", "speech": "fr-FR", "symbols": "fr" }
   ```
   `dir` is `rtl` for Arabic, Hebrew, Persian, Urdu… `speech` is the text-to-speech language, `symbols` is the [ARASAAC](https://arasaac.org) language for picture search.
4. Add the files to the offline list in `sw.js`.
5. `node tools/extract-i18n.mjs --check fr` must report the language complete.

## For developers

Wrap strings built in JavaScript with `tr('English text {name}', { name })`. Never join translated pieces together. Components use `Ez.t(...)`. After adding strings run `node tools/extract-i18n.mjs` and update `locales/he.json` (`npm run i18n` in `tests/` fails otherwise).

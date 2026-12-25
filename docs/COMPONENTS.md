# Writing components (books, games, tools)

A component is a **single self-contained HTML file** that EzEyeGaze loads into a sandboxed iframe when a child selects its cell.

## Sandbox rules

* The iframe has `sandbox="allow-scripts"` (no same-origin access) and a CSP of
  `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:`.
* So: **inline all JS/CSS, embed images as `data:` URLs, no `fetch`/XHR, no external scripts, fonts or images.** Web Audio, `canvas`, `speechSynthesis`-free UI are fine.
* Your file **must contain a `<head>`** (the SDK and CSP are injected right after it).

## The `Ez` SDK (injected automatically)

```js
Ez.ready(() => {
  Ez.config      // per-cell settings object (JSON), editable by the parent in the cell editor
  Ez.lang        // 'en' | 'he'  (UI language); document dir is already set to rtl/ltr
  Ez.speak(text) // speak with the user's chosen voice
  Ez.addWord(text)       // append a word to the sentence bar
  Ez.saveConfig(obj)     // persist new settings for this cell (e.g. from an in-component editor)
  Ez.close()             // return to the board
  Ez.tone(freq, seconds, wave, volume)  // play a note (wave: sine|triangle|square|sawtooth)
  Ez.pop()               // a short “pop” sound
  Ez.t('English text', {name: 'x'})     // translate a UI string with the user's language ({name} placeholders)
  Ez.w('dog')            // translate an everyday word (the “seed:” strings of the locale file)
  Ez.start({icon, text, play})          // START SCREEN: shows the game behind a card with big Start and Exit buttons
  Ez.end({message, stars, again})       // END SCREEN: big Play again and Exit buttons (speaks the message)
});
```

**Eye-gaze buttons:** add `data-dwell` to any clickable element and the SDK gives it dwell selection with the progress bar. The user's dwell time is applied automatically (use `data-dwell-ms="500"` for a faster button, e.g. piano keys). Use large targets.

**Sounds:** call `Ez.tone` / `Ez.pop` instead of creating your own `AudioContext`: the host plays them, because an iframe the user never clicked cannot start audio.

## Game guidelines

1. Build the game first, then call `Ez.start(...)`, so the child sees the game behind the start card. Start the action (timers, speech) only in `play`.
2. When the game ends call `Ez.end({ stars, again })`. `again` restarts the game; **Exit** is always offered.
3. **Never punish.** A wrong choice fades out and the child can try again. No lives, no timers that run out.
4. Speak prompts (`Ez.speak`) and write every visible string with `Ez.t('…')`, so it can be translated. Add the English text to `locales/` (run `node tools/extract-i18n.mjs`).
5. Big targets, high contrast, one thing at a time.

## Publishing

1. Make a GitHub repo with `registry.json` at the root and your component files next to it.
2. Users add the source `owner/repo` (or `owner/repo@branch`, or a full URL to a `registry.json`) in **Edit → 🧩 Components → Sources**.

`registry.json`:

```json
{
  "name": "My components",
  "components": [
    {
      "id": "colors",
      "name": "Colour game", "name_he": "משחק צבעים",
      "icon": "🎨",
      "type": "game",
      "description": "Find the colour.", "description_he": "מוצאים את הצבע.",
      "entry": "colors/index.html",
      "config": { "level": 1 }
    }
  ]
}
```

`entry` is relative to the registry file. `type` is a free label (`book`, `game`, `tool`…). `config` is the default `Ez.config`.

Components from outside the app's own origin trigger a confirmation before they are added. Installed components are cached on the device (and included in exports), so they keep working offline. Re-adding a component refreshes its cached copy.

## Local testing

Serve the repo, then **Edit → 🧩 Components → Load .html file…** to try a file without publishing. See `components/book`, `components/balloons`, `components/memory` for working examples.

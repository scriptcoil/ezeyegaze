# Vendored: MediaPipe Tasks Vision (face landmarker)

Used only by the optional **camera eye gaze** feature (`camera/`). Everything is served from this folder, so nothing is downloaded when the app runs and the camera video never leaves the device.

- **Package:** `@mediapipe/tasks-vision` 1.5.0 (from the npm registry via jsdelivr), Apache License 2.0 (see `LICENSE`, `NOTICE`).
- **Model:** `face_landmarker.task` (float16, v1), published by Google MediaPipe, Apache-2.0.
- **Files:** `vision_bundle.mjs`, `wasm/vision_wasm_internal.js`, `wasm/vision_wasm_internal.wasm` (about 18 MB in total).

SHA-256 of the files as vendored, to check they were not changed:

```
841243fae6e875aabc14ee1578edb8ca3eb718aaa2914685dedb9ad198a5e43e  vision_bundle.mjs
67b4ad679449712b3711f2979a580f893980e05e6ccec74c89149094387ed8b4  wasm/vision_wasm_internal.js
19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122  wasm/vision_wasm_internal.wasm
64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  face_landmarker.task
```

To update: download the new `tasks-vision` package and model, replace the files, re-run `tests/e2e-camera.mjs`, and update the hashes here.

# Camera eye gaze (beta)

EzEyeGaze can use an ordinary webcam, or the front camera of a phone or tablet, as a simple eye tracker, so a child can select cells by looking at them. It works with the same dwell (look-to-select) as a real eye tracker, but it is **much less precise**.

## Honest expectations

- Typical webcam accuracy is roughly 2 to 5 cm on the screen (about 100 to 250 px), and it drifts when the head moves or the light changes. A real eye tracker (Tobii and others) is far better.
- It works best with **large cells**: the main menu (2x2), games with big targets, and boards with few cells.
- The calibration and the maths were tested here with a simulated camera and with a still photo through the real face model. **Accuracy with a live camera and a real child has not been measured by the authors.** Please report what you see (see CONTRIBUTING.md).

## Privacy

The video is processed in the browser on the same device (MediaPipe runs from `vendor/mediapipe`). Nothing is recorded, uploaded or stored. Only the calibration numbers (not images) are saved, in this browser's IndexedDB (`gazeCal`) and in the export file.

## Setting it up

Open Settings, then "Set up camera eye gaze…". There are four steps:

1. **Camera**: pick the camera and tell the app **how you are using the device** (see below). Check the list: face found, both eyes open, distance, centred, head level, light.
2. **Calibrate**: choose 5, 9, 13 or 16 dots and the time per dot. On a phone the dots come closer to the screen edge than on a computer. Look at the middle of each dot until its ring closes. Press Esc to cancel.
3. **Review and fix**: a map shows where you looked (green ring) and where the camera thought you looked (red dot), with the error in pixels per dot. Fix **one dot at a time**: Redo, switch it Off (kept but ignored), delete it, or click the map to add a dot anywhere.
4. **Test and tune**: look at the six numbers to try selecting. Adjust smoothing, the stay-still radius, the blink threshold, move or stretch the result by hand, and let the app choose the model (**Automatic**, the default) or pick the simple or curved one yourself and turn head compensation on or off. "Save and use" stores everything.

After set-up, the toolbar has 👁 (on/off) and 🎯 (quick fix: look at the centre to correct drift). Settings also has an on/off switch and the gaze dot.

## Phones, tablets and tilted screens

The camera is often not straight in front of the face: a phone held upright has it at the top edge, a phone on its side has it at the left or right edge, a tablet on a stand is tilted. Step 1 asks **How are you using it?** and guesses the answer from the screen:

| Setup | Meant for | What it changes |
| --- | --- | --- |
| Computer or laptop | camera above the screen, person in front | the defaults used up to now |
| Phone or tablet, upright | portrait, camera at the top edge | dots 7 % from the edge, a bigger face in the picture is fine, smaller stay-still radius, HD camera request |
| Phone or tablet, on its side | landscape, camera at the left or right edge | same, and the calibration remembers which side up the screen was |
| Tilted device on a stand | screen tilted towards the face, camera off to one side | 13 dots by default, wider "head in the middle" check |

"The device is held in a hand" makes the pointer calmer (more smoothing, larger stay-still radius). On phones with a motion sensor you can also let the app use the **tilt of the device**.

Good to know:

- **Calibrate in the position you will use.** A calibration remembers the screen orientation (portrait, landscape, upside down). If the screen is turned, the pointer stops and says so, and it switches by itself to a saved set made for that position if there is one. Save one set per position.
- **A turned camera picture is turned back.** Some devices deliver the picture sideways or upside down. The tracker looks for the face in the turned pictures when it finds none, and also turns the picture when the face lies on its side. "Advanced" lets you fix the turn by hand.
- **A tilted head is not a tilted gaze.** Eye numbers are measured in the face's own frame, so rolling the head or the device does not bend the result, and the roll itself is a feature the model can use.

## How the model is chosen

With **Automatic**, after the dots are done the app tries several models (only the eyes; plus head position; plus eyelids; plus 3D head turn, distance and roll; plus device tilt; simple or curved; four strengths of regularisation) and keeps the one that predicts a dot it has **not** seen best (leave-one-dot-out). It prefers the simplest model that is within 5 % of the best. The review step shows this expected error at a new spot, which is more honest than the error at the dots themselves. Odd frames (a blink, a glance) are down-weighted during the fit, a single bad frame is removed before smoothing, and the frames right after a blink are skipped.

## How it works (for contributors)

| File | Role |
| --- | --- |
| `camera/tracker.js` | Wraps MediaPipe FaceLandmarker and `getUserMedia`; emits one `feat` per frame. Turns the picture (`tracker.rot`) when a face is found only in a turned picture, and asks for the camera that suits the setup. |
| `camera/gaze-core.js` | Pure maths, no DOM: feature extraction from the iris and eye corners, ridge regression `GazeModel` (feature groups eye, lid, head, pose, tilt; degree 1 or 2; Huber re-weighting; `autoFit` picks the model by leave-one-dot-out), `SETUPS` and `calibrationPlan(n, margin)`, per-point error report, `applyAdjust` (manual offset and gain), One-Euro `GazeSmoother` with a stay-still radius. Unit-tested in `tests/unit-gaze.mjs`. |
| `camera/gaze-ui.js` | The set-up wizard (including the device setup), the tilt sensor, the screen-orientation guard and the live loop. |
| `index.html` (`gazeMove`) | Turns a gaze point into synthetic `pointerover/out/move` events so the existing dwell logic works for boards, dialogs and (via a `gaze` postMessage) sandboxed components. A cool-down stops the same unmoved gaze from selecting whatever appears under it after a screen change. |

To test without a camera, `window.__ezGazeTrackerFactory` can return a simulated tracker (see `tests/e2e-camera.mjs`).

## Tips

- Light the face from the front; avoid a window behind the child. Glasses glare can hide the iris.
- A stable head helps more than anything. Recalibrate if the seating changes; use 🎯 for small drifts.
- If the dot jumps, raise Smoothing and the stay-still radius; if it lags, lower them.

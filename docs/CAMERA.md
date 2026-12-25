# Camera eye gaze (beta)

EzEyeGaze can use an ordinary webcam as a simple eye tracker, so a child can select cells by looking at them. It works with the same dwell (look-to-select) as a real eye tracker, but it is **much less precise**.

## Honest expectations

- Typical webcam accuracy is roughly 2 to 5 cm on the screen (about 100 to 250 px), and it drifts when the head moves or the light changes. A real eye tracker (Tobii and others) is far better.
- It works best with **large cells**: the main menu (2x2), games with big targets, and boards with few cells.
- The calibration and the maths were tested here with a simulated camera and with a still photo through the real face model. **Accuracy with a live camera and a real child has not been measured by the authors.** Please report what you see (see CONTRIBUTING.md).

## Privacy

The video is processed in the browser on the same device (MediaPipe runs from `vendor/mediapipe`). Nothing is recorded, uploaded or stored. Only the calibration numbers (not images) are saved, in this browser's IndexedDB (`gazeCal`) and in the export file.

## Setting it up

Open Settings, then "Set up camera eye gaze…". There are four steps:

1. **Camera**: pick the camera and check the list: face found, both eyes open, distance, centred, light. Sit about an arm's length away with the light in front of you.
2. **Calibrate**: choose 5, 9, 13 or 16 dots and the time per dot. Look at the middle of each dot until its ring closes. Press Esc to cancel.
3. **Review and fix**: a map shows where you looked (green ring) and where the camera thought you looked (red dot), with the error in pixels per dot. Fix **one dot at a time**: Redo, switch it Off (kept but ignored), delete it, or click the map to add a dot anywhere.
4. **Test and tune**: look at the six numbers to try selecting. Adjust smoothing, the stay-still radius, the blink threshold, move or stretch the result by hand, switch between the simple and the curved model, and turn head compensation on or off. "Save and use" stores everything.

After set-up, the toolbar has 👁 (on/off) and 🎯 (quick fix: look at the centre to correct drift). Settings also has an on/off switch and the gaze dot.

## How it works (for contributors)

| File | Role |
| --- | --- |
| `camera/tracker.js` | Wraps MediaPipe FaceLandmarker and `getUserMedia`; emits one `feat` per frame. |
| `camera/gaze-core.js` | Pure maths, no DOM: feature extraction from the iris and eye corners, ridge regression `GazeModel` (degree 1 or 2, optional head pose terms), per-point error report, `applyAdjust` (manual offset and gain), One-Euro `GazeSmoother` with a stay-still radius. Unit-tested in `tests/unit-gaze.mjs`. |
| `camera/gaze-ui.js` | The set-up wizard and the live loop. |
| `index.html` (`gazeMove`) | Turns a gaze point into synthetic `pointerover/out/move` events so the existing dwell logic works for boards, dialogs and (via a `gaze` postMessage) sandboxed components. A cool-down stops the same unmoved gaze from selecting whatever appears under it after a screen change. |

To test without a camera, `window.__ezGazeTrackerFactory` can return a simulated tracker (see `tests/e2e-camera.mjs`).

## Tips

- Light the face from the front; avoid a window behind the child. Glasses glare can hide the iris.
- A stable head helps more than anything. Recalibrate if the seating changes; use 🎯 for small drifts.
- If the dot jumps, raise Smoothing and the stay-still radius; if it lags, lower them.

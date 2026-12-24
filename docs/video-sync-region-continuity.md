# Video Sync region continuity and cloud review

New event frames start with the exact normalized positions from the nearest earlier saved set on the same recording and camera. The editor labels these as prior positions. Editing an existing set preserves its deletions. Measurements, calibration, sampled colors and model findings belong to their own frames. Playback continues to track only matched regions.

Select a region and open **Refine selected outline** to send the current JPEG and its selected bounding box to Modal. The L4 worker runs SAM 2.1 Tiny on demand. The preview shows the existing and proposed outlines. Choosing **Use this boundary** changes the draft. **Use these marks** applies the draft to the event. The worker receives no session note, filename, anatomy label or other camera views.

The visual review keeps individual findings, visibility limits and source measurements. Uncalibrated lengths use pixels. Region widths and heights describe the outline in the camera image. Raw samples remain in the annotation record. An equal-size copied outline alone provides no evidence of unchanged anatomy.

## Reproduce the checks

Run the desktop backend and supply an explicitly authorized JSON fixture containing a new frame in the editor's `initial` format and earlier saved `events`. Keep image fixtures outside source control. Run `node scripts/tests/visual-real-frame.mjs <fixture-path>`. This invokes Modal for one selected region. Add `--live-review` to exercise the configured visual review provider using the current frame and its comparison.

The December benchmark compared six previous positions and six cloud proposals with a manually corrected screenshot around 14:55. Approximate bounding-box overlap improved from 0.76 to 0.92 for the right thigh, was about equal for the left thigh, and decreased for the four other regions. These figures concern one camera angle and image-plane boxes. They do not validate physiological change or contour accuracy across sessions. The previous position therefore remains the default.

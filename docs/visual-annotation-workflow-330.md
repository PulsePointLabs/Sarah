# Visual annotation workflow - v0.1.330

One outline identifies an anatomical area for an event and camera. Appearance, sampled color, position/lift and dimensions share that region. Scrotum, penis/glans, left/right feet, left/right toes and skin have automatic stable colors; no color-picker input is required. Explicit distances and angles remain separate measurements attached to their area.

Redrawing the same area replaces that area's outline. Older aspect-by-aspect outlines consolidate in the editor; their original mark records are retained under `legacy_marks`. Unrelated legacy Other regions are not merged. This is an editor draft transformation, saved only when Apply is used. Existing database records are not batch rewritten or deleted.

Region color sampling reads the original unmarked frame and respects ellipse/freehand boundaries. Outline colors never affect sampled color. Measurements show calibrated units or relative changes. Raw pixel geometry stays available in technical details. A physical scale is an explicit known reference in the same image plane; approximate camera distance is context, not a calibration.

## Controls

- S opens the event dialog for typing without requesting microphone permission. Its microphone button remains available.
- M opens dictation; M again stops active dictation. Normal text-field typing retains its existing guard. Enter finalizes and saves; Cancel releases capture.
- In the frame editor: V move, H freehand highlight, C circle/ellipse, R rectangle, D distance, A angle, P color/area selection, K physical scale.
- Hold Ctrl to show all bounding boxes and corner handles. Ctrl-left-drag moves a mark; drag a bottom-right handle to resize. The chosen drawing tool resumes when Ctrl is released. Selected marks have priority when overlapping.
- Mouse wheel zooms around the pointer. Ctrl-drag empty image space pans. 0/Fit restores the view.
- 1/2/3/4 select PiP/main/feet/lateral, when available. Delete/Backspace removes the selected mark outside text fields. Ctrl+Enter applies finished marks. Escape closes the active chooser first or the editor.

## Frame alignment

Opening an annotation pauses playback and synchronously freezes the displayed pixels before dialog/dictation work. The presented-frame callback supplies fractional media time when available; current media time is the fallback, not a stale React playback tick. Event time keeps full precision even though the editable seconds display is compact. Opening visual marking later reuses that snapshot. Camera switches and CORS-only sources decode the pinned event time rather than whatever happens to be playing later. Explicit edits to event time request that edited time.

A closing dialog cannot intercept M and silently record with no open editor. This race was reproduced and fixed while restoring S.

## Model routing

The screenshot's Sonnet 4.5 ID retired on November 30, 2026. Both public and internal Anthropic routes now resolve legacy aliases/IDs through the configured supported model, currently claude-sonnet-4-6. A stale retired configured ID also resolves to 4.6. The provider Models API confirmed 4.6 is available; the retired alias completed a live text-only request. No private session images, audio or notes were sent for this check. Existing failed analysis jobs are retained for explicit retry, not silently replayed.

Primary source: https://claude.com/changelog/claude-sonnet-4-5-retired

## Verification

Rendering/measurement/microphone/model unit tests; backend annotation evidence and temporal alignment tests; browser workflows in sexual and body-exploration modes cover frozen pixel identity and fractional saved time, automatic region reuse/colors, Ctrl move/resize at normal and zoomed sizes, scale/angles/color sampling, left/right separation, camera-specific drafts, saved-event reopen/reload, previous/later comparisons, text-field shortcut guards, microphone cancellation and detached playback. Browser checks do not establish physical DeX mouse/keyboard behavior or sensor operation.

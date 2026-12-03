# Sarah Monitor native rendering port - 0.1.329

Reference: PulsePointLabs/sarah-monitor, branch `rc/0.25-research-integrity`, commit `95ca52c6a2063f60ca624fa35c2133fcc56df9f8`.

The reference is native Kotlin/Compose, so it cannot execute directly in React. This change translates its rendering and layout equations into shared React/SVG components rather than applying another approximate theme. Native BoardShotTest.overlayReference generated synthetic reference images on the pinned source. The original UI appearance and responsive rules are the reference; Sarah's existing acquisition and evidence values remain the data source.

| Native source | Shared implementation |
| --- | --- |
| ui/MonitorStyle.kt MonitorPanel, CardTitle, ScaledCard | monitorNativeSurface, monitorNativeLayout, shared CSS |
| BigReading, OverlayReading, TrendArrows | MonitorNativeReading, MonitorMetricCard, MonitorSignalPlot |
| TrendAxesChart, drawSmoothTrend, smoothValues | MonitorSignalPlot, MonitorTrendChart, monitorChartGeometry |
| ui/FitParts.kt ChipGrid | MonitorStatChips, monitorChipGrid |
| overlay/TinyOverlay.kt Strip | MonitorNativeStrip |
| ui/Cards.kt HrvCard/HrvValue | MonitorHrvCard |
| Cards.kt HR/Hrv trend windows | MonitorTrendWindow, ReviewHrTrendCard, MonitorHrvTrendCard |
| Cards.kt PelvicCard | MonitorPressureFace, live/review adapters |
| response/ResponseCards.kt PhaseCard/NearClimaxCard | VideoSyncPhaseCard, PhaseOverviewCard, MonitorApproachGauge |
| howl/HowlUi.kt channel panels | HowlTimelineCard, HowlLiveCard |

Bundled Roboto and DroidSansMono fonts are the actual fonts used by the reference screenshot runtime. Their origin, runtime SHA and Apache notice are in public/fonts/monitor. No font service is required for these cards. Detached monitors reuse the opener's font faces and resolve CSS resources against Sarah's URL.

## Deliberate integrations

- Existing saved samples, sensor acquisition, calibration, session membership, evidence algorithms, event recording and Howl device control are unchanged. No stimulation writes were added.
- Review retains its saved HR, smoothed HR and baseline traces, phase bands, manual episode boundaries, seeking and detailed evidence. Those details do not occupy the compact face.
- Live charts and review share native SVG drawing. Different physical units have separate plots. Compact live charts retain metric chips and an expanded Details view.
- Compact HRV retains both RMSSD and SDNN, improving on the native tiny fallback that drops SDNN. pNN50 is available when space permits.
- Pressure defaults to Monitor's mmHg. Display menu offers mmHg, cmH2O and kPa; conversion is presentation only. Stored samples remain in kPa. Timeline/burst review and original calibration/inspection remain available.
- Background opacity and reading opacity are separate as in Monitor. Floating panels default to 45 percent panel alpha, retain per-card opacity, and keep readings crisp. Explicit previous translucent preferences and saved geometry are retained. Fade readings with panel is optional.
- Native metric strips reach 76 x 44 pixels. At narrow chart widths, the same time-window choices use a compact select rather than clipping buttons.

## Validation

- Native reference: BoardShotTest.overlayReference on the pinned Kotlin source, all reference sizes generated.
- Pure rendering/geometry tests cover source scaling, strip sizes, colors, chip packing, pressure conversion, no sample mutation and gaps before smoothing.
- Browser size matrix: 76x44, 150x60, 160x100, 200x130, 320x220 and 620x220 across metric, combined HRV, phase, HR/HRV trends, pressure and Howl. Checks bundled fonts, unclipped visible readings, paired HRV, opacity and unchanged raw pressure.
- Browser workflow checks: split/detached/fullscreen dashboards, layout/session persistence, drag/resize, selected data availability, N/C episode HUD, saved HR series, M dictation lifecycle, playback controls/cursor, offline phone monitor, live preview, live pressure inspector/calibration.
- Browser fixtures and native synthetic renders do not verify physical DeX touchpad input or connected sensor hardware.

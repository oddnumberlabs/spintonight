# Changelog

All notable changes to SpinTonight by OddNumber Labs.

## [1.2.2] — 2026-12-19

Patch release for the iPhone 14 Pro Safari UAT note that the spin looked too fast. No new features.

### Fixed in release candidate 2 (ST-001)
- Playwright WebKit on Windows (320×568, 30 fps, spin from the Add form) showed the wheel still off-screen when it started turning. Application defect: the scroll-into-view step accepted any `scrollend` event, including one left over from an earlier scroll, and its 0.9 s fallback ended the wait without checking where the page was. Either path lets the spin start with the wheel off-screen. Both were reproduced in Chromium with the exact ST-001 result (ratio 0, pointer not visible). Which path WebKit hit was not confirmed, because Playwright WebKit cannot run in this test environment.
- The step now ignores a `scrollend` until the page has actually moved, stops waiting after 250 ms if smooth scrolling has not moved the page, and checks the wheel's position immediately before the spin starts. If the wheel is still not in view (smooth scroll interrupted, stopped short or not performed), the page jumps straight to it.
- New interference tests at 320×568 and 375×667: leftover `scrollend`, smooth scrolling that never runs, and a tap during a smooth scroll. The original visibility assertion is unchanged.

### Changed
- Spin animation now lasts about 4.5 s (was 3.5 s): 0.6 s smooth acceleration from rest, steady cruise to 2.0 s, then a gradual slowdown to a stop. The wheel turns 2 to 3 times (was 5 to 6). Peak speed is about 1.2 turns per second (was about 6.2).
- The same profile runs at any frame rate. At 30 fps (for example iPhone Low Power Mode) each frame moves the wheel by at most about half of one segment of a 12-item wheel, so no adaptive timing was needed.
- Frame timing grows by at most 50 ms per frame, so a stalled frame slows the wheel briefly instead of making it jump.
- Reduce Motion: the wheel no longer rotates. The button and status read Choosing…, then after 0.9 s the winner is announced and its outline fades in over 0.3 s.
- The wheel's display size is cached and updated on resize, instead of being measured on every animation frame.

### Added
- Spinning… label and a spinning icon on the button immediately after it is pressed (icon only when motion is allowed).
- Touch press feedback on the Spin button that works in iOS Safari. Hover styling now applies only to devices that can hover.
- When Spin is pressed from the fixed phone dock while the wheel is off-screen, the page scrolls the wheel into view before it spins (instant scroll under Reduce Motion).
- Tests: `tests/animation.test.cjs` (spin profile timing, speed and fairness), `tests/browser-animation.test.cjs` (Playwright Chromium or WebKit), `tests/spin-scenario.cjs`, and an optional `tests/webkitgtk.test.cjs`. New npm scripts: `test:animation`, `test:animation:webkit`, `test:webkitgtk`, `test:all`. `npm test` now also runs the animation profile tests.
- `package-lock.json` (Playwright 1.66.1; npm audit reports 0 vulnerabilities).

### Unchanged
- Random selection and landing math, storage keys (`oddnumberlabs.spintonight` plus the v1.1 and v1 legacy keys), migration and backup, filters, categories, custom activities, Undo, history, sound, theme and branding. v1.2.1 data loads without changes.
- Duplicate spins remain blocked while a spin is running.

## [1.2.1] — 2026-12-17

Release candidate fixes from the V1.2 regression review: compact winner in the phone dock (N1), inline Undo without a countdown (N2), theme label, Clear history focus, input feedback, Undo duplicate checks, short landscape dock, desktop Undo placement, and model and Chromium tests.

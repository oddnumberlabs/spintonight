# SpinTonight v1.2.2

OddNumber Labs — Think beyond the ordinary.

SpinTonight is a standalone activity decision wheel. It runs entirely in the browser with no API keys, backend, accounts, or external runtime libraries. Activities, estimates, preferences, and history are saved locally when browser storage is available.

## Run the app

Open `index.html` in Chrome or Edge. For a static host such as GitHub Pages, use this file as the site entry point.

If migrating from a previous local file, back up your old HTML first. Browser storage for file URLs is implementation-dependent and usually depends on the file path. Use the same path and browser for the best chance of retaining your previous data. A hosted URL has its own storage.

## v1.2.2 changes (iPhone spin animation patch)

Based on the iPhone 14 Pro Safari UAT note that the spin looked too fast. No new features; storage, filters, fairness and branding are unchanged. See `CHANGELOG.md` for details.

- **Slower, readable spin.** About 4.5 seconds: 0.6 s gentle acceleration, a steady cruise, then a long gradual slowdown. Peak speed is about 1.2 turns per second (was about 6). The same simple profile is used at 30 fps and 60 fps, so iPhone Low Power Mode needs no special handling and users never need to change a setting.
- **Instant feedback.** The button reads Spinning… (or Choosing… with Reduce Motion) as soon as it is pressed, with a visible pressed state on touch screens. A second press during a spin is ignored.
- **Wheel comes into view.** If you press Spin in the fixed phone dock while the wheel is scrolled away, the page scrolls the wheel into view first. The position is checked again just before the wheel turns, and if smooth scrolling did not get there the page jumps straight to the wheel (ST-001, rc2).
- **Reduce Motion.** The wheel does not rotate. It pauses briefly on Choosing…, then highlights the winner with a short fade. The winner is announced as before.
- **Less layout work.** The wheel size is measured on resize, not on every animation frame.

### Undo policy

One pending removal can be undone. There is no countdown. It remains available across category changes, until restored, dismissed, replaced by another deletion, cleared by resetting the affected preset, or the page is reloaded. A duplicate name or full original list prevents restoring; the notice explains why.

### Deliberately out of scope

Unchanged from v1.2.1: N7 migration edge-case enhancements; cross-tab conflict handling; full CSS/module/lint refactor; persistent color IDs; native dialogs; high-density canvas changes; formal CI; OS theme-change tracking. Adaptive frame-rate timing was not added because tests show the simple profile is smooth enough at 30 fps.

## Run automated checks (Windows)

1. Extract the ZIP to a separate project folder.
2. Open Command Prompt inside that folder.
3. Run the dependency-free model tests:

```cmd
npm test
```

`npm test` runs the model tests and the animation profile tests. The model tests execute the app's actual JavaScript with a modeled DOM, storage, canvas and audio. They cover migration, filter rules, adding/editing, duplicate validation, Unicode limits, selection math, winner text, Undo focus/restore/dismiss, history and preferences. They are not visual browser tests.

To run the real Chromium smoke suite:

```cmd
npm install
npx playwright install chromium
npm run test:browser
```

This requires internet access for installing the developer dependency and a Chromium binary (the app itself works offline). The test starts a local HTTP server on a random port, creates isolated browser sessions, and shuts both down when finished. It checks 320×568, 375×667, 390×844, 844×390, 768×1024, and 1280×900, including the mobile winner, keyboard Undo and >10-second availability, filters, reload, focus, desktop no-overlap, and runtime errors.

To run the spin animation browser suite (6 viewports × normal motion at native, 30 and 60 fps, Reduce Motion, different scroll positions, and 900 landing-accuracy spins):

```cmd
npm run test:animation
```

To run the same suite in Playwright WebKit (the engine closest to Safari that Playwright offers, not real Safari):

```cmd
npx playwright install webkit
npm run test:animation:webkit
```

`npm run test:webkitgtk` is an optional Linux-only run against WebKitGTK through WebKitWebDriver (`apt install webkit2gtk-driver xvfb`, then `xvfb-run -a npm run test:webkitgtk`).

**Validation status (rc2):** All required automated checks passed on Windows. Model regression tests, all 10 animation profile  See `docs/SpinTonight-V1.2.2-regression-test-report.md`. ST-001 (wheel off-screen when the spin starts, found by Playwright WebKit on Windows) is fixed. All suites pass in Chromium and WebKitGTK. Playwright WebKit could not be downloaded in the test environment, so `npm run test:animation:webkit` must be re-run on Windows. No physical iPhone or Safari validation has been performed.

## Manual pre-release UAT

Final manual validation on a physical iPhone is pending. Checks include Safari spin animation, wheel visibility, touch feedback, portrait and landscape layouts, accessibility, winner announcements, Undo, and behavior under existing device accessibility preferences.

## File layout

```text
index.html                        Standalone app; static hosting entry point
README.md                         Release notes and instructions
CHANGELOG.md                      Version history
package.json, package-lock.json   Optional browser-test dependency and commands
.gitignore                        Excludes installed dependencies/test output
tests/model.test.cjs              Dependency-free regression checks
tests/animation.test.cjs          Dependency-free spin profile checks (timing, speed, fairness)
tests/browser.test.cjs            Chromium smoke checks (unchanged from v1.2.1)
tests/browser-animation.test.cjs  Playwright spin checks (Chromium or WebKit)
tests/spin-scenario.cjs           In-page measurement shared by the spin suites
tests/webkitgtk.test.cjs          Optional Linux WebKitGTK run
```

**Release decision:** Automated checks pass. Release after the manual iPhone checks in the UAT checklist pass.

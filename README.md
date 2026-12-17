# SpinTonight v1.2.1

OddNumber Labs — Think beyond the ordinary.

SpinTonight is a standalone activity decision wheel. It runs entirely in the browser with no API keys, backend, accounts, or external runtime libraries. Activities, estimates, preferences, and history are saved locally when browser storage is available.

## Run the app

Open `index.html` in Chrome or Edge. For a static host such as GitHub Pages, use this file as the site entry point.

If migrating from a previous local file, back up your old HTML first. Browser storage for file URLs is implementation-dependent and usually depends on the file path. Use the same path and browser for the best chance of retaining your previous data. A hosted URL has its own storage.

## Release candidate changes

Based on the SpinTonight V1.2 regression review:

| Finding | Change in v1.2.1 | Verification |
|---|---|---|
| N1 — small phone result hidden | Compact winner and estimates appear in the same fixed dock as Spin on small and short screens. | Model verifies displayed winner text; real browser viewport smoke test included, passed on Windows. |
| N2 — Undo inaccessible before timer | Inline Undo at the removed activity's position receives focus directly. It does not expire on a countdown. Use Undo or Dismiss. | Model verifies immediate focus and no expiry timer. Browser test waits over 10 seconds. |
| N3 — theme label mismatch | Visible and accessible toggle label is Dark mode; pressed state indicates dark mode. | Model verified; browser check included. |
| N4 — Clear history loses focus | Focus moves to the Recent spins heading after clearing. | Model verified; browser check included. |
| N5 — missing input feedback | Blank or whitespace-only names are rejected with feedback; shortened custom names are explained. | Model verified. |
| N6 — duplicate and replaced Undo | Check duplicates before restoring; show a warning if a second deletion replaces a previous pending removal. Undo restores the original category, index and estimates when possible. | Model verified. |
| N8 — short landscape viewport | Fixed Spin and result dock applies to short screens as well as narrow phones. | Browser viewport check included, passed on Windows. |
| N9 — desktop toast overlaps form | Undo is inline in the activity list, rather than a fixed toast over the controls. | Browser no-overlap check included, passed on Windows. |
| M13 — test files missing | Reusable dependency-free model regression and optional Playwright Chromium smoke tests are now included. | Model suite passed. Chromium smoke suite passed on Windows. |

### Undo policy

One pending removal can be undone. There is no countdown. It remains available across category changes, until restored, dismissed, replaced by another deletion, cleared by resetting the affected preset, or the page is reloaded. A duplicate name or full original list prevents restoring; the notice explains why.

### Deliberately out of scope

N7 migration edge-case enhancements; cross-tab conflict handling; full CSS/module/lint refactor; persistent color IDs; native dialogs; high-density canvas changes; formal CI; full Safari compatibility certification; OS theme-change tracking. The app is still intended for one active editing tab. No new product features were added beyond release fixes.

## Run automated checks (Windows)

1. Extract the ZIP to a separate project folder.
2. Open Command Prompt inside that folder.
3. Run the dependency-free model tests:

```cmd
npm test
```

These execute the app's actual JavaScript with a modeled DOM, storage, canvas and audio. They cover migration, filter rules, adding/editing, duplicate validation, Unicode limits, selection math, winner text, Undo focus/restore/dismiss, history and preferences. They are not visual browser tests.

To run the real Chromium smoke suite:

```cmd
npm install
npx playwright install chromium
npm run test:browser
```

This requires internet access for installing the developer dependency and a Chromium binary (the app itself works offline). The test starts a local HTTP server on a random port, creates isolated browser sessions, and shuts both down when finished. It checks 320×568, 375×667, 390×844, 844×390, 768×1024, and 1280×900, including the mobile winner, keyboard Undo and >10-second availability, filters, reload, focus, desktop no-overlap, and runtime errors.

**Validation status:** The model regression suite and Playwright Chromium browser smoke tests passed on Windows against v1.2.1.

All six viewport sizes passed: 320×568, 375×667, 390×844, 844×390, 768×1024, and 1280×900.

An independent AI-assisted release candidate review reported no release-blocking defects.

Real-device testing on iPhone Safari and VoiceOver remains pending.

## Manual pre-release UAT

- On 320px and 375px phone-sized views, spin without scrolling; confirm the full winning name and Spin button appear together.
- Try landscape at 844×390.
- Delete a custom activity using the keyboard. Focus should land on Undo. Wait more than 10 seconds, then restore with Enter.
- Delete and add an activity of the same name; ensure Undo cannot create a duplicate.
- Dismiss an Undo and confirm focus returns to a sensible activity or Add control.
- Apply combined filters, spin, edit activities, and reload.
- Check dark and light themes, sound playback and confetti.
- Test on a real iPhone with Safari and VoiceOver: touch, field focus/zoom, on-screen keyboard, safe-area placement, winner announcement, and Undo. These remain required checks.
- Confirm the focused controls stay visible and the compact winner does not block use of the form; if not, report the exact device and viewport.

## File layout

```text
index.html           Standalone app; static hosting entry point
README.md            Release notes and instructions
package.json         Optional browser-test dependency and commands
.gitignore           Excludes installed dependencies/test output
tests/model.test.cjs Dependency-free regression checks
tests/browser.test.cjs Chromium smoke checks
```

**Release decision:** Approved for web deployment and final user acceptance testing. Public launch is pending real-device iPhone Safari and VoiceOver verification.

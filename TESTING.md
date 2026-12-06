# TESTING.md — RESCUE BOAT (G0270)

## QA Summary

- **Tested URL:** `http://127.0.0.1:8127/index.html` (HTTP 200)
- **Branch:** `rescue-boat-improvements`
- **Syntax Check:** `node --check game.js` passed (exit code 0)
- **Overall Status:** Core gameplay, Pause/Resume, modal accessibility focus trap, mobile `390x844` & `667x375` layout, Level 1 completion (`4/4`), Timer-Expiry (`0.0s`) defeat & retry, Level 2 `6/6` **MISSION VICTORY!**, Play Again / Main Menu reset, and zero console errors all verified **PASS** in live browser testing. Only **physical touch-screen pointer gestures** remain **UNTESTED** on hardware.

## Browser-Tested Results

| # | Test Case | Status | Observed Evidence |
|---|-----------|--------|-------------------|
| 1 | Main Menu & Page Load | PASS | `index.html` returned HTTP 200; title, objective, Controls, Ocean Intel, and `Launch Rescue Mission` rendered cleanly. |
| 2 | Sound Toggle (`Click` & `M`) | PASS | Button toggled `ON -> OFF -> ON`; `M` key toggled `ON -> OFF -> ON -> OFF` reliably with 300ms spacing. |
| 3 | Modal Focus Trap (`Tab` / `Shift+Tab`) | PASS | `Tab` and `Shift+Tab` kept focus inside the active Main Menu modal dialog. |
| 4 | Mobile Viewport (`390x844`) | PASS | Zero horizontal overflow (`scrollWidth <= innerWidth`); `Launch Rescue Mission` button visible and clickable inside viewport. |
| 5 | Pause & Resume (`P`, `Esc`, HUD) | PASS | `P` and `Escape` opened `GAME PAUSED` modal and froze `#hud-timer` (`34.6s -> 34.6s` and `43.4s` over 1.5s); Resume restored countdown. |
| 6 | Pause -> Restart Level | PASS | `Escape` -> `Restart Level` reset Level 1 cleanly (`0 / 4`, `SCORE 0`, `45.0s`). |
| 7 | Timer Expiry (`0.0s`) Defeat & Retry | PASS | Waiting for countdown to reach `0.0s` triggered `VESSEL LOST` (`Time expired before all survivors could be reached.`); `Retry Level` reset Level 1 cleanly. |
| 8 | Level 1 Completion -> Level 2 | PASS | Rescued `4 / 4` survivors (`+100` each); `LEVEL 1 COMPLETE!` showed `+290 pts (29s)` bonus and `690` total; `Continue to Level 2` loaded `0 / 6`, `55.0s`. |
| 9 | Level 2 Hazards, Defeat & Retry | PASS | Verified `EAST JET` drift, `⚠ WHIRLPOOL PULL — COUNTER-STEER!`, `3 / 6` rescues (`990` pts), whirlpool core `VESSEL LOST`, and `Retry Level` reset (`0 / 6`, `690` pts, `55.0s`). |
| 10 | Level 2 Victory (`6 / 6`) & Post-Victory | PASS | Rescued `6 / 6` in Level 2 (`25.6s` left); `MISSION VICTORY!` showed L1 `600 pts`, L2 `+600 pts`, Time Bonus `+260 pts (26s)`, Final Score `1460`, Best `1460`. `Play Again` & `Main Menu` reset cleanly. |
| 11 | HUD Telemetry (`BEST` & `SPEED`) | PASS | Verified `RESCUED`, `SCORE`, `BEST`, `TIME`, `SPEED` pills; holding `W` for 500ms raised `SPEED` from `0 kt` to `19 kt`. |
| 12 | Mute Persistence (`localStorage`) | PASS | Toggled `Sound ON` -> `Sound OFF`, reloaded page, confirmed `Sound OFF` persisted, then toggled back to `Sound ON`. |
| 13 | Landscape Mobile (`667x375`) | PASS | Verified zero horizontal overflow (`overflows: []`) on both Main Menu and active gameplay. |
| 14 | Pause Button `[hidden]` Visibility | PASS | Verified `#btn-pause` is hidden on Main Menu, visible during Level 1, and hidden again upon Pause -> Main Menu. |
| 15 | Browser Console Errors | PASS | Zero console errors across all test runs. |

## Code-Inspected & Untested Features

| Feature | Verification Method | Status | Notes |
|---------|---------------------|--------|-------|
| JavaScript Syntax | `node --check game.js` | PASS | Exited with code 0 after final code edit. |
| Touch Controls (`pointerdown`/`pointerup`) | Code-inspected | CODE-INSPECTED | Multi-pointer `touchHeld` map in `InputManager` and `.touch-controls` overlay; not tested on a physical touch screen. |
| Audio Context State Guards & Low-Time Tick | Code-inspected | CODE-INSPECTED | `AudioEngine` guards all SFX on `this.ctx.state === 'running'`, catches `AudioCtx` init errors, and plays `880 Hz` tick at `<= 10s`. |
| Auto-Pause, Reduced Motion, HiDPI & `roundRect` | Code-inspected | CODE-INSPECTED | Verified in `game.js` and `style.css` (`blur`/`visibilitychange` auto-pause, `prefers-reduced-motion`, `dpr <= 2`, `drawRoundedRect` fallback). |

---

## Manual Regression Checklist

### Main Menu & Accessibility
- [ ] Main menu loads with no console errors.
- [ ] Sound toggle button and `M` key update `Sound ON` / `Sound OFF` and `aria-pressed`.
- [ ] `Tab` / `Shift+Tab` stays trapped inside active modal overlays.
- [ ] `Launch Rescue Mission` starts Level 1.

### Pause & Mobile
- [ ] `P`, `Escape`, and HUD `⏸ Pause` button open `GAME PAUSED` and freeze timer, physics, particles, and engine audio.
- [ ] `Resume Mission` resumes countdown and controls cleanly.
- [ ] `Restart Level` from Pause resets current level score, survivors, and timer.
- [ ] At `390x844` (mobile), no horizontal overflow occurs and modals scroll/fit cleanly.
- [ ] On touch devices, on-screen `◀ / ▶` and `▼ / ▲` buttons steer and thrust without sticking.

### Level 1 — Harbor Training
- [ ] Boat accelerates (`W`/`↑`), reverses (`S`/`↓`), and steers (`A`/`D`, `←`/`→`).
- [ ] All 4 survivors can be rescued (+100 each) with popups and chimes.
- [ ] Riptide collision triggers `VESSEL LOST` and `Retry Level` resets Level 1.
- [ ] Timer expiry (`0.0s`) triggers `VESSEL LOST` and `Retry Level` resets Level 1.
- [ ] Rescuing `4 / 4` shows `LEVEL 1 COMPLETE!` with remaining-time bonus and advances to Level 2.

### Level 2 — Riptide Gauntlet
- [ ] 6 survivors, 3 opposing currents, 2 riptides, and 2 moving whirlpools are active.
- [ ] Whirlpool outer ring pulls boat and shows `⚠ WHIRLPOOL PULL — COUNTER-STEER!`.
- [ ] Whirlpool core triggers `VESSEL LOST`; `Retry Level` resets Level 2 score to Level 1 total.
- [ ] Rescuing `6 / 6` triggers `MISSION VICTORY!` with final score and `Play Again` / `Main Menu`.

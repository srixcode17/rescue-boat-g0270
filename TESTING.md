# TESTING.md — RESCUE BOAT (G0270)

## QA Summary

- **Tested URL:** `http://127.0.0.1:8127/index.html` (HTTP 200)
- **Overall Status:** `QA INCOMPLETE` (core gameplay, Level 1 full completion, Level 2 mechanics/defeat/retry, console, and responsive layout all verified PASS; Level 2 6/6 completion `MISSION VICTORY!` and timer-expiry defeat remain UNTESTED in live browser).

## Test Matrix

| # | Test Case | Status | Observed Evidence |
|---|-----------|--------|-------------------|
| 1 | Main Menu & Page Load | PASS | `index.html` returned HTTP 200; title, objective, Controls, Ocean Intel, and `Launch Rescue Mission` rendered cleanly. |
| 2 | Sound Toggle | PASS | Toggled `Sound ON` → `Sound OFF` (`aria-pressed="false"`) → `Sound ON` (`aria-pressed="true"`). |
| 3 | Level 1 Launch & HUD | PASS | HUD updated to `LEVEL 1 — HARBOR TRAINING`, `0 / 4`, `0`, timer counting down from `45.0s`, tutorial banner visible. |
| 4 | Boat Controls & Physics | PASS | `W`, `A`, `D`, `S` moved and rotated the boat; tutorial banner progressed through all training stages. |
| 5 | Survivor Rescue & Scoring | PASS | Rescued `1 / 4` (`100`), `2 / 4` (`200`), `3 / 4` (`300`), `4 / 4` with `+100` popups. |
| 6 | Restart (`R` & Button) | PASS | Both `R` key and `↻ Restart R` button reset Level 1 (`0 / 4`, `0`, `44.4s`). |
| 7 | Riptide Defeat & Retry | PASS | Entering red riptide triggered `VESSEL LOST`; `Retry Level R` reset Level 1 cleanly. |
| 8 | Level 1 Complete → Level 2 | PASS | Rescuing `4 / 4` showed `LEVEL 1 COMPLETE!` (`+140 pts` time bonus, `540` total); button launched Level 2 (`0 / 6`, `55.0s`). |
| 9a | Level 2 Mechanics & Defeat | PASS | Opposing currents, `4 / 6` rescues (`940` pts), `⚠ WHIRLPOOL PULL — COUNTER-STEER!`, whirlpool core `VESSEL LOST`, and `R`/Retry reset verified. |
| 9b | Level 2 Victory (`6 / 6`) | UNTESTED | Not reached in live browser (`page.evaluate` unsupported in sandboxed runner; rAF throttling slowed automated driving). |
| 9c | Timer Expiry (`0.0s`) Defeat | UNTESTED | Not explicitly triggered (lowest observed timer: `2.2s` in L1, `2.9s` in L2). |
| 10 | Responsive Layout | PASS | Verified at `860x774`, `1280x800`, and `900x650` with unclipped HUD/buttons and zero horizontal overflow. |
| 11 | Browser Console Errors | PASS | Zero console errors reported across page loads and 58+ browser steps. |

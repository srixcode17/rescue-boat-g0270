# RESCUE BOAT (G0270)

A top-down 2D maritime rescue arcade game built with **HTML5 Canvas**, **Vanilla JavaScript**, and **CSS** (zero external dependencies).

## Controls

### Keyboard
- **W / ↑**: Accelerate forward
- **S / ↓**: Reverse / Brake
- **A / ←**: Steer left
- **D / →**: Steer right
- **P / Esc**: Pause / Resume mission (also auto-pauses if the tab loses focus)
- **R**: Restart current level
- **M**: Toggle sound ON/OFF (persisted in `localStorage`; also available via HUD button)
- **Enter**: Confirm primary action on active modal screens

### Touch (Mobile & Tablet)
- On touch-capable devices, an on-screen control overlay appears during active gameplay with **◀ / ▶** steering buttons on the left and **▼ / ▲** reverse/throttle buttons on the right.

## Features & HUD

- **HUD Telemetry:** Displays `RESCUED`, `SCORE`, `BEST` (persisted via `localStorage`), `TIME`, and `SPEED` (`kt`).
- **Accessibility:** Keyboard focus-trapped modals, `aria-live` game event announcements, color + pattern hazard indicators, and `prefers-reduced-motion` support.

## Levels

1. **Level 1 — Harbor Training (45s):** Teaches boat acceleration, reverse, steering, safe current drift compensation, and riptide avoidance across 4 survivors.
2. **Level 2 — Riptide Gauntlet (55s):** Features 6 survivors, 3 opposing horizontal current lanes, 2 deadly riptides, and 2 moving whirlpools with radial inward pull and deadly cores.

## How to Run Locally

1. **Direct file open:** Open `index.html` directly in any modern browser.
2. **Local HTTP server (recommended):**
   ```bash
   npx --yes serve . -l 8080
   ```
   Or with Python:
   ```bash
   python -m http.server 8080
   ```
   Then open `http://localhost:8080` in your browser.

## Repository Structure & Safe Deployment

- `index.html` — Application shell, HUD, modal overlays, and touch controls
- `style.css` — Responsive dark maritime theme, modals, and mobile touch layout
- `game.js` — Fixed-timestep physics, level definitions, Canvas renderer, input manager, and procedural Web Audio synthesizer
- `GDD.md` — Game Design Document matching implemented mechanics and tuning
- `TESTING.md` — Browser-tested vs. code-inspected QA record and manual regression checklist

### GitHub Pages & Branch Workflow
- **Repository:** `https://github.com/srixcode17/rescue-boat-g0270`
- **Live site (`main`):** Published via GitHub Pages from the `main` branch.
- **Safe updates:** Develop and test all changes on a separate branch (such as `rescue-boat-improvements`), keep a pre-change backup branch (`rescue-boat-pre-improvements`), and only merge into `main` via a reviewed pull request or after full regression verification.

# Game Design Document — RESCUE BOAT (G0270)

## 1. Game Identity & Pitch

- **Title:** Rescue Boat
- **Game ID:** G0270
- **Genre:** Top-Down Arcade Vehicle / Maritime Rescue
- **Difficulty:** Medium
- **Platform:** HTML5 Canvas + Vanilla JavaScript + CSS (Browser, zero dependencies)
- **One-Sentence Pitch:** Pilot a Coast Guard rescue boat through treacherous ocean currents and moving whirlpools to save every stranded survivor before time runs out.

---

## 2. Core Gameplay Loop

1. **Observe:** Read the ocean currents, hazard zones, and survivor SOS beacons.
2. **Navigate:** Apply forward/reverse thrust and rudder steering to pilot the rescue boat.
3. **Counteract:** Feel the water drag and current drift, counter-steering to hold your line.
4. **Rescue:** Collide with stranded survivors (+100 pts, rescue burst, chime, HUD update).
5. **Survive & Advance:** Avoid deadly riptides and whirlpool cores while racing the countdown timer; earn a remaining-time bonus (`secondsRemaining * 10`) on level completion.

---

## 3. Vehicle Physics & Controls (`physics-tuning` & `input-systems`)

### Fixed-Timestep Simulation
- Simulation runs on a fixed `1 / 60` s (`FIXED_DT = 0.016667` s) accumulator loop inside `requestAnimationFrame`, with frame `dt` clamped to `0.05` s to prevent tunneling or physics spikes after tab switches.
- Boat movement feels like a watercraft:
  - **Forward Acceleration:** `400 px/s²` along the boat's heading vector.
  - **Reverse / Brake Acceleration:** `220 px/s²` backward along heading.
  - **Rotational Steering:** `3.35 rad/s` base turn rate, scaled smoothly by speed/throttle so the boat turns naturally when moving and retains responsive low-speed maneuvering (`0.58` minimum rudder authority).
  - **Water Resistance & Lateral Drag:** Separate longitudinal drag (`1.45 /s`) and higher lateral keel drag (`4.4 /s`) so the boat carves turns with controlled drift rather than sliding like ice or snapping like a land character.
  - **Current-Induced Velocity:** Safe current lanes apply directional force vectors (`px/s²`) to the boat's velocity.
  - **Whirlpool Radial Pull:** Outer influence rings apply an inward radial force + tangential swirl force that grows stronger closer to the core.
  - **Speed Cap & Arena Bounds:** Velocity is capped (`375 px/s`) and soft-clamped at arena edges with a gentle bounce/damp (`0.45`).

### Named Input Actions
- `accelerate`: `W` / `ArrowUp` (and touch `▲`)
- `reverse`: `S` / `ArrowDown` (and touch `▼`)
- `turnLeft`: `A` / `ArrowLeft` (and touch `◀`)
- `turnRight`: `D` / `ArrowRight` (and touch `▶`)
- `pause`: `P` / `Escape` (plus HUD Pause button; auto-pauses on window `blur` / hidden tab)
- `restart`: `R` (plus HUD/modal Restart buttons)
- `mute`: `M` (plus HUD Sound button, persisted in `localStorage`)
- `confirm`: `Enter` (triggers primary action on active modal dialogs)
- Window `blur` / `visibilitychange` clears held keyboard and touch inputs so inputs never stick.

---

## 4. Level Design (`level-design`)

Logical arena coordinate space: **`1000 × 620`** (scaled cleanly to any viewport).

### Level 1 — Harbor Training
- **Timer:** 45 seconds
- **Survivors:** 4 stranded survivors (placed along a natural clockwise/S-curve progression)
- **Hazards & Forces:**
  - **2 Predictable Safe Current Lanes:**
    1. Upper-middle eastward current (`+120 px/s²` X) teaching drift compensation.
    2. Lower-right westward/southward return current (`-125 px/s²` X, `+20 px/s²` Y) guiding toward the final survivor.
  - **1 Clearly Marked Dangerous Riptide Zone:** Placed in the center-left channel with a wide safe corridor around it, teaching hazard recognition and avoidance.
- **Tutorial Progression (Dynamic HUD Prompts):**
  1. Start: *"Use W / ↑ to accelerate and S / ↓ to reverse"*
  2. After moving: *"Use A / D or ← / → to steer through the water"*
  3. Entering current lane: *"Cyan lanes push your boat — counter-steer to stay on course!"*
  4. Approaching riptide: *"Avoid RED riptide zones — they sink your boat!"*
  5. Final stretch: *"Rescue all 4 survivors before the timer runs out!"*

### Level 2 — Riptide Gauntlet
- **Timer:** 55 seconds
- **Survivors:** 6 stranded survivors
- **Hazards & Forces:**
  - **Opposing Horizontal Currents:**
    - Upper channel flowing East (`+180 px/s²`)
    - Middle channel flowing West (`-190 px/s²`)
    - Lower channel flowing East (`+175 px/s²`)
  - **Dangerous Riptide Reefs:** 2 stationary red riptide zones framing narrow navigation gates.
  - **2 Moving Whirlpools:**
    - Patrol along smooth elliptical paths with visible outer pull radius (`118 px`–`122 px`) and deadly red inner core (`23 px`).
    - Pulls the boat inward and swirls it tangentially; requires deliberate throttle bursts and counter-steering to escape.

---

## 5. Visual Direction & Layering (`2d-games` & `create-game-assets`)

- **Palette:**
  - Deep Navy Ocean: `#061a33` to `#0a2e5c` gradient
  - Animated Wave Crests: `rgba(125, 211, 252, 0.12)`
  - Safe Current Lanes: Cyan `#22d3ee` with animated chevrons
  - Dangerous Riptides: Crimson `#ef4444` with pulsing warning border & hazard stripes
  - Whirlpools: Rotating concentric cyan/white rings with a glowing crimson `#dc2626` core
  - Rescue Boat: Coast Guard Orange `#ff6b1a`, Crisp White `#f8fafc` cabin, Dark Navy `#0f172a` trim, clear pointed bow and twin-outboard stern
  - Survivors: Bright Yellow `#facc15` life-jacket ring, pulsing `"SOS"` beacon ring
- **Visual Clarity:** Every hazard uses both color (red) AND shape/pattern (pulsing X/stripes/vortex) for color-blind accessibility.

---

## 6. Audio Design (`audio-design`)

Procedural Web Audio API synthesizer (`AudioEngine`):
- **Master Bus + Mute Toggle:** Respects browser autoplay (initializes/resumes on first click or keypress).
- **Engine Hum:** Continuous low-pass filtered triangle/sawtooth oscillator whose frequency and gain scale smoothly with boat speed and throttle.
- **Water Wake / Splash:** Filtered white-noise burst when turning hard or accelerating.
- **Rescue Confirmation:** Bright ascending two-tone chime (`C5 → E5 → G5`) with slight pitch variation.
- **Whirlpool & Riptide Danger Warnings:** Subtle low-frequency sonar pulse inside a whirlpool's outer pull radius, plus HUD danger banners for both whirlpool pull and riptide proximity.
- **Low-Time Countdown Tick:** Subtle `880 Hz` audio blip once per second during the final 10 seconds.
- **Level Complete / Victory / Defeat:** Distinct musical stingers.

---

## 7. UI & Screen Flow (`game-ui-ux`)

- **Screens:**
  1. Main Menu (Title, premise, controls legend, Start Mission button, Sound toggle)
  2. Level 1 Gameplay (HUD with `RESCUED`, `SCORE`, `BEST`, `TIME`, `SPEED` + Canvas + Tutorial banner)
  3. Level 1 Complete (Rescued count, time bonus, total score, Next Level button)
  4. Paused Overlay (Frozen timer/physics/particles/audio; Resume, Restart Level, Main Menu)
  5. Level 2 Gameplay (HUD + Canvas)
  6. Final Victory Screen (Level 1 subtotal, Level 2 rescues, time bonus, final score, personal best, Play Again & Main Menu)
  7. Game-Over Screen (Cause of failure: Time Expired / Riptide / Whirlpool Core, Retry Level & Main Menu buttons)
- **Accessibility & Performance:**
  - `prefers-reduced-motion` disables camera shake and CSS pulse animations.
  - HiDPI canvas scaling (`devicePixelRatio` capped at `2`) and cached ocean gradient.
  - `aria-live="polite"` announcer for rescues, pauses, and game outcomes; `Tab`/`Shift+Tab` focus trap on active modals.
- **Event-Driven HUD:** DOM HUD elements update only when their underlying values change (`score`, `best`, `rescued`, `speedText`, `timer`, `level`), avoiding unnecessary DOM writes per frame.

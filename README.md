# Rune Castle

A dark fantasy browser puzzle game built with HTML5 Canvas 2D, CSS, and vanilla JavaScript. No external assets or build tools are required.

## Controls

- **Desktop (Mouse & Keyboard)**
  - **Hover / Move**: Move the mouse or press `ArrowLeft` / `ArrowRight` or `A` / `D` to focus a rune.
  - **Select / Rotate**: Click a rune or press `Enter` / `Space` to rotate it 90° to its next valid orientation.
  - **Switches**: Click a switch pill above the platform (Level 2) to toggle it.
  - **Pause / Resume**: Click **Pause** or press `Esc` / `P`.
- **Mobile / Touch**
  - **Tap** a rune to focus and rotate it (includes `10px` extra touch hit padding).
  - **Tap** a switch pill above the platform to toggle it.
  - **Pause** using the top-right HUD button.

## Features

- Responsive HiDPI (`devicePixelRatio`, capped at `2`) Canvas 2D rendering with `requestAnimationFrame` and clamped delta-time (`MAX_DT = 0.05s`).
- Procedural fantasy backdrop: twilight sky, twinkling stars, moon halo, drifting clouds, distant mountain ridges, stone castle silhouette, animated gate (`LOCKED` → `UNLOCKING` → `OPENING` → `OPEN`), and rune-carved platform.
- Reusable rune stone data objects (`id`, position, `symbol`, `currentOrientation`, `targetOrientation`, `allowedOrientations`, `locked`) separated from drawing code.
- Smooth 90° rotation animation with exact orientation snapping and input blocking during active turns.
- Complete game state machine: `TITLE`, `LEVEL_SELECT`, `PLAYING`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`, and `VICTORY`.
- Duplicate animation loop prevention (`ensureLoopRunning()`) and full per-level reset on **Restart Level** / **Retry Level**.
- Replayable and dismissible Level 1 guided tutorial (**Tutorial** button in the HUD).
- Persistent HUD with elapsed timer (auto-paused when paused), moves, remaining runes, Level 2 energy charges, and total score.
- Optional procedural Web Audio sound effects with a **Sound: On / Off** toggle that respects browser autoplay restrictions.
- Restrained visual polish: rune glow, activation pulse rings, rising gate burst particles, floating dust/rune motes, and smooth transition fades.

## Level Rules

### Level 1 — Outer Courtyard
- **Runes**: 4 total (3 unlocked, 1 locked anchor already aligned at `0°`).
- **Goal**: Rotate all unlocked runes to `0°` (`diamond`: `270°`, `staff`: `180°`, `trident`: `270°`).
- **Optimal Solution**: 4 rotations. No energy charge limit.

### Level 2 — Rune Library (Switches & Resource Cap)
- **Runes**: 6 total, including a locked, misaligned `trident` (`lvl2-rune-5`).
- **Switches (0 charges to toggle)**:
  - **Unseal Trident** (`lvl2-switch-1`): Unlocks `lvl2-rune-5` so it can be rotated.
  - **Bridge Conduit** (`lvl2-switch-2`): Must be active for the castle gate to unlock (`gateRequired: true`).
- **Resource Cap**: `14` energy charges (`Charges: X/14`). Each rotation of an unlocked rune consumes `1` charge. Invalid attempts on locked runes and switch toggles consume `0` charges. Running out of charges without solving the puzzle triggers `GAME_OVER`.
- **Optimal Solution**: 10 rotations (4 charges of margin inside the 14-charge cap).

### Level 3 — Sanctum Keep
- **Runes**: 6 total (5 unlocked, 1 locked anchor at `0°`). No energy charge limit.

## Scoring & Ratings

Each level completion awards points **once** (guarded by `levelScoreAwarded`):

- **Base**: `500`
- **Time Bonus**: `max(0, 300 - floor(elapsedSeconds) * 4)`
- **Resource Bonus**: `remainingCharges * 40` (on levels with charges) or `max(0, 200 - moves * 20)`
- **Hint Penalty**: `-50` if the tutorial hint is reopened during the level
- **Minimum**: `100` pts

Ratings:
- **★★★ Master**: `850+` pts
- **★★ Adept**: `650–849` pts
- **★ Initiate**: `< 650` pts

## Running Locally

Open `index.html` directly in a modern browser, or serve the folder with any static HTTP server (e.g., `npx serve .` or `python -m http.server`).

## Project Structure

- `index.html` — Page layout, `<canvas>`, HUD, tutorial panel, and state overlays.
- `style.css` — Dark fantasy theme, keyboard `:focus-visible` outlines, and desktop/tablet/mobile responsive styles.
- `game.js` — Canvas loop, procedural rendering, data models, validation, switch logic, audio, input handling, and state machine.
- `README.md` — Project documentation.

## Verification & Known Limitations

- **Verified**: `node --check game.js` syntax check passed with exit code `0`. Level 1 (4 optimal rotations) and Level 2 (10 optimal rotations within a 14-charge cap) solvability verified against level data.
- **Not Executed Automatically**: Interactive visual/input testing across real desktop/mobile browsers and viewport sizes was not run in this environment; manual browser verification is recommended.
- **Known Limitations**:
  - Progress and high scores are stored in memory only (reset on page reload; no `localStorage` persistence).
  - Switches are currently operated by mouse/touch click rather than keyboard navigation.

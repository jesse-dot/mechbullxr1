# Mech Bull XR

An arcade-style **WebXR mechanical bull riding game** built as a zero-build static ES module project with **Three.js `0.170.0`**, tuned for the **Meta Quest 3 Browser** over HTTPS with full desktop fallback controls.

**Live Play URL:** https://jesse-dot.github.io/mechbullxr1/

## Features

- **Ride Modes, Daily Challenge & Custom Ride Builder**
  - **Rookie:** Gentle warmup, slow intensity ramp, and forgiving balance thresholds.
  - **Pro:** Unpredictable layered sine-wave spins with periodic buck kicks.
  - **Mad Bull:** Aggressive combo reversals and rapid intensity escalation.
  - **Daily Challenge (`YYYY-MM-DD`):** Deterministic date-seeded sequence shared all day with a dedicated Daily Best score in `localStorage`.
  - **Custom Ride Builder (Sandbox):** Tune **Spin Speed** (`0.5x–2.0x`), **Buck Intensity** (`0.5x–2.0x`), **Attack Frequency** (`0.4x–2.0x`), **Spin-Ramp Profile** (*Smooth*, *Heavy Galaxy-Style*, *Instant Arcade*), and **Ride Duration** (*Endless*, `15s`, `30s`, `45s`, `60s`) in VR or desktop HUD.
- **Two-Stage "Second Chance" Recovery**
  - Dropping to `<= 10%` grip triggers a **SLIP WARNING**: a `0.5s` slow-motion window with an amber/red edge pulse on the `ComfortVignette`, hydraulic warning rumble, and a `"HOLD ON!"` alert.
  - Yank your head back toward center or grab the rope in time for a clutch **`SAVED! +100`** recovery back to `28%` grip.
- **Ghost Rider Replay (`ghost.js`)**
  - Records lightweight head and hand keyframes relative to `saddleAnchor` every `0.1s` and saves your best run per mode in `localStorage`.
  - Race against a translucent neon wireframe **Ghost Rider** on future attempts (toggleable on the VR menu or desktop HUD).
- **Dynamic Arena Weather & Venue Themes** (persisted in `localStorage`)
  - **County Fair Dusk:** Warm amber sunset sky dome, overhead festoon string lights, and dusty mat haze.
  - **Cyber Rodeo Dome:** Dark indigo dome, neon magenta/cyan fence trims, and pulsing floor grid.
  - **Stormy Stadium:** Moody overcast sky, lightweight falling rain streaks, and distant lightning flashes with rolling thunder swells.
- **Reactive Bull Details & Live Jumbotron**
  - **Nostril Steam Puffs** jetting from the bull's snout during attack telegraphs (*The Whip*, *The Piston*, *The Corkscrew*).
  - **5-Segment Braided Whipping Tail** swinging outward with centrifugal spin force.
  - **Inflatable Mat Ripple Shader** expanding across the red cushion on heavy kicks and ejections.
  - **Live Third-Person Jumbotron (`jumbotron.js`)** rendering a dramatic 3/4 arena camera (`512×288` every other frame) showing your live rider silhouette on the bull.
- **Free-Hand Style Multipliers, Fever Mode & Tokens**
  - Two hands on rope (`1x`), one hand + raised free hand (`2x` Style), or hands-free (`3x` Style).
  - Fill the **Flow Meter** to trigger 5s **FEVER MODE** (gold spotlights, slow-mo telegraphs, `+2x` stacked up to `6x`).
  - Smack orbiting **Chalk Bag**, **Golden Horseshoe**, and **Double Time** tokens and survive 8-second **Stage Rounds** (`+500` bonus + confetti).
- **One-Tap Downloadable Ride Share Card (`shareCard.js`)**
  - On the `RESULTS` screen, tap **Save Share Card** (in VR or desktop HUD) to generate and download a crisp `1080×1350` PNG poster with your score, ride time, peak intensity, venue theme, unlocked badges, and date—100% client-side.
- **Warm Synthesized Web Audio (`audio.js`)**
  - Master bus with `2400 Hz` low-pass filter, `DynamicsCompressorNode`, and persisted mute/volume controls (`0.35` default volume).

## Shareable Custom Preset URL Hash Format

Custom Ride Builder settings automatically sync to the URL hash so you can copy and share custom ride links directly:

```text
https://jesse-dot.github.io/mechbullxr1/#preset=spin=1.4&buck=1.2&freq=0.8&ramp=heavy&dur=30
```

| Parameter | Values | Description |
| :--- | :--- | :--- |
| `spin` | `0.5` – `2.0` | Spin speed multiplier |
| `buck` | `0.5` – `2.0` | Pitch/roll buck intensity multiplier |
| `freq` | `0.4` – `2.0` | Named attack frequency multiplier |
| `ramp` | `smooth` \| `heavy` \| `instant` | Intensity ramp curve (*Smooth*, *Heavy Galaxy-Style*, *Instant Arcade*) |
| `dur` | `15`, `30`, `45`, `60` (omit for Endless) | Target ride duration in seconds |

## Seated vs. Standing "Recenter Saddle" Calibration

Whether you play **seated** or **standing** on Meta Quest 3:
- **In VR Menu:** Point and pull trigger on **RECENTER SADDLE**.
- **Anytime During Play (VR):** Hold either controller **thumbstick click** down for **1 second** until you feel the haptic pulse.
- **Desktop:** Click **Recenter** in the HUD or press `C`.

This locks your current head height and X/Z offset as the neutral `(0, 0, 0)` saddle balance center and adjusts vertical saddle alignment automatically.

## Controls

### Meta Quest 3 (WebXR)
- **Menu Selection:** Point either controller ray at the 3D panel and pull Trigger.
- **Grip the Rope:** Move hand(s) near the bull's braided rope handle and hold Grip or Trigger.
- **Balance & Second Chance:** Lean to counter the bull; yank back toward center or grab the rope during the `0.5s` `HOLD ON!` slip window to score a clutch save.
- **Recenter Saddle:** Tap **RECENTER SADDLE** on the 3D menu or hold either thumbstick click for `1s`.

### Desktop Preview Fallback
- `WASD` / `Arrow Keys` — Lean relative to the saddle.
- `Space` — Toggle left-hand rope grab.
- `E` — Raise/swipe free right hand for tokens and `2x`/`3x` Style Multiplier.
- `C` — Recenter Saddle calibration.
- `R` — Quick-retry ride.

## Local Testing & GitHub Pages Deployment

Serve locally over HTTP:

```bash
python3 -m http.server 8000
```

GitHub Pages deploys automatically on every push to `main` via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) (**Settings → Pages → Source: GitHub Actions**).
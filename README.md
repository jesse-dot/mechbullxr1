# Mech Bull XR

An arcade-style **WebXR mechanical bull riding game** built as a zero-build static ES module project with **Three.js `0.170.0`**, tuned for the **Meta Quest 3 Browser** over HTTPS with full desktop fallback controls.

**Play Live (HTTPS / Quest 3 Ready):** https://jesse-dot.github.io/mechbullxr1/

---

## Gameplay Features

### Ride Modes & Custom Ride Builder
- **Rookie:** Gentle warmup, slow intensity ramp, and forgiving balance thresholds.
- **Pro:** Unpredictable layered sine-wave spins paired with periodic buck kicks.
- **Mad Bull:** Aggressive combo reversals and rapid intensity escalation.
- **Daily Challenge (`YYYY-MM-DD`):** Deterministic date-seeded attack & token sequence shared all day with a dedicated Daily Best score in `localStorage`.
- **Custom Ride Builder (Sandbox):** Tune **Spin Speed** (`0.5x–2.0x`), **Buck Intensity** (`0.5x–2.0x`), **Attack Frequency** (`0.4x–2.0x`), **Spin-Ramp Profile** (*Smooth*, *Heavy Galaxy-Style*, *Instant Arcade*), and **Ride Duration** (*Endless*, `15s`, `30s`, `45s`, `60s`) from the 3D VR panel or desktop HUD.

### Telegraphed Named Attacks
Each named attack flashes the bull's LED eyes, vents **nostril steam puffs**, crouches briefly (`0.42s–0.45s`), and plays a distinct hydraulic telegraph cue before executing:
- **The Whip (Amber eyes):** Fast high-torque spin reversal after a brief pause.
- **The Piston (Red eyes):** Rapid triple pitch-buck combo.
- **The Corkscrew (Magenta eyes):** Tight spin paired with alternating roll waves.

### Style Multipliers, Flow & Fever Mode
- **Two hands on rope (`1x`):** Widest balance stability.
- **One hand on rope + free hand raised above head (`2x` Style):** Boosts score and charges the **Flow Meter**.
- **Hands-free (`3x` Style):** Highest risk, fastest Flow gain, and `3x` base multiplier.
- **FEVER MODE (100% Flow):** 5 seconds of gold arena spotlights, slow-motion attack telegraphing, `+2x` stacked multiplier (up to `6x` total), confetti, and pulsing crowd cheers.
- **Two-Stage "Second Chance" Recovery:** Dropping to `<= 10%` grip triggers a `0.5s` **SLIP WARNING** slow-mo window with an amber/red edge pulse on the `ComfortVignette`, warning rumble, and `"HOLD ON!"` callout. Yank back toward center or grab the rope in time for a clutch **`SAVED! +100`** recovery back to `28%` grip.
- **3-Second Re-Grab Recovery:** Slipping off the rope opens a 3-second recovery countdown (`RE-GRAB ROPE!`) before buck-off.

### Dynamic Tokens & 8-Second Stage Rounds
Smack glowing orbiting tokens with your free hand during a ride:
- **Chalk Bag (Cyan):** Instant `+35%` grip refill + brief grip-drain shield.
- **Golden Horseshoe (Gold):** Instant `+250` bonus points + Flow Meter boost.
- **Double Time (Purple):** `1.5x` score tick rate for 5 seconds.
- **Stage Rounds:** Every 8 seconds survived advances the round (`+500` bonus, confetti burst, arena lighting shift, and scoreboard announcement).

### Ghost Rider Replay
- Records lightweight head and left/right hand keyframes every `0.1s` (normalized to the damped `0.35x` saddle rider frame so seated VR, standing VR, and desktop runs align accurately) and persists your personal best per mode to `localStorage`.
- Renders a translucent neon wireframe **Ghost Rider** with articulated glowing arms and hands—smoothly fading its head/hat near the first-person camera so it never obstructs your view, while displaying the full holographic cowboy silhouette on the **Live Jumbotron**.
- Displays saved PB duration (`PB 15.0s` / `No PB Yet`) on the 3D VR menu toggle and celebrates with **`⚡ BEAT GHOST PB!`** when you overtake your saved run.

### Dynamic Arena Themes, Reactive Bull & Live Jumbotron
- **3 Persisted Venue Themes:**
  - **County Fair Dusk:** Warm amber sunset sky dome, overhead festoon string lights, and dusty mat haze.
  - **Cyber Rodeo Dome:** Dark indigo dome, neon magenta/cyan fence trims, and a pulsing floor grid.
  - **Stormy Stadium:** Overcast sky, lightweight falling rain streaks, and distant lightning flashes with rolling thunder swells.
- **Reactive Visuals:** Snout nostril steam puffs on telegraphs, a **5-segment braided whipping tail** reacting to centrifugal spin speed, and an expanding **mat ripple shader** across the red inflatable cushion on heavy kicks and ejections.
- **Live Third-Person Jumbotron (`jumbotron.js`):** Secondary 3/4 arena camera rendered every other frame to a lightweight `512×288` `WebGLRenderTarget` showing your live rider silhouette (and Ghost Rider) on the big screen.

### Warm Web Audio & One-Tap Share Card
- **Low-Fatigue Synthesized Audio (`audio.js`):** 100% Web Audio API routed through a `2400 Hz` low-pass filter, `DynamicsCompressorNode`, and persisted master volume (`0.35` default) with synced desktop (`SFX On` / slider) and VR (`AUDIO: ON/OFF`) controls.
- **Downloadable Ride Share Card (`shareCard.js`):** On the `RESULTS` screen, tap **Save Share Card** (VR or desktop HUD) to generate and download a crisp `1080×1350` PNG poster with your score, ride time, peak intensity, venue theme, badges, date, and preset hash—entirely client-side.

---

## Unlockable Bull Skins & Achievements

All skins, badges, Top 5 high scores, best times, themes, audio settings, and ghosts persist locally in `localStorage`.

| Bull Skin | Unlock Requirement |
| :--- | :--- |
| **Classic Brown** | Unlocked by default |
| **Chrome Mech** | Survive `16s` in any ride |
| **Neon Cyber** | Score `2,500+` points in one ride |
| **Golden Champion** | Beat `24s` on **Mad Bull** |

| Achievement Badge | Unlock Requirement |
| :--- | :--- |
| **8-Second Club** | Survive `8s` on the bull |
| **One-Handed Legend** | Ride `5s+` with one hand on the rope |
| **No-Hands Lunatic** | Ride `3s+` completely hands-free |
| **Token Collector** | Smack `5` tokens in a single ride |
| **Mad Bull Tamer** | Survive `16s+` on **Mad Bull** mode |

---

## Shareable Custom Preset URL Hash

Custom Ride Builder settings sync live to the URL hash so you can share custom ride challenges directly:

```text
https://jesse-dot.github.io/mechbullxr1/#preset=spin=1.4&buck=1.2&freq=0.8&ramp=heavy&dur=30
```

| Parameter | Values | Description |
| :--- | :--- | :--- |
| `spin` | `0.5` – `2.0` | Spin speed multiplier |
| `buck` | `0.5` – `2.0` | Pitch/roll buck intensity multiplier |
| `freq` | `0.4` – `2.0` | Named attack frequency multiplier |
| `ramp` | `smooth` \| `heavy` \| `instant` | Intensity curve (*Smooth*, *Heavy Galaxy-Style*, *Instant Arcade*) |
| `dur` | `15`, `30`, `45`, `60` (omit for Endless) | Target ride duration in seconds |

---

## VR Comfort & Seated/Standing Calibration

- **Damped Saddle Rig:** Camera rig tracks `saddleAnchor` with full yaw and `0.35x` damped pitch/roll.
- **Comfort Vignette:** Camera-mounted near-plane shader gently darkens outer edges above `1.3 rad/s` spin (capped at `0.65` opacity) and pulses amber/red during `HOLD ON!` slip warnings.
- **Safe Ejection:** On buck-off, triggers a brief slow-mo shockwave cue and steps the VR rig upright to `(0, 0, 3.2)` facing the scoreboard and Retry panel—never tumbling the VR camera.
- **Recenter Saddle (Seated or Standing):**
  - **VR Menu:** Point and pull Trigger on **RECENTER SADDLE**.
  - **Anytime in VR:** Hold either controller **thumbstick click** down for **1 second** until you feel the haptic confirmation.
  - **Desktop:** Click **Recenter** in the HUD or press `C`.

---

## Controls

### Meta Quest 3 (WebXR)
- **Menu & Custom Builder:** Point either controller ray at the floating 3D panel and pull Trigger.
- **Grab Rope:** Move hand(s) near the bull's braided rope handle and hold Grip or Trigger (with haptic confirmation).
- **Balance & Second Chance:** Lean your head/torso to counter the bull; pull back toward center or grab the rope during `HOLD ON!` for a clutch save.
- **Style & Tokens:** Raise your free hand above head height for `2x` Style / Flow gain and smack orbiting tokens.

### Desktop Preview Fallback
- `WASD` / `Arrow Keys` — Lean relative to the saddle.
- `Space` — Toggle left-hand rope grab.
- `E` — Raise/swipe free right hand for tokens and `2x`/`3x` Style Multiplier.
- `C` — Recenter Saddle calibration.
- `R` — Quick-retry ride.
- **Mouse Click** — Interact directly with the 3D menu panel or desktop HUD controls.

---

## Project Structure

Zero-build static ES modules with strictly relative imports (Three.js `0.170.0` via import map):

- `index.html` — Import map, semantic desktop HUD overlay, audio & Custom Builder controls.
- `main.js` — WebGL/WebXR renderer, `VRButton`, controllers, raycasters, URL hash loader, and animation loop.
- `bull.js` — Procedural mechanical bull, skins, ride modes, custom presets, named attacks, nostril steam, and whipping tail.
- `rider.js` — Damped saddle anchoring, head-lean balance, VR rope-grab haptics, Recenter Saddle calibration, and desktop fallback.
- `game.js` — State machine (`MENU`, `COUNTDOWN`, `RIDING`, `RESULTS`), Second Chance recovery, Stage Rounds, Fever Mode, and scoring.
- `events.js` — Orbiting reachable Chalk Bag, Golden Horseshoe, and Double Time token manager.
- `progression.js` — Daily Challenge seed, unlockable skins, achievements, leaderboards, venue theme & custom preset utilities.
- `ghost.js` — Saddle-normalized Ghost Rider keyframe recorder, `localStorage` persistence, anti-clip fade, and neon silhouette playback.
- `arena.js` — Inflatable mat + ripple shader, wooden fence/chute, 3 weather/venue themes, animated crowd, confetti, and dust puffs.
- `hud3d.js` — Diegetic scoreboard (`z = -5.2`), 3D radial grip meter `(0, 1.45, -4.6)`, and floating pop-up sprites.
- `menu3d.js` — Raycastable 3D in-VR start, results, theme, ghost, audio, recenter, share card, and Custom Builder panels.
- `jumbotron.js` — Secondary 3/4 arena camera rendered every other frame to a `512×288` `WebGLRenderTarget` stadium screen.
- `vignette.js` — Camera-mounted comfort vignette & slip-warning edge pulse shader.
- `audio.js` — Synthesized Web Audio API engine with low-pass + compressor master bus and persisted mute/volume controls.
- `shareCard.js` — Client-side `1080×1350` PNG Ride Share Card generator and downloader.
- `.github/workflows/deploy.yml` — Automated GitHub Pages deployment on push to `main`.

---

## Local Testing & GitHub Pages Deployment

Serve the root directory over HTTP for local testing:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a modern browser.

For **Meta Quest 3** over HTTPS, enable GitHub Pages (**Settings → Pages → Source: GitHub Actions**) — pushes to `main` automatically deploy via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) to https://jesse-dot.github.io/mechbullxr1/.
# Mech Bull XR

An arcade-style **WebXR mechanical bull riding game** built as a zero-build static ES module project with **Three.js `0.170.0`**, tuned for the **Meta Quest 3 Browser** over HTTPS with full desktop fallback controls.

## Features

- **3 Ride Modes + Date-Seeded Daily Challenge**
  - **Rookie:** Gentle warmup, slow intensity ramp, and forgiving balance thresholds.
  - **Pro:** Unpredictable layered sine-wave spins with periodic buck kicks.
  - **Mad Bull:** Aggressive combo reversals and rapid intensity escalation.
  - **Daily Challenge (`YYYY-MM-DD`):** Deterministic date-seeded sequence shared all day with a dedicated Daily Best score in `localStorage`.
- **Telegraphed Named Attacks** (LED eye flash + 0.42s–0.45s crouch/snort audio cue)
  - **The Whip (Amber eyes):** Fast spin reversal after a pause.
  - **The Piston (Red eyes):** Rapid triple pitch-buck combo.
  - **The Corkscrew (Magenta eyes):** Tight spin paired with alternating roll waves.
- **Free-Hand Style Multipliers & Fever Mode**
  - Two hands on rope: `1x` (widest balance safety).
  - One hand on rope + free hand raised above head height: `2x` Style Multiplier.
  - Hands-free: `3x` Style Multiplier.
  - Stay centered with a free hand raised to fill the **Flow Meter** and ignite **FEVER MODE** (5s of slow-mo telegraphs, gold spotlights, `+2x` stacked multiplier up to `6x`, and pulsing crowd cheers).
- **Dynamic Floating Tokens & 8-Second Stage Rounds**
  - **Chalk Bag (Cyan):** `+35%` Grip refill + brief grip-drain shield.
  - **Golden Horseshoe (Gold):** `+250` bonus points + Flow Meter boost.
  - **Double Time (Purple):** `1.5x` score tick rate for 5 seconds.
  - Every 8 seconds survived advances the **Stage Round**, awarding `+500` points, shifting arena lighting mood, and launching confetti bursts.
- **Unlockable Bull Skins & Achievements** (persisted in `localStorage`)
  - **Skins:** *Classic Brown* (default), *Chrome Mech* (survive 16s), *Neon Cyber* (hit 2,500 pts), *Golden Champion* (beat 24s on Mad Bull).
  - **Badges:** *8-Second Club*, *One-Handed Legend* (5s+ one-handed), *No-Hands Lunatic* (3s+ hands-free), *Token Collector* (5 tokens in one ride), *Mad Bull Tamer* (16s+ on Mad Bull).
- **VR Comfort & Synthesized Audio**
  - Camera rig anchored to `saddleAnchor` with damped pitch/roll (`0.35x`), full yaw, camera-mounted `ComfortVignette` above `1.3 rad/s`, and safe upright step-back to `(0, 0, 3.2)` on buck-off.
  - Zero external audio files — 100% Web Audio API synthesis.

## Controls

### Meta Quest 3 (WebXR)
- **Menu Selection:** Point either controller ray at the floating 3D panel and pull Trigger.
- **Grip the Rope:** Move hand(s) near the bull's braided rope handle and hold Grip or Trigger (with haptic pulse confirmation).
- **Balance:** Lean your head/torso to counter the bull's pitch, roll, and spin.
- **Style & Tokens:** Raise your free hand above head height for `2x` Style / Flow gain, and smack glowing orbiting tokens.

### Desktop Preview Fallback
- `WASD` / `Arrow Keys` — Lean relative to the saddle.
- `Space` — Toggle left-hand rope grab.
- `E` — Raise/swipe free right hand for tokens and Style Multiplier.
- `R` — Quick-retry ride.
- Mouse click — Interact directly with the 3D menu panel or use the overlay `Start Ride` / `Reset Menu` buttons.

## Local Testing

Because ES modules and WebXR require HTTP(S), serve the root directory with any static web server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a modern browser.

## Deploying to GitHub Pages (Quest 3 HTTPS)

WebXR requires HTTPS. This repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) to publish directly on every push to `main`:

1. Open your repository on GitHub and go to **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Push to `main` (or manually run the **Deploy Mech Bull XR to GitHub Pages** workflow).
4. Once deployed, open `https://<your-username>.github.io/<repo-name>/` in the **Meta Quest 3 Browser** and tap **Enter VR**.
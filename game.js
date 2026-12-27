import * as THREE from 'three';
import { ATTACK_LABELS } from './bull.js';
import {
  CUSTOM_DEFAULTS,
  MODES,
  createSeededRng,
  encodePresetHash,
  sanitizeCustomPreset,
} from './progression.js';
import { downloadShareCard } from './shareCard.js';

export class GameManager {
  constructor({
    bull,
    rider,
    arena,
    events,
    hud,
    menu,
    audio,
    progression,
    vignette,
    ghost,
    jumbotron,
    dom,
  }) {
    this.bull = bull;
    this.rider = rider;
    this.arena = arena;
    this.events = events;
    this.hud = hud;
    this.menu = menu;
    this.audio = audio;
    this.progression = progression;
    this.vignette = vignette;
    this.ghost = ghost;
    this.jumbotron = jumbotron;
    this.dom = dom;

    this.state = 'MENU';
    this.modeId = 'pro';
    this.customPreset = { ...CUSTOM_DEFAULTS };

    this.countdownTimer = 0;
    this.lastCountdownStep = 4;

    this.rideTime = 0;
    this.score = 0;
    this.grip = 100;
    this.flow = 0;
    this.round = 1;
    this.peakIntensity = 0;
    this.comboStreak = 0;
    this.comboBonus = 0;
    this.totalMultiplier = 1;

    this.feverActive = false;
    this.feverTimer = 0;
    this.feverCheerPulseTimer = 0;

    this.chalkShieldTimer = 0;
    this.doubleTimeTimer = 0;
    this.regrabTimer = 0;

    // Two-Stage "Second Chance" Recovery state (triggers at <= 10% grip)
    this.secondChanceActive = false;
    this.secondChanceTimer = 0;
    this.secondChanceCooldown = 0;
    this.slipStartError = 0;
    this.slipStartHands = 0;

    // Ejection slow-mo freeze-frame state
    this.ejecting = false;
    this.ejectionTimer = 0;

    // Ride achievement trackers
    this.tokensCollected = 0;
    this.oneHandTime = 0;
    this.noHandsTime = 0;
    this.prevStyleMultiplier = 1;

    // Last ride summary for one-tap Share Card PNG
    this.lastRideSummary = null;

    this.statusText = 'SELECT MODE & START';
    this.statusColor = '#38bdf8';

    // Apply persisted skin & venue theme
    this.bull.applySkin(this.progression.getSelectedSkinId());
    this.arena.setTheme(this.progression.getSelectedThemeId());
    this.bull.resetPose(this.modeId);
    this.menu.setMode(this.modeId);
    this.menu.setCustomPreset(this.customPreset);
    this.menu.setGhostEnabled(this.ghost?.isEnabled() ?? true);
    this.menu.setGhostInfo(this.ghost?.getSavedInfo(this.modeId));
    this.menu.setThemeInfo(this.progression.getThemeInfo());
    this.menu.setState('MENU');
    this.rider.placeAtSpectatorSpot();
    this._syncDomHud(0.25);
  }

  selectMode(modeId) {
    if (!MODES[modeId]) return;
    this.modeId = modeId;
    this.bull.configureMode(modeId, this.progression.getDailyDate(), this.customPreset);
    this.menu.setMode(modeId);
    this.menu.setGhostInfo(this.ghost?.getSavedInfo(modeId));
    if (this.state === 'MENU') {
      this.statusText = `${MODES[modeId].label} READY`;
      this._syncDomHud(this.bull.intensity);
    }
  }

  setCustomPreset(partial, { selectCustom = true, syncHash = true } = {}) {
    this.customPreset = sanitizeCustomPreset({ ...this.customPreset, ...partial });
    this.bull.setCustomPreset(this.customPreset);
    this.menu.setCustomPreset(this.customPreset);
    if (selectCustom) {
      this.selectMode('custom');
    } else if (this.modeId === 'custom') {
      this.bull.configureMode('custom', this.progression.getDailyDate(), this.customPreset);
    }
    if (syncHash) {
      try {
        window.history.replaceState(null, '', encodePresetHash(this.customPreset));
      } catch {
        // Ignore history restrictions in sandboxed origins.
      }
    }
    return this.customPreset;
  }

  selectSkin(skinId) {
    if (this.progression.setSelectedSkin(skinId)) {
      this.bull.applySkin(skinId);
      this.hud.spawnPopup(`SKIN: ${this.progression.getSkinInfo(skinId).name.toUpperCase()}`, {
        color: '#facc15',
      });
    }
  }

  selectTheme(themeId) {
    if (this.progression.setSelectedTheme(themeId)) {
      const info = this.progression.getThemeInfo(themeId);
      this.arena.setTheme(info.id);
      this.menu.setThemeInfo(info);
      this.hud.spawnPopup(`VENUE: ${info.name.toUpperCase()}`, { color: '#38bdf8' });
      return info;
    }
    return this.progression.getThemeInfo();
  }

  cycleTheme(direction = 1) {
    const next = this.progression.cycleTheme(direction);
    this.arena.setTheme(next.id);
    this.menu.setThemeInfo(next);
    this.hud.spawnPopup(`VENUE: ${next.name.toUpperCase()}`, { color: '#38bdf8' });
    return next;
  }

  toggleGhost() {
    if (!this.ghost) return false;
    const enabled = this.ghost.toggleEnabled();
    this.menu.setGhostEnabled(enabled);
    this.hud.spawnPopup(enabled ? 'GHOST RIDER: ON' : 'GHOST RIDER: OFF', {
      color: enabled ? '#22d3ee' : '#94a3b8',
    });
    return enabled;
  }

  recenterSaddle() {
    this.rider.recenterSaddle({ silent: true });
    this.rider.triggerHaptics(0.75, 90, -1);
    this.audio.playButtonClick();
    this.hud.spawnPopup('SADDLE RECENTERED!', { color: '#4ade80' });
  }

  downloadLastShareCard() {
    if (!this.lastRideSummary) return { ok: false };
    const result = downloadShareCard(this.lastRideSummary);
    if (result.ok) {
      this.audio.playAchievementFanfare();
      this.hud.spawnPopup('SHARE CARD SAVED!', { color: '#4ade80' });
    }
    return result;
  }

  startRide() {
    this.audio.unlock();
    this.state = 'COUNTDOWN';
    this.countdownTimer = 3.0;
    this.lastCountdownStep = 4;

    this.rideTime = 0;
    this.score = 0;
    this.grip = 100;
    this.flow = 0;
    this.round = 1;
    this.peakIntensity = 0;
    this.comboStreak = 0;
    this.comboBonus = 0;
    this.totalMultiplier = 1;

    this.feverActive = false;
    this.feverTimer = 0;
    this.feverCheerPulseTimer = 0;

    this.chalkShieldTimer = 0;
    this.doubleTimeTimer = 0;
    this.regrabTimer = 0;

    this.secondChanceActive = false;
    this.secondChanceTimer = 0;
    this.secondChanceCooldown = 0;

    this.ejecting = false;
    this.ejectionTimer = 0;

    this.tokensCollected = 0;
    this.oneHandTime = 0;
    this.noHandsTime = 0;
    this.prevStyleMultiplier = 1;

    const dailyDate = this.progression.getDailyDate();
    this.bull.setCustomPreset(this.customPreset);
    this.bull.resetPose(this.modeId);
    this.bull.configureMode(this.modeId, dailyDate, this.customPreset);
    this.peakIntensity = this.bull.intensity;
    this.rider.resetForRide();

    const tokenRng =
      this.modeId === 'daily'
        ? createSeededRng(`mechbull-tokens-${dailyDate}`)
        : Math.random;
    this.events.reset(tokenRng);
    this.ghost?.stopRide();

    this.arena.setRoundMood(1, false);
    this.menu.setState('COUNTDOWN');
    this.statusText = 'GET READY... 3';
    this.statusColor = '#facc15';
    this.audio.startMechanicalHum();
    this._syncDomHud(this.bull.intensity);
  }

  resetToMenu() {
    this.audio.stopMechanicalHum();
    this.state = 'MENU';
    this.ejecting = false;
    this.ejectionTimer = 0;
    this.secondChanceActive = false;
    this.secondChanceTimer = 0;
    this.feverActive = false;
    this.regrabTimer = 0;
    this.grip = 100;
    this.flow = 0;
    this.rideTime = 0;
    this.score = 0;
    this.round = 1;
    this.totalMultiplier = 1;

    this.events.reset();
    this.ghost?.stopRide();
    this.jumbotron?.updateRiderSilhouette(false, null);
    this.hud.clearPopups();
    this.bull.resetPose(this.modeId);
    this.arena.setRoundMood(1, false);
    this.menu.setState('MENU');
    this.rider.placeAtSpectatorSpot();
    this.statusText = 'READY IN THE CHUTE';
    this.statusColor = '#38bdf8';
    this._syncDomHud(this.bull.intensity);
  }

  _triggerSecondChance(riderState) {
    this.secondChanceActive = true;
    this.secondChanceTimer = 0.5;
    this.slipStartError = riderState.balanceError;
    this.slipStartHands = riderState.handsOnRope;
    this.grip = Math.max(2, Math.min(10, this.grip));
    this.statusText = 'HOLD ON! RECENTER OR GRAB!';
    this.statusColor = '#ff5722';

    this.audio.playSlipWarning();
    this.rider.triggerHaptics(0.9, 130, -1);
    this.hud.spawnPopup('HOLD ON!', { color: '#ff5722', scale: 1.35 });
  }

  _completeClutchSave() {
    this.secondChanceActive = false;
    this.secondChanceTimer = 0;
    this.secondChanceCooldown = 4.5;
    this.regrabTimer = 0;
    this.grip = 28;
    this.score += 100;
    this.statusText = 'CLUTCH SAVE! +100';
    this.statusColor = '#4ade80';

    this.audio.playClutchSave();
    this.rider.triggerHaptics(0.8, 90, -1);
    this.arena.exciteCrowd(1.0);
    this.hud.spawnPopup('SAVED! +100', { color: '#4ade80', scale: 1.3 });
  }

  _beginEjection() {
    if (this.ejecting) return;
    this.ejecting = true;
    this.ejectionTimer = 0.58;
    this.secondChanceActive = false;
    this.secondChanceTimer = 0;
    this.grip = 0;
    this.feverActive = false;
    this.statusText = 'BUCKED OFF!';
    this.statusColor = '#ef4444';

    this.audio.stopMechanicalHum();
    this.audio.playBuckOff();
    this.rider.triggerHaptics(1.0, 180, -1);
    this.arena.triggerShockwave(new THREE.Vector3(0, 0.28, 0));
    this.hud.spawnPopup('BUCKED OFF!', { color: '#ef4444', scale: 1.25 });
  }

  _finishRideToResults({ victory = false } = {}) {
    this.ejecting = false;
    this.secondChanceActive = false;
    this.state = 'RESULTS';
    this.events.reset();
    this.arena.setRoundMood(1, false);
    this.jumbotron?.updateRiderSilhouette(false, null);

    if (victory) {
      this.audio.stopMechanicalHum();
      this.audio.playAchievementFanfare();
      this.arena.triggerConfettiBurst(new THREE.Vector3(0, 4.6, 0), 110);
      this.hud.spawnPopup('RIDE COMPLETE!', { color: '#4ade80', scale: 1.35 });
    }

    const savedGhost = this.ghost?.finishRide(this.modeId, this.score, this.rideTime) ?? false;
    this.menu.setGhostInfo(this.ghost?.getSavedInfo(this.modeId));

    const record = this.progression.recordRide({
      mode: this.modeId,
      score: this.score,
      time: this.rideTime,
      round: this.round,
      tokensCollected: this.tokensCollected,
      oneHandTime: this.oneHandTime,
      noHandsTime: this.noHandsTime,
    });

    if (record.newlyUnlockedSkins.length > 0 || record.newlyUnlockedAchievements.length > 0) {
      this.audio.playAchievementFanfare();
      for (const skin of record.newlyUnlockedSkins) {
        this.hud.spawnPopup(`✨ SKIN: ${skin.name.toUpperCase()}!`, { color: '#4ade80' });
      }
      for (const ach of record.newlyUnlockedAchievements) {
        this.hud.spawnPopup(`🏆 ${ach.name.toUpperCase()}!`, { color: '#facc15' });
      }
    }

    const themeInfo = this.progression.getThemeInfo();
    const summary = {
      mode: this.modeId,
      modeLabel: MODES[this.modeId]?.label ?? 'PRO',
      themeId: themeInfo.id,
      themeName: themeInfo.name,
      score: this.score,
      time: this.rideTime,
      round: this.round,
      peakIntensity: this.peakIntensity,
      tokensCollected: this.tokensCollected,
      victory,
      savedGhost,
      isNewBestScore: record.isNewBestScore,
      isNewBestTime: record.isNewBestTime,
      newlyUnlockedSkins: record.newlyUnlockedSkins,
      newlyUnlockedAchievements: record.newlyUnlockedAchievements,
      unlockedAchievementIds: this.progression.getUnlockedAchievements().map((a) => a.id),
      date: this.progression.getDailyDate(),
      presetHash: this.modeId === 'custom' ? encodePresetHash(this.customPreset) : null,
    };
    this.lastRideSummary = summary;

    this.rider.placeAtSpectatorSpot();
    this.menu.setState('RESULTS', summary);
    this.statusText = victory
      ? 'CUSTOM RIDE CLEARED!'
      : record.isNewBestScore
        ? 'NEW HIGH SCORE!'
        : 'RIDE COMPLETE';
    this.statusColor = victory || record.isNewBestScore ? '#facc15' : '#f43f5e';
    this._syncDomHud(0);
  }

  _handleLiveUnlocks() {
    const unlocks = this.progression.checkLiveUnlocks({
      mode: this.modeId,
      score: this.score,
      time: this.rideTime,
      tokensCollected: this.tokensCollected,
      oneHandTime: this.oneHandTime,
      noHandsTime: this.noHandsTime,
    });

    if (unlocks.newlyUnlockedAchievements.length > 0 || unlocks.newlyUnlockedSkins.length > 0) {
      this.audio.playAchievementFanfare();
      this.arena.exciteCrowd(1.0);
      for (const ach of unlocks.newlyUnlockedAchievements) {
        this.hud.spawnPopup(`🏆 ${ach.name.toUpperCase()}!`, { color: '#facc15', scale: 1.1 });
      }
      for (const skin of unlocks.newlyUnlockedSkins) {
        this.hud.spawnPopup(`✨ UNLOCKED: ${skin.name.toUpperCase()}!`, {
          color: '#4ade80',
          scale: 1.1,
        });
      }
    }
  }

  _handleTokenCollected(tokenEvent) {
    this.tokensCollected += 1;
    const comboStep = this.tokensCollected - 1 + Math.floor(this.comboStreak / 4);
    this.audio.playTokenChime(tokenEvent.type, comboStep);
    this.rider.triggerHaptics(0.7, 70, -1);
    this.arena.exciteCrowd(0.95);
    this.hud.spawnPopup(tokenEvent.def.popupText, {
      color: tokenEvent.def.popupColor,
      position: tokenEvent.position.clone().add(new THREE.Vector3(0, 0.25, 0)),
    });

    if (tokenEvent.type === 'chalk') {
      this.grip = Math.min(100, this.grip + 35);
      this.chalkShieldTimer = 2.8;
      this.regrabTimer = 0;
      if (this.secondChanceActive) {
        this._completeClutchSave();
      }
    } else if (tokenEvent.type === 'horseshoe') {
      this.score += 250 * Math.max(1, this.totalMultiplier * 0.5);
      this.flow = Math.min(100, this.flow + 28);
    } else if (tokenEvent.type === 'double_time') {
      this.doubleTimeTimer = 5.0;
    }
  }

  _triggerFeverMode() {
    this.feverActive = true;
    this.feverTimer = 5.0;
    this.feverCheerPulseTimer = 1.2;
    this.flow = 100;
    this.arena.setRoundMood(this.round, true);
    this.arena.triggerConfettiBurst(new THREE.Vector3(0, 4.4, 0), 75);
    this.audio.playFeverStart();
    this.rider.triggerHaptics(0.85, 110, -1);
    this.hud.spawnPopup('★ FEVER MODE! +2X ★', { color: '#facc15', scale: 1.3 });
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.05);

    // 1. Ejection slow-mo freeze-frame transition
    if (this.ejecting) {
      this.ejectionTimer -= safeDt;
      const telemetry = this.bull.update(safeDt, {
        active: true,
        feverActive: false,
        timeScale: 0.12,
      });
      this.arena.update(safeDt * 0.45);
      this.vignette.update(safeDt, 0, { warningActive: false });
      this._updateHud(safeDt, telemetry);
      if (this.ejectionTimer <= 0) {
        this._finishRideToResults({ victory: false });
      }
      return;
    }

    // 2. Countdown Phase
    if (this.state === 'COUNTDOWN') {
      this.countdownTimer -= safeDt;
      const step = Math.ceil(this.countdownTimer);
      if (step < this.lastCountdownStep && step >= 1) {
        this.lastCountdownStep = step;
        this.audio.playCountdownBeep(step);
        this.hud.spawnPopup(`${step}...`, { color: '#facc15', scale: 1.25 });
        this.statusText = `HOLD ROPE! ${step}...`;
      }

      const telemetry = this.bull.update(safeDt, { active: false, countdown: true });
      this.rider.update(safeDt, this.bull, telemetry, 'COUNTDOWN');
      this.jumbotron?.updateRiderSilhouette(true, this.rider.getWorldPose());
      this.audio.updateMechanicalHum(0.25, false);
      this.arena.update(safeDt);
      this.vignette.update(safeDt, 0, { warningActive: false });
      this._updateHud(safeDt, telemetry);
      this._syncDomHud(telemetry.intensity);

      if (this.countdownTimer <= 0) {
        this.state = 'RIDING';
        if (!this.rider.hasCalibratedHead) {
          this.rider.calibrateHead();
        }
        this.ghost?.startRide(this.modeId);
        this.audio.playStartHorn();
        this.arena.exciteCrowd(0.9);
        this.hud.spawnPopup('RIDE ON!', { color: '#22c55e', scale: 1.35 });
        this.statusText = 'STAY CENTERED!';
        this.statusColor = '#22c55e';
      }
      return;
    }

    // 3. Menu / Results Idle Phase
    if (this.state !== 'RIDING') {
      const telemetry = this.bull.update(safeDt, { active: false, countdown: false });
      this.rider.update(safeDt, this.bull, telemetry, this.state);
      this.arena.update(safeDt);
      this.vignette.update(safeDt, 0, { warningActive: false });
      this._updateHud(safeDt, telemetry);
      return;
    }

    // 4. Active RIDING Phase
    if (this.secondChanceCooldown > 0) {
      this.secondChanceCooldown = Math.max(0, this.secondChanceCooldown - safeDt);
    }

    const timeScale = this.secondChanceActive ? 0.32 : this.feverActive ? 0.88 : 1.0;
    const telemetry = this.bull.update(safeDt, {
      active: true,
      feverActive: this.feverActive,
      timeScale,
    });
    const riderState = this.rider.update(safeDt, this.bull, telemetry, 'RIDING');

    // Update Ghost Rider recording/playback & Jumbotron silhouette
    const worldPose = this.rider.getWorldPose();
    const normalizedPose = this.rider.getNormalizedRiderPose();
    const ghostResult = this.ghost?.update(
      safeDt,
      this.rideTime,
      telemetry,
      normalizedPose,
      worldPose.headPos,
    );
    if (ghostResult?.beatGhost) {
      this.audio.playClutchSave();
      this.hud.spawnPopup('⚡ BEAT GHOST PB!', { color: '#22d3ee', scale: 1.25 });
    }
    this.jumbotron?.updateRiderSilhouette(true, worldPose);

    this.rideTime += safeDt;
    this.peakIntensity = Math.max(this.peakIntensity, telemetry.intensity);
    this.audio.updateMechanicalHum(telemetry.intensity, this.feverActive);

    if (riderState.ropeGrabChanged) {
      this.audio.playRopeGrab(riderState.ropeGrabbedNow);
    }

    // Attack telegraph cues & kick feedback
    if (telemetry.telegraphEvent) {
      const label = ATTACK_LABELS[telemetry.telegraphEvent] || 'WATCH OUT!';
      this.audio.playTelegraph(telemetry.telegraphEvent);
      this.hud.spawnPopup(`⚠ ${label}`, {
        color:
          telemetry.telegraphEvent === 'whip'
            ? '#fbbf24'
            : telemetry.telegraphEvent === 'piston'
              ? '#f43f5e'
              : '#e879f9',
        scale: 1.15,
      });
    }

    if (telemetry.kickEvent) {
      this.audio.playKickThump();
      this.arena.triggerDustPuff(new THREE.Vector3(0, 0.3, 0), 10);
      this.rider.triggerHaptics(0.75, 75, -1);
      if (this.chalkShieldTimer <= 0 && !riderState.centered && !this.secondChanceActive) {
        this.grip = Math.max(0, this.grip - (5.5 + telemetry.intensity * 4.5));
      }
    }

    // Track 1-hand & hands-free achievement timers
    if (riderState.handsOnRope === 1) {
      this.oneHandTime += safeDt;
    } else if (riderState.handsOnRope === 0) {
      this.noHandsTime += safeDt;
    }

    if (riderState.styleMultiplier > this.prevStyleMultiplier) {
      if (riderState.styleMultiplier === 2) {
        this.hud.spawnPopup('2X STYLE!', { color: '#fb923c' });
      } else if (riderState.styleMultiplier === 3) {
        this.hud.spawnPopup('3X HANDS FREE!', { color: '#f472b6' });
      }
    }
    this.prevStyleMultiplier = riderState.styleMultiplier;

    if (this.chalkShieldTimer > 0) this.chalkShieldTimer = Math.max(0, this.chalkShieldTimer - safeDt);
    if (this.doubleTimeTimer > 0) this.doubleTimeTimer = Math.max(0, this.doubleTimeTimer - safeDt);

    // Two-Stage "Second Chance" Recovery Handling
    if (this.secondChanceActive) {
      this.secondChanceTimer -= safeDt;
      const pulledCenter =
        riderState.clutchPullToCenter || riderState.balanceError < this.slipStartError - 0.1;
      const grabbedRope =
        riderState.ropeGrabbedNow || riderState.handsOnRope > this.slipStartHands;

      if (pulledCenter || grabbedRope) {
        this._completeClutchSave();
      } else if (this.secondChanceTimer <= 0) {
        this._beginEjection();
        return;
      }
    } else {
      // Balance, Grip Drain & 3-Second Re-Grab Recovery
      const tolerance = telemetry.modeConfig.balanceTolerance * 0.56;
      const excessError = Math.max(0, riderState.balanceError - tolerance);

      if (riderState.handsOnRope === 0 && (excessError > 0.14 || this.grip < 26)) {
        if (this.regrabTimer <= 0) {
          this.regrabTimer = 3.0;
          this.hud.spawnPopup('RE-GRAB ROPE!', { color: '#ef4444', scale: 1.15 });
        }
      }

      if (this.regrabTimer > 0) {
        if (riderState.handsOnRope >= 1) {
          this.regrabTimer = 0;
          this.grip = Math.min(100, this.grip + 15);
          this.hud.spawnPopup('SAVED! +15% GRIP', { color: '#22c55e' });
          this.rider.triggerHaptics(0.8, 80, -1);
        } else {
          this.regrabTimer -= safeDt;
          if (this.regrabTimer <= 0) {
            this._beginEjection();
            return;
          }
        }
      }

      if (this.chalkShieldTimer <= 0) {
        if (excessError > 0) {
          const handsRisk = riderState.handsOnRope === 0 ? 1.45 : riderState.handsOnRope === 1 ? 1.1 : 0.82;
          const drainRate = (11 + excessError * 28) * (0.75 + telemetry.intensity * 0.55) * handsRisk;
          this.grip = Math.max(0, this.grip - drainRate * safeDt);
        } else if (riderState.handsOnRope >= 1 && riderState.centered) {
          this.grip = Math.min(100, this.grip + 4.2 * safeDt);
        }
      }

      // Trigger Two-Stage Second Chance Slip Warning when grip hits <= 10%
      if (this.grip <= 10 && this.secondChanceCooldown <= 0) {
        this._triggerSecondChance(riderState);
      } else if (this.grip <= 0) {
        this._beginEjection();
        return;
      }
    }

    this.bull.setRopeGlow(
      riderState.handsOnRope > 0,
      this.secondChanceActive || this.regrabTimer > 0 || this.grip < 30,
    );

    // Custom Ride Duration Victory Check
    if (
      this.modeId === 'custom' &&
      this.customPreset.duration > 0 &&
      this.rideTime >= this.customPreset.duration
    ) {
      this._finishRideToResults({ victory: true });
      return;
    }

    // Flow Meter & Fever Mode
    if (this.feverActive) {
      this.feverTimer -= safeDt;
      this.feverCheerPulseTimer -= safeDt;
      if (this.feverCheerPulseTimer <= 0) {
        this.feverCheerPulseTimer = 1.45;
        this.audio.playCheerBurst(0.85);
        this.arena.exciteCrowd(1.2);
      }
      if (this.feverTimer <= 0) {
        this.feverActive = false;
        this.feverTimer = 0;
        this.flow = 0;
        this.arena.setRoundMood(this.round, false);
      }
    } else if (riderState.centered && (riderState.freeHandRaised || riderState.handsOnRope === 0)) {
      const flowGain = riderState.handsOnRope === 0 ? 22 : 16;
      this.flow = Math.min(100, this.flow + flowGain * safeDt);
      if (this.flow >= 100) {
        this._triggerFeverMode();
      }
    } else if (!riderState.centered) {
      this.flow = Math.max(0, this.flow - 6 * safeDt);
    }

    // Combo Multiplier & Score Tick
    if (riderState.centered) {
      this.comboStreak += safeDt;
      this.comboBonus = Math.min(1.0, Math.floor(this.comboStreak / 4) * 0.25);
    } else {
      this.comboStreak = Math.max(0, this.comboStreak - safeDt * 1.5);
      this.comboBonus = Math.min(this.comboBonus, Math.floor(this.comboStreak / 4) * 0.25);
    }

    const baseMult = riderState.styleMultiplier + this.comboBonus;
    const feverStacked = this.feverActive ? baseMult + 2 : baseMult;
    this.totalMultiplier = Math.min(6, feverStacked);

    const doubleTimeFactor = this.doubleTimeTimer > 0 ? 1.5 : 1.0;
    const pointsPerSec =
      telemetry.modeConfig.scoreRate *
      (0.85 + telemetry.intensity * 0.65) *
      this.totalMultiplier *
      doubleTimeFactor;
    this.score += pointsPerSec * safeDt;

    // 8-Second Stage Rounds
    const computedRound = Math.floor(this.rideTime / 8) + 1;
    if (computedRound > this.round) {
      this.round = computedRound;
      this.score += 500;
      this.arena.setRoundMood(this.round, this.feverActive);
      this.arena.triggerConfettiBurst(new THREE.Vector3(0, 4.7, 0), 95);
      this.audio.playRoundAdvance(this.round);
      this.hud.spawnPopup(`+500! ROUND ${this.round}!`, { color: '#4ade80', scale: 1.25 });
    }

    // Floating Reachable Tokens
    const collectedTokens = this.events.update(safeDt, {
      active: true,
      bullYaw: telemetry.yaw,
      gripPercent: this.grip,
      freeHandPositions: this.rider.getFreeHandWorldPositions(),
    });
    for (const tokenEvent of collectedTokens) {
      this._handleTokenCollected(tokenEvent);
    }

    this._handleLiveUnlocks();

    // Update Status Banner
    if (this.secondChanceActive) {
      this.statusText = `HOLD ON! (${this.secondChanceTimer.toFixed(2)}s)`;
      this.statusColor = '#ff5722';
    } else if (this.regrabTimer > 0) {
      this.statusText = `RE-GRAB ROPE! ${this.regrabTimer.toFixed(1)}s`;
      this.statusColor = '#ef4444';
    } else if (telemetry.activeAttack) {
      this.statusText =
        telemetry.attackPhase === 'telegraph'
          ? `INCOMING: ${telemetry.attackLabel}`
          : `${telemetry.attackLabel}`;
      this.statusColor = '#facc15';
    } else if (this.feverActive) {
      this.statusText = `★ FEVER MODE ${this.totalMultiplier.toFixed(1)}X! ★`;
      this.statusColor = '#facc15';
    } else if (this.doubleTimeTimer > 0) {
      this.statusText = `DOUBLE TIME 1.5X (${this.doubleTimeTimer.toFixed(1)}s)`;
      this.statusColor = '#d946ef';
    } else if (riderState.centered) {
      this.statusText =
        riderState.styleMultiplier >= 2
          ? `LOCKED IN • ${riderState.styleMultiplier}X STYLE!`
          : 'LOCKED IN!';
      this.statusColor = '#4ade80';
    } else {
      this.statusText = 'LEAN TO COUNTER!';
      this.statusColor = '#fb923c';
    }

    this.arena.update(safeDt);
    this.vignette.update(safeDt, telemetry.yawVelocity, {
      warningActive: this.secondChanceActive,
    });
    this._updateHud(safeDt, telemetry);
    this._syncDomHud(telemetry.intensity);
  }

  _updateHud(dt, telemetry) {
    const modeLabel = MODES[this.modeId]?.label ?? 'PRO';
    this.hud.update(dt, {
      modeLabel,
      round: this.round,
      time: this.rideTime,
      score: this.score,
      totalMultiplier: this.totalMultiplier,
      grip: this.grip,
      flow: this.flow,
      feverActive: this.feverActive,
      feverTimer: this.feverTimer,
      chalkShieldActive: this.chalkShieldTimer > 0,
      regrabTimer: this.secondChanceActive ? this.secondChanceTimer : this.regrabTimer,
      handsOnRope: this.rider.lastState.handsOnRope,
      freeHandRaised: this.rider.lastState.freeHandRaised,
      statusText: this.statusText,
      statusColor: this.statusColor,
      topScores: this.progression.getTopScores(this.modeId),
      bestTime: this.progression.getBestTime(this.modeId),
      intensity: telemetry.intensity,
    });
  }

  _syncDomHud(intensity = 0) {
    if (!this.dom) return;
    if (this.dom.time) this.dom.time.textContent = `${this.rideTime.toFixed(1)}s`;
    if (this.dom.grip) {
      const g = Math.round(this.grip);
      this.dom.grip.textContent = `${g}%`;
      this.dom.grip.style.setProperty('--grip-pct', `${g}%`);
    }
    if (this.dom.intensity) {
      this.dom.intensity.textContent = `${Math.round(intensity * 100)}%`;
    }
    if (this.dom.status) {
      this.dom.status.textContent = this.statusText;
      this.dom.status.style.setProperty('--status-color', this.statusColor);
    }
    if (this.dom.score) {
      this.dom.score.textContent = `${Math.round(this.score).toLocaleString()} (${this.totalMultiplier.toFixed(1)}x)`;
    }
    if (this.dom.startBtn) {
      this.dom.startBtn.textContent =
        this.state === 'RESULTS' ? 'Retry Ride (R)' : this.state === 'RIDING' ? 'Riding...' : 'Start Ride';
      this.dom.startBtn.disabled = this.state === 'COUNTDOWN' || this.state === 'RIDING';
    }
    if (this.dom.shareCardBtn) {
      this.dom.shareCardBtn.disabled = !this.lastRideSummary;
      this.dom.shareCardBtn.hidden = this.state !== 'RESULTS' && !this.lastRideSummary;
    }
  }
}

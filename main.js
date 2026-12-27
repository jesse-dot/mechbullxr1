import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { RodeoArena } from './arena.js';
import { SoundEngine } from './audio.js';
import { MechanicalBull } from './bull.js';
import { TokenEventManager } from './events.js';
import { GameManager } from './game.js';
import { GhostRiderSystem } from './ghost.js';
import { DiegeticHUD } from './hud3d.js';
import { ArenaJumbotron } from './jumbotron.js';
import { DiegeticMenu3D } from './menu3d.js';
import { ProgressionManager, encodePresetHash, parsePresetHash } from './progression.js';
import { BullRider } from './rider.js';
import { ComfortVignette } from './vignette.js';

function init() {
  // 1. Renderer & WebXR Setup
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const viewportContainer = document.getElementById('viewport') ?? document.body;
  viewportContainer.appendChild(renderer.domElement);

  const vrButton = VRButton.createButton(renderer);
  document.body.appendChild(vrButton);

  // 2. Scene, Fog & Lighting
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x110e1a);
  scene.fog = new THREE.FogExp2(0x16111e, 0.032);

  const hemiLight = new THREE.HemisphereLight(0xfde68a, 0x261d30, 0.95);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfff4e0, 1.35);
  dirLight.position.set(4.5, 9.5, 5.2);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 26;
  const d = 7.5;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  // 3. Camera Rig & Comfort Vignette
  const cameraRig = new THREE.Group();
  cameraRig.name = 'RiderCameraRig';
  scene.add(cameraRig);

  const camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.05,
    80,
  );
  camera.position.set(0, 1.6, 2.8);
  camera.lookAt(0, 1.45, -1.6);
  cameraRig.add(camera);

  const vignette = new ComfortVignette(camera);

  // 4. VR Controllers with Glowing Sphere Hands & Laser Raycasters
  const controllers = [];
  const laserLines = [];
  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -5),
  ]);

  for (let i = 0; i < 2; i += 1) {
    const controller = renderer.xr.getController(i);
    const handSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 16),
      new THREE.MeshStandardMaterial({
        color: i === 0 ? 0x38bdf8 : 0xfacc15,
        emissive: i === 0 ? 0x0284c7 : 0xd97706,
        emissiveIntensity: 0.75,
        roughness: 0.28,
        metalness: 0.35,
      }),
    );
    controller.add(handSphere);

    const laserMat = new THREE.LineBasicMaterial({
      color: i === 0 ? 0x38bdf8 : 0xfacc15,
      transparent: true,
      opacity: 0.85,
    });
    const laser = new THREE.Line(laserGeo, laserMat);
    laser.name = `ControllerLaser_${i}`;
    controller.add(laser);

    cameraRig.add(controller);
    controllers.push(controller);
    laserLines.push(laser);
  }

  // 5. Game Systems Initialization
  const progression = new ProgressionManager();
  const audio = new SoundEngine();
  const arena = new RodeoArena(scene, {
    onThunder: () => audio.playThunderSwell(),
  });
  const bull = new MechanicalBull();
  scene.add(bull.root);

  const ghost = new GhostRiderSystem(scene, bull.saddleAnchor);
  const jumbotron = new ArenaJumbotron(scene, bull.saddleAnchor);
  const events = new TokenEventManager(scene);
  const hud = new DiegeticHUD(scene);

  let game = null;
  let syncDesktopControls = () => {};

  const menu = new DiegeticMenu3D(scene, progression, {
    onSelectMode: (modeId) => game?.selectMode(modeId),
    onSelectSkin: (skinId) => game?.selectSkin(skinId),
    onCycleTheme: () => {
      game?.cycleTheme(1);
      syncDesktopControls();
    },
    onToggleGhost: () => {
      game?.toggleGhost();
      syncDesktopControls();
    },
    onRecenterSaddle: () => game?.recenterSaddle(),
    onSaveShareCard: () => game?.downloadLastShareCard(),
    onCustomPresetChange: (preset) => {
      game?.setCustomPreset(preset, { selectCustom: true, syncHash: true });
      syncDesktopControls();
    },
    onStart: () => game?.startRide(),
    onRetry: () => game?.startRide(),
    onToggleMute: () => {
      audio.unlock();
      const nowMuted = audio.toggleMuted();
      if (!nowMuted) audio.playButtonClick();
    },
    onHover: () => audio.playButtonHover(),
    onClickSound: () => audio.playButtonClick(),
  });

  const rider = new BullRider({
    cameraRig,
    camera,
    controllers,
    renderer,
    onQuickRetry: () => {
      if (game) game.startRide();
    },
    onRecenterSaddle: () => {
      audio.playButtonClick();
      hud.spawnPopup('SADDLE RECENTERED!', { color: '#4ade80' });
    },
  });

  const dom = {
    hudOverlay: document.getElementById('hudOverlay'),
    time: document.getElementById('time'),
    grip: document.getElementById('grip'),
    intensity: document.getElementById('intensity'),
    status: document.getElementById('status'),
    score: document.getElementById('score'),
    startBtn: document.getElementById('startBtn'),
    resetBtn: document.getElementById('resetBtn'),
    muteBtn: document.getElementById('muteBtn'),
    volumeSlider: document.getElementById('volumeSlider'),
    volumeValue: document.getElementById('volumeValue'),
    themeSelect: document.getElementById('themeSelect'),
    ghostBtn: document.getElementById('ghostBtn'),
    recenterBtn: document.getElementById('recenterBtn'),
    shareCardBtn: document.getElementById('shareCardBtn'),
    customBuilderPanel: document.getElementById('customBuilderPanel'),
    customSpin: document.getElementById('customSpin'),
    customSpinVal: document.getElementById('customSpinVal'),
    customBuck: document.getElementById('customBuck'),
    customBuckVal: document.getElementById('customBuckVal'),
    customFreq: document.getElementById('customFreq'),
    customFreqVal: document.getElementById('customFreqVal'),
    customRamp: document.getElementById('customRamp'),
    customDuration: document.getElementById('customDuration'),
    copyPresetBtn: document.getElementById('copyPresetBtn'),
  };

  game = new GameManager({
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
  });

  // 6. Desktop HUD Controls Sync & Listeners
  syncDesktopControls = () => {
    if (dom.themeSelect) {
      dom.themeSelect.value = progression.getSelectedThemeId();
    }
    if (dom.ghostBtn) {
      const on = ghost.isEnabled();
      dom.ghostBtn.textContent = on ? 'Ghost: On' : 'Ghost: Off';
      dom.ghostBtn.setAttribute('aria-pressed', String(on));
    }
    const p = game.customPreset;
    if (dom.customSpin) dom.customSpin.value = String(p.spin);
    if (dom.customSpinVal) dom.customSpinVal.textContent = `${p.spin.toFixed(1)}x`;
    if (dom.customBuck) dom.customBuck.value = String(p.buck);
    if (dom.customBuckVal) dom.customBuckVal.textContent = `${p.buck.toFixed(1)}x`;
    if (dom.customFreq) dom.customFreq.value = String(p.freq);
    if (dom.customFreqVal) dom.customFreqVal.textContent = `${p.freq.toFixed(1)}x`;
    if (dom.customRamp) dom.customRamp.value = p.ramp;
    if (dom.customDuration) dom.customDuration.value = String(p.duration);
  };

  // Parse shared Custom Ride URL hash on load (e.g., #preset=spin=1.4&buck=1.2&freq=0.8&ramp=heavy)
  function applyPresetFromHash() {
    const parsed = parsePresetHash(window.location.hash);
    if (!parsed) return;
    game.setCustomPreset(parsed, { selectCustom: true, syncHash: false });
    if (dom.customBuilderPanel) dom.customBuilderPanel.open = true;
    hud.spawnPopup('CUSTOM PRESET LOADED!', { color: '#2dd4bf' });
    syncDesktopControls();
  }

  applyPresetFromHash();
  syncDesktopControls();
  window.addEventListener('hashchange', applyPresetFromHash);

  audio.subscribe(({ muted, volume }) => {
    const pct = Math.round(volume * 100);
    if (dom.muteBtn) {
      dom.muteBtn.textContent = muted ? 'Muted' : 'SFX On';
      dom.muteBtn.setAttribute('aria-pressed', String(muted));
    }
    if (dom.volumeSlider && Number(dom.volumeSlider.value) !== pct) {
      dom.volumeSlider.value = String(pct);
    }
    if (dom.volumeValue) {
      dom.volumeValue.textContent = muted ? '0%' : `${pct}%`;
    }
    menu.setAudioMuted(muted);
  });

  dom.muteBtn?.addEventListener('click', () => {
    audio.unlock();
    const nowMuted = audio.toggleMuted();
    if (!nowMuted) audio.playButtonClick();
  });

  dom.volumeSlider?.addEventListener('input', (event) => {
    audio.unlock();
    audio.setVolume(Number(event.target.value) / 100);
  });

  dom.themeSelect?.addEventListener('change', (event) => {
    audio.unlock();
    audio.playButtonClick();
    game.selectTheme(event.target.value);
  });

  dom.ghostBtn?.addEventListener('click', () => {
    audio.unlock();
    audio.playButtonClick();
    game.toggleGhost();
    syncDesktopControls();
  });

  dom.recenterBtn?.addEventListener('click', () => {
    audio.unlock();
    game.recenterSaddle();
  });

  dom.shareCardBtn?.addEventListener('click', () => {
    audio.unlock();
    game.downloadLastShareCard();
  });

  // Custom Ride Builder desktop inputs
  const handleCustomInput = () => {
    audio.unlock();
    game.setCustomPreset(
      {
        spin: Number(dom.customSpin?.value ?? 1),
        buck: Number(dom.customBuck?.value ?? 1),
        freq: Number(dom.customFreq?.value ?? 1),
        ramp: dom.customRamp?.value ?? 'smooth',
        duration: Number(dom.customDuration?.value ?? 0),
      },
      { selectCustom: true, syncHash: true },
    );
    syncDesktopControls();
  };

  dom.customSpin?.addEventListener('input', handleCustomInput);
  dom.customBuck?.addEventListener('input', handleCustomInput);
  dom.customFreq?.addEventListener('input', handleCustomInput);
  dom.customRamp?.addEventListener('change', handleCustomInput);
  dom.customDuration?.addEventListener('change', handleCustomInput);

  dom.copyPresetBtn?.addEventListener('click', () => {
    audio.unlock();
    audio.playButtonClick();
    const hash = encodePresetHash(game.customPreset);
    try {
      window.history.replaceState(null, '', hash);
    } catch {
      // Ignore sandboxed history errors.
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    navigator.clipboard?.writeText?.(shareUrl).catch(() => {});
    if (dom.copyPresetBtn) {
      const prev = dom.copyPresetBtn.textContent;
      dom.copyPresetBtn.textContent = 'Preset Link Copied!';
      window.setTimeout(() => {
        if (dom.copyPresetBtn) dom.copyPresetBtn.textContent = prev;
      }, 1500);
    }
    hud.spawnPopup('PRESET LINK READY!', { color: '#2dd4bf' });
  });

  dom.startBtn?.addEventListener('click', () => {
    audio.unlock();
    audio.playButtonClick();
    game.startRide();
  });

  dom.resetBtn?.addEventListener('click', () => {
    audio.unlock();
    audio.playButtonClick();
    game.resetToMenu();
  });

  const raycaster = new THREE.Raycaster();
  const tempMatrix = new THREE.Matrix4();
  const pointer = new THREE.Vector2();

  function updateDesktopPointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  renderer.domElement.addEventListener('pointermove', (event) => {
    if (renderer.xr.isPresenting || !menu.root.visible) return;
    updateDesktopPointer(event);
    raycaster.setFromCamera(pointer, camera);
    const hit = menu.updateHover(raycaster);
    renderer.domElement.style.cursor = hit ? 'pointer' : 'default';
  });

  renderer.domElement.addEventListener('click', (event) => {
    if (renderer.xr.isPresenting || !menu.root.visible) return;
    audio.unlock();
    updateDesktopPointer(event);
    raycaster.setFromCamera(pointer, camera);
    menu.triggerSelect(raycaster);
  });

  // VR Controller Trigger Raycast Interaction for 3D Menu
  controllers.forEach((ctrl) => {
    ctrl.addEventListener('selectstart', () => {
      audio.unlock();
      if (!menu.root.visible) return;
      tempMatrix.identity().extractRotation(ctrl.matrixWorld);
      raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
      raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
      menu.triggerSelect(raycaster);
    });
  });

  renderer.xr.addEventListener('sessionstart', () => {
    audio.unlock();
    if (dom.hudOverlay) dom.hudOverlay.hidden = true;
    if (game.state === 'MENU' || game.state === 'RESULTS') {
      rider.placeAtSpectatorSpot();
    }
  });

  renderer.xr.addEventListener('sessionend', () => {
    if (dom.hudOverlay) dom.hudOverlay.hidden = false;
    if (game.state === 'MENU' || game.state === 'RESULTS') {
      rider.placeAtSpectatorSpot();
    }
  });

  // 7. Resize Handler
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // 8. Main Animation Loop
  let lastTime = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const showLasers = renderer.xr.isPresenting && menu.root.visible;
    let hoveredAny = false;
    controllers.forEach((ctrl, idx) => {
      laserLines[idx].visible = showLasers;
      if (showLasers && !hoveredAny) {
        tempMatrix.identity().extractRotation(ctrl.matrixWorld);
        raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
        raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
        const hit = menu.updateHover(raycaster);
        if (hit) hoveredAny = true;
      }
    });

    game.update(dt);
    jumbotron.render(renderer, now / 1000, ghost);
    renderer.render(scene, camera);
  });

  window.__mechBullGame = game;
}

init();

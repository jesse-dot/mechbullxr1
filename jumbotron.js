import * as THREE from 'three';

const JUMBOTRON_LAYER = 1;

export class ArenaJumbotron {
  constructor(scene, saddleAnchor) {
    this.scene = scene;
    this.saddleAnchor = saddleAnchor;
    this.frameCounter = 0;

    // Lightweight offscreen render target (512x288, updated every other frame for Quest 3 perf)
    this.renderTarget = new THREE.WebGLRenderTarget(512, 288, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
    });

    // Secondary dramatic 3/4 arena camera aimed at the bull
    this.cam = new THREE.PerspectiveCamera(42, 512 / 288, 0.25, 45);
    this.cam.position.set(-3.75, 2.95, 3.65);
    this.cam.lookAt(0, 1.35, 0);
    // Enable layer 0 (world) + layer 1 (live third-person rider silhouette proxy)
    this.cam.layers.enable(0);
    this.cam.layers.enable(JUMBOTRON_LAYER);

    this._invAnchor = new THREE.Matrix4();
    this._localPos = new THREE.Vector3();

    this._buildJumbotronScreen();
    this._buildLiveRiderSilhouette();
  }

  _buildJumbotronScreen() {
    this.root = new THREE.Group();
    this.root.name = 'ArenaJumbotron';
    // Mounted beside/above scoreboard at dramatic stadium angle
    this.root.position.set(4.15, 3.4, -4.45);
    this.root.rotation.y = -0.44;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.78,
    });
    const housing = new THREE.Mesh(new THREE.BoxGeometry(2.72, 1.82, 0.22), frameMat);
    housing.position.z = -0.12;
    this.root.add(housing);

    const neonTrim = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.9, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      }),
    );
    neonTrim.position.z = -0.17;
    this.root.add(neonTrim);

    // Live camera feed plane
    this.screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.52, 1.42),
      new THREE.MeshBasicMaterial({ map: this.renderTarget.texture }),
    );
    this.screenMesh.position.set(0, -0.08, 0.01);
    this.root.add(this.screenMesh);

    // Top "● LIVE ARENA CAM" header strip
    const hdrCanvas = document.createElement('canvas');
    hdrCanvas.width = 512;
    hdrCanvas.height = 64;
    const ctx = hdrCanvas.getContext('2d');
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(38, 32, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE JUMBOTRON CAM', 64, 34);

    const hdrTex = new THREE.CanvasTexture(hdrCanvas);
    hdrTex.colorSpace = THREE.SRGBColorSpace;
    const hdrPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.52, 0.28),
      new THREE.MeshBasicMaterial({ map: hdrTex }),
    );
    hdrPlane.position.set(0, 0.74, 0.01);
    this.root.add(hdrPlane);

    // Support strut to overhead stadium truss
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.6, 8), frameMat);
    strut.position.set(0, 2.7, -0.14);
    this.root.add(strut);

    this.scene.add(this.root);
  }

  // Layer-1 rider silhouette visible only to the Jumbotron camera (never blocks first-person VR view)
  _buildLiveRiderSilhouette() {
    this.riderProxy = new THREE.Group();
    this.riderProxy.name = 'JumbotronRiderSilhouette';
    this.riderProxy.visible = false;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.3,
    });
    const hatMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
      roughness: 0.6,
    });

    this.proxyHead = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), bodyMat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 14), hatMat);
    brim.position.y = 0.09;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.12, 12), hatMat);
    crown.position.y = 0.15;
    this.proxyHead.add(head, brim, crown);

    this.proxyTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.36, 6, 12), bodyMat);
    const handGeo = new THREE.SphereGeometry(0.065, 10, 8);
    this.proxyLeftHand = new THREE.Mesh(handGeo, hatMat);
    this.proxyRightHand = new THREE.Mesh(handGeo, hatMat);

    this.riderProxy.add(this.proxyHead, this.proxyTorso, this.proxyLeftHand, this.proxyRightHand);

    this.riderProxy.traverse((obj) => {
      obj.layers.set(JUMBOTRON_LAYER);
    });
    this.saddleAnchor.add(this.riderProxy);
  }

  updateRiderSilhouette(active, riderPoseWorld) {
    if (!active || !riderPoseWorld) {
      this.riderProxy.visible = false;
      return;
    }
    this.riderProxy.visible = true;
    this.saddleAnchor.updateMatrixWorld(true);
    this._invAnchor.copy(this.saddleAnchor.matrixWorld).invert();

    this._localPos.copy(riderPoseWorld.headPos).applyMatrix4(this._invAnchor);
    const hx = this._localPos.x;
    const hy = THREE.MathUtils.clamp(this._localPos.y, 0.45, 1.35);
    const hz = this._localPos.z;
    this.proxyHead.position.set(hx, hy, hz);

    this.proxyTorso.position.set(hx * 0.65, Math.max(0.25, hy - 0.36), hz * 0.65);
    this.proxyTorso.rotation.z = -hx * 0.5;
    this.proxyTorso.rotation.x = hz * 0.4;

    this._localPos.copy(riderPoseWorld.leftHandPos).applyMatrix4(this._invAnchor);
    this.proxyLeftHand.position.copy(this._localPos);

    this._localPos.copy(riderPoseWorld.rightHandPos).applyMatrix4(this._invAnchor);
    this.proxyRightHand.position.copy(this._localPos);
  }

  render(renderer, timeSeconds = 0, ghost = null) {
    // Update every other frame to keep Quest 3 GPU load light
    this.frameCounter = (this.frameCounter + 1) % 2;
    if (this.frameCounter !== 0) return;

    // Gentle broadcast camera sway
    const orbit = Math.sin(timeSeconds * 0.35) * 0.32;
    this.cam.position.set(-3.75 + orbit, 2.95 + Math.cos(timeSeconds * 0.5) * 0.12, 3.65);
    this.cam.lookAt(0, 1.35, 0);

    // Temporarily disable XR stereo mode & hide screen plane itself to avoid feedback loops
    const prevXrEnabled = renderer.xr.enabled;
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;

    this.screenMesh.visible = false;
    ghost?.setThirdPersonOverride(true);
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    renderer.render(this.scene, this.cam);

    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.xr.enabled = prevXrEnabled;
    ghost?.setThirdPersonOverride(false);
    this.screenMesh.visible = true;
  }
}

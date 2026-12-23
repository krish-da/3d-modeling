import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import gsap from 'gsap';
import type {
  ArrivalPreset,
  FloorSpec,
  NeighborhoodData,
  ProjectedHotspot,
  ProjectConfig,
  UnitFocusFilter,
  ViewMode,
  WeatherPreset,
} from '../types/project';
import {
  computeCompassHeading,
  computeSunAtmosphere,
  computeWeatherModifier,
  getBuildingTotalHeight,
  getFloorHotspots,
} from '../utils/buildingSpec';
import { stepInteriorWalk, type WalkState } from '../utils/physics';
import { createSatelliteGroundTexture } from '../services/osmService';
import { createProceduralTextures } from './proceduralTextures';
import { buildNeighborhoodScene, type NeighborhoodSceneHandles } from './neighborhoodBuilder';
import { buildLaMarqueTower, type TowerSceneHandles } from './towerBuilder';
import { buildCutawayInterior, type CutawayInteriorHandles } from './cutawayInteriorBuilder';

export interface EngineCallbacks {
  onFloorHover: (floorNumber: number | null, screenX: number, screenY: number) => void;
  onFloorSelect: (floorNumber: number) => void;
  onHotspotsUpdate: (hotspots: ProjectedHotspot[]) => void;
  onCompassUpdate: (headingDeg: number) => void;
  onContextLost?: (lost: boolean) => void;
}

const _vec3 = new THREE.Vector3();
const _dir3 = new THREE.Vector3();

/**
 * Generates a calm, natural outdoor architectural reflection dome (warm earth below,
 * muted slate horizon, subtle golden sunset strip West, cool cerulean zenith above)
 * without artificial bright white studio lightboxes that cause floor/glass glare.
 */
function createArchitecturalEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(40, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      void main() {
        vec3 d = normalize(vPos);
        float up = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 ground = vec3(0.11, 0.095, 0.08);
        vec3 horizon = vec3(0.36, 0.34, 0.33);
        vec3 zenith = vec3(0.26, 0.40, 0.58);
        vec3 col = mix(ground, horizon, smoothstep(0.38, 0.52, up));
        col = mix(col, zenith, smoothstep(0.52, 0.92, up));
        float westSunset = pow(max(0.0, -d.x * 0.85 - d.z * 0.35), 3.0) * smoothstep(-0.15, 0.25, d.y) * (1.0 - smoothstep(0.25, 0.65, d.y));
        col += vec3(0.75, 0.46, 0.22) * westSunset;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  const tex = pmrem.fromScene(envScene, 0.05).texture;
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return tex;
}

export class LaMarqueEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sky: Sky;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private envTexture: THREE.Texture;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private fxaaPass: ShaderPass | null = null;

  private isSoftwareGl: boolean;
  private textures: ReturnType<typeof createProceduralTextures>;
  private groundTexture: THREE.CanvasTexture;
  private neighborhoodHandles: NeighborhoodSceneHandles | null = null;
  private towerHandles: TowerSceneHandles | null = null;
  private cutawayHandles: CutawayInteriorHandles | null = null;

  // Custom Blender GLB/GLTF import state
  private customBlenderGroup: THREE.Group | null = null;
  private customBlenderTarget: 'tower' | 'interior' | 'scene' = 'tower';
  private customBlenderMixer: THREE.AnimationMixer | null = null;

  private config: ProjectConfig;
  private floors: FloorSpec[];
  private callbacks: EngineCallbacks;

  private viewMode: ViewMode = 'exterior';
  private activeFloor: FloorSpec | null = null;
  private unitFocus: UnitFocusFilter = 'all';
  private timeHour = 17.5;
  private weatherPreset: WeatherPreset = 'clear';
  private cloudMat: THREE.ShaderMaterial | null = null;
  private rainInst: THREE.InstancedMesh | null = null;
  private rainDrops: Array<{ x: number; y: number; z: number; speed: number }> = [];
  private rainDummy = new THREE.Object3D();
  private startTimeMs = performance.now();
  private lastTickMs = performance.now();

  // 360 interior look-around + WASD physical walk state
  private interiorYaw = 0;
  private interiorPitch = 0;
  private walkState: WalkState = { x: -4.2, z: 1.8, vx: 0, vz: 0 };
  private pressedKeys = new Set<string>();
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastRaycastMs = 0;
  private lastHoverFloor: number | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private frameId = 0;
  private gpuLoopId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private activeTween: gsap.core.Tween | null = null;
  private activeTargetTween: gsap.core.Tween | null = null;
  private isCameraTransitioning = false;

  constructor(
    container: HTMLElement,
    initialConfig: ProjectConfig,
    initialFloors: FloorSpec[],
    initialNeighborhood: NeighborhoodData,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.config = initialConfig;
    this.floors = initialFloors;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xb99776, 0.00085);

    this.envTexture = createArchitecturalEnvironment(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.52;

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.35, 4800);
    const isPortraitInit = width / height < 0.85;
    this.camera.position.set(isPortraitInit ? 36 : 28, isPortraitInit ? 70 : 58, isPortraitInit ? 298 : 228);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.505;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 600;
    this.controls.target.set(0, isPortraitInit ? 52 : 56, 0);

    // Physical Sky + Soft Animated Sunset/Monsoon Cloud Dome
    this.sky = new Sky();
    this.sky.scale.setScalar(4500);
    this.scene.add(this.sky);

    const cloudGeo = new THREE.SphereGeometry(2000, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
    this.cloudMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.28 },
        uTint: { value: new THREE.Color(0xf0cba4) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vWorldPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uTint;
        varying vec3 vWorldPos;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
          return v;
        }
        void main() {
          vec3 d = normalize(vWorldPos);
          float horizonFade = smoothstep(0.03, 0.24, d.y);
          vec2 uv = d.xz / (d.y + 0.25) * 1.4 + vec2(uTime * 0.008, uTime * 0.004);
          float c = fbm(uv);
          float alpha = smoothstep(0.45, 0.78, c) * uOpacity * horizonFade;
          gl_FragColor = vec4(uTint, alpha);
        }
      `,
    });
    const cloudDome = new THREE.Mesh(cloudGeo, this.cloudMat);
    cloudDome.name = 'AtmosphericCloudDome';
    this.scene.add(cloudDome);

    // GPU-Instanced Monsoon Rain Streaks
    const rainCount = 420;
    const rainGeo = new THREE.BoxGeometry(0.04, 1.85, 0.04);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbdff2,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.rainInst = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    this.rainInst.visible = false;
    this.rainInst.frustumCulled = false;
    for (let i = 0; i < rainCount; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 140,
        y: Math.random() * 140,
        z: (Math.random() - 0.5) * 140,
        speed: 38 + Math.random() * 18,
      });
    }
    this.scene.add(this.rainInst);

    // Warm Sun Key Light + Cool Sky Hemisphere Light
    this.sunLight = new THREE.DirectionalLight(0xffd199, 1.75);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 130;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x9ec0e6, 0x625343, 0.82);
    this.scene.add(this.hemiLight);

    // Soft warm arrival fill light illuminating fluted bronze podium & boutique wings without glare
    const podiumFillLight = new THREE.PointLight(0xffcb8c, 1.45, 92, 1.4);
    podiumFillLight.position.set(0, 14, 28);
    this.scene.add(podiumFillLight);

    // HDR-only Bloom + ACES OutputPass + Subtle Vignette + FXAA Composer on GPU
    if (!this.isSoftwareGl) {
      const pr = this.renderer.getPixelRatio();
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.12, 0.24, 1.48);
      this.composer.addPass(this.bloomPass);

      this.composer.addPass(new OutputPass());

      const vignettePass = new ShaderPass(VignetteShader);
      vignettePass.uniforms['offset'].value = 0.96;
      vignettePass.uniforms['darkness'].value = 0.38;
      this.composer.addPass(vignettePass);

      this.fxaaPass = new ShaderPass(FXAAShader);
      this.fxaaPass.uniforms['resolution'].value.set(1 / (width * pr), 1 / (height * pr));
      this.composer.addPass(this.fxaaPass);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.groundTexture = createSatelliteGroundTexture(
      initialConfig.lat,
      initialConfig.lon,
      maxAniso,
      () => this.requestRender(),
    );

    this.rebuildNeighborhood(initialNeighborhood);
    this.rebuildTower(initialConfig, initialFloors);
    this.applyTimeOfDay(this.timeHour);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
      this.startGpuAnimationLoop();
    } else {
      this.requestRender();
    }

    this.bindEvents();
  }

  private stepAnimationsAndWalk(nowMs: number) {
    const dt = Math.min(0.05, Math.max(0.004, (nowMs - this.lastTickMs) * 0.001));
    this.lastTickMs = nowMs;
    const elapsedS = (nowMs - this.startTimeMs) * 0.001;

    this.neighborhoodHandles?.updateAnimation(elapsedS);
    this.towerHandles?.updateAnimation(elapsedS, dt);
    this.cutawayHandles?.updateAnimation(elapsedS);
    this.customBlenderMixer?.update(dt);
    if (this.cloudMat) {
      this.cloudMat.uniforms['uTime'].value = elapsedS;
    }
    if (this.rainInst && this.rainInst.visible) {
      const cx = this.controls.target.x;
      const cy = this.controls.target.y;
      const cz = this.controls.target.z;
      for (let i = 0; i < this.rainDrops.length; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * dt;
        if (drop.y < -5) drop.y = 135;
        this.rainDummy.position.set(cx + drop.x, Math.max(1, cy - 55 + drop.y), cz + drop.z);
        this.rainDummy.rotation.set(0, 0, -0.09);
        this.rainDummy.updateMatrix();
        this.rainInst.setMatrixAt(i, this.rainDummy.matrix);
      }
      this.rainInst.instanceMatrix.needsUpdate = true;
    }

    if (this.viewMode === 'interior' && !this.isCameraTransitioning && this.activeFloor) {
      const fwd =
        (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp') ? 1 : 0) -
        (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown') ? 1 : 0);
      const str =
        (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight') ? 1 : 0) -
        (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft') ? 1 : 0);

      if (fwd !== 0 || str !== 0 || Math.hypot(this.walkState.vx, this.walkState.vz) > 0.02) {
        this.walkState = stepInteriorWalk(
          this.walkState,
          fwd,
          str,
          this.interiorYaw,
          dt,
          this.activeFloor,
        );
        this.camera.position.set(
          this.walkState.x,
          this.activeFloor.elevationM + 1.6,
          this.walkState.z,
        );
        this.applyInteriorCameraOrientation();
      }
    }
  }

  private startGpuAnimationLoop() {
    const step = () => {
      if (this.disposed) return;
      this.stepAnimationsAndWalk(performance.now());

      if (this.controls.enabled) {
        this.controls.update();
      }
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.gpuLoopId = requestAnimationFrame(step);
    };
    this.gpuLoopId = requestAnimationFrame(step);
  }

  private bindEvents() {
    this.controls.addEventListener('start', () => {
      if (this.isCameraTransitioning) {
        this.activeTween?.kill();
        this.activeTargetTween?.kill();
        this.isCameraTransitioning = false;
      }
    });
    this.controls.addEventListener('change', () => {
      this.emitProjectedState();
      this.requestRender();
    });

    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextlost', this.onContextLost);
    dom.addEventListener('contextrestored', this.onContextRestored);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  private isWalkKey(code: string): boolean {
    return (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    );
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!this.isWalkKey(e.code)) return;
    if (this.viewMode === 'interior') {
      e.preventDefault();
      this.pressedKeys.add(e.code);
      this.requestRender();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.pressedKeys.delete(e.code);
  };

  private onWindowBlur = () => {
    this.pressedKeys.clear();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost?.(false);
    this.requestRender();
  };

  private onResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pr = this.renderer.getPixelRatio();
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
    if (this.fxaaPass) {
      this.fxaaPass.uniforms['resolution'].value.set(1 / (width * pr), 1 / (height * pr));
    }
    this.emitProjectedState();
    this.requestRender();
  };

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    if (this.viewMode === 'interior') {
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.activeTween?.kill();
      this.activeTargetTween?.kill();
      this.isCameraTransitioning = false;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.viewMode === 'interior' && this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.interiorYaw -= dx * 0.0045;
      this.interiorPitch = Math.max(-0.85, Math.min(0.65, this.interiorPitch - dy * 0.004));
      this.applyInteriorCameraOrientation();
      this.requestRender();
      return;
    }

    if (this.viewMode !== 'exterior' || !this.towerHandles) return;

    const now = performance.now();
    if (now - this.lastRaycastMs < 40) return;
    this.lastRaycastMs = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.layers.set(1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.towerHandles.raycastTargets, false);

    if (hits.length > 0) {
      const floorNum = hits[0].object.userData.floorNumber as number;
      if (floorNum !== this.lastHoverFloor) {
        this.lastHoverFloor = floorNum;
        this.towerHandles.setHoveredFloor(floorNum);
        this.renderer.domElement.style.cursor = 'pointer';
        this.requestRender();
      }
      this.callbacks.onFloorHover(floorNum, e.clientX, e.clientY);
    } else if (this.lastHoverFloor !== null) {
      this.lastHoverFloor = null;
      this.towerHandles.setHoveredFloor(null);
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onFloorHover(null, 0, 0);
      this.requestRender();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.isDraggingLook = false;
    const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (moved > 6) return;

    if (this.viewMode === 'exterior' && this.towerHandles) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.layers.set(1);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.towerHandles.raycastTargets, false);
      if (hits.length > 0) {
        const floorNum = hits[0].object.userData.floorNumber as number;
        this.callbacks.onFloorSelect(floorNum);
      }
    }
  };

  private applyInteriorCameraOrientation() {
    const dirX = Math.sin(this.interiorYaw) * Math.cos(this.interiorPitch);
    const dirY = Math.sin(this.interiorPitch);
    const dirZ = -Math.cos(this.interiorYaw) * Math.cos(this.interiorPitch);
    _vec3.set(
      this.camera.position.x + dirX * 10,
      this.camera.position.y + dirY * 10,
      this.camera.position.z + dirZ * 10,
    );
    this.camera.lookAt(_vec3);
    this.callbacks.onCompassUpdate(computeCompassHeading(dirX, dirZ));
  }

  public rebuildNeighborhood(data: NeighborhoodData) {
    if (this.neighborhoodHandles) {
      this.scene.remove(this.neighborhoodHandles.group);
      this.neighborhoodHandles.dispose();
    }
    this.neighborhoodHandles = buildNeighborhoodScene(
      data,
      this.groundTexture,
      this.textures,
      this.isSoftwareGl,
    );
    this.scene.add(this.neighborhoodHandles.group);
    this.applyTimeOfDay(this.timeHour);
    this.requestRender();
  }

  public refreshGeoLocation(config: ProjectConfig, floors: FloorSpec[], data: NeighborhoodData) {
    const coordsChanged =
      Math.abs(config.lat - this.config.lat) > 0.0001 ||
      Math.abs(config.lon - this.config.lon) > 0.0001;
    this.config = config;
    this.floors = floors;

    if (coordsChanged) {
      const oldTex = this.groundTexture;
      this.groundTexture = createSatelliteGroundTexture(
        config.lat,
        config.lon,
        this.renderer.capabilities.getMaxAnisotropy(),
        () => this.requestRender(),
      );
      this.rebuildNeighborhood(data);
      oldTex.dispose();
    } else {
      this.rebuildNeighborhood(data);
    }

    this.rebuildTower(config, floors);
    this.applyTimeOfDay(this.timeHour);
    this.requestRender();
  }

  public rebuildTower(config: ProjectConfig, floors: FloorSpec[]) {
    this.config = config;
    this.floors = floors;

    if (this.towerHandles) {
      this.scene.remove(this.towerHandles.group);
      this.towerHandles.dispose();
    }
    if (this.cutawayHandles) {
      this.scene.remove(this.cutawayHandles.group);
      this.cutawayHandles.dispose();
    }

    this.towerHandles = buildLaMarqueTower(config, floors, this.textures, this.isSoftwareGl);
    this.cutawayHandles = buildCutawayInterior(config, this.textures, this.isSoftwareGl);
    if (config.blueprintDataUrl) {
      this.cutawayHandles.setBlueprintTexture(config.blueprintDataUrl);
    }
    this.scene.add(this.towerHandles.group, this.cutawayHandles.group);
  }

  public updateBlueprint(dataUrl: string | null) {
    this.cutawayHandles?.setBlueprintTexture(dataUrl);
    this.requestRender();
  }

  /**
   * Loads a user-exported Blender `.glb` or `.gltf` binary model directly into the live 3D scene
   * using GLTFLoader + Draco compression support, preserving PBR shadows, environment reflections,
   * and embedded Blender keyframe animations.
   */
  public async loadCustomBlenderModel(
    arrayBuffer: ArrayBuffer,
    target: 'tower' | 'interior' | 'scene',
  ): Promise<void> {
    this.clearCustomBlenderModel();

    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    loader.setDRACOLoader(dracoLoader);

    try {
      const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
        (resolve, reject) => {
          loader.parse(arrayBuffer, '', resolve, reject);
        },
      );

      const model = gltf.scene;
      model.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = !this.isSoftwareGl;
          mesh.receiveShadow = !this.isSoftwareGl;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m && 'envMapIntensity' in m) {
              (m as THREE.MeshStandardMaterial).envMapIntensity = 0.55;
            }
          });
        }
      });

      // Align bottom-center pivot cleanly at (0,0,0) and normalize extreme unit scales
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(0.001, size.x, size.y, size.z);

      const wrapper = new THREE.Group();
      wrapper.name = 'CustomBlenderModel';
      wrapper.add(model);

      this.customBlenderTarget = target;
      if (target === 'scene') {
        model.position.set(0, -box.min.y, 0);
        if (this.towerHandles) {
          this.towerHandles.group.visible = false;
        }
      } else if (target === 'tower') {
        model.position.set(-center.x, -box.min.y, -center.z);
        if (maxDim < 8 || maxDim > 260) {
          const targetHeight = getBuildingTotalHeight(this.config);
          wrapper.scale.setScalar(targetHeight / Math.max(0.1, size.y));
        }
        if (this.towerHandles) {
          this.towerHandles.group.visible = false;
        }
      } else {
        model.position.set(-center.x, -box.min.y, -center.z);
        if (maxDim > 8 || maxDim < 0.4) {
          wrapper.scale.setScalar(2.4 / maxDim);
        }
        const y = this.activeFloor ? this.activeFloor.elevationM + 0.08 : 0.28;
        wrapper.position.set(-5.8, y, 2.2);
      }

      if (gltf.animations.length > 0) {
        this.customBlenderMixer = new THREE.AnimationMixer(model);
        gltf.animations.forEach((clip) => this.customBlenderMixer!.clipAction(clip).play());
      }

      this.customBlenderGroup = wrapper;
      this.scene.add(wrapper);
      this.requestRender();
    } finally {
      dracoLoader.dispose();
    }
  }

  public clearCustomBlenderModel() {
    if (this.customBlenderMixer) {
      this.customBlenderMixer.stopAllAction();
      this.customBlenderMixer = null;
    }
    if (this.customBlenderGroup) {
      this.scene.remove(this.customBlenderGroup);
      this.customBlenderGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m?.dispose());
        }
      });
      this.customBlenderGroup = null;
    }
    if (this.towerHandles) {
      this.towerHandles.group.visible = true;
    }
    this.requestRender();
  }

  public applyWeather(weather: WeatherPreset) {
    this.weatherPreset = weather;
    this.applyTimeOfDay(this.timeHour);
  }

  public applyTimeOfDay(hourDecimal: number) {
    this.timeHour = hourDecimal;
    const atmo = computeSunAtmosphere(hourDecimal);
    const wMod = computeWeatherModifier(this.weatherPreset);

    const skyUniforms = this.sky.material.uniforms;
    if ('rayleigh' in skyUniforms) skyUniforms['rayleigh'].value = atmo.skyRayleigh;
    if ('mieCoefficient' in skyUniforms) {
      skyUniforms['mieCoefficient'].value =
        0.0028 * ((atmo.skyTurbidity + wMod.skyTurbidityAdd) / 2);
    }
    if ('mieDirectionalG' in skyUniforms) skyUniforms['mieDirectionalG'].value = 0.74;

    const phi = THREE.MathUtils.degToRad(90 - atmo.sunElevationDeg);
    const theta = THREE.MathUtils.degToRad(atmo.sunAzimuthDeg);
    _vec3.setFromSphericalCoords(1, phi, theta);
    skyUniforms['sunPosition'].value.copy(_vec3);

    this.sky.visible = atmo.nightFactor < 0.78;
    const bgCol = new THREE.Color(atmo.fogColorHex);
    if (this.weatherPreset === 'rain') {
      bgCol.lerp(new THREE.Color(0x4b5868), 0.48 * (1 - atmo.nightFactor * 0.6));
    }
    this.scene.background = bgCol;
    this.scene.environmentIntensity = (0.52 - atmo.nightFactor * 0.24) * (wMod.rainActive ? 0.85 : 1);

    if (this.cloudMat) {
      this.cloudMat.uniforms['uOpacity'].value = wMod.cloudOpacity * (1 - atmo.nightFactor * 0.45);
      this.cloudMat.uniforms['uTint'].value
        .set(atmo.nightFactor > 0.5 ? 0x2f3b52 : wMod.rainActive ? 0x7b8896 : 0xf0cba4);
    }
    if (this.rainInst) {
      this.rainInst.visible = wMod.rainActive;
    }

    this.sunLight.position.copy(_vec3).multiplyScalar(200);
    this.sunLight.color.set(atmo.sunColorHex);
    this.sunLight.intensity = atmo.sunIntensity * wMod.sunIntensityMult;

    this.hemiLight.color.set(atmo.hemiSkyHex);
    this.hemiLight.groundColor.set(atmo.hemiGroundHex);
    this.hemiLight.intensity = atmo.hemiIntensity;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bgCol);
      this.scene.fog.density =
        (0.00116 + atmo.nightFactor * 0.00034) * wMod.fogDensityMult;
    }

    this.renderer.toneMappingExposure = 0.94 - atmo.nightFactor * 0.12;
    if (this.bloomPass) {
      this.bloomPass.strength = 0.1 + atmo.lampIntensity * 0.14;
      this.bloomPass.threshold = 1.48;
    }

    this.neighborhoodHandles?.updateAtmosphere(atmo.nightFactor, atmo.lampIntensity, wMod.roadWetness);
    this.towerHandles?.updateAtmosphere(atmo.nightFactor, atmo.lampIntensity);
    this.cutawayHandles?.updateAtmosphere(atmo.lampIntensity);
    this.requestRender();
  }

  public setExteriorView(focus: 'residences' | 'penthouse' = 'residences') {
    this.viewMode = 'exterior';
    this.activeFloor = null;
    this.towerHandles?.applyFloorSlice(null);
    if (this.cutawayHandles) {
      this.cutawayHandles.setInteriorEnclosure(false);
      this.cutawayHandles.group.visible = false;
    }
    this.controls.enabled = true;
    this.controls.maxDistance = 600;
    this.controls.minDistance = 4;
    this.callbacks.onHotspotsUpdate([]);
    this.renderer.domElement.style.cursor = 'grab';

    const totalH = getBuildingTotalHeight(this.config);
    const aspect = this.camera.aspect || 1.6;
    if (focus === 'penthouse') {
      this.glideCamera([46, totalH + 4, 62], [0, totalH - 16, -1]);
    } else if (aspect < 0.85) {
      this.glideCamera([36, 70, 298], [0, totalH * 0.43, 0]);
    } else {
      // Full-height hero framing from grand arrival street to Penthouse portals
      this.glideCamera([28, 58, 228], [0, totalH * 0.46, 0]);
    }
  }

  public setArrivalView(preset: ArrivalPreset) {
    this.viewMode = 'arrival';
    this.activeFloor = null;
    this.towerHandles?.applyFloorSlice(null);
    if (this.cutawayHandles) {
      this.cutawayHandles.setInteriorEnclosure(false);
      this.cutawayHandles.group.visible = false;
    }
    this.controls.enabled = true;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 140;
    this.callbacks.onHotspotsUpdate([]);
    this.renderer.domElement.style.cursor = 'grab';

    if (this.camera.position.y > 28) {
      this.camera.position.set(22, 12, 56);
      this.controls.target.set(5.5, 5.2, 12);
    }

    if (preset === 'atrium') {
      this.glideCamera([14, 6.4, 44], [5.0, 5.4, 12]);
    } else if (preset === 'fountain') {
      this.glideCamera([-26, 6.6, 46], [-7.5, 2.2, 22]);
    } else {
      this.glideCamera([36, 6.5, 36], [14.5, 3.6, 16.5]);
    }
  }

  public setUnitFocus(focus: UnitFocusFilter) {
    this.unitFocus = focus;
    if (this.activeFloor && this.viewMode === 'cutaway') {
      this.cutawayHandles?.setElevation(this.activeFloor.elevationM, this.activeFloor, focus);
      const camTarget: [number, number, number] =
        focus === 'west4bhk'
          ? [-10.5, this.activeFloor.elevationM + 0.6, 2.2]
          : focus === 'east5bhk'
            ? [10.5, this.activeFloor.elevationM + 0.6, 2.2]
            : focus === 'north5bhk'
              ? [8.5, this.activeFloor.elevationM + 0.6, -13.5]
              : [0, this.activeFloor.elevationM + 0.6, -4.5];
      const camPos: [number, number, number] =
        focus === 'west4bhk'
          ? [-10.5, this.activeFloor.elevationM + 22, 22]
          : focus === 'east5bhk'
            ? [10.5, this.activeFloor.elevationM + 22, 22]
            : focus === 'north5bhk'
              ? [8.5, this.activeFloor.elevationM + 22, 5]
              : [2, this.activeFloor.elevationM + 34, 30];
      this.glideCamera(camPos, camTarget, () => this.emitProjectedState());
      this.emitProjectedState();
      this.requestRender();
    }
  }

  public enterCutawayFloor(floor: FloorSpec) {
    this.viewMode = 'cutaway';
    this.activeFloor = floor;
    this.pressedKeys.clear();
    if (this.towerHandles) {
      this.towerHandles.group.visible = true;
      this.towerHandles.applyFloorSlice(floor.floorNumber);
      this.towerHandles.setHoveredFloor(null);
    }
    const effectiveFocus: UnitFocusFilter =
      floor.isSkipFloor || floor.isPenthouse ? 'all' : this.unitFocus;
    this.cutawayHandles?.setElevation(floor.elevationM, floor, effectiveFocus);
    this.cutawayHandles?.setInteriorEnclosure(false);
    if (this.customBlenderGroup && this.customBlenderTarget === 'interior') {
      this.customBlenderGroup.position.y = floor.elevationM + 0.08;
    }

    this.controls.enabled = true;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 220;
    this.renderer.domElement.style.cursor = 'grab';

    const camPos: [number, number, number] = [2, floor.elevationM + 34, 30];
    const targetPos: [number, number, number] = [0, floor.elevationM + 0.6, -4.5];
    this.glideCamera(camPos, targetPos, () => {
      this.emitProjectedState();
    });
    this.emitProjectedState();
  }

  public enterInteriorHotspot(hotspotId: '01' | '02' | '03' | '04') {
    if (!this.activeFloor) return;
    const hotspots = getFloorHotspots(this.activeFloor, this.unitFocus);
    const hs = hotspots.find((h) => h.id === hotspotId);
    if (!hs) return;

    this.viewMode = 'interior';
    this.controls.enabled = false;
    this.pressedKeys.clear();
    this.walkState = { x: hs.position[0], z: hs.position[2], vx: 0, vz: 0 };
    this.callbacks.onHotspotsUpdate([]);
    this.renderer.domElement.style.cursor = 'move';

    // Show coffered ceiling & recessed cove strips for enclosed realistic inside-room views!
    this.cutawayHandles?.setInteriorEnclosure(true);

    const y = this.activeFloor.elevationM + hs.position[1];
    const destPos: [number, number, number] = [hs.position[0], y, hs.position[2]];
    const lookWorld = new THREE.Vector3(
      hs.initialLookAt[0],
      this.activeFloor.elevationM + hs.initialLookAt[1],
      hs.initialLookAt[2],
    );

    _dir3.subVectors(lookWorld, new THREE.Vector3(...destPos)).normalize();
    this.interiorYaw = Math.atan2(_dir3.x, -_dir3.z);
    this.interiorPitch = Math.asin(Math.max(-0.85, Math.min(0.65, _dir3.y)));

    this.activeTween?.kill();
    this.activeTargetTween?.kill();

    if (this.isSoftwareGl) {
      this.camera.position.set(destPos[0], destPos[1], destPos[2]);
      this.isCameraTransitioning = false;
      this.applyInteriorCameraOrientation();
      this.requestRender();
      return;
    }

    this.isCameraTransitioning = true;
    this.activeTween = gsap.to(this.camera.position, {
      x: destPos[0],
      y: destPos[1],
      z: destPos[2],
      duration: 0.95,
      ease: 'power3.inOut',
      onUpdate: () => {
        this.camera.lookAt(lookWorld);
        this.requestRender();
      },
      onComplete: () => {
        this.isCameraTransitioning = false;
        this.applyInteriorCameraOrientation();
        this.requestRender();
      },
    });
  }

  public exitInteriorToCutaway() {
    this.pressedKeys.clear();
    this.cutawayHandles?.setInteriorEnclosure(false);
    if (this.activeFloor) {
      this.enterCutawayFloor(this.activeFloor);
    } else {
      this.setExteriorView('residences');
    }
  }

  private glideCamera(
    pos: [number, number, number],
    target: [number, number, number],
    onDone?: () => void,
  ) {
    this.activeTween?.kill();
    this.activeTargetTween?.kill();

    if (this.isSoftwareGl) {
      this.camera.position.set(pos[0], pos[1], pos[2]);
      this.controls.target.set(target[0], target[1], target[2]);
      this.isCameraTransitioning = false;
      this.controls.update();
      this.emitProjectedState();
      onDone?.();
      this.requestRender();
      return;
    }

    this.isCameraTransitioning = true;
    this.activeTween = gsap.to(this.camera.position, {
      x: pos[0],
      y: pos[1],
      z: pos[2],
      duration: 1.05,
      ease: 'power3.inOut',
      onUpdate: () => {
        this.controls.update();
        this.emitProjectedState();
        this.requestRender();
      },
      onComplete: () => {
        this.isCameraTransitioning = false;
        this.controls.update();
        this.emitProjectedState();
        onDone?.();
        this.requestRender();
      },
    });

    this.activeTargetTween = gsap.to(this.controls.target, {
      x: target[0],
      y: target[1],
      z: target[2],
      duration: 1.05,
      ease: 'power3.inOut',
      onUpdate: () => {
        this.controls.update();
      },
    });
  }

  private emitProjectedState() {
    if (this.viewMode !== 'cutaway' || !this.activeFloor) return;
    this.camera.updateMatrixWorld(true);
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const hotspots = getFloorHotspots(this.activeFloor, this.unitFocus);

    const projected: ProjectedHotspot[] = hotspots.map((hs) => {
      _vec3.set(
        hs.position[0],
        this.activeFloor!.elevationM + hs.position[1] + 0.6,
        hs.position[2],
      );
      _vec3.project(this.camera);
      const visible = _vec3.z >= -1 && _vec3.z <= 1;
      const screenX = ((_vec3.x + 1) / 2) * width;
      const screenY = ((-_vec3.y + 1) / 2) * height;
      return { ...hs, screenX, screenY, visible };
    });

    this.callbacks.onHotspotsUpdate(projected);
  }

  public requestRender() {
    if (this.disposed || !this.isSoftwareGl) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.stepAnimationsAndWalk(performance.now());

      if (this.controls.enabled) {
        this.controls.update();
      }
      this.renderer.render(this.scene, this.camera);

      const done = () => {
        this.renderBusy = false;
        const moving = this.viewMode === 'interior' && this.pressedKeys.size > 0;
        if ((this.renderDirty || moving) && !this.disposed) {
          this.requestRender();
        }
      };
      this.afterDraw(done);
    });
  }

  private afterDraw(cb: () => void) {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } catch {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    cancelAnimationFrame(this.gpuLoopId);
    clearTimeout(this.frameId);
    this.activeTween?.kill();
    this.activeTargetTween?.kill();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('contextlost', this.onContextLost);
    dom.removeEventListener('contextrestored', this.onContextRestored);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);

    this.clearCustomBlenderModel();
    this.controls.dispose();
    this.neighborhoodHandles?.dispose();
    this.towerHandles?.dispose();
    this.cutawayHandles?.dispose();
    this.groundTexture.dispose();
    this.textures.dispose();
    this.envTexture.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

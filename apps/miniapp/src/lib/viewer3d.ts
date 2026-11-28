/**
 * 3D model viewer on three.js. Loaded lazily (dynamic import) because three.js is large.
 * A model is a GLB whose part nodes are named `<type>|<partId>`.
 */
import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export interface ViewerOptions {
  url: string;
  /** Known part ids of the model. */
  partIds: string[];
  /** Colour of the selected part. */
  highlight: string;
  /** The user tapped a part (or empty space → null). */
  onPick: (partId: string | null) => void;
  /** Download progress, 0..1. */
  onProgress?: (fraction: number) => void;
}

export interface Viewer {
  /** Highlights a part; with `focus` the camera turns to it. */
  select(partId: string | null, focus?: boolean): void;
  setHidden(partId: string, hidden: boolean): void;
  showAll(): void;
  resetView(): void;
  dispose(): void;
}

interface Part {
  meshes: Mesh[];
  material: MeshStandardMaterial;
  base: Color;
}

const TAP_SLOP_PX = 6;

/** Resolves the part id from a node name; GLTFLoader appends `_1`, `_2` to duplicate names. */
function partIdOf(name: string, known: Set<string>): string | null {
  const bar = name.indexOf("|");
  if (bar < 0) return null;
  const raw = name.slice(bar + 1);
  if (known.has(raw)) return raw;
  const trimmed = raw.replace(/_\d+$/, "");
  return known.has(trimmed) ? trimmed : null;
}

export async function createViewer(container: HTMLElement, opts: ViewerOptions): Promise<Viewer> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.1, 100);
  scene.add(camera);
  scene.add(new HemisphereLight(0xffffff, 0x554433, 1.3));
  // The key light follows the camera, so the side facing the user is always lit.
  const key = new DirectionalLight(0xffffff, 1.8);
  key.position.set(0.4, 0.6, 1);
  camera.add(key);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;

  let disposed = false;
  let frame = 0;
  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const destroy = () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.dispose();
    scene.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        for (const m of ([] as Material[]).concat(o.material)) m.dispose();
      }
    });
    renderer.dispose();
    canvas.remove();
  };

  let root: Object3D;
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(opts.url, (e) => {
      if (e.total > 0) opts.onProgress?.(e.loaded / e.total);
    });
    root = gltf.scene;
  } catch (err) {
    destroy();
    throw err;
  }
  if (disposed) {
    destroy();
    throw new Error("viewer disposed while loading");
  }
  scene.add(root);

  // Give every part its own material, so it can be highlighted on its own.
  const known = new Set(opts.partIds);
  const parts = new Map<string, Part>();
  const claim = (node: Object3D, id: string) => {
    node.traverse((o) => {
      if (!(o instanceof Mesh) || o.userData.partId) return;
      let part = parts.get(id);
      if (!part) {
        const source = ([] as Material[]).concat(o.material)[0];
        const material =
          source instanceof MeshStandardMaterial
            ? source.clone()
            : new MeshStandardMaterial({ color: 0xd9c9a3 });
        part = { meshes: [], material, base: material.color.clone() };
        parts.set(id, part);
      }
      o.material = part.material;
      o.userData.partId = id;
      part.meshes.push(o);
    });
  };
  root.traverse((o) => {
    const id = partIdOf(o.name, known);
    if (id) claim(o, id);
  });

  // Frame the whole model.
  const box = new Box3().setFromObject(root);
  const center = box.getCenter(new Vector3());
  const radius = box.getSize(new Vector3()).length() / 2 || 1;
  const home = new Vector3();
  const frameAll = () => {
    const fov = (camera.fov * Math.PI) / 180;
    const fit = radius / Math.sin(fov / 2) / Math.min(1, camera.aspect);
    home.copy(center).add(new Vector3(0, 0, fit * 1.05));
    camera.near = fit / 100;
    camera.far = fit * 10;
    camera.updateProjectionMatrix();
    camera.position.copy(home);
    controls.target.copy(center);
    controls.minDistance = radius * 0.15;
    controls.maxDistance = fit * 3;
    controls.update();
  };
  frameAll();

  const highlight = new Color(opts.highlight);
  let selected: string | null = null;
  const paint = (id: string | null, on: boolean) => {
    const part = id ? parts.get(id) : undefined;
    if (!part) return;
    part.material.color.copy(on ? highlight : part.base);
    part.material.emissive.copy(on ? highlight : new Color(0x000000));
    part.material.emissiveIntensity = on ? 0.35 : 1;
  };

  // A tap (not a drag) picks the part under the finger.
  const raycaster = new Raycaster();
  const down = { x: 0, y: 0 };
  const onDown = (e: PointerEvent) => {
    down.x = e.clientX;
    down.y = e.clientY;
  };
  const onUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_SLOP_PX) return;
    const rect = canvas.getBoundingClientRect();
    const point = new Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(point, camera);
    const hit = raycaster
      .intersectObject(root, true)
      .find((h) => h.object.visible && typeof h.object.userData.partId === "string");
    opts.onPick(hit ? (hit.object.userData.partId as string) : null);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  const loop = () => {
    if (disposed) return;
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  };
  loop();

  return {
    select(partId, focus = false) {
      if (partId !== selected) {
        paint(selected, false);
        selected = partId;
        paint(selected, true);
      }
      const part = partId ? parts.get(partId) : undefined;
      if (focus && part) {
        // Turn the camera to the part, keeping the viewing direction and distance.
        const target = new Box3();
        for (const m of part.meshes) target.expandByObject(m);
        const to = target.getCenter(new Vector3());
        camera.position.add(to.clone().sub(controls.target));
        controls.target.copy(to);
      }
    },
    setHidden(partId, hidden) {
      for (const m of parts.get(partId)?.meshes ?? []) m.visible = !hidden;
    },
    showAll() {
      for (const part of parts.values()) for (const m of part.meshes) m.visible = true;
    },
    resetView() {
      frameAll();
    },
    dispose() {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      for (const part of parts.values()) part.material.dispose();
      destroy();
    },
  };
}

import * as THREE from "three";
import { GLTFLoader } from "../vendor/loaders/GLTFLoader.js";

const dialog = document.getElementById("watch-dialog");
const stage = document.getElementById("viewer-stage");
const title = document.getElementById("viewer-name");
const products = window.watchProducts || [];
const thumbnailCache = new Map();
const loader = new GLTFLoader();
let renderer;
let scene;
let camera;
let watch;
let modelCenter = new THREE.Vector3();
let cameraDistance = 4;
let spherical = new THREE.Spherical();
let activeProduct;
let animationFrame;
let autoSpin = true;
let pointer;

function setMaterialColors(product) {
  const colors = product.colors;
  watch.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material.name === "Metal Hardware" || material.name === "Metal Hands") {
        material.color.set(colors.metal);
      } else if (material.name === "Bezel" || material.name === "Accent Hands") {
        material.color.set(colors.case);
      } else if (material.name === "Woven Strap" || material.name === "Strap Polymer") {
        material.color.set(colors.strap);
      } else if (material.name === "Dial") {
        material.color.set(colors.dial);
      } else if (material.name === "Dark Hands") {
        material.color.set(colors.hands);
      }
    }
  });
}

function resizeRenderer(width = stage.clientWidth, height = stage.clientHeight) {
  if (!renderer || !width || !height) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function renderFrame() {
  if (!renderer || !watch || !dialog.open) return;
  if (autoSpin && !pointer) watch.rotation.y += 0.004;
  renderer.render(scene, camera);
  animationFrame = requestAnimationFrame(renderFrame);
}

function openViewer(product) {
  activeProduct = product;
  title.textContent = product.name;
  if (!dialog.open) dialog.showModal();
  if (!watch) {
    stage.textContent = "جارٍ تحميل نموذج الساعة ثلاثي الأبعاد...";
    return;
  }
  setMaterialColors(product);
  if (renderer.domElement.parentElement !== stage) {
    stage.replaceChildren(renderer.domElement);
  }
  resizeRenderer();
  cancelAnimationFrame(animationFrame);
  renderFrame();
}

function makeThumbnail(product) {
  const image = thumbnailCache.get(product.id);
  const art = document.querySelector(`[data-product-art="${CSS.escape(product.id)}"]`);
  if (!art || !image) return;
  const thumbnail = document.createElement("img");
  thumbnail.src = image;
  thumbnail.alt = `${product.name} - نموذج ثلاثي الأبعاد`;
  art.replaceChildren(thumbnail);
}

function canvasImageUrl() {
  return new Promise(resolve => {
    renderer.domElement.toBlob(blob => resolve(blob ? URL.createObjectURL(blob) : null), "image/webp", 0.82);
  });
}

async function createThumbnails() {
  renderer.setSize(240, 190, false);
  camera.aspect = 240 / 190;
  camera.updateProjectionMatrix();
  for (const product of products) {
    setMaterialColors(product);
    renderer.render(scene, camera);
    const imageUrl = await canvasImageUrl();
    thumbnailCache.set(product.id, imageUrl || renderer.domElement.toDataURL("image/png"));
    makeThumbnail(product);
    await new Promise(resolve => requestAnimationFrame(resolve));
  }
  const heroFallback = document.querySelector(".hero-watch");
  if (heroFallback && products[0]) {
    setMaterialColors(products[0]);
    renderer.setSize(260, 340, false);
    camera.aspect = 260 / 340;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const imageUrl = await canvasImageUrl();
    if (imageUrl) {
      const image = document.createElement("img");
      image.className = "hero-watch hero-watch-image";
      image.src = imageUrl;
      image.alt = `${products[0].name} - نموذج ثلاثي الأبعاد`;
      heroFallback.replaceWith(image);
    }
  }
  if (activeProduct) openViewer(activeProduct);
}

function resetView() {
  if (!watch) return;
  watch.rotation.set(0, 0, 0);
  spherical.set(cameraDistance, Math.PI / 2.15, 0.12);
  camera.position.setFromSpherical(spherical).add(modelCenter);
  camera.lookAt(modelCenter);
}

function zoom(factor) {
  spherical.radius = THREE.MathUtils.clamp(spherical.radius * factor, cameraDistance * 0.72, cameraDistance * 2.5);
  camera.position.setFromSpherical(spherical).add(modelCenter);
  camera.lookAt(modelCenter);
}

function startViewer(gltf) {
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffe7c1, 0x29211a, 2.1));
  const keyLight = new THREE.DirectionalLight(0xffdfa6, 3.2);
  keyLight.position.set(4, 6, 5);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xc7d9ee, 2);
  fillLight.position.set(-5, 1, -4);
  scene.add(fillLight);
  const rimLight = new THREE.PointLight(0xffc36a, 22, 15);
  rimLight.position.set(0, 2, -3);
  scene.add(rimLight);

  watch = gltf.scene;
  watch.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(watch);
  const bounds = new THREE.Box3().setFromObject(watch);
  const size = bounds.getSize(new THREE.Vector3());
  modelCenter = bounds.getCenter(new THREE.Vector3());
  watch.position.sub(modelCenter);
  modelCenter.set(0, 0, 0);
  const radius = Math.max(size.x, size.y, size.z) * 0.5;
  cameraDistance = radius / Math.tan(THREE.MathUtils.degToRad(17)) * 1.15;
  camera = new THREE.PerspectiveCamera(34, 1, radius / 100, cameraDistance * 8);
  spherical.set(cameraDistance, Math.PI / 2.25, 0.12);
  camera.position.setFromSpherical(spherical).add(modelCenter);
  camera.lookAt(modelCenter);

  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);

  createThumbnails().catch(error => console.error("Could not render watch previews:", error));
  if (activeProduct) openViewer(activeProduct);
}

window.refreshWatchThumbnails = () => {
  for (const product of products) makeThumbnail(product);
};
window.openWatchViewer = id => {
  const product = products.find(item => item.id === id);
  if (product) openViewer(product);
};

stage.addEventListener("pointerdown", event => {
  if (!watch) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  stage.setPointerCapture(event.pointerId);
});
stage.addEventListener("pointermove", event => {
  if (!pointer || pointer.id !== event.pointerId) return;
  spherical.theta -= (event.clientX - pointer.x) * 0.008;
  spherical.phi = THREE.MathUtils.clamp(spherical.phi + (event.clientY - pointer.y) * 0.008, 0.18, Math.PI - 0.18);
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  camera.position.setFromSpherical(spherical).add(modelCenter);
  camera.lookAt(modelCenter);
});
stage.addEventListener("pointerup", () => { pointer = undefined; });
stage.addEventListener("pointercancel", () => { pointer = undefined; });
stage.addEventListener("wheel", event => {
  event.preventDefault();
  zoom(event.deltaY > 0 ? 1.08 : 0.92);
}, { passive: false });

document.getElementById("zoom-in").addEventListener("click", () => zoom(0.84));
document.getElementById("zoom-out").addEventListener("click", () => zoom(1.19));
document.getElementById("reset-view").addEventListener("click", resetView);
document.getElementById("spin-toggle").addEventListener("click", event => {
  autoSpin = !autoSpin;
  event.currentTarget.textContent = autoSpin ? "إيقاف الدوران" : "تشغيل الدوران";
  event.currentTarget.setAttribute("aria-pressed", String(autoSpin));
});
dialog.addEventListener("close", () => cancelAnimationFrame(animationFrame));
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
new ResizeObserver(() => {
  if (dialog.open) resizeRenderer();
}).observe(stage);

loader.load(
  "./assets/models/loker-rugged-watch.glb",
  startViewer,
  undefined,
  error => {
    console.error("Could not load the watch model:", error);
    stage.textContent = "تعذر تحميل نموذج الساعة. حدّث الصفحة وحاول مرة أخرى.";
  }
);

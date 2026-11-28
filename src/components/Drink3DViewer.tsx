import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DrinkCustomization, MenuItem } from '../shared/types.ts';

interface Drink3DViewerProps {
  item: MenuItem;
  customization: DrinkCustomization;
  className?: string;
}

export const Drink3DViewer: React.FC<Drink3DViewerProps> = ({
  item,
  customization,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({ item, customization });

  useEffect(() => {
    propsRef.current = { item, customization };
  }, [item, customization]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 320, container.clientHeight || 320);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 320) / (container.clientHeight || 320),
      0.1,
      30
    );
    camera.position.set(0, 1.5, 4.1);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 1.8;
    controls.target.set(0, 0.85, 0);
    controls.update();

    scene.add(new THREE.HemisphereLight(0xFFF6FA, 0xEAD4DF, 0.9));
    const dirLight = new THREE.DirectionalLight(0xFFF9F2, 1.7);
    dirLight.position.set(3, 5, 4);
    scene.add(dirLight);

    // Coaster Base (y = 0)
    const drinkGroup = new THREE.Group();
    scene.add(drinkGroup);

    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.9, 0.08, 36),
      new THREE.MeshStandardMaterial({ color: 0xF5EBF0, roughness: 0.7 })
    );
    coaster.position.y = 0.04;
    drinkGroup.add(coaster);

    // Outer Glass Vessel
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xFFFFFF,
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.32 : 0.38,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const glassMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.46, 1.45, 36, 1, false), glassMat);
    glassMesh.position.y = 0.82;
    glassMesh.renderOrder = 3;
    drinkGroup.add(glassMesh);

    // Liquid Body
    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(item.accentColor || '#F4A7C1'),
      roughness: 0.25,
      metalness: 0.02,
      clearcoat: 0.5,
    });
    const liquidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 1.12, 32), liquidMat);
    liquidMesh.position.y = 0.68;
    liquidMesh.renderOrder = 1;
    drinkGroup.add(liquidMesh);

    // Foam / Whipped Cloud Dome
    const foamMat = new THREE.MeshStandardMaterial({ color: 0xFFFDFE, roughness: 0.55 });
    const foamGroup = new THREE.Group();
    foamGroup.position.y = 1.28;
    const foamBase = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.55, 0.14, 32), foamMat);
    const foamPuff1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), foamMat);
    foamPuff1.position.set(0, 0.12, 0);
    const foamPuff2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), foamMat);
    foamPuff2.position.set(0.22, 0.08, 0.08);
    const foamPuff3 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), foamMat);
    foamPuff3.position.set(-0.2, 0.08, -0.06);
    foamGroup.add(foamBase, foamPuff1, foamPuff2, foamPuff3);
    drinkGroup.add(foamGroup);

    // Straw
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 1.85, 16),
      new THREE.MeshStandardMaterial({ color: 0xE85D88, roughness: 0.25 })
    );
    straw.position.set(0.22, 1.15, 0.05);
    straw.rotation.z = -0.18;
    drinkGroup.add(straw);

    // Boba Pearls Group
    const bobaGroup = new THREE.Group();
    const bobaMat = new THREE.MeshPhysicalMaterial({ color: 0x3D2624, roughness: 0.2, clearcoat: 0.8 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 0.18 + (i % 2) * 0.12;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), bobaMat);
      pearl.position.set(Math.cos(a) * r, 0.2 + (i % 3) * 0.06, Math.sin(a) * r);
      bobaGroup.add(pearl);
    }
    drinkGroup.add(bobaGroup);

    // Ice Cubes Group
    const iceGroup = new THREE.Group();
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xEBF8FF,
      roughness: 0.08,
      transparent: true,
      opacity: 0.65,
    });
    for (let i = 0; i < 5; i++) {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), iceMat);
      cube.position.set(((i % 3) - 1) * 0.18, 0.98 + (i % 2) * 0.14, (i - 2) * 0.08);
      cube.rotation.set(i * 0.4, i * 0.7, i * 0.3);
      iceGroup.add(cube);
    }
    drinkGroup.add(iceGroup);

    // Pistachio / Sprinkles Toppings
    const sprinkleGroup = new THREE.Group();
    const sprinkleMat = new THREE.MeshStandardMaterial({ color: 0x93C572, roughness: 0.6 });
    for (let i = 0; i < 8; i++) {
      const bit = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035), sprinkleMat);
      const a = (i / 8) * Math.PI * 2;
      bit.position.set(Math.cos(a) * 0.18, 1.46 + (i % 2) * 0.04, Math.sin(a) * 0.18);
      sprinkleGroup.add(bit);
    }
    drinkGroup.add(sprinkleGroup);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const elapsed = clock.getElapsedTime();
      const { item: curItem, customization: curCustom } = propsRef.current;

      // Dynamic size scale
      const sizeScale =
        curCustom.size === 'Cloud Bottle (750ml)' ? 1.18 : curCustom.size === 'Large (500ml)' ? 1.09 : 0.96;
      drinkGroup.scale.setScalar(sizeScale);
      drinkGroup.position.y = Math.sin(elapsed * 2) * 0.03;

      // Liquid color reflects flavor or base drink
      let targetColor = curItem.accentColor || '#F4A7C1';
      if (curCustom.flavors.includes('Lavender Honey')) targetColor = '#C5B4E3';
      else if (curCustom.flavors.includes('Rosewater')) targetColor = '#F497B8';
      else if (curCustom.flavors.includes('Salted Caramel')) targetColor = '#C99A78';
      liquidMat.color.lerp(new THREE.Color(targetColor), 0.12);

      // Show/hide elements based on customization
      const isIced = curCustom.temperature === 'Iced' || curCustom.temperature === 'Extra Ice';
      iceGroup.visible = isIced;
      straw.visible = isIced;
      bobaGroup.visible = curCustom.toppings.includes('Brown Sugar Boba') || curCustom.toppings.includes('Jelly Poppers');
      foamGroup.visible =
        curCustom.toppings.includes('Pink Cloud Foam') ||
        curCustom.toppings.includes('Whipped Cream') ||
        curCustom.toppings.includes('Marshmallow Fluff') ||
        curItem.category !== 'Iced Refreshers';
      foamMat.color.set(curCustom.toppings.includes('Pink Cloud Foam') ? 0xFAD4E2 : 0xFFFDFE);
      sprinkleGroup.visible = curCustom.toppings.includes('Crushed Pistachio');

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full min-h-[260px] rounded-2xl overflow-hidden bg-gradient-to-b from-[#FFF9FC] via-[#F7EFFB] to-[#FFF2EA] border border-[#3B2B2A]/10">
      <div ref={mountRef} className="w-full h-full min-h-[260px]" />
      <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-white/90 border border-[#3B2B2A]/10 text-[11px] font-medium text-[#75605E] whitespace-nowrap">
        Live Drink Preview · Drag to Spin
      </div>
    </div>
  );
};

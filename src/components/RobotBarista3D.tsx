import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Coffee, Hand, RotateCcw, Sparkles } from 'lucide-react';

export type BaristaMood = 'idle' | 'happy' | 'thinking' | 'waving' | 'taking_order';

interface RobotBarista3DProps {
  mood?: BaristaMood;
  speechText?: string;
  onBaristaClick?: () => void;
  className?: string;
}

const _vec3 = new THREE.Vector3();

function drawVisorFace(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mood: BaristaMood,
  blinkProgress: number,
  elapsed: number
) {
  ctx.clearRect(0, 0, w, h);

  // Deep warm mocha OLED screen background
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2B1D1C');
  grad.addColorStop(1, '#3D2927');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle pastel screen scanline sheen
  ctx.fillStyle = 'rgba(255, 224, 236, 0.04)';
  for (let y = 0; y < h; y += 8) {
    ctx.fillRect(0, y, w, 2);
  }

  // Blush cheeks
  const cheekAlpha = mood === 'happy' || mood === 'taking_order' ? 0.72 : 0.45;
  ctx.fillStyle = `rgba(255, 138, 178, ${cheekAlpha})`;
  ctx.beginPath();
  ctx.ellipse(w * 0.22, h * 0.65, 28, 16, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.78, h * 0.65, 28, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  const eyeY = h * 0.44;
  const leftX = w * 0.31;
  const rightX = w * 0.69;

  const drawHeartEye = (cx: number, cy: number, size: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#FF9EC2';
    ctx.shadowColor = '#FF7AA8';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.35);
    ctx.bezierCurveTo(-size * 0.65, -size * 0.35, -size * 0.9, size * 0.25, 0, size * 0.85);
    ctx.bezierCurveTo(size * 0.9, size * 0.25, size * 0.65, -size * 0.35, 0, size * 0.35);
    ctx.fill();
    ctx.restore();
  };

  const drawSparkleEye = (cx: number, cy: number, blink: number, isWink = false) => {
    if (isWink || blink > 0.82) {
      ctx.strokeStyle = '#FFE4EE';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      return;
    }
    const scaleY = Math.max(0.15, 1 - blink);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, scaleY);
    ctx.fillStyle = '#FFF7FA';
    ctx.shadowColor = '#FFB6D2';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 27, 0, 0, Math.PI * 2);
    ctx.fill();

    // Specular sparkle catchlights
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#3B2B2A';
    ctx.beginPath();
    ctx.ellipse(0, 2, 12, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-5, -6, 6, 0, Math.PI * 2);
    ctx.arc(6, 5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (mood === 'happy' || mood === 'taking_order') {
    drawHeartEye(leftX, eyeY - 14, 28);
    drawHeartEye(rightX, eyeY - 14, 28);
  } else if (mood === 'thinking') {
    const spin = elapsed * 4;
    [leftX, rightX].forEach((cx) => {
      ctx.save();
      ctx.translate(cx, eyeY);
      ctx.rotate(spin);
      ctx.strokeStyle = '#D8B4FE';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
    });
  } else if (mood === 'waving') {
    drawSparkleEye(leftX, eyeY, blinkProgress, false);
    drawSparkleEye(rightX, eyeY, 0, true);
  } else {
    drawSparkleEye(leftX, eyeY, blinkProgress, false);
    drawSparkleEye(rightX, eyeY, blinkProgress, false);
  }

  // Cute cat/bear mouth
  ctx.strokeStyle = '#FFE4EE';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'happy' || mood === 'taking_order') {
    ctx.fillStyle = '#FF8DB7';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.64, 20, 0, Math.PI);
    ctx.fill();
  } else if (mood === 'thinking') {
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.67, 8, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.arc(w * 0.455, h * 0.63, 12, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.545, h * 0.63, 12, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
}

export const RobotBarista3D: React.FC<RobotBarista3DProps> = ({
  mood = 'idle',
  speechText,
  onBaristaClick,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<BaristaMood>(mood);
  const actionTriggerRef = useRef<{ kind: 'wave' | 'brew' | 'spin' | 'reset'; ts: number }>({
    kind: 'wave',
    ts: 0,
  });
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [localMood, setLocalMood] = useState<BaristaMood>(mood);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    moodRef.current = mood;
    setLocalMood(mood);
  }, [mood]);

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
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 560, container.clientHeight || 540);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xFDF6FA, 0.032);

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 560) / (container.clientHeight || 540),
      0.1,
      50
    );
    camera.position.set(0.35, 2.35, 5.6);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.8;
    controls.maxDistance = 8.2;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(0, 1.55, 0);
    controls.update();

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xF5E9FF, 0xFADBD0, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xFFF6EE, 1.85);
    keyLight.position.set(4.5, 6.5, 5.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    const d = 3.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xF3B8FF, 1.1);
    rimLight.position.set(-4.5, 4.0, -4.0);
    scene.add(rimLight);

    // Materials (varied roughness & metalness)
    const cloudCeramicMat = new THREE.MeshPhysicalMaterial({
      color: 0xFFFDFE,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    const babyPinkMat = new THREE.MeshPhysicalMaterial({
      color: 0xF8B4CB,
      roughness: 0.26,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    });
    const lavenderMat = new THREE.MeshPhysicalMaterial({
      color: 0xCBB7EE,
      roughness: 0.32,
      metalness: 0.08,
      clearcoat: 0.65,
    });
    const pastelPeachMat = new THREE.MeshStandardMaterial({
      color: 0xFAD3BC,
      roughness: 0.48,
      metalness: 0.04,
    });
    const mochaApronMat = new THREE.MeshStandardMaterial({
      color: 0x6B4B48,
      roughness: 0.78,
      metalness: 0.02,
    });
    const roseGoldMat = new THREE.MeshStandardMaterial({
      color: 0xE6B098,
      roughness: 0.2,
      metalness: 0.88,
    });

    // Dynamic Visor CanvasTexture
    const visorCanvas = document.createElement('canvas');
    visorCanvas.width = 512;
    visorCanvas.height = 256;
    const visorCtx = visorCanvas.getContext('2d')!;
    drawVisorFace(visorCtx, 512, 256, 'idle', 0, 0);
    const visorTex = new THREE.CanvasTexture(visorCanvas);
    visorTex.colorSpace = THREE.SRGBColorSpace;
    visorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const visorMat = new THREE.MeshPhysicalMaterial({
      map: visorTex,
      emissiveMap: visorTex,
      emissive: new THREE.Color(0xFFFFFF),
      emissiveIntensity: 0.55,
      roughness: 0.1,
      metalness: 0.05,
      clearcoat: 1.0,
    });

    // Order Tablet Screen CanvasTexture (for taking orders!)
    const padCanvas = document.createElement('canvas');
    padCanvas.width = 256;
    padCanvas.height = 320;
    const padCtx = padCanvas.getContext('2d')!;
    padCtx.fillStyle = '#FFF5F9';
    padCtx.fillRect(0, 0, 256, 320);
    padCtx.fillStyle = '#E85D88';
    padCtx.fillRect(0, 0, 256, 52);
    padCtx.fillStyle = '#FFFFFF';
    padCtx.font = 'bold 20px sans-serif';
    padCtx.fillText('GULP & GIGGLE', 38, 33);
    padCtx.fillStyle = '#3B2B2A';
    padCtx.font = 'bold 16px sans-serif';
    padCtx.fillText('Order Ticket #104', 24, 92);
    padCtx.fillStyle = '#75605E';
    padCtx.font = '14px sans-serif';
    padCtx.fillText('• Pink Unicorn Latte', 24, 130);
    padCtx.fillText('• Oat Milk · 50% Sugar', 24, 158);
    padCtx.fillText('• Rose Cloud Foam', 24, 186);
    padCtx.fillStyle = '#E85D88';
    padCtx.fillRect(24, 232, 208, 46);
    padCtx.fillStyle = '#FFFFFF';
    padCtx.font = 'bold 16px sans-serif';
    padCtx.fillText('BREWING WITH LOVE', 36, 260);
    const padTex = new THREE.CanvasTexture(padCanvas);
    padTex.colorSpace = THREE.SRGBColorSpace;

    // Ground Contact Shadow Plane
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d')!;
    const radGrad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
    radGrad.addColorStop(0, 'rgba(84, 48, 62, 0.34)');
    radGrad.addColorStop(0.6, 'rgba(84, 48, 62, 0.12)');
    radGrad.addColorStop(1, 'rgba(84, 48, 62, 0)');
    sCtx.fillStyle = radGrad;
    sCtx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.01;
    scene.add(contactShadow);

    // Pedestal Stage (y = 0)
    const stageGroup = new THREE.Group();
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.58, 0.16, 48),
      new THREE.MeshStandardMaterial({ color: 0xF7ECEF, roughness: 0.65, metalness: 0.04 })
    );
    baseDisc.position.y = 0.08;
    baseDisc.receiveShadow = true;
    stageGroup.add(baseDisc);

    const pinkTrimRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.46, 0.045, 16, 64),
      babyPinkMat
    );
    pinkTrimRing.rotation.x = Math.PI / 2;
    pinkTrimRing.position.y = 0.16;
    stageGroup.add(pinkTrimRing);
    scene.add(stageGroup);

    // Master Barista Group (grounded at y = 0.16)
    const baristaGroup = new THREE.Group();
    baristaGroup.position.y = 0.16;
    scene.add(baristaGroup);

    // 1. Boots (grounded flush on pedestal)
    const bootGeo = new THREE.CapsuleGeometry(0.22, 0.18, 12, 20);
    const leftBoot = new THREE.Mesh(bootGeo, lavenderMat);
    leftBoot.position.set(-0.32, 0.22, 0.06);
    leftBoot.rotation.x = Math.PI / 2;
    leftBoot.castShadow = true;
    const rightBoot = leftBoot.clone();
    rightBoot.position.x = 0.32;
    baristaGroup.add(leftBoot, rightBoot);

    // 2. Chubby Lathe Torso
    const torsoPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.42, 0.02),
      new THREE.Vector2(0.68, 0.28),
      new THREE.Vector2(0.76, 0.62),
      new THREE.Vector2(0.68, 1.02),
      new THREE.Vector2(0.48, 1.24),
      new THREE.Vector2(0.24, 1.32),
      new THREE.Vector2(0.0, 1.32),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPoints, 40);
    const torsoMesh = new THREE.Mesh(torsoGeo, cloudCeramicMat);
    torsoMesh.position.y = 0.34;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    baristaGroup.add(torsoMesh);

    // 3. Baby-Pink Collar & Waist Trim
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 16, 40), babyPinkMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 1.62;
    baristaGroup.add(collarRing);

    const waistRibbon = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.045, 16, 48), babyPinkMat);
    waistRibbon.rotation.x = Math.PI / 2;
    waistRibbon.position.y = 0.94;
    baristaGroup.add(waistRibbon);

    // 4. Barista Apron (curved front shield + heart pocket badge)
    const apronMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.72, 0.72, 32, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      mochaApronMat
    );
    apronMesh.position.y = 0.88;
    apronMesh.castShadow = true;
    baristaGroup.add(apronMesh);

    const pocketBadge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.04), pastelPeachMat);
    pocketBadge.position.set(0, 0.88, 0.75);
    baristaGroup.add(pocketBadge);

    const heartBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 1), roseGoldMat);
    heartBadge.position.set(0, 1.12, 0.77);
    heartBadge.scale.set(1.1, 1.0, 0.5);
    baristaGroup.add(heartBadge);

    // 5. Espresso Steamer Backpack
    const backpackGroup = new THREE.Group();
    backpackGroup.position.set(0, 0.98, -0.74);
    const boilerTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.36, 12, 24), pastelPeachMat);
    boilerTank.castShadow = true;
    backpackGroup.add(boilerTank);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 24), roseGoldMat);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0, 0.14, -0.28);
    backpackGroup.add(gauge);
    baristaGroup.add(backpackGroup);

    // 6. Head Group (articulated for pointer tracking & nodding)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.72, 0);
    baristaGroup.add(headGroup);

    const headDome = new THREE.Mesh(new THREE.SphereGeometry(0.82, 40, 32), cloudCeramicMat);
    headDome.scale.set(1.12, 0.92, 0.96);
    headDome.position.y = 0.58;
    headDome.castShadow = true;
    headGroup.add(headDome);

    // Pink Helmet Crest Band
    const helmetBand = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.065, 16, 48), babyPinkMat);
    helmetBand.position.set(0, 0.58, 0.02);
    helmetBand.scale.set(1.06, 0.9, 1);
    headGroup.add(helmetBand);

    // Curved Visor Face Screen
    const visorMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.79, 40, 28, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.27, Math.PI * 0.46),
      visorMat
    );
    visorMesh.scale.set(1.13, 0.93, 1.02);
    visorMesh.position.set(0, 0.58, 0.05);
    visorMesh.rotation.y = Math.PI * 0.5;
    headGroup.add(visorMesh);

    // Iridescent Unicorn Horn (Lathe spiral cone)
    const hornPts = [
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.11, 0.16),
      new THREE.Vector2(0.08, 0.34),
      new THREE.Vector2(0.04, 0.52),
      new THREE.Vector2(0.0, 0.68),
    ];
    const hornGeo = new THREE.LatheGeometry(hornPts, 24);
    const hornMesh = new THREE.Mesh(
      hornGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xE5C6FF,
        roughness: 0.16,
        metalness: 0.35,
        iridescence: 1.0,
        clearcoat: 1.0,
      })
    );
    hornMesh.position.set(0, 1.28, 0.24);
    hornMesh.rotation.x = 0.25;
    hornMesh.castShadow = true;
    headGroup.add(hornMesh);

    // Horn spiral gold rings
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.11 - i * 0.025, 0.015, 10, 24),
        roseGoldMat
      );
      ring.rotation.x = Math.PI / 2 + 0.25;
      ring.position.set(0, 1.36 + i * 0.14, 0.26 + i * 0.035);
      headGroup.add(ring);
    }

    // Twin Plush Ears (ExtrudeGeometry)
    const earShape = new THREE.Shape();
    earShape.moveTo(-0.16, 0);
    earShape.quadraticCurveTo(-0.2, 0.32, 0, 0.42);
    earShape.quadraticCurveTo(0.2, 0.32, 0.16, 0);
    earShape.closePath();

    const earGeo = new THREE.ExtrudeGeometry(earShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    earGeo.center();

    const leftEar = new THREE.Mesh(earGeo, babyPinkMat);
    leftEar.position.set(-0.62, 1.26, 0.04);
    leftEar.rotation.z = 0.42;
    leftEar.castShadow = true;

    const rightEar = new THREE.Mesh(earGeo, babyPinkMat);
    rightEar.position.set(0.62, 1.26, 0.04);
    rightEar.rotation.z = -0.42;
    rightEar.castShadow = true;

    const innerEarGeo = earGeo.clone();
    innerEarGeo.scale(0.62, 0.65, 0.65);
    const leftInner = new THREE.Mesh(innerEarGeo, pastelPeachMat);
    leftInner.position.set(0, 0, 0.045);
    leftEar.add(leftInner);
    const rightInner = new THREE.Mesh(innerEarGeo, pastelPeachMat);
    rightInner.position.set(0, 0, 0.045);
    rightEar.add(rightInner);

    headGroup.add(leftEar, rightEar);

    // 7. Left Arm (Waves & Holds Order Tablet!)
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.82, 1.38, 0.06);
    baristaGroup.add(leftArmPivot);

    const armCapsule = new THREE.CapsuleGeometry(0.14, 0.38, 10, 20);
    const leftArmMesh = new THREE.Mesh(armCapsule, cloudCeramicMat);
    leftArmMesh.position.set(-0.1, -0.24, 0.06);
    leftArmMesh.rotation.z = -0.35;
    leftArmMesh.castShadow = true;
    leftArmPivot.add(leftArmMesh);

    const leftMitten = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), babyPinkMat);
    leftMitten.position.set(-0.22, -0.48, 0.14);
    leftArmPivot.add(leftMitten);

    // Order-taking Digital Pad in Left Hand
    const tabletGroup = new THREE.Group();
    tabletGroup.position.set(-0.26, -0.44, 0.28);
    tabletGroup.rotation.set(-0.4, 0.35, 0.1);
    const tabletFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.04), roseGoldMat);
    const tabletScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.46),
      new THREE.MeshBasicMaterial({ map: padTex })
    );
    tabletScreen.position.z = 0.022;
    tabletGroup.add(tabletFrame, tabletScreen);
    leftArmPivot.add(tabletGroup);

    // 8. Right Arm (Holds Steaming Pink Unicorn Latte Cup!)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.82, 1.38, 0.06);
    baristaGroup.add(rightArmPivot);

    const rightArmMesh = new THREE.Mesh(armCapsule, cloudCeramicMat);
    rightArmMesh.position.set(0.1, -0.24, 0.08);
    rightArmMesh.rotation.z = 0.35;
    rightArmMesh.castShadow = true;
    rightArmPivot.add(rightArmMesh);

    const rightMitten = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), babyPinkMat);
    rightMitten.position.set(0.22, -0.46, 0.18);
    rightArmPivot.add(rightMitten);

    // Porcelain Latte Cup in Right Hand
    const cupGroup = new THREE.Group();
    cupGroup.position.set(0.24, -0.38, 0.32);
    const cupBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 0.28, 24),
      cloudCeramicMat
    );
    cupBody.castShadow = true;
    const cupCrema = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.165, 0.03, 24),
      babyPinkMat
    );
    cupCrema.position.y = 0.135;
    const cupSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.172, 0.158, 0.12, 24),
      lavenderMat
    );
    cupGroup.add(cupBody, cupCrema, cupSleeve);
    rightArmPivot.add(cupGroup);

    // 9. Rising Steam Puffs above Cup
    const steamCount = 6;
    const steamMeshes: THREE.Mesh[] = [];
    const steamGeo = new THREE.SphereGeometry(0.055, 12, 12);
    for (let i = 0; i < steamCount; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xFFFFFF,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(steamGeo, sMat);
      puff.userData.phase = (i / steamCount) * Math.PI * 2;
      cupGroup.add(puff);
      steamMeshes.push(puff);
    }

    // 10. Orbiting Magical Pastel Sparkles (InstancedMesh)
    const sparkleCount = 28;
    const sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
    const sparkleMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      emissive: 0xF9A8D4,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const sparkleInstanced = new THREE.InstancedMesh(sparkleGeo, sparkleMat, sparkleCount);
    sparkleInstanced.frustumCulled = false;
    const dummy = new THREE.Object3D();
    const sparkleMeta = Array.from({ length: sparkleCount }, (_, i) => ({
      radius: 1.55 + (i % 5) * 0.22,
      speed: 0.28 + (i % 4) * 0.09,
      yBase: 0.5 + (i % 7) * 0.36,
      phase: (i / sparkleCount) * Math.PI * 2,
      color: new THREE.Color(i % 3 === 0 ? 0xF9A8D4 : i % 3 === 1 ? 0xD8B4FE : 0xFDE68A),
    }));
    sparkleMeta.forEach((m, i) => sparkleInstanced.setColorAt(i, m.color));
    if (sparkleInstanced.instanceColor) sparkleInstanced.instanceColor.needsUpdate = true;
    scene.add(sparkleInstanced);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer tracking for cute head gaze
    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onClickCanvas = () => {
      actionTriggerRef.current = { kind: 'wave', ts: performance.now() };
      setLocalMood('waving');
      onBaristaClick?.();
    };
    renderer.domElement.addEventListener('click', onClickCanvas);

    // Resize Observer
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
    let spinOffset = 0;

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
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      const trigger = actionTriggerRef.current;
      const sinceTrigger = (performance.now() - trigger.ts) / 1000;
      const activeMood: BaristaMood =
        sinceTrigger < 2.2 && trigger.ts > 0
          ? trigger.kind === 'brew'
            ? 'happy'
            : 'waving'
          : moodRef.current;

      // Gentle breathing bob
      baristaGroup.position.y = 0.16 + Math.sin(elapsed * 2.1) * 0.035;

      // Head tracks pointer gently
      const targetHeadY = THREE.MathUtils.clamp(pointer.x * 0.38, -0.42, 0.42);
      const targetHeadX = THREE.MathUtils.clamp(-pointer.y * 0.2, -0.22, 0.22);
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 6, delta);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadX, 6, delta);

      // Spin 360 if triggered
      if (trigger.kind === 'spin' && sinceTrigger < 1.4 && trigger.ts > 0) {
        spinOffset = THREE.MathUtils.damp(spinOffset, Math.PI * 2, 5, delta);
        baristaGroup.rotation.y = spinOffset;
      } else {
        spinOffset = 0;
        baristaGroup.rotation.y = THREE.MathUtils.damp(
          baristaGroup.rotation.y,
          Math.sin(elapsed * 0.7) * 0.08,
          4,
          delta
        );
      }

      // Arms animation (wave or brew stir)
      const waveBoost = activeMood === 'waving' ? Math.sin(elapsed * 10) * 0.35 : Math.sin(elapsed * 2) * 0.06;
      leftArmPivot.rotation.z = THREE.MathUtils.damp(
        leftArmPivot.rotation.z,
        activeMood === 'waving' ? -0.95 + waveBoost : -0.15 + waveBoost,
        8,
        delta
      );

      const brewTilt = activeMood === 'happy' || activeMood === 'taking_order' ? -0.3 + Math.sin(elapsed * 6) * 0.12 : 0;
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, brewTilt, 7, delta);

      // Steam puffs animation
      for (const puff of steamMeshes) {
        const t = ((elapsed * 0.65 + puff.userData.phase) % (Math.PI * 2)) / (Math.PI * 2);
        puff.position.y = 0.18 + t * 0.48;
        puff.position.x = Math.sin(t * 6 + puff.userData.phase) * 0.05;
        const scale = 0.6 + t * 0.9;
        puff.scale.setScalar(scale);
        (puff.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.48;
      }

      // Orbiting sparkles animation
      for (let i = 0; i < sparkleCount; i++) {
        const m = sparkleMeta[i];
        const angle = elapsed * m.speed + m.phase;
        dummy.position.set(
          Math.cos(angle) * m.radius,
          m.yBase + Math.sin(elapsed * 1.6 + m.phase) * 0.22,
          Math.sin(angle) * m.radius
        );
        dummy.rotation.y = elapsed * 1.5 + m.phase;
        dummy.scale.setScalar(0.7 + Math.sin(elapsed * 3 + m.phase) * 0.35);
        dummy.updateMatrix();
        sparkleInstanced.setMatrixAt(i, dummy.matrix);
      }
      sparkleInstanced.instanceMatrix.needsUpdate = true;

      // Update Visor OLED Face
      const blinkCycle = elapsed % 3.8;
      const blinkProgress = blinkCycle > 3.62 ? Math.sin(((blinkCycle - 3.62) / 0.18) * Math.PI) : 0;
      drawVisorFace(visorCtx, 512, 256, activeMood, blinkProgress, elapsed);
      visorTex.needsUpdate = true;

      // Camera reset smoothly if requested
      if (trigger.kind === 'reset' && sinceTrigger < 0.8 && trigger.ts > 0) {
        _vec3.set(0.35, 2.35, 5.6);
        camera.position.lerp(_vec3, 0.12);
        controls.target.set(0, 1.55, 0);
      }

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
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onClickCanvas);
      controls.dispose();
      visorTex.dispose();
      padTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
    };
  }, [onBaristaClick]);

  const triggerAction = (kind: 'wave' | 'brew' | 'spin' | 'reset', nextMood: BaristaMood) => {
    actionTriggerRef.current = { kind, ts: performance.now() };
    setLocalMood(nextMood);
  };

  return (
    <div className={`relative w-full h-full min-h-[460px] lg:min-h-[560px] rounded-3xl overflow-hidden border border-[#3B2B2A]/10 bg-gradient-to-b from-[#FFF9FC] via-[#F9EFF8] to-[#FFF2EA] ${className}`}>
      {/* Dedicated WebGL Mount Container */}
      {webglError ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
          <Sparkles className="w-10 h-10 text-[#E85D88] mb-3" />
          <p className="font-display text-xl font-semibold text-[#3B2B2A]">Mochi-Bot Barista</p>
          <p className="text-sm text-[#75605E] mt-1">Interactive viewport requires WebGL2 support.</p>
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full min-h-[460px] lg:min-h-[560px]" />
      )}

      {/* Top-Left Minimal Barista Label & Order Speech Bubble */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-col items-start gap-2">
        <div className="bg-white/95 border border-[#3B2B2A]/10 rounded-2xl px-3.5 py-2 shadow-sm max-w-xs">
          <p className="text-xs font-semibold text-[#3B2B2A]">
            Mochi-Bot Barista · Drag to Rotate 360°
          </p>
          <p className="text-xs text-[#75605E] mt-0.5 leading-relaxed">
            {speechText ||
              (localMood === 'taking_order'
                ? 'Ready to take your customized drink order in PKR!'
                : 'Tap me or ask our AI Barista below to craft your dream drink.')}
          </p>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center z-10 max-w-[94%]">
        <button
          type="button"
          onClick={() => setControlsCollapsed((c) => !c)}
          className="mb-1.5 px-3 py-1 rounded-t-xl bg-white/95 border border-[#3B2B2A]/10 text-[11px] font-medium text-[#75605E] hover:text-[#3B2B2A] flex items-center gap-1 shadow-sm whitespace-nowrap"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Barista Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!controlsCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 rounded-2xl bg-white/95 border border-[#3B2B2A]/10 shadow-md">
            <button
              type="button"
              onClick={() => triggerAction('wave', 'waving')}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#FCE7F3] text-[#9D174D] hover:bg-[#FBCFE8] transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Wave Hello</span>
            </button>
            <button
              type="button"
              onClick={() => triggerAction('brew', 'taking_order')}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#EDE9FE] text-[#5B21B6] hover:bg-[#DDD6FE] transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Take Order</span>
            </button>
            <button
              type="button"
              onClick={() => triggerAction('spin', 'happy')}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#FFEDD5] text-[#9A3412] hover:bg-[#FED7AA] transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Magic Spin</span>
            </button>
            <button
              type="button"
              onClick={() => triggerAction('reset', 'idle')}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#F5F0F2] text-[#3B2B2A] hover:bg-[#EADFE4] transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset View</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

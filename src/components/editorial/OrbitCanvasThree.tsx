import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitZoneItem } from '@/src/lib/editorialContent';

interface OrbitCanvasThreeProps {
  zones: OrbitZoneItem[];
  onSelectZone: (zone: OrbitZoneItem) => void;
  manualAngleOffsetRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  onWebGLFail: () => void;
}

function createArchitecturalFaceTexture(zone: OrbitZoneItem, faceIndex: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const isLight = faceIndex % 2 === 1;
  const bg = isLight ? '#FBF3EC' : '#121212';
  const fg = isLight ? '#0A0A0A' : '#FBF3EC';
  const muted = isLight ? 'rgba(10,10,10,0.22)' : 'rgba(251,243,236,0.18)';
  const subtle = isLight ? 'rgba(10,10,10,0.08)' : 'rgba(251,243,236,0.07)';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural blueprint grid
  ctx.strokeStyle = subtle;
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = step; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Outer blueprint frame
  ctx.strokeStyle = muted;
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, size - 48, size - 48);

  // Architectural floor-plan motif unique per face
  ctx.strokeStyle = muted;
  ctx.lineWidth = 2;
  if (zone.id === 'main-building') {
    ctx.strokeRect(64, 96, 384, 240);
    ctx.beginPath();
    ctx.moveTo(192, 96);
    ctx.lineTo(192, 336);
    ctx.moveTo(320, 96);
    ctx.lineTo(320, 336);
    ctx.moveTo(64, 216);
    ctx.lineTo(448, 216);
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.fillRect(198, 222, 116, 108);
  } else if (zone.id === 'labs-workshops') {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.strokeRect(72 + c * 130, 100 + r * 82, 104, 56);
      }
    }
  } else if (zone.id === 'classrooms') {
    for (let r = 0; r < 4; r++) {
      ctx.beginPath();
      ctx.moveTo(76, 128 + r * 54);
      ctx.lineTo(436, 128 + r * 54);
      ctx.stroke();
    }
    ctx.strokeRect(180, 356, 152, 38);
  } else if (zone.id === 'library-startup') {
    ctx.beginPath();
    ctx.arc(256, 232, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 232, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(148, 232);
    ctx.lineTo(364, 232);
    ctx.moveTo(256, 124);
    ctx.lineTo(256, 340);
    ctx.stroke();
  } else {
    ctx.strokeRect(76, 116, 360, 220);
    ctx.beginPath();
    ctx.moveTo(256, 116);
    ctx.lineTo(256, 336);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 226, 48, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crisp editorial code & zone stamp
  ctx.fillStyle = fg;
  ctx.font = '700 84px "Courier Prime", monospace';
  ctx.fillText(zone.faceCode, 48, 122);

  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.72)' : 'rgba(251,243,236,0.78)';
  ctx.font = '500 22px "DM Sans", sans-serif';
  ctx.fillText(zone.label, 48, size - 56);

  ctx.font = '400 18px "JetBrains Mono", monospace';
  ctx.fillStyle = muted;
  ctx.fillText(zone.sampleRoomId, size - 156, 72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function OrbitCanvasThree({
  zones,
  onSelectZone,
  manualAngleOffsetRef,
  reducedMotion,
  onWebGLFail,
}: OrbitCanvasThreeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onSelectRef = useRef(onSelectZone);
  onSelectRef.current = onSelectZone;

  useEffect(() => {
    const container = containerRef.current;
    const canvasHost = canvasHostRef.current;
    if (!container || !canvasHost) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      onWebGLFail();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    canvasHost.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      36,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      100,
    );
    camera.position.set(0, 3.2, 11.4);
    camera.lookAt(0, -0.1, 0);

    // Subtle monochrome studio lighting
    scene.add(new THREE.AmbientLight(0xfbf3ec, 0.85));
    const key = new THREE.DirectionalLight(0xfbf3ec, 1.45);
    key.position.set(6, 9, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xd4d0c8, 0.65);
    rim.position.set(-7, 2, -6);
    scene.add(rim);

    // Concentric hairline elliptical orbital rings on XZ plane
    const ringRadii = [3.1, 4.1, 5.2, 6.2];
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    ringRadii.forEach((r, idx) => {
      const segs = 128;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * r, -0.55, Math.sin(theta) * r * 0.68));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({
        color: 0xfbf3ec,
        transparent: true,
        opacity: idx === 1 ? 0.16 : 0.08,
      });
      scene.add(new THREE.Line(g, m));
      disposableGeometries.push(g);
      disposableMaterials.push(m);
    });

    // Minimal central folded dispatch / architectural core sculpture
    const coreGroup = new THREE.Group();
    const coreGeo = new THREE.OctahedronGeometry(0.95, 0);
    const coreEdgeGeo = new THREE.EdgesGeometry(coreGeo);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x161616,
      roughness: 0.35,
      metalness: 0.55,
      flatShading: true,
    });
    const coreWireMat = new THREE.LineBasicMaterial({
      color: 0xfbf3ec,
      transparent: true,
      opacity: 0.62,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.scale.set(1.15, 0.72, 1.15);
    const coreWire = new THREE.LineSegments(coreEdgeGeo, coreWireMat);
    coreWire.scale.copy(coreMesh.scale);
    coreGroup.add(coreMesh, coreWire);
    coreGroup.position.set(0, 0.35, 0);
    scene.add(coreGroup);
    disposableGeometries.push(coreGeo, coreEdgeGeo);
    disposableMaterials.push(coreMat, coreWireMat);

    // 5 orbiting architectural cubes with procedural MITS blueprint textures
    const prismGeo = new THREE.BoxGeometry(1.42, 1.42, 1.42);
    const prismEdgeGeo = new THREE.EdgesGeometry(prismGeo);
    const prismEdgeMat = new THREE.LineBasicMaterial({
      color: 0xfbf3ec,
      transparent: true,
      opacity: 0.28,
    });
    disposableGeometries.push(prismGeo, prismEdgeGeo);
    disposableMaterials.push(prismEdgeMat);

    interface OrbitNode {
      zone: OrbitZoneItem;
      group: THREE.Group;
      mesh: THREE.Mesh;
      baseAngle: number;
      yOffset: number;
      spinSpeed: number;
    }

    const orbitNodes: OrbitNode[] = zones.map((zone, i) => {
      const group = new THREE.Group();
      const faceMats = Array.from({ length: 6 }, (_, fIdx) => {
        const tex = createArchitecturalFaceTexture(zone, fIdx);
        disposableTextures.push(tex);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.42,
          metalness: 0.12,
        });
        disposableMaterials.push(mat);
        return mat;
      });
      const mesh = new THREE.Mesh(prismGeo, faceMats);
      mesh.userData = { zoneIndex: i };
      const edges = new THREE.LineSegments(prismEdgeGeo, prismEdgeMat);
      group.add(mesh, edges);
      group.rotation.set(0.28 + (i % 2) * 0.18, i * 0.8, (i % 3 - 1) * 0.1);
      scene.add(group);
      return {
        zone,
        group,
        mesh,
        baseAngle: (i / zones.length) * Math.PI * 2 + 0.35,
        yOffset: (i % 2 === 0 ? 0.38 : -0.25),
        spinSpeed: 0.18 + (i % 3) * 0.05,
      };
    });

    // Raycasting + drag / hold-to-rotate state
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let movedDist = 0;
    let lastX = 0;
    let dragVelocity = 0;
    let hoveredIndex = -1;
    let orbitAngle = 0;
    let inView = true;

    const getCanvasRect = () => renderer.domElement.getBoundingClientRect();

    const hitTest = (clientX: number, clientY: number): number => {
      const rect = getCanvasRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(
        orbitNodes.map((n) => n.mesh),
        false,
      );
      if (hits.length > 0 && typeof hits[0].object.userData.zoneIndex === 'number') {
        return hits[0].object.userData.zoneIndex as number;
      }
      return -1;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      lastX = e.clientX;
      movedDist = 0;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        movedDist += Math.hypot(dx, e.clientY - pointerDownY);
        lastX = e.clientX;
        orbitAngle += dx * 0.0065;
        dragVelocity = dx * 0.003;
      } else {
        hoveredIndex = hitTest(e.clientX, e.clientY);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      if (movedDist < 7) {
        const hitIdx = hitTest(e.clientX, e.clientY);
        if (hitIdx >= 0) {
          onSelectRef.current(orbitNodes[hitIdx].zone);
        }
      }
    };

    const onPointerLeave = () => {
      hoveredIndex = -1;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    // Pre-allocated vector for 2D hanging-label projection
    const projected = new THREE.Vector3();
    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!inView) return;

      if (!isDragging && !reducedMotion) {
        orbitAngle += dt * 0.14;
      }
      if (!isDragging) {
        orbitAngle += dragVelocity;
        dragVelocity *= 0.92;
      }

      const effectiveAngle = orbitAngle + manualAngleOffsetRef.current;

      // Subtle core float
      coreGroup.rotation.y = effectiveAngle * 0.65;
      coreGroup.rotation.x = reducedMotion ? 0.25 : Math.sin(now * 0.0007) * 0.18 + 0.15;

      const w = container.clientWidth;
      const h = container.clientHeight;
      const rx = w < 640 ? 3.2 : 4.25;
      const rz = w < 640 ? 2.3 : 2.9;

      orbitNodes.forEach((node, i) => {
        const theta = node.baseAngle + effectiveAngle;
        const bob = reducedMotion ? 0 : Math.sin(now * 0.001 + i * 1.4) * 0.14;
        node.group.position.set(Math.cos(theta) * rx, node.yOffset + bob, Math.sin(theta) * rz);

        if (!reducedMotion) {
          node.group.rotation.y += dt * (hoveredIndex === i ? 0.85 : node.spinSpeed);
          node.group.rotation.x += dt * 0.08;
        }

        const targetScale = hoveredIndex === i ? 1.12 : 1;
        node.group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.12);

        // Project anchor point just beneath the prism onto DOM overlay button
        const labelEl = labelRefs.current[i];
        if (labelEl) {
          projected.set(node.group.position.x, node.group.position.y - 0.95, node.group.position.z);
          projected.project(camera);
          const xPx = (projected.x * 0.5 + 0.5) * w;
          const yPx = (-projected.y * 0.5 + 0.5) * h;
          const depthOpacity = projected.z < 1 ? Math.max(0.55, Math.min(1, (1 - (node.group.position.z + rz) / (rz * 2)) * 0.35 + 0.65)) : 0;
          labelEl.style.transform = `translate(${xPx.toFixed(1)}px, ${yPx.toFixed(1)}px) translate(-50%, 0)`;
          labelEl.style.opacity = depthOpacity.toFixed(2);
          labelEl.style.zIndex = `${Math.round((node.group.position.z + 5) * 10)}`;
        }
      });

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === canvasHost) {
        canvasHost.removeChild(renderer.domElement);
      }
    };
  }, [zones, manualAngleOffsetRef, reducedMotion, onWebGLFail]);

  return (
    <div ref={containerRef} data-cursor="drag" className="relative w-full h-[460px] sm:h-[540px] md:h-[580px] select-none touch-pan-y">
      {/* Dedicated empty host so Three.js owns its DOM exclusively */}
      <div ref={canvasHostRef} className="absolute inset-0" />
      {/* Hanging vertical wires + crisp off-white label tags projected in real time */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {zones.map((zone, idx) => (
          <button
            key={zone.id}
            ref={(el) => {
              labelRefs.current[idx] = el;
            }}
            type="button"
            onClick={() => onSelectZone(zone)}
            style={{ position: 'absolute', left: 0, top: 0, willChange: 'transform' }}
            className="pointer-events-auto editorial-focus flex flex-col items-center group focus-visible:ring-[#FBF3EC]"
          >
            <span className="block w-px h-7 bg-[#FBF3EC]/45 group-hover:h-9 transition-all duration-200" />
            <span className="px-2.5 py-1 bg-[#FBF3EC] text-[#0A0A0A] font-mono-tabular text-[10px] font-semibold tracking-[0.08em] whitespace-nowrap border border-[#FBF3EC] group-hover:bg-[#0A0A0A] group-hover:text-[#FBF3EC] transition-colors duration-200">
              {zone.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface ThreeFinancialSceneProps {
  healthScore?: number;
  profitMargin?: number;
  className?: string;
}

const _dummyObj = new THREE.Object3D();
const _targetColor = new THREE.Color();

function createSymbolTexture(symbol: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = fgHex;
    ctx.font = '700 56px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, 64, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function ThreeFinancialScene({
  healthScore = 82,
  profitMargin = 28,
  className = '',
}: ThreeFinancialSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const metricsRef = useRef({ healthScore, profitMargin });
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    metricsRef.current = { healthScore, profitMargin };
  }, [healthScore, profitMargin]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Detect software WebGL cleanly without altering scene objects
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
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
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050816, 0.045);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.55, 6.2);

    // Studio environment reflection for metallic & glass PBR surfaces
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Three-point warm/cool studio lighting rig
    const keyLight = new THREE.DirectionalLight(0x7dd3fc, 2.2);
    keyLight.position.set(4.5, 5, 4);
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight(0x38bdf8, 0x312e81, 0.9);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xa855f7, 3.2, 16);
    rimLight.position.set(-4, -2.5, -2.5);
    scene.add(rimLight);

    // Composite multi-part 3D Financial Core Group
    const heroGroup = new THREE.Group();
    scene.add(heroGroup);

    const disposables: Array<{ dispose: () => void }> = [envTex];

    // 1. Inner glowing sapphire core sphere
    const coreGeo = new THREE.IcosahedronGeometry(1.05, 2);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.75,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      wireframe: false,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    heroGroup.add(coreMesh);
    disposables.push(coreGeo, coreMat);

    // 2. Outer geodesic wireframe lattice shell
    const cageGeo = new THREE.IcosahedronGeometry(1.28, 1);
    const cageEdges = new THREE.EdgesGeometry(cageGeo);
    const cageMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    const cageMesh = new THREE.LineSegments(cageEdges, cageMat);
    heroGroup.add(cageMesh);
    disposables.push(cageGeo, cageEdges, cageMat);

    // 3. Brushed titanium equatorial gyroscope ring
    const ring1Geo = new THREE.TorusGeometry(1.78, 0.055, 20, 96);
    const ring1Mat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.94,
      roughness: 0.18,
      anisotropy: 0.8,
      clearcoat: 0.5,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI * 0.38;
    heroGroup.add(ring1);
    disposables.push(ring1Geo, ring1Mat);

    // 4. Anodized violet orbital data ring
    const ring2Geo = new THREE.TorusGeometry(2.15, 0.04, 16, 96);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.55,
      metalness: 0.8,
      roughness: 0.24,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI * 0.28;
    ring2.rotation.y = Math.PI * 0.25;
    heroGroup.add(ring2);
    disposables.push(ring2Geo, ring2Mat);

    // 5. Cyan precision arc
    const ring3Geo = new THREE.TorusGeometry(2.45, 0.025, 12, 80, Math.PI * 1.45);
    const ring3Mat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      metalness: 0.75,
      roughness: 0.2,
    });
    const ring3 = new THREE.Mesh(ring3Geo, ring3Mat);
    ring3.rotation.z = Math.PI * 0.2;
    heroGroup.add(ring3);
    disposables.push(ring3Geo, ring3Mat);

    // 6. Four orbiting financial symbol medallions ($, %, €, ▲)
    const symbolGroup = new THREE.Group();
    heroGroup.add(symbolGroup);
    const coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.07, 24);
    coinGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.22,
    });
    disposables.push(coinGeo, rimMat);

    const symbols = [
      { char: '$', bg: '#082f49', fg: '#38bdf8' },
      { char: '%', bg: '#2e1065', fg: '#c084fc' },
      { char: '€', bg: '#064e3b', fg: '#34d399' },
      { char: '▲', bg: '#1e1b4b', fg: '#22d3ee' },
    ];

    const medallions: THREE.Mesh[] = [];
    symbols.forEach((sym, i) => {
      const tex = createSymbolTexture(sym.char, sym.bg, sym.fg);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(sym.fg),
        emissiveIntensity: 0.22,
        metalness: 0.35,
        roughness: 0.3,
      });
      const medallion = new THREE.Mesh(coinGeo, [rimMat, faceMat, faceMat]);
      const angle = (i / symbols.length) * Math.PI * 2;
      medallion.position.set(Math.cos(angle) * 2.55, Math.sin(angle) * 0.55, Math.sin(angle) * 2.55);
      symbolGroup.add(medallion);
      medallions.push(medallion);
      disposables.push(tex, faceMat);
    });

    // 7. Four 3D financial growth bars orbiting the base
    const barsGroup = new THREE.Group();
    heroGroup.add(barsGroup);
    const barGeo = new THREE.BoxGeometry(0.16, 1, 0.16);
    const barMat = new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.2,
      clearcoat: 0.8,
    });
    disposables.push(barGeo, barMat);
    const bars: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(barGeo, barMat);
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      b.position.set(Math.cos(a) * 1.9, -1.15, Math.sin(a) * 1.9);
      b.scale.y = 0.35 + i * 0.18;
      barsGroup.add(b);
      bars.push(b);
    }

    // 8. Instanced glowing particle constellation (140 nodes)
    const particleCount = 140;
    const partGeo = new THREE.OctahedronGeometry(0.038, 0);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particleMesh = new THREE.InstancedMesh(partGeo, partMat, particleCount);
    const particleAngles: Array<{ theta: number; phi: number; radius: number; speed: number }> = [];

    for (let i = 0; i < particleCount; i++) {
      const theta = (i / particleCount) * Math.PI * 2 + (i % 7) * 0.4;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / particleCount);
      const radius = 2.75 + (i % 5) * 0.38;
      const speed = 0.12 + (i % 4) * 0.05;
      particleAngles.push({ theta, phi, radius, speed });

      _dummyObj.position.set(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi) * 0.72,
        radius * Math.sin(phi) * Math.sin(theta)
      );
      _dummyObj.scale.setScalar(0.6 + (i % 3) * 0.35);
      _dummyObj.updateMatrix();
      particleMesh.setMatrixAt(i, _dummyObj.matrix);

      _targetColor.setHex(i % 3 === 0 ? 0xa855f7 : i % 2 === 0 ? 0x22d3ee : 0x38bdf8);
      particleMesh.setColorAt(i, _targetColor);
    }
    particleMesh.instanceMatrix.needsUpdate = true;
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
    particleMesh.computeBoundingSphere();
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);
    disposables.push(partGeo, partMat);

    // Subtle pointer parallax tracking
    const pointer = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    container.addEventListener('pointermove', handlePointerMove, { passive: true });

    // Resize observer
    const handleResize = () => {
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // WebGL context loss safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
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

    function renderFrame() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        coreMesh.rotation.y += delta * 0.35;
        coreMesh.rotation.x = Math.sin(elapsed * 0.5) * 0.16;

        cageMesh.rotation.y -= delta * 0.22;
        cageMesh.rotation.z += delta * 0.12;

        ring1.rotation.z += delta * 0.42;
        ring2.rotation.z -= delta * 0.32;
        ring3.rotation.y += delta * 0.5;

        symbolGroup.rotation.y += delta * 0.28;
        medallions.forEach((m, idx) => {
          m.lookAt(camera.position);
          m.position.y = Math.sin(elapsed * 1.4 + idx * 1.5) * 0.45;
        });

        const scoreNorm = Math.max(0.25, metricsRef.current.healthScore / 100);
        barsGroup.rotation.y -= delta * 0.18;
        bars.forEach((b, idx) => {
          const targetH = (0.38 + idx * 0.16) * scoreNorm + Math.sin(elapsed * 2 + idx) * 0.08;
          b.scale.y = THREE.MathUtils.damp(b.scale.y, targetH, 5, delta);
        });

        for (let i = 0; i < particleCount; i++) {
          const p = particleAngles[i];
          const a = p.theta + elapsed * p.speed;
          _dummyObj.position.set(
            p.radius * Math.sin(p.phi) * Math.cos(a),
            p.radius * Math.cos(p.phi) * 0.72 + Math.sin(elapsed + i) * 0.08,
            p.radius * Math.sin(p.phi) * Math.sin(a)
          );
          _dummyObj.rotation.set(elapsed * 0.6, a, 0);
          _dummyObj.scale.setScalar(0.6 + (i % 3) * 0.3);
          _dummyObj.updateMatrix();
          particleMesh.setMatrixAt(i, _dummyObj.matrix);
        }
        particleMesh.instanceMatrix.needsUpdate = true;
      }

      heroGroup.rotation.y = THREE.MathUtils.damp(heroGroup.rotation.y, pointer.x * 0.35, 4, delta);
      heroGroup.rotation.x = THREE.MathUtils.damp(heroGroup.rotation.x, pointer.y * 0.2, 4, delta);

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(renderFrame);
      } else {
        frameId = requestAnimationFrame(renderFrame);
      }
    }

    renderFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div
        className={`relative flex items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 via-[#0b1736] to-indigo-950 border border-cyan-500/20 ${className}`}
      >
        <div className="text-center p-6">
          <div className="mx-auto mb-3 h-24 w-24 rounded-full border-2 border-cyan-400/50 bg-cyan-500/10 flex items-center justify-center shadow-[0_0_40px_rgba(6,182,212,0.25)]">
            <span className="font-display text-2xl font-bold text-cyan-300 tabular-nums">
              {healthScore}
            </span>
          </div>
          <p className="text-xs text-slate-400">Financial Telemetry Core</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full overflow-hidden ${className}`}
      aria-label="Interactive 3D SmartCash Financial Core"
    />
  );
}

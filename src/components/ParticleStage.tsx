import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Cat, Sparkles, TreePine, RotateCw, Play } from 'lucide-react';
import { CatNoel2DRenderer } from '../lib/catNoel2D';
import {
  evaluateReindeerPose,
  generateChristmasTree3DPoints,
  generateRealisticReindeer3DPoints,
  type Point3D,
} from '../lib/svgToPoints';
import { audioMetrics, usePlayerStore, type ActiveShape, type ShapeMode } from '../store/player';

interface Particle2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  phase: number;
}

function getColor2D(p: Point3D, shape: 'reindeer' | 'tree', idx: number): string {
  if (shape === 'reindeer') {
    if (p.role === 'antler') return '#eab308';
    if (p.role === 'nose') return '#f43f5e';
    if (p.role === 'tail') return '#e2e8f0';
    if (p.role === 'hoof') return '#94a3b8';
    return idx % 3 === 0 ? '#bae6fd' : '#7dd3fc';
  }
  if (p.role === 'star') return '#fde047';
  if (p.role === 'trunk') return '#d97706';
  if (p.role === 'ornament') {
    const palette = ['#fb7185', '#fbbf24', '#38bdf8', '#f472b6'];
    return palette[idx % palette.length];
  }
  return idx % 2 === 0 ? '#34d399' : '#10b981';
}

function drawWinterNightBackdrop2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
  scroll: number,
  stars: { x: number; y: number; r: number; phase: number }[]
) {
  // Subtle twinkling stars
  for (const s of stars) {
    const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 1.8 + s.phase));
    ctx.fillStyle = `rgba(219, 234, 254, ${alpha})`;
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h * 0.72, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft Moon
  const mx = w * 0.18;
  const my = h * 0.22;
  const moonHalo = ctx.createRadialGradient(mx, my, 12, mx, my, 76);
  moonHalo.addColorStop(0, 'rgba(226, 232, 240, 0.28)');
  moonHalo.addColorStop(1, 'rgba(226, 232, 240, 0)');
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(mx, my, 76, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.beginPath();
  ctx.arc(mx, my, 24, 0, Math.PI * 2);
  ctx.fill();

  // Soft Aurora wave
  const aurGrad = ctx.createLinearGradient(0, h * 0.12, w, h * 0.36);
  aurGrad.addColorStop(0, 'rgba(16, 185, 129, 0.08)');
  aurGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.10)');
  aurGrad.addColorStop(1, 'rgba(139, 92, 246, 0.08)');
  ctx.fillStyle = aurGrad;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.32);
  for (let x = 0; x <= w; x += 24) {
    const y = h * 0.22 + Math.sin(x * 0.012 + elapsed * 0.6) * 20;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h * 0.38);
  ctx.lineTo(0, h * 0.38);
  ctx.closePath();
  ctx.fill();

  // Rolling snowy hills
  const hillY = (x: number) => h * 0.84 + Math.sin(x * 0.008) * 18 + Math.cos(x * 0.015) * 9;
  ctx.fillStyle = '#09152b';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 16) ctx.lineTo(x, hillY(x));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 16) {
    const y = hillY(x);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Scrolling pine silhouettes
  const spacing = 74;
  const count = Math.ceil(w / spacing) + 2;
  ctx.fillStyle = '#071123';
  for (let i = 0; i < count; i++) {
    const rawX = i * spacing - (scroll % spacing);
    const baseY = hillY(rawX) + 4;
    const th = 26 + ((i * 19) % 18);
    ctx.beginPath();
    ctx.moveTo(rawX, baseY - th);
    ctx.lineTo(rawX - th * 0.42, baseY);
    ctx.lineTo(rawX + th * 0.42, baseY);
    ctx.closePath();
    ctx.fill();
  }
}

export function ParticleStage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const shapeMode = usePlayerStore((s) => s.shapeMode);
  const activeShape = usePlayerStore((s) => s.activeShape);
  const catReplayNonce = usePlayerStore((s) => s.catReplayNonce);
  const catGreetingVisible = usePlayerStore((s) => s.catGreetingVisible);
  const setShapeMode = usePlayerStore((s) => s.setShapeMode);
  const setActiveShape = usePlayerStore((s) => s.setActiveShape);
  const triggerCatReplay = usePlayerStore((s) => s.triggerCatReplay);
  const setCatGreetingVisible = usePlayerStore((s) => s.setCatGreetingVisible);
  const petCat = usePlayerStore((s) => s.petCat);

  const activeShapeRef = useRef<ActiveShape>(activeShape);
  const catRendererRef = useRef<CatNoel2DRenderer | null>(null);
  const scatterRef = useRef(0);

  useEffect(() => {
    if (activeShapeRef.current !== activeShape) {
      activeShapeRef.current = activeShape;
      scatterRef.current = 1;
      if (activeShape === 'cat') {
        catRendererRef.current?.resetSequence();
      }
      setCatGreetingVisible(false);
    }
  }, [activeShape, setCatGreetingVisible]);

  useEffect(() => {
    if (activeShape === 'cat') {
      catRendererRef.current?.resetSequence();
      setCatGreetingVisible(false);
    }
  }, [catReplayNonce, activeShape, setCatGreetingVisible]);

  useEffect(() => {
    if (shapeMode !== 'auto') return;
    const timer = window.setInterval(() => {
      const current = usePlayerStore.getState().activeShape;
      const next: ActiveShape =
        current === 'cat' ? 'reindeer' : current === 'reindeer' ? 'tree' : 'cat';
      setActiveShape(next);
    }, 16000);
    return () => window.clearInterval(timer);
  }, [shapeMode, setActiveShape]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isMobile = window.innerWidth < 768;
    const catRenderer = new CatNoel2DRenderer(isMobile);
    catRendererRef.current = catRenderer;

    const count = isMobile ? 280 : 450;
    const reindeerPts = generateRealisticReindeer3DPoints(count);
    const treePts = generateChristmasTree3DPoints(count);

    const particles: Particle2D[] = Array.from({ length: count }, (_, i) => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: getColor2D(reindeerPts[i % reindeerPts.length], 'reindeer', i),
      phase: Math.random() * Math.PI * 2,
    }));

    const bgStars = Array.from({ length: isMobile ? 48 : 85 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.7 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
    }));

    let width = container.clientWidth || 640;
    let height = container.clientHeight || 480;

    const resize = () => {
      if (!container || !canvas) return;
      width = container.clientWidth || 640;
      height = container.clientHeight || 480;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let gallopPhase = 0;
    let forestScroll = 0;
    let lastGreeting = false;
    const posed = { x: 0, y: 0, z: 0 };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      const shape = activeShapeRef.current;

      if (shape === 'cat') {
        const { greetingReady } = catRenderer.draw(
          ctx,
          width,
          height,
          dt,
          elapsed,
          audioMetrics
        );
        if (greetingReady !== lastGreeting) {
          lastGreeting = greetingReady;
          usePlayerStore.getState().setCatGreetingVisible(greetingReady);
        }
        return;
      }

      if (lastGreeting) {
        lastGreeting = false;
        usePlayerStore.getState().setCatGreetingVisible(false);
      }

      // 2D Constellation Reindeer & Christmas Tree modes
      const isPlaying = usePlayerStore.getState().isPlaying;
      const bass = audioMetrics.bass;
      const mid = audioMetrics.mid;

      if (shape === 'reindeer') {
        gallopPhase += dt * (isPlaying ? 5.6 + bass * 2.8 : 4.2);
        forestScroll += dt * (isPlaying ? 68 + bass * 35 : 44);
      }

      drawWinterNightBackdrop2D(ctx, width, height, elapsed, forestScroll, bgStars);

      const scale = Math.min(width, height) * 0.165;
      const cx = width * 0.5;
      const cy = height * 0.5;
      const connectMax = isMobile ? 32 : 36;
      const connectMaxSq = connectMax * connectMax;

      const targets = shape === 'reindeer' ? reindeerPts : treePts;

      if (scatterRef.current > 0.02) {
        for (const p of particles) {
          p.vx += (Math.random() - 0.5) * 14 * scatterRef.current;
          p.vy += (Math.random() - 0.5) * 14 * scatterRef.current;
        }
        scatterRef.current *= 0.78;
      }

      const rotY = shape === 'tree' ? elapsed * 0.45 : -0.18 + Math.sin(elapsed * 0.4) * 0.12;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);

      for (let i = 0; i < count; i++) {
        const target = targets[i % targets.length];
        const pt = particles[i];
        pt.color = getColor2D(target, shape, i);

        if (shape === 'reindeer') {
          evaluateReindeerPose(target, gallopPhase, posed);
        } else {
          posed.x = target.x;
          posed.y = target.y;
          posed.z = target.z;
        }

        // Project 3D coordinates onto 2D plane cleanly (with gentle sway on Tree)
        const rx = posed.x * cosY - posed.z * sinY;
        const treeHeightRatio = shape === 'tree' ? Math.max(0, (posed.y + 2.3) / 5.0) : 0;
        const treeSwayPx = shape === 'tree' ? Math.sin(elapsed * 1.45) * treeHeightRatio * 14 : 0;
        const tx =
          cx +
          rx * scale * (1 + bass * 0.05) +
          treeSwayPx +
          Math.sin(elapsed * 1.5 + pt.phase) * 1.4;
        const ty = cy - posed.y * scale * (1 + bass * 0.05) + Math.cos(elapsed * 1.3 + pt.phase) * 1.4;

        pt.vx = (pt.vx + (tx - pt.x) * 0.16) * 0.78;
        pt.vy = (pt.vy + (ty - pt.y) * 0.16) * 0.78;
        pt.x += pt.vx;
        pt.y += pt.vy;
      }

      // Draw soft constellation lines
      ctx.lineWidth = 0.8;
      for (let i = 0; i < count; i++) {
        const a = particles[i];
        let links = 0;
        for (let j = i + 1; j < count; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < connectMaxSq) {
            const alpha = (1 - Math.sqrt(dSq) / connectMax) * (0.24 + mid * 0.18);
            ctx.strokeStyle = `rgba(186, 230, 253, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            links++;
            if (links >= 3) break;
          }
        }
      }

      // Draw constellation particles
      const dotR = (isMobile ? 1.8 : 2.0) + bass * 0.9;
      for (const p of particles) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glowing star atop tree (swaying with treetop)
      if (shape === 'tree') {
        const sx = cx + Math.sin(elapsed * 1.45) * 14;
        const sy = cy - 2.75 * scale;
        const sr = 18 + bass * 10;
        const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 1.8);
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
        grad.addColorStop(0.45, 'rgba(251, 191, 36, 0.35)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [setCatGreetingVisible]);

  const modeButtons: { id: ShapeMode; label: string; icon: typeof Sparkles }[] = [
    { id: 'cat', label: 'Mèo Noel', icon: Cat },
    { id: 'reindeer', label: 'Tuần lộc', icon: Sparkles },
    { id: 'tree', label: 'Cây thông', icon: TreePine },
    { id: 'auto', label: 'Tự động', icon: RotateCw },
  ];

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#030712]">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
        onPointerDown={(event) => {
          if (usePlayerStore.getState().activeShape !== 'cat') return;
          const rect = event.currentTarget.getBoundingClientRect();
          const renderer = catRendererRef.current;
          if (!renderer) return;
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;

          if (renderer.beginBaubleDrag(x, y)) {
            event.currentTarget.setPointerCapture(event.pointerId);
            event.preventDefault();
            return;
          }

          if (renderer.isPointOverCat(x, y)) {
            renderer.petCat();
            petCat();
          }
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const rect = event.currentTarget.getBoundingClientRect();
          catRendererRef.current?.updateBaubleDrag(
            event.clientX - rect.left,
            event.clientY - rect.top
          );
        }}
        onPointerUp={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            catRendererRef.current?.endBaubleDrag();
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onPointerCancel={(event) => {
          catRendererRef.current?.endBaubleDrag();
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
      />

      {/* Top Mode Controls */}
      <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex flex-wrap items-center justify-between gap-2 px-4">
        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/10 bg-slate-950/70 p-1 backdrop-blur-md">
          {modeButtons.map(({ id, label, icon: Icon }) => {
            const active = shapeMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setShapeMode(id)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                  active
                    ? 'bg-amber-400/20 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.22)]'
                    : 'text-slate-300/75 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {activeShape === 'cat' && (
          <button
            type="button"
            onClick={triggerCatReplay}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-slate-950/70 px-3 py-1 text-xs font-medium text-amber-200 backdrop-blur-md transition hover:bg-amber-400/15"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>Xem lại tia sáng</span>
          </button>
        )}
      </div>

      {/* Finale English Christmas Greeting Overlay */}
      <AnimatePresence>
        {activeShape === 'cat' && catGreetingVisible && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 1.0, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-4 text-center sm:bottom-5"
          >
            <motion.p
              animate={{
                textShadow: [
                  '0 0 10px rgba(251,191,36,0.4)',
                  '0 0 20px rgba(251,191,36,0.75)',
                  '0 0 10px rgba(251,191,36,0.4)',
                ],
              }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="font-festive text-4xl tracking-wide text-amber-200 sm:text-5xl"
            >
              Merry Christmas!
            </motion.p>
            <p className="mt-0.5 font-lyrics text-xs italic tracking-wider text-amber-100/85 sm:text-sm">
              Wishing you warmth, joy &amp; a magical winter night
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

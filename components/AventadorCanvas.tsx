"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";

const TOTAL_FRAMES = 120;

// Helper to get frame paths
const getFramePath = (i: number) => `/sequence/frame_${i}.webp`;

export default function AventadorCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagesRef = useRef<HTMLImageElement[]>([]);
  const rafRef = useRef<number>(0);
  const drawRef = useRef<() => void>(() => {});

  const [loadedCount, setLoadedCount] = useState(0);
  const [isReady, setIsReady] = useState(false);

  const loadProgress = Math.round((loadedCount / TOTAL_FRAMES) * 100);

  // ── Track scroll progress ──────────────────────────────────────────────────
  const { scrollYProgress } = useScroll();

  // useSpring for buttery smooth frame transitions without scroll jitter
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

  // ── Image Preloading ───────────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true;
    let doneCount = 0;
    const imgs: HTMLImageElement[] = [];

    const onDone = () => {
      if (!mounted) return;
      doneCount++;
      setLoadedCount(doneCount);
      if (doneCount >= TOTAL_FRAMES) {
        imagesRef.current = imgs;
        // Small delay for smooth transition after loading completes
        setTimeout(() => {
          if (mounted) setIsReady(true);
        }, 850);
      }
    };

    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const img = new Image();
      img.decoding = "async";
      img.src = getFramePath(i);
      img.onload = onDone;
      img.onerror = onDone;
      imgs.push(img);
    }

    return () => {
      mounted = false;
      imgs.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
  }, []);

  // ── Canvas Drawing loop (uses RAF and draws latest smoothProgress frame) ─────
  useEffect(() => {
    drawRef.current = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const displayW = canvas.clientWidth;
      const displayH = canvas.clientHeight;

      if (displayW === 0 || displayH === 0) {
        rafRef.current = requestAnimationFrame(drawRef.current);
        return;
      }

      // Handle HiDPI displays
      const targetW = Math.round(displayW * dpr);
      const targetH = Math.round(displayH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.scale(dpr, dpr);
      }

      // Draw background void
      ctx.fillStyle = "#1A1A1A";
      ctx.fillRect(0, 0, displayW, displayH);

      // Get frame index mapped to scroll progress
      const p = smoothProgress.get();
      const frameIndex = Math.max(
        0,
        min(TOTAL_FRAMES - 1, Math.floor(p * TOTAL_FRAMES))
      );
      const img = imagesRef.current[frameIndex];

      if (img?.complete && img.naturalWidth > 0) {
        const imgRatio = img.naturalWidth / img.naturalHeight;
        const canvasRatio = displayW / displayH;
        let dw: number, dh: number, dx: number, dy: number;

        // "contain" image fitting logic to ensure entire vehicle is always visible
        if (canvasRatio > imgRatio) {
          dh = displayH;
          dw = dh * imgRatio;
          dx = (displayW - dw) / 2;
          dy = 0;
        } else {
          dw = displayW;
          dh = dw / imgRatio;
          dx = 0;
          dy = (displayH - dh) / 2;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
      }

      rafRef.current = requestAnimationFrame(drawRef.current);
    };

    function min(a: number, b: number) {
      return a < b ? a : b;
    }
  }, [smoothProgress]);

  useEffect(() => {
    if (!isReady) return;
    const loop = () => drawRef.current();
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isReady]);

  // Helper for text overlay timing: fades in over first 10% of range, out over last 10%, adding a vertical shift
  const createTextTransform = (start: number, end: number, isFirstBeat = false) => {
    const range = end - start;
    const fadeDuration = range * 0.1; // 10% of range

    // Opacity mapping
    // If it's the first beat, it should start fully visible at 0 scroll
    const opacityInput = isFirstBeat 
      ? [0.0, 0.0, end - fadeDuration, end]
      : [start, start + fadeDuration, end - fadeDuration, end];
    const opacityOutput = [0, 1, 1, 0];
    
    if (isFirstBeat) opacityOutput[0] = 1; // Start visible

    // Y translation mapping: enter moves up from +20px to 0px, exit moves up from 0px to -20px
    const yInput = isFirstBeat
      ? [0.0, end - fadeDuration, end]
      : [start, start + fadeDuration, end - fadeDuration, end];
    const yOutput = isFirstBeat
      ? [0, 0, -20]
      : [20, 0, 0, -20];

    const opacity = useTransform(smoothProgress, opacityInput, opacityOutput);
    const y = useTransform(smoothProgress, yInput, yOutput);

    return { opacity, y };
  };

  // ── "Scroll to Explore" indicator (visible at 0%, fades out by 10%) ─────────
  const exploreOpacity = useTransform(smoothProgress, [0.0, 0.1], [1, 0]);
  const exploreY = useTransform(smoothProgress, [0.0, 0.1], [0, -15]);

  // ── Scrollytelling Beats ───────────────────────────────────────────────────
  // Beat A: 0 - 20%
  const beatA = createTextTransform(0.0, 0.20, true);

  // Beat B: 25 - 45%
  const beatB = createTextTransform(0.25, 0.45);

  // Beat C: 50 - 70%
  const beatC = createTextTransform(0.50, 0.70);

  // Beat D: 75 - 95%
  const beatD = createTextTransform(0.75, 0.95);

  return (
    <>
      {/* ══ Premium Loading Overlay ══════════════════════════════════════════ */}
      <motion.div
        className="fixed inset-0 z-50 bg-[#1A1A1A] flex flex-col items-center justify-center select-none"
        initial={{ opacity: 1 }}
        animate={{ opacity: isReady ? 0 : 1 }}
        transition={{ duration: 1.0, ease: [0.25, 0, 0, 1] }}
        style={{ pointerEvents: isReady ? "none" : "auto" }}
      >
        <div className="flex flex-col items-center gap-8 w-72 sm:w-80">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <span className="text-[10px] tracking-[0.6em] text-white/30 font-mono uppercase">
              Lamborghini Automobili
            </span>
            <h1 className="text-xl tracking-[0.25em] text-white/90 font-extralight uppercase mt-1">
              Aventador SVJ
            </h1>
          </div>

          {/* Premium Circular Loader */}
          <div className="relative w-16 h-16">
            <svg viewBox="0 0 56 56" className="w-full h-full" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="28" cy="28" r="24" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="rgba(255,255,255,0.7)"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeDasharray={`${150.796 * loadProgress / 100} 150.796`}
                style={{ transition: "stroke-dasharray 0.2s linear" }}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-xs font-mono text-white/50">
              {loadProgress}%
            </span>
          </div>

          {/* Elegant Linear Progress Bar */}
          <div className="w-full h-px bg-white/[0.06] overflow-hidden rounded-full">
            <div
              className="h-full bg-white/60 transition-all duration-300 ease-out"
              style={{ width: `${loadProgress}%` }}
            />
          </div>

          <span className="text-[9px] tracking-[0.45em] uppercase text-white/20 font-mono">
            Loading Deconstruction
          </span>
        </div>
      </motion.div>

      {/* ══ Fixed Render Canvas ══════════════════════════════════════════════ */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full block z-0"
        style={{ backgroundColor: "#1A1A1A" }}
      />

      {/* ══ Fixed Interactive Scrollytelling Overlays ════════════════════════ */}
      <div className="fixed inset-0 z-10 pointer-events-none select-none">
        
        {/* Scroll indicator */}
        <motion.div
          style={{ opacity: exploreOpacity, y: exploreY }}
          className="absolute bottom-10 inset-x-0 flex flex-col items-center gap-3"
        >
          <span className="text-[9px] tracking-[0.5em] uppercase text-white/40 font-mono">
            Scroll to Explore
          </span>
          <div className="relative w-px h-12 overflow-hidden" style={{ background: "rgba(255,255,255,0.1)" }}>
            <motion.div
              animate={{ y: ["-100%", "110%"] }}
              transition={{ duration: 2.0, repeat: Infinity, ease: "easeInOut" }}
              className="absolute inset-x-0 top-0 h-1/2"
              style={{ background: "linear-gradient(to bottom, transparent, rgba(255,255,255,0.7), transparent)" }}
            />
          </div>
        </motion.div>

        {/* ── Beat A — Centered Intro ── */}
        <div className="absolute inset-0 flex items-center justify-center px-6">
          <motion.div
            style={{ opacity: beatA.opacity, y: beatA.y }}
            className="flex flex-col items-center text-center max-w-5xl"
          >
            <span className="text-[10px] tracking-[0.55em] uppercase text-white/25 font-mono mb-4">
              Lamborghini Aventador SVJ
            </span>
            <h2
              className="font-black text-white/95 uppercase leading-none tracking-tighter mb-6"
              style={{ fontSize: "clamp(3rem, 11vw, 8.5rem)" }}
            >
              Pure<span className="block">Adrenaline</span>
            </h2>
            <p className="text-[11px] sm:text-xs tracking-[0.22em] text-white/50 font-light max-w-sm leading-loose uppercase">
              Experience the apex of naturally<br />aspirated engineering.
            </p>
          </motion.div>
        </div>

        {/* ── Beat B — Left Aligned (Aerodynamics) ── */}
        <div className="absolute inset-0 flex items-center justify-start px-8 sm:px-16 md:px-28">
          <motion.div
            style={{ opacity: beatB.opacity, y: beatB.y }}
            className="flex flex-col items-start text-left max-w-md"
          >
            <span className="text-[9px] tracking-[0.45em] text-white/25 font-mono mb-3 uppercase">
              Section 01 // Aerodynamics
            </span>
            <h2
              className="font-bold text-white/95 uppercase tracking-tight leading-none mb-5"
              style={{ fontSize: "clamp(2.5rem, 6.5vw, 5rem)" }}
            >
              ALA 2.0<br />Aerodynamics
            </h2>
            <div className="h-px w-14 bg-white/[0.15] mb-5" />
            <p className="text-sm text-white/60 font-light leading-relaxed max-w-xs mb-3">
              Active airflow manipulation for unprecedented downforce and cornering efficiency.
            </p>
            <p className="text-[10px] text-white/30 font-light italic leading-relaxed max-w-xs">
              The carbon fiber body panels separate, revealing the complex internal air channels and monocoque chassis.
            </p>
          </motion.div>
        </div>

        {/* ── Beat C — Right Aligned (V12 Engine) ── */}
        <div className="absolute inset-0 flex items-center justify-end px-8 sm:px-16 md:px-28">
          <motion.div
            style={{ opacity: beatC.opacity, y: beatC.y }}
            className="flex flex-col items-end text-right max-w-md"
          >
            <span className="text-[9px] tracking-[0.45em] text-white/25 font-mono mb-3 uppercase">
              Section 02 // Powerplant
            </span>
            <h2
              className="font-bold text-white/95 uppercase tracking-tight leading-none mb-5"
              style={{ fontSize: "clamp(2.5rem, 6.5vw, 5rem)" }}
            >
              V12<br />Symphony
            </h2>
            <div className="h-px w-14 bg-white/[0.15] mb-5 self-end" />
            <p className="text-sm text-white/60 font-light leading-relaxed max-w-xs mb-3">
              770 horsepower unleashed through precision-machined internal mechanics.
            </p>
            <p className="text-[10px] text-white/30 font-light italic leading-relaxed max-w-xs">
              The 6.5-liter V12 engine block pushes outward, suspended in mid-air alongside the independent suspension pushrods and gold-accented cylinder heads.
            </p>
          </motion.div>
        </div>

        {/* ── Beat D — Centered CTA ── */}
        <div className="absolute inset-0 flex items-center justify-center px-6">
          <motion.div
            style={{ opacity: beatD.opacity, y: beatD.y }}
            className="flex flex-col items-center text-center max-w-4xl"
          >
            <span className="text-[10px] tracking-[0.55em] text-white/25 font-mono mb-4 uppercase">
              SVJ Concept // Pinnacle
            </span>
            <h2
              className="font-black text-white/95 uppercase leading-none tracking-tighter mb-6"
              style={{ fontSize: "clamp(2.8rem, 9.5vw, 7.5rem)" }}
            >
              Ignite Your<span className="block">Passion</span>
            </h2>
            <p className="text-sm text-white/65 font-light max-w-sm leading-relaxed mb-4">
              Discover the SVJ.
            </p>
            <p className="text-[10px] text-white/30 font-light italic leading-relaxed max-w-md mb-8">
              All deconstructed elements hang in perfect, ultra-sharp alignment, showcasing the inner truth of the vehicle in a dramatic closing shot.
            </p>
            
            {/* Re-enable pointer events for interaction */}
            <div className="pointer-events-auto">
              <button
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="group relative overflow-hidden px-12 py-[15px] border border-white/20 text-[10px] uppercase tracking-[0.45em] text-white/75 font-mono transition-colors duration-500 hover:border-white/50 hover:text-white"
              >
                <span className="relative z-10">Replay Sequence</span>
                <span className="absolute bottom-0 left-0 h-px w-0 bg-white/40 group-hover:w-full transition-all duration-500" />
                <span className="absolute inset-0 bg-white/0 group-hover:bg-white/[0.04] transition-all duration-500" />
              </button>
            </div>
          </motion.div>
        </div>

      </div>

      {/* ══ Scroll Spacer (Drives scrollYProgress from 0 to 1) ═══════════════ */}
      <div
        ref={containerRef}
        className="relative w-full"
        style={{ height: "400vh" }}
        aria-hidden="true"
      />
    </>
  );
}

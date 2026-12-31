import { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface DottedScrollThreadProps {
  containerRef: React.RefObject<HTMLElement | null>;
}

/**
 * Generates a smooth weaving S-curve SVG path spanning the full height of the editorial page.
 * Anchored in normalized X (0..1000) and measured pixel height (0..height).
 */
function buildEditorialPath(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '';
  const x = (pct: number) => Math.round(width * pct);
  const y = (pct: number) => Math.round(height * pct);

  // Subtle horizontal margins so the thread frames content without cutting through headlines
  const pts: Array<[number, number]> = [
    [x(0.28), y(0.008)], // Hero light half top
    [x(0.14), y(0.075)], // Sweeps past hero fold left
    [x(0.46), y(0.155)], // Crosses gently beneath Orbit
    [x(0.84), y(0.245)], // Sweeps right alongside Typed Intro
    [x(0.22), y(0.355)], // Sweeps left above Work headline
    [x(0.82), y(0.485)], // Right edge through Work deck exit
    [x(0.34), y(0.605)], // Crosses down into Capabilities & Tickets
    [x(0.68), y(0.715)], // Right of Ticket Stubs
    [x(0.56), y(0.785)], // Meets Promise hand-drawn arrow
    [x(0.49), y(0.865)], // Threads down the vertical Team divider
    [x(0.78), y(0.935)], // Sweeps across light Contact block
    [x(0.22), y(0.978)], // Rests quietly above footer wordmark
  ];

  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midY = Math.round((prev[1] + curr[1]) * 0.5);
    d += ` C ${prev[0]} ${midY}, ${curr[0]} ${midY}, ${curr[0]} ${curr[1]}`;
  }
  return d;
}

export function DottedScrollThread({ containerRef }: DottedScrollThreadProps) {
  const maskId = useId().replace(/:/g, '');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);

  const maskPathRef = useRef<SVGPathElement | null>(null);
  const measurePathRef = useRef<SVGPathElement | null>(null);
  const markerRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(container.scrollHeight);
      setSize((prev) =>
        Math.abs(prev.width - nextW) > 4 || Math.abs(prev.height - nextH) > 8
          ? { width: nextW, height: nextH }
          : prev,
      );
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    window.addEventListener('resize', updateSize);
    const t = window.setTimeout(updateSize, 500);

    return () => {
      window.clearTimeout(t);
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [containerRef]);

  const d = buildEditorialPath(size.width, size.height);

  useEffect(() => {
    const container = containerRef.current;
    const maskPath = maskPathRef.current;
    const measurePath = measurePathRef.current;
    const marker = markerRef.current;
    if (!container || !maskPath || !measurePath || !marker || !d) return;

    const totalLen = measurePath.getTotalLength();
    if (!totalLen) return;

    maskPath.style.strokeDasharray = `${totalLen}`;

    const setAtProgress = (p: number) => {
      const clamped = Math.max(0.015, Math.min(0.995, p));
      const drawn = totalLen * clamped;
      maskPath.style.strokeDashoffset = `${totalLen - drawn}`;

      const pt = measurePath.getPointAtLength(drawn);
      const prevPt = measurePath.getPointAtLength(Math.max(0, drawn - 6));
      const angle = (Math.atan2(pt.y - prevPt.y, pt.x - prevPt.x) * 180) / Math.PI;
      marker.setAttribute('transform', `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
    };

    if (reducedMotion) {
      setAtProgress(1);
      marker.style.opacity = '0.6';
      return;
    }

    setAtProgress(0.02);

    const st = ScrollTrigger.create({
      trigger: container,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.25,
      onUpdate: (self) => {
        setAtProgress(self.progress * 0.98 + 0.02);
      },
    });

    return () => {
      st.kill();
    };
  }, [containerRef, d, reducedMotion]);

  if (!d || size.width < 320) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden hidden sm:block mix-blend-difference"
    >
      <svg
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        fill="none"
        className="w-full h-full block"
      >
        <defs>
          <mask id={`thread-mask-${maskId}`}>
            <path
              ref={maskPathRef}
              d={d}
              stroke="#FFFFFF"
              strokeWidth="12"
              strokeLinecap="round"
              fill="none"
            />
          </mask>
        </defs>

        {/* Invisible geometry path for exact length + tangent queries */}
        <path ref={measurePathRef} d={d} stroke="none" fill="none" />

        {/* Stationary dotted trail revealed cleanly by mask so dots never swim */}
        <path
          d={d}
          stroke="#FBF3EC"
          strokeOpacity="0.62"
          strokeWidth="2"
          strokeDasharray="3 10"
          strokeLinecap="round"
          fill="none"
          mask={`url(#thread-mask-${maskId})`}
        />

        {/* Folded dispatch slip / origami arrow marker (CampusCare ticket-in-flight symbol) */}
        <g ref={markerRef} style={{ opacity: 0.95 }}>
          <path
            d="M 11 0 L -9 -7.5 L -5.2 0 L -9 7.5 Z"
            fill="#FBF3EC"
            stroke="#FBF3EC"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <line x1="-5.2" y1="0" x2="7.5" y2="0" stroke="#000000" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}

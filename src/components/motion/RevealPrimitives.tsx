import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  variant?: 'fade-up' | 'mask-up' | 'blur-in' | 'scale-in';
  delay?: number;
  duration?: number;
  y?: number;
  start?: string;
}

export function ScrollReveal({
  children,
  className = '',
  variant = 'fade-up',
  delay = 0,
  duration = 0.72,
  y = 26,
  start = 'top 86%',
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      if (variant === 'mask-up') {
        gsap.fromTo(
          el,
          { clipPath: 'inset(0 0 100% 0)', y: 18, opacity: 0 },
          {
            clipPath: 'inset(0 0 0% 0)',
            y: 0,
            opacity: 1,
            duration: duration + 0.15,
            delay,
            ease: 'power4.out',
            clearProps: 'clipPath,transform',
            scrollTrigger: {
              trigger: el,
              start,
              once: true,
            },
          },
        );
        return;
      }

      if (variant === 'blur-in') {
        gsap.fromTo(
          el,
          { opacity: 0, y, filter: 'blur(8px)' },
          {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
            duration,
            delay,
            ease: 'power3.out',
            clearProps: 'filter,transform',
            scrollTrigger: {
              trigger: el,
              start,
              once: true,
            },
          },
        );
        return;
      }

      if (variant === 'scale-in') {
        gsap.fromTo(
          el,
          { opacity: 0, scale: 0.96, y: 16 },
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration,
            delay,
            ease: 'power3.out',
            clearProps: 'transform',
            scrollTrigger: {
              trigger: el,
              start,
              once: true,
            },
          },
        );
        return;
      }

      gsap.fromTo(
        el,
        { opacity: 0, y },
        {
          opacity: 1,
          y: 0,
          duration,
          delay,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start,
            once: true,
          },
        },
      );
    }, ref);

    return () => ctx.revert();
  }, [variant, delay, duration, y, start]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

interface StaggerRevealGridProps {
  children: ReactNode;
  className?: string;
  itemSelector?: string;
  stagger?: number;
  y?: number;
  start?: string;
}

export function StaggerRevealGrid({
  children,
  className = '',
  itemSelector = '[data-stagger-item]',
  stagger = 0.075,
  y = 24,
  start = 'top 86%',
}: StaggerRevealGridProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const items = el.querySelectorAll(itemSelector);
      if (!items.length) return;

      gsap.fromTo(
        items,
        { opacity: 0, y, scale: 0.985 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.65,
          stagger,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start,
            once: true,
          },
        },
      );
    }, ref);

    return () => ctx.revert();
  }, [itemSelector, stagger, y, start]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

interface ParallaxShiftProps {
  children: ReactNode;
  className?: string;
  yOffset?: number;
}

export function ParallaxShift({ children, className = '', yOffset = -36 }: ParallaxShiftProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;

    const mm = gsap.matchMedia();
    mm.add('(min-width: 768px)', () => {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          el,
          { y: -yOffset * 0.35 },
          {
            y: yOffset * 0.65,
            ease: 'none',
            scrollTrigger: {
              trigger: el,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.6,
            },
          },
        );
      }, ref);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [yOffset]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

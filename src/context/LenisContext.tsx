import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export interface SmoothScrollOptions {
  offset?: number;
  duration?: number;
  immediate?: boolean;
}

interface SmoothScrollContextValue {
  scrollTo: (target: string | number | HTMLElement, options?: SmoothScrollOptions) => void;
  refreshScroll: () => void;
  isSmoothActive: boolean;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  scrollTo: () => {},
  refreshScroll: () => {},
  isSmoothActive: false,
});

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

export function LenisProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const lenisRef = useRef<Lenis | null>(null);
  const [isSmoothActive, setIsSmoothActive] = useState(false);

  const isLockedRoute = location.pathname === '/campus-3d';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || isLockedRoute) {
      setIsSmoothActive(false);
      return;
    }

    const lenis = new Lenis({
      lerp: 0.095,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
      syncTouch: false,
    });

    lenisRef.current = lenis;
    setIsSmoothActive(true);

    const onScroll = () => {
      ScrollTrigger.update();
    };
    lenis.on('scroll', onScroll);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.off('scroll', onScroll);
      lenis.destroy();
      lenisRef.current = null;
      setIsSmoothActive(false);
    };
  }, [isLockedRoute]);

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, options: SmoothScrollOptions = {}) => {
      const { offset = -72, duration = 1.05, immediate = false } = options;
      const lenis = lenisRef.current;

      if (lenis) {
        lenis.scrollTo(target, {
          offset,
          duration: immediate ? 0 : duration,
          immediate,
        });
        return;
      }

      if (typeof target === 'number') {
        window.scrollTo({ top: Math.max(0, target + offset), behavior: immediate ? 'auto' : 'smooth' });
        return;
      }

      const el =
        typeof target === 'string'
          ? document.querySelector<HTMLElement>(target.startsWith('#') ? target : `#${target}`)
          : target;
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY + offset;
        window.scrollTo({ top: Math.max(0, y), behavior: immediate ? 'auto' : 'smooth' });
      }
    },
    [],
  );

  const refreshScroll = useCallback(() => {
    lenisRef.current?.resize();
    ScrollTrigger.refresh();
  }, []);

  // Route & hash scroll synchronization + ScrollTrigger refresh after page transitions settle
  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash;
      const timer = window.setTimeout(() => {
        scrollTo(targetId, { offset: -84, duration: 1.1 });
        ScrollTrigger.refresh();
      }, 240);
      return () => window.clearTimeout(timer);
    }

    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    const timer = window.setTimeout(() => {
      lenisRef.current?.resize();
      ScrollTrigger.refresh();
    }, 240);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash, scrollTo]);

  const value = useMemo(
    () => ({ scrollTo, refreshScroll, isSmoothActive }),
    [scrollTo, refreshScroll, isSmoothActive],
  );

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>;
}

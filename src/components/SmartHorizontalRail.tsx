import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

interface SmartHorizontalRailProps {
  itemCount: number;
  desktopGridClassName: string;
  autoPlayIntervalMs?: number;
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}

export function SmartHorizontalRail({
  itemCount,
  desktopGridClassName,
  autoPlayIntervalMs = 4200,
  ariaLabel,
  className = '',
  children,
}: SmartHorizontalRailProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const pausedUntilRef = useRef<number>(0);
  const isAutoScrollingRef = useRef<boolean>(false);
  const autoScrollResetTimerRef = useRef<number | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const el = railRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
    if (railRef.current && railRef.current.scrollLeft > 0) {
      railRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [itemCount]);

  const markUserInteraction = useCallback((pauseMs = 7000) => {
    pausedUntilRef.current = Date.now() + pauseMs;
  }, []);

  const scrollToCard = useCallback((index: number, isAuto = false) => {
    const el = railRef.current;
    if (!el || el.children.length === 0) return;
    const bounded = ((index % el.children.length) + el.children.length) % el.children.length;
    const child = el.children[bounded] as HTMLElement | undefined;
    if (!child) return;

    const paddingLeft = parseFloat(window.getComputedStyle(el).paddingLeft || '0') || 0;
    const targetLeft = bounded === 0 ? 0 : Math.max(0, child.offsetLeft - paddingLeft);

    if (isAuto) {
      isAutoScrollingRef.current = true;
      if (autoScrollResetTimerRef.current !== null) {
        window.clearTimeout(autoScrollResetTimerRef.current);
      }
      autoScrollResetTimerRef.current = window.setTimeout(() => {
        isAutoScrollingRef.current = false;
      }, 650);
    }

    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
    setActiveIndex(bounded);
  }, []);

  const handleScroll = useCallback(() => {
    const el = railRef.current;
    if (!el || el.children.length === 0) return;

    if (!isAutoScrollingRef.current) {
      markUserInteraction(7000);
    }

    const paddingLeft = parseFloat(window.getComputedStyle(el).paddingLeft || '0') || 0;
    const currentLeft = el.scrollLeft + paddingLeft;
    let closestIdx = 0;
    let closestDist = Infinity;

    for (let i = 0; i < el.children.length; i += 1) {
      const child = el.children[i] as HTMLElement;
      const dist = Math.abs(child.offsetLeft - currentLeft);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }
    setActiveIndex(closestIdx);
  }, [markUserInteraction]);

  useEffect(() => {
    if (!isMobileViewport || !isVisible || itemCount <= 1) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      if (Date.now() < pausedUntilRef.current) return;
      const el = railRef.current;
      if (!el || el.children.length <= 1) return;
      const nextIdx = (activeIndex + 1) % el.children.length;
      scrollToCard(nextIdx, true);
    }, autoPlayIntervalMs);

    return () => window.clearInterval(timer);
  }, [isMobileViewport, isVisible, itemCount, activeIndex, autoPlayIntervalMs, scrollToCard]);

  useEffect(() => {
    return () => {
      if (autoScrollResetTimerRef.current !== null) {
        window.clearTimeout(autoScrollResetTimerRef.current);
      }
    };
  }, []);

  return (
    <div className={className}>
      <div
        ref={railRef}
        onScroll={handleScroll}
        onTouchStart={() => markUserInteraction(8000)}
        onPointerDown={() => markUserInteraction(8000)}
        onWheel={() => markUserInteraction(6000)}
        onFocusCapture={() => markUserInteraction(8000)}
        aria-label={ariaLabel}
        className={`flex flex-nowrap gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth va-no-scrollbar -mx-6 px-6 scroll-px-6 pb-1 md:mx-0 md:px-0 md:scroll-px-0 md:pb-0 md:overflow-visible md:snap-none md:grid ${desktopGridClassName}`}
      >
        {children}
      </div>

      {itemCount > 1 && (
        <div
          className="flex md:hidden items-center justify-center gap-1.5 mt-4"
          aria-hidden="true"
        >
          {Array.from({ length: itemCount }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              tabIndex={-1}
              onClick={() => {
                markUserInteraction(8000);
                scrollToCard(idx, false);
              }}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === activeIndex ? 'w-6 bg-[#E82127]' : 'w-1.5 bg-black/20'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

'use client';
import { createContext, useContext, useEffect, useMemo, useLayoutEffect, useRef, useState, ReactNode, CSSProperties } from 'react';

const FrameSizeContext = createContext<{ w: number; h: number; phone: boolean } | null>(null);

// `phone` is true when the slide fills the width of a phone, not a public screen.
export const useFrameSize = () => useContext(FrameSizeContext);

interface ResolutionFrameProps {
  logicalW: number;
  logicalH: number;
  fontFamilyStyle?: CSSProperties;
  children: ReactNode;
  background?: string;
  // 'width': fill the parent's width, height from the aspect ratio. Used for phones.
  fit?: 'contain' | 'width';
}

// Slides size themselves with var(--cqw) etc. instead of CSS container units,
// which older signage browsers (Chrome < 105) do not support.
function frameUnits(w: number, h: number): CSSProperties {
  return {
    '--cqw': `${w / 100}px`,
    '--cqh': `${h / 100}px`,
    '--cqmin': `${Math.min(w, h) / 100}px`,
    '--cqmax': `${Math.max(w, h) / 100}px`,
  } as CSSProperties;
}

export function ResolutionFrame({ logicalW, logicalH, fontFamilyStyle = {}, children, background = '#111', fit = 'contain' }: ResolutionFrameProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);
  const frameSize = useMemo(() => ({ w: logicalW, h: logicalH, phone: fit === 'width' }), [logicalW, logicalH, fit]);

  const computeScale = () => {
    const el = wrapperRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    if (fit === 'width') {
      if (width > 0) setScale(width / logicalW);
    } else if (width > 0 && height > 0) {
      setScale(Math.min(width / logicalW, height / logicalH));
    }
  };

  useLayoutEffect(() => {
    computeScale();
  }, [logicalW, logicalH, fit]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver(computeScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [logicalW, logicalH, fit]);

  if (fit === 'width') {
    return (
      <div
        ref={wrapperRef}
        style={{ width: '100%', aspectRatio: `${logicalW} / ${logicalH}`, position: 'relative', overflow: 'hidden', background, ...fontFamilyStyle }}
      >
        {scale != null && (
          <div style={{ width: logicalW, height: logicalH, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0, ...frameUnits(logicalW, logicalH) }}>
            <FrameSizeContext.Provider value={frameSize}>{children}</FrameSizeContext.Provider>
          </div>
        )}
      </div>
    );
  }

  const scaledW = scale != null ? Math.round(logicalW * scale) : 0;
  const scaledH = scale != null ? Math.round(logicalH * scale) : 0;

  return (
    <div
      ref={wrapperRef}
      style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background, overflow: 'hidden' }}
    >
      {scale != null && (
        <div style={{ width: scaledW, height: scaledH, overflow: 'hidden', position: 'relative', flexShrink: 0, ...fontFamilyStyle }}>
          <div style={{ width: logicalW, height: logicalH, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', ...frameUnits(logicalW, logicalH) }}>
            <FrameSizeContext.Provider value={frameSize}>{children}</FrameSizeContext.Provider>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';

interface MobileA4PreviewBoxProps {
  children: React.ReactNode;
  triggerKey?: unknown;
  className?: string;
}

const A4_WIDTH_PX = 794; // 210mm at 96dpi
const DESKTOP_BREAKPOINT_PX = 1024; // Tailwind lg

export function MobileA4PreviewBox({
  children,
  triggerKey,
  className = '',
}: MobileA4PreviewBoxProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const sheetWrapRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{
    scale: number;
    height: number | null;
  }>({ scale: 1, height: null });

  useEffect(() => {
    const wrap = wrapRef.current;
    const sheet = sheetWrapRef.current;
    if (!wrap || !sheet) return;

    const update = () => {
      if (
        typeof window !== 'undefined' &&
        window.innerWidth >= DESKTOP_BREAKPOINT_PX
      ) {
        setLayout((prev) =>
          prev.scale === 1 && prev.height === null
            ? prev
            : { scale: 1, height: null }
        );
        return;
      }

      const availWidth = wrap.clientWidth;
      if (availWidth <= 0) return;

      const scale =
        availWidth < A4_WIDTH_PX ? Math.max(0.28, availWidth / A4_WIDTH_PX) : 1;
      const rawHeight = sheet.offsetHeight;
      setLayout({
        scale,
        height: scale < 1 && rawHeight > 0 ? Math.ceil(rawHeight * scale) : null,
      });
    };

    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    observer.observe(sheet);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [triggerKey]);

  const isScaled = layout.scale < 1;

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-200/70 p-2 sm:p-4 lg:overflow-x-auto print:border-none print:bg-white print:p-0 ${className}`}
    >
      <div
        ref={wrapRef}
        className="print-a4-wrap w-full overflow-hidden lg:overflow-visible print:overflow-visible"
        style={
          isScaled && layout.height
            ? { height: `${layout.height}px` }
            : undefined
        }
      >
        <div
          ref={sheetWrapRef}
          className="print-a4-inner origin-top-left"
          style={
            isScaled
              ? {
                  width: `${A4_WIDTH_PX}px`,
                  transform: `scale(${layout.scale})`,
                }
              : undefined
          }
        >
          {children}
        </div>
      </div>
    </div>
  );
}

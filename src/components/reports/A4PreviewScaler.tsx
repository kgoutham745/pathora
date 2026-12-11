'use client';

import React, { useEffect, useRef, useState } from 'react';

interface A4PreviewScalerProps {
  children: React.ReactNode;
  triggerKey?: unknown;
}

const A4_WIDTH_PX = 794; // 210mm at 96dpi

export function A4PreviewScaler({ children, triggerKey }: A4PreviewScalerProps) {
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
    return () => observer.disconnect();
  }, [triggerKey]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-200/70 p-2 sm:p-4 print:border-none print:bg-white print:p-0">
      <div
        ref={wrapRef}
        className="print-unscaled-wrap w-full overflow-hidden print:overflow-visible"
        style={layout.height ? { height: `${layout.height}px` } : undefined}
      >
        <div
          ref={sheetWrapRef}
          className="print-unscaled origin-top-left"
          style={
            layout.scale < 1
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

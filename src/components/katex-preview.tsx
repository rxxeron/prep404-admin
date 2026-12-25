import React, { useEffect, useRef } from 'react';
import katex from 'katex';

interface KaTeXPreviewProps {
  content: string;
  className?: string;
  /** The colour of formulas; the usual yellow is for dark cards. */
  formula?: string;
}

/**
 * High-performance KaTeX preview component
 * Renders LaTeX formulas ($...$ or $$...$$) using KaTeX in Prep404 typography
 */
export const KaTeXPreview: React.FC<KaTeXPreviewProps> = ({ content, className = '', formula = 'text-[#FFD166]' }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    try {
      const parts = content.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g);
      const fragment = document.createDocumentFragment();
      for (const part of parts) {
        if (part.startsWith('$$') && part.endsWith('$$')) {
          const display = document.createElement('div');
          display.className = `my-2 overflow-x-auto text-center ${formula}`;
          display.innerHTML = katex.renderToString(part.slice(2, -2), { displayMode: true, throwOnError: false, trust: false });
          fragment.appendChild(display);
        } else if (part.startsWith('$') && part.endsWith('$')) {
          const inline = document.createElement('span');
          inline.className = `px-0.5 ${formula}`;
          inline.innerHTML = katex.renderToString(part.slice(1, -1), { throwOnError: false, trust: false });
          fragment.appendChild(inline);
        } else if (part) {
          fragment.appendChild(document.createTextNode(part));
        }
      }
      containerRef.current.replaceChildren(fragment);
    } catch (_) {
      containerRef.current.textContent = content;
    }
  }, [content, formula]);

  return <div ref={containerRef} className={`text-slate-200 ${className}`} />;
};

import { useCallback, useEffect, useState } from 'react';

export function useTelemetryWindow() {
  const [target, setTarget] = useState(null);
  const open = useCallback(() => {
    if (target && !target.closed) { target.focus(); return true; }
    const popup = window.open('about:blank', 'SarahTelemetry', 'popup=yes,width=1280,height=900');
    if (!popup) return false;
    popup.document.title = 'Sarah — Telemetry monitor';
    // about:blank must resolve bundled fonts and other CSS URLs against Sarah.
    const base = popup.document.createElement('base');
    base.href = document.baseURI;
    popup.document.head.appendChild(base);
    popup.document.documentElement.className = document.documentElement.className;
    popup.document.body.className = 'dark';
    popup.document.body.style.margin = '0';
    popup.document.body.style.overflow = 'hidden';
    popup.document.documentElement.style.overflow = 'hidden';
    for (const node of document.querySelectorAll('link[rel="stylesheet"], style')) {
      const copy = popup.document.createElement(node.tagName.toLowerCase());
      if (node.tagName === 'LINK') {
        copy.rel = 'stylesheet'; copy.href = node.href;
        copy.addEventListener('load', () => {
          try {
            const sheet = copy.sheet;
            for (let i = sheet.cssRules.length - 1; i >= 0; i--) {
              const rule = sheet.cssRules[i];
              if (rule.type === CSSRule.FONT_FACE_RULE && /Monitor(Roboto|Mono)/.test(rule.style.fontFamily)) sheet.deleteRule(i);
            }
          } catch { /* Cross-origin styles keep their own font definitions. */ }
        });
      }
      else {
        // Construct in the destination document: adopting a live Vite style node
        // can leave its FontFace resources loading in the opener's document.
        copy.textContent = node.textContent.replace(/@font-face\s*\{[^}]*font-family:\s*Monitor(?:Roboto|Mono)[^}]*\}/g, '').replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/g, (match, quote, url) => {
          try { return `url("${new URL(url, document.baseURI).href}")`; } catch { return match; }
        });
      }
      if (node.media) copy.media = node.media;
      popup.document.head.appendChild(copy);
    }
    // Reuse the local faces already loaded by Sarah. Besides avoiding duplicate
    // transfers, this prevents about:blank's copied CSS faces getting stuck.
    for (const face of document.fonts) if (/Monitor(Roboto|Mono)/.test(face.family)) {
      popup.document.fonts.add(face);
      face.load().catch(() => {});
    }
    setTarget(popup);
    return true;
  }, [target]);
  const close = useCallback(() => { target?.close(); setTarget(null); }, [target]);
  useEffect(() => {
    if (!target) return;
    const timer = window.setInterval(() => { if (target.closed) setTarget(null); }, 400);
    const parentClosing = () => target.close();
    window.addEventListener('beforeunload', parentClosing);
    return () => { clearInterval(timer); window.removeEventListener('beforeunload', parentClosing); target.close(); };
  }, [target]);
  return { target, open, close };
}

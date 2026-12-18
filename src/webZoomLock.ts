import { Platform } from 'react-native';

// Hisab must never zoom in or out on the web (Muzammil, 18 Dec 2026).
// The deploy loader (scripts/prepare-web-deploy.js) ships the locked
// viewport meta + CSS; this runtime guard makes the lock hold however
// the web bundle is served. Native is untouched.
export function lockWebZoom(): void {
  if (Platform.OS !== 'web') return;
  const g = globalThis as any;
  const doc = g.document;
  if (!doc || doc.__hisabZoomLocked) return;
  doc.__hisabZoomLocked = true;

  // Locked viewport, whatever the host page declared.
  let meta = doc.querySelector('meta[name="viewport"]');
  if (!meta) {
    meta = doc.createElement('meta');
    meta.setAttribute('name', 'viewport');
    doc.head.appendChild(meta);
  }
  meta.setAttribute(
    'content',
    'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover',
  );

  // CSS: no pinch/double-tap zoom (pan-x/pan-y only, so vertical
  // scrolling and horizontal chip rows still work), no text autosizing,
  // no overscroll chaining, and inputs at >=16px so iOS Safari never
  // focus-zooms when a field is tapped.
  const style = doc.createElement('style');
  style.textContent = [
    'html,body,#root{touch-action:pan-x pan-y;-webkit-text-size-adjust:100%;text-size-adjust:100%;overscroll-behavior:none;}',
    'input,textarea,select{font-size:16px !important;}',
  ].join('');
  doc.head.appendChild(style);

  const prevent = (e: any) => e.preventDefault();

  // iOS Safari pinch gestures.
  doc.addEventListener('gesturestart', prevent, { passive: false });
  doc.addEventListener('gesturechange', prevent, { passive: false });
  doc.addEventListener('gestureend', prevent, { passive: false });

  // Multi-touch pinch on other browsers; single-touch scroll untouched.
  doc.addEventListener(
    'touchmove',
    (e: any) => {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );

  // Double-tap zoom.
  doc.addEventListener('dblclick', prevent, { passive: false });

  // Desktop ctrl/cmd + wheel and ctrl/cmd +/-/0 zoom.
  g.addEventListener(
    'wheel',
    (e: any) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    },
    { passive: false },
  );
  g.addEventListener('keydown', (e: any) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      ['+', '-', '=', '0'].includes(e.key)
    ) {
      e.preventDefault();
    }
  });
}

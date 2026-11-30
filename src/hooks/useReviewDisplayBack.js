import {useEffect, useRef} from 'react';

// One same-page history guard lets browser/mouse/Android Back restore a display
// before React Router navigates away. Never intercept Backspace in an editor.
export function useReviewDisplayBack({active, onBack, targetWindow}) {
  const latest = useRef({active, onBack}); latest.current = {active, onBack};
  const guard = useRef(null);
  useEffect(() => {
    if (!active) return;
    const token = `review-${Date.now()}-${Math.random()}`;
    guard.current = token;
    const push = () => window.history.pushState({...window.history.state, idx:(window.history.state?.idx || 0)+1, sarahReviewDisplay:token}, '', window.location.href);
    push();
    const pop = () => {
      if (guard.current !== token || !latest.current.active) return;
      const stays = latest.current.onBack();
      if (stays) push();
      else guard.current = null;
    };
    const native = event => {
      if (!latest.current.active) return;
      event.preventDefault();
      // Native Back is synchronous at the bridge; use the same display step,
      // without waiting for Android to dispatch a browser history traversal.
      latest.current.onBack();
    };
    window.addEventListener('popstate', pop);
    window.addEventListener('sarah:display-back', native);
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('sarah:display-back', native);
      guard.current = null;
      if (window.history.state?.sarahReviewDisplay === token) window.history.back();
    };
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const key = event => {
      if (event.key !== 'Backspace' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="dialog"]')) return;
      event.preventDefault(); latest.current.onBack();
    };
    const mouse = event => {
      if (event.button !== 3) return;
      event.preventDefault();
      if (event.type === 'mouseup') latest.current.onBack();
    };
    const windows = [window, targetWindow].filter(Boolean);
    for (const w of windows) { w.addEventListener('keydown', key); w.addEventListener('mousedown', mouse); w.addEventListener('mouseup', mouse); w.addEventListener('auxclick', mouse); }
    return () => { for (const w of windows) { w.removeEventListener('keydown', key); w.removeEventListener('mousedown', mouse); w.removeEventListener('mouseup', mouse); w.removeEventListener('auxclick', mouse); } };
  }, [active, targetWindow]);
}

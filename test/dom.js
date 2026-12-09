// Minimal browser environment for running the blueprintsjs DOM editor under node:test.
import { JSDOM } from 'jsdom';

export function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
  const w = dom.window;
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define('window', w);
  define('document', w.document);
  for (const name of ['Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'DocumentFragment', 'MutationObserver', 'localStorage']) {
    if (w[name]) define(name, w[name]);
  }
  if (w.PointerEvent) define('PointerEvent', w.PointerEvent);
  define('getComputedStyle', w.getComputedStyle.bind(w));
  define('requestAnimationFrame', w.requestAnimationFrame.bind(w));
  define('cancelAnimationFrame', w.cancelAnimationFrame.bind(w));
  try {
    define('navigator', w.navigator);
  } catch {
    /* keep Node's own */
  }
  // same shims blueprintsjs's own test setup uses
  if (!w.Element.prototype.scrollIntoView) w.Element.prototype.scrollIntoView = function () {};
  define('CSS', { escape: (s) => String(s).replace(/["\\]/g, '\\$&') });
  return dom;
}

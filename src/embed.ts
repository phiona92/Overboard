/** Whether the app runs in a frame of its neighbour Manahoard. Installed on a phone, that is the only way the two can meet. */
export function embedded(): boolean {
  try { return window.parent !== window && window.parent.location.origin === location.origin; } catch { return false; }
}
export const goBack = () => window.parent.postMessage('overboard:close', location.origin);

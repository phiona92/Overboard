/** Whether the app runs in a frame of its neighbour Manahoard. Installed on a phone, that is the only way the two can meet. */
export function embedded(): boolean {
  try { return window.parent !== window && window.parent.location.origin === location.origin; } catch { return false; }
}
/** Its neighbour on the same address, wherever that is. */
export const MANAHOARD = new URL('../Manahoard/', document.baseURI).href;
/** Installed on an iPhone or iPad, links open in a browser without the data of the other installed app. */
export const cutOff = () => (navigator as { standalone?: boolean }).standalone === true;
export const goBack = () => window.parent.postMessage('overboard:close', location.origin);

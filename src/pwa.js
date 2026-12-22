export const APP_VERSION = __APP_VERSION__
export const STARTUP_LOAD_MODE = navigator.serviceWorker?.controller ? 'LOCAL' : 'ONLINE'

// A new deployment changes sw.js, which makes the browser cache the new version
// in the background. The open page keeps running and the next launch uses it.
export const registerServiceWorker = () => {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
}

/**
 * The LibreOffice and libvips engines need SharedArrayBuffer, which browsers
 * only allow on cross-origin isolated pages. Hosts that can't send the
 * COOP/COEP headers (such as GitHub Pages) get them from the service worker,
 * so a page that loaded without it has to reload once to pass through it.
 */
const RELOAD_KEY = 'bentopdf-isolation-reload';

function waitForActivation(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        worker.removeEventListener('statechange', check);
        resolve();
      }
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

export async function ensureCrossOriginIsolation(): Promise<void> {
  try {
    if (window.crossOriginIsolated) {
      sessionStorage.removeItem(RELOAD_KEY);
      return;
    }
    if (
      window.crossOriginIsolated === undefined ||
      !import.meta.env.PROD ||
      !('serviceWorker' in navigator) ||
      window.top !== window ||
      sessionStorage.getItem(RELOAD_KEY)
    ) {
      return;
    }

    const registration = await navigator.serviceWorker.register(
      `${import.meta.env.BASE_URL}sw.js`
    );
    // A worker from an older version doesn't add the headers yet.
    try {
      await registration.update();
    } catch {
      // Offline or unreachable: carry on with the installed worker.
    }
    const incoming = registration.installing || registration.waiting;
    if (incoming) await waitForActivation(incoming);
    await navigator.serviceWorker.ready;

    // Only once per tab, so that an unsupported browser can't loop.
    sessionStorage.setItem(RELOAD_KEY, '1');
    window.location.reload();
  } catch (error) {
    console.warn('[Isolation] Could not enable cross-origin isolation:', error);
  }
}

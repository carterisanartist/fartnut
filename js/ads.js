/**
 * NitroPay stubs.
 * After https://www.nitropay.com approval:
 * 1. Put their site script URL in index.html
 * 2. Set window.__FARTNUT_NITRO_SITE__ = true (or rely on real nitroAds)
 * 3. Replace ads.txt with their provided lines
 */
const SLOT_IDS = ["menu-ad", "chaos-ad", "pause-ad", "end-ad"];

export function initAds() {
  const enabled = Boolean(window.__FARTNUT_NITRO_ENABLED__);
  for (const id of SLOT_IDS) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (!enabled) {
      el.classList.add("ad-slot-empty");
      el.innerHTML = "";
      continue;
    }
    const name = el.dataset.nitro || id;
    try {
      window.nitroAds.createAd(name, {
        refreshLimit: 10,
        refreshTime: 30,
        renderVisibleOnly: true,
        sizes: [
          ["300", "250"],
          ["320", "50"],
        ],
        report: {
          enabled: true,
          wording: "Report Ad",
          position: "bottom-right",
        },
      });
      el.setAttribute("aria-hidden", "false");
    } catch {
      el.classList.add("ad-slot-empty");
    }
  }
}

initAds();

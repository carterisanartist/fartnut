/**
 * Ad loader — Adsterra (fast) primary, NitroPay optional when approved.
 * Config lives in js/ads-config.js (paste keys there, set enabled: true).
 */

const SLOT_MAP = {
  "menu-ad": "menu",
  "chaos-ad": "chaos",
  "pause-ad": "pause",
  "end-ad": "end",
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function hideSlot(el) {
  el.classList.add("ad-slot-empty");
  el.innerHTML = "";
  el.setAttribute("aria-hidden", "true");
}

function showSlot(el) {
  el.classList.remove("ad-slot-empty");
  el.setAttribute("aria-hidden", "false");
}

function isPlaceholderKey(key) {
  return !key || key.startsWith("PASTE_") || key.includes("XXX");
}

async function loadAdsterraBanner(el, unit) {
  if (!unit || isPlaceholderKey(unit.key)) {
    hideSlot(el);
    return false;
  }

  showSlot(el);
  el.innerHTML = "";

  // Adsterra reads a global atOptions right before invoke.js runs.
  window.atOptions = {
    key: unit.key,
    format: "iframe",
    height: unit.height || 250,
    width: unit.width || 300,
    params: {},
  };

  await new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.highperformanceformat.com/${unit.key}/invoke.js`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("adsterra invoke failed"));
    el.appendChild(s);
  }).catch(() => {
    hideSlot(el);
  });

  return true;
}

function loadAdsterraSocialBar(src) {
  if (!src || isPlaceholderKey(src)) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.body.appendChild(s);
}

async function initAdsterra(cfg) {
  const banners = cfg.adsterra?.banners || {};
  const entries = Object.entries(SLOT_MAP);
  for (const [domId, key] of entries) {
    const el = document.getElementById(domId);
    if (!el) continue;
    await loadAdsterraBanner(el, banners[key]);
    await sleep(150);
  }
  loadAdsterraSocialBar(cfg.adsterra?.socialBarSrc || "");
}

function initNitro(cfg) {
  if (!cfg.nitropay?.enabled && !window.__FARTNUT_NITRO_ENABLED__) {
    for (const id of Object.keys(SLOT_MAP)) {
      const el = document.getElementById(id);
      if (el) hideSlot(el);
    }
    return;
  }
  for (const id of Object.keys(SLOT_MAP)) {
    const el = document.getElementById(id);
    if (!el) continue;
    try {
      window.nitroAds.createAd(el.dataset.nitro || id, {
        refreshLimit: 10,
        refreshTime: 30,
        renderVisibleOnly: true,
        sizes: [
          ["300", "250"],
          ["320", "50"],
        ],
      });
      showSlot(el);
    } catch {
      hideSlot(el);
    }
  }
}

export async function initAds() {
  const cfg = window.__FARTNUT_ADS__ || { enabled: false };

  if (!cfg.enabled) {
    for (const id of Object.keys(SLOT_MAP)) {
      const el = document.getElementById(id);
      if (el) hideSlot(el);
    }
    return;
  }

  if (cfg.provider === "nitropay") {
    initNitro(cfg);
    return;
  }

  await initAdsterra(cfg);
}

initAds();

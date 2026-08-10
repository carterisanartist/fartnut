/**
 * Ad loader — Adsterra live, NitroPay optional later.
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

function loadScript(src, attrs = {}) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.async = true;
    s.src = src;
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`failed ${src}`));
    document.body.appendChild(s);
  }).catch(() => {});
}

async function loadAdsterraBanner(el, unit) {
  if (!unit || isPlaceholderKey(unit.key)) {
    hideSlot(el);
    return false;
  }

  showSlot(el);
  el.innerHTML = "";
  el.style.minWidth = `${unit.width}px`;
  el.style.minHeight = `${unit.height}px`;

  const domain = unit.domain || "www.highperformanceformat.com";

  window.atOptions = {
    key: unit.key,
    format: "iframe",
    height: unit.height || 250,
    width: unit.width || 300,
    params: {},
  };

  await new Promise((resolve) => {
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://${domain}/${unit.key}/invoke.js`;
    s.onload = () => resolve();
    s.onerror = () => {
      hideSlot(el);
      resolve();
    };
    el.appendChild(s);
  });

  return true;
}

function loadAdsterraNative(native) {
  if (!native?.invokeSrc || !native?.containerId) return;
  let box = document.getElementById(native.containerId);
  if (!box) {
    const host = document.getElementById("menu-ad") || document.body;
    box = document.createElement("div");
    box.id = native.containerId;
    box.className = "ad-native";
    host.parentElement?.insertBefore(box, host.nextSibling);
  }
  const s = document.createElement("script");
  s.async = true;
  s.dataset.cfasync = "false";
  s.src = native.invokeSrc;
  box.before(s);
}

function wireSmartlink(url) {
  if (!url) return;
  const btn = document.getElementById("chaos-open-btn");
  if (!btn) return;
  // Soft monetize: every Nth chaos-open goes via smartlink in a new tab first (optional).
  // Keep UX safe — only attach as data for future CTAs, don't hijack navigation.
  document.querySelectorAll("[data-smartlink]").forEach((a) => {
    a.setAttribute("href", url);
    a.setAttribute("rel", "sponsored noopener");
    a.setAttribute("target", "_blank");
  });
}

async function initAdsterra(cfg) {
  const a = cfg.adsterra || {};

  // Social bar + popunder once (popunder delayed so first paint isn't nuked)
  if (a.socialBarSrc) loadScript(a.socialBarSrc);
  if (a.popunderSrc) {
    const armPop = () => loadScript(a.popunderSrc);
    // Arm after first meaningful click OR 8s — common for popunder networks
    let armed = false;
    const arm = () => {
      if (armed) return;
      armed = true;
      armPop();
    };
    window.addEventListener("pointerdown", arm, { once: true, passive: true });
    setTimeout(arm, 8000);
  }

  loadAdsterraNative(a.native);
  wireSmartlink(a.smartlink);

  const banners = a.banners || {};
  for (const [domId, key] of Object.entries(SLOT_MAP)) {
    const el = document.getElementById(domId);
    if (!el) continue;
    await loadAdsterraBanner(el, banners[key]);
    await sleep(200);
  }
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

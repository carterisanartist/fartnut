const GA_ID = "G-9K1J5066LD";

function hostAllowed() {
  return location.hostname === "fartnut.com" || location.hostname === "www.fartnut.com";
}

function loadAnalytics() {
  if (!hostAllowed() || window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("consent", "default", {
    ad_storage: navigator.globalPrivacyControl === true ? "denied" : "granted",
    ad_user_data: navigator.globalPrivacyControl === true ? "denied" : "granted",
    ad_personalization: navigator.globalPrivacyControl === true ? "denied" : "granted",
    analytics_storage: "granted",
  });
  window.gtag("js", new Date());
  window.gtag("config", GA_ID);
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
}

export function track(name) {
  const body = JSON.stringify({ name, path: location.pathname });
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
  } else {
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }
  if (typeof window.gtag === "function") {
    window.gtag("event", name);
  }
}

loadAnalytics();

const pixel = new Image();
pixel.src = `/pixel.gif?p=${encodeURIComponent(location.pathname)}&r=${encodeURIComponent(document.referrer || "")}`;
pixel.alt = "";
pixel.width = 1;
pixel.height = 1;
pixel.setAttribute("aria-hidden", "true");
pixel.style.position = "absolute";
pixel.style.width = "1px";
pixel.style.height = "1px";
pixel.style.opacity = "0";
document.addEventListener("DOMContentLoaded", () => {
  document.body.appendChild(pixel);
});

window.fartnutTrack = track;

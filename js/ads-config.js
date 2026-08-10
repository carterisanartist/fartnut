/**
 * Adsterra live config — fartnut.com (publisher 5972952)
 * Keys/scripts from Adsterra Get Code. Do not reuse the same banner key in two slots.
 */
window.__FARTNUT_ADS__ = {
  enabled: true,
  provider: "adsterra",
  adsterra: {
    banners: {
      // Menu — 300x250
      menu: {
        key: "157a2e16f30c15e43909b8be5392dfdd",
        width: 300,
        height: 250,
        domain: "www.highperformanceformat.com",
      },
      // Command the Nut — 320x50
      chaos: {
        key: "47fd9dcbe9dc947ba0f82343d91fadf1",
        width: 320,
        height: 50,
        domain: "www.highperformanceformat.com",
      },
      // Pause — 468x60
      pause: {
        key: "3bd7114868478fc7d37f6ce6db4ab66e",
        width: 468,
        height: 60,
        domain: "www.highperformanceformat.com",
      },
      // End screen — 728x90 (centered / may scroll on mobile)
      end: {
        key: "6290d8d3585ab59a7f32e14c91e36297",
        width: 728,
        height: 90,
        domain: "www.highperformanceformat.com",
      },
    },
    // Optional side rail if layout ever has room (160x600)
    skyscraper: {
      key: "68bdbd4e1ca55e17432f32c2c45bf6cf",
      width: 160,
      height: 600,
      domain: "www.highperformanceformat.com",
    },
    // Optional mid skyscraper (160x300)
    halfSkyscraper: {
      key: "2c5cc7527ad5d65d33dc2db3a697d34c",
      width: 160,
      height: 300,
      domain: "www.highperformanceformat.com",
    },
    // DISABLED — social bar + popunder hijack page clicks / redirect on interact.
    // Do not re-enable without an explicit non-hijack test on Chromebook.
    socialBarSrc: null,
    popunderSrc: null,
    // Native banner (in-flow only; no click-steal)
    native: {
      invokeSrc:
        "https://pl30787989.effectivecpmnetwork.com/335e4f1181fdf043029a221236c4f6ca/invoke.js",
      containerId: "container-335e4f1181fdf043029a221236c4f6ca",
    },
    // Smartlink kept for optional sponsored CTAs only — never wire to document clicks
    smartlink: null,
  },
  nitropay: {
    enabled: false,
  },
};

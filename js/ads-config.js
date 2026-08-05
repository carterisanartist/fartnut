/**
 * Paste Adsterra keys here after you create units in their dashboard.
 * Sign up: https://adsterra.com → Publishers → Add website → fartnut.com
 *
 * Create banners sized 300x250 (and optional 320x50). Copy each unit's "key".
 * Optional: Social Bar → paste the script URL into socialBarSrc.
 *
 * Set enabled: true when keys are real (not the placeholder "PASTE_").
 */
window.__FARTNUT_ADS__ = {
  enabled: false,
  provider: "adsterra", // "adsterra" | "nitropay"
  adsterra: {
    // Example key looks like: a1b2c3d4e5f6...
    banners: {
      menu: { key: "PASTE_MENU_300x250_KEY", width: 300, height: 250 },
      chaos: { key: "PASTE_CHAOS_300x250_KEY", width: 300, height: 250 },
      pause: { key: "PASTE_PAUSE_300x250_KEY", width: 300, height: 250 },
      end: { key: "PASTE_END_300x250_KEY", width: 300, height: 250 },
    },
    // Optional sticky bar (Adsterra → Social Bar → anti-adblock script src)
    socialBarSrc: "",
  },
  nitropay: {
    // Keep false until Nitro approves. Then set true + real site script in index.html
    enabled: false,
  },
};

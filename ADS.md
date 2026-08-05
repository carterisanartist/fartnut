# Ads setup (Adsterra — fast path)

NitroPay can take a while. Use **Adsterra** while you wait.

## 1. Sign up (usually hours, not weeks)

1. Go to [adsterra.com](https://www.adsterra.com) → **Publishers**
2. Add website: `https://fartnut.com`
3. Category: Games / Entertainment
4. Wait for site approval (often same day / next day)

## 2. Create ad units

In Adsterra → **Placements** / **Get Tags**:

| Slot on site | Suggested unit |
|---|---|
| Menu | Banner **300×250** |
| Command the Nut | Banner **300×250** |
| Pause | Banner **300×250** or **320×50** |
| End screen | Banner **300×250** |
| Optional sticky | **Social Bar** |

Copy each unit’s **key** (long hex id).

## 3. Paste keys into the site

Edit [`js/ads-config.js`](js/ads-config.js):

```js
window.__FARTNUT_ADS__ = {
  enabled: true,
  provider: "adsterra",
  adsterra: {
    banners: {
      menu:  { key: "YOUR_KEY", width: 300, height: 250 },
      chaos: { key: "YOUR_KEY", width: 300, height: 250 },
      pause: { key: "YOUR_KEY", width: 300, height: 250 },
      end:   { key: "YOUR_KEY", width: 300, height: 250 },
    },
    socialBarSrc: "", // optional Social Bar script URL
  },
};
```

Then:

```bash
fly deploy --ha=false
# or push to main (CI deploys)
```

## 4. ads.txt

Replace [`ads.txt`](ads.txt) with the exact lines Adsterra shows for your site (required for good fill).

## Other fast networks (if Adsterra is slow too)

| Network | Vibe |
|---|---|
| [Monetag](https://monetag.com) / Propeller | Fastest, push/popunder, uglier |
| [ExoClick](https://www.exoclick.com) | Fast, adult-friendly fill |
| [HilltopAds](https://hilltopads.com) | Similar to Adsterra |
| Google AdSense | Apply anyway for free; don’t wait on it |

When NitroPay finally approves, switch `provider: "nitropay"` and drop their script into `index.html`.

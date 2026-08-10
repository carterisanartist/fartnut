# Ads setup — Adsterra LIVE on fartnut.com

Publisher / site id: `5972952`

## Wired now

| Unit | Where |
|------|--------|
| 300x250 | Menu |
| 320x50 | Command the Nut |
| 468x60 | Pause |
| 728x90 | End screen |
| Native Banner | Under menu ad |

## Explicitly disabled

| Unit | Why |
|------|-----|
| Social Bar | Steals / redirects site clicks |
| Popunder | Fires on any page interaction |
| Smartlink auto-wire | Would hijack CTAs |

Re-enable only with `adsterra.allowClickHijack: true` in `js/ads-config.js` after Chromebook click QA. Default stays off even if script URLs are present.

## Update keys

Edit [`js/ads-config.js`](js/ads-config.js), bump `?v=` on scripts in `index.html`, deploy.

## NitroPay later

When approved, set `provider: "nitropay"` and drop their site script into `index.html`.

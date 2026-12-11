# Lease Convert

**Convert retail rents and floor areas between Asia-Pacific, US and UK markets, in the way each market actually quotes them.**

**→ Open the app: [yiweidesigns.github.io/lease-converter](https://yiweidesigns.github.io/lease-converter/)**

Retail leasing has no common standard for quoting rent:

- **Shanghai** quotes RMB per m² per **day**.
- **Tokyo** quotes yen per **tsubo** per month.
- **Seoul** quotes won per **pyeong** per month.
- **Singapore** quotes S$ per **sq ft** per month.
- **Sydney** quotes A$ per m² per **year**.
- **London** quotes £ per sq ft per year on a **Zone A** basis for high-street shops.

Lease Convert is a small, fast web app that turns a rent and an area into another market's terms in one step. It's built for retail real estate brokers to use mid-conversation with a client.

---

## What it does

**Convert.** Built for one-handed use on a phone, with the whole quote and answer on one screen:

- **Type the quote as a sentence.** The screen reads like the quote you were given: "A **1,200 sq ft** shop in **the UK** at **£85 psf** a year." Tap any white word to change it.
  - **Area** and **Rent** open a number pad that slides up from the bottom, with the unit (m², sq ft, or the market's own ping, tsubo or pyeong) above the keys. A live line shows the converted figure while you type.
  - In the Rent pad, choose **Per sq ft** (or m², tsubo…) or **Whole space**, the way US and Australian listings often quote a total, and the **day, month or year** the rent covers.
  - Tap the market to pick from a list of all 15 markets. Each market's usual unit and period are filled in for you, and the currency always follows the market.
- **The answer card** shows the rent in the destination market's own terms in large type, with the area in its unit and the total rent a month. Tap the destination name on the card to change it.
- **ⓘ Check before you quote.** Where a market has a known quirk (key money in Korea, gross-area shop listings in Hong Kong, Zone A in London), a small button on the card shows how many notes to check, and opens them under the answer.
- **Swap** reverses the conversion and carries your figures across.
- **Copy result** copies a two-line summary to paste into WhatsApp, WeChat or an email: the quote as typed, then the converted rent, area and monthly total. The button turns white with a tick while it says Copied.
- **Your last quote is kept.** Come back within 30 minutes and everything is still filled in. After that the app opens with blank figures, and for 24 hours the empty answer card offers your last quote back with a **Restore** button.
- **Language.** The globe at the top right opens an App language menu. Only English is available so far; Simplified Chinese, Traditional Chinese and Japanese are marked "Coming soon".

**Markets.** For each of the 15 markets: how rent is quoted, the area basis, and what to check before you quote. Search by market or currency, and tap a row to open it.

**About.** Tap the ruler at the top left. It has:

- **A note box** to send feedback straight to the maker, with an optional email if you'd like a reply.
- **Preferences:** Appearance (Auto, Light or Dark), Quote tips (turns the ⓘ notes on the answer card off), and Default location, the market Convert opens with ("None" reopens on the market you used last).
- **Disclaimer,** with the date of the exchange rates in use.

**Motion.** Sheets, the answer, Copy, Swap, tabs and the menus move with soft springs, and a small paper plane carries your note away when you send it. With Reduce Motion turned on, these become plain fades or no motion.

## Markets covered

| Market | Retail rent is quoted as |
|---|---|
| Australia | A$ per m² per year |
| China (Mainland) | RMB per m² per day |
| Hong Kong | HK$ per sq ft per month |
| India | ₹ per sq ft per month (carpet area) |
| Indonesia | Rp per m² per month (+ service charge) |
| Japan | ¥ per tsubo per month |
| Malaysia | RM per sq ft per month |
| Philippines | ₱ per m² per month |
| Singapore | S$ per sq ft per month |
| South Korea | ₩ per pyeong per month |
| Taiwan | NT$ per ping per month |
| Thailand | ฿ per m² per month |
| United Kingdom | £ per sq ft per year (high street usually Zone A) |
| United States | US$ per sq ft per year (often NNN) |
| Vietnam | US$ per m² per month |

Ping (Taiwan), tsubo (Japan) and pyeong (Korea) are the same unit: **1 = 400⁄121 m² ≈ 3.306 m² ≈ 35.58 sq ft**. Per-day rents convert to per-month at **365 ÷ 12 = 30.42 days**.

**UK Zone A:** a Zone A rate applies only to the front 20 ft (6.1 m) of a shop, and each further 20 ft is valued at half. The app converts a Zone A rate as typed and shows a warning, because the rent per actual sq ft is lower.

## Install it on your phone

It's a Progressive Web App, so it installs from the browser with no app store.

- **iPhone:** open the link in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open the link in Chrome, tap **⋮**, then **Add to Home screen**.

It opens full-screen like a native app. After the first visit it also works offline, using the most recently loaded exchange rates.

## Data and how often it updates

| Data | Source | Updated |
|---|---|---|
| Exchange rates | [open.er-api.com](https://open.er-api.com) | The source publishes daily. The app loads the latest rates each time it opens and keeps the last ones on your phone for offline use. |
| Quoting conventions and market notes | Broker research, confirmed against local market practice | Reviewed as needed |

> **Disclaimer:** All figures are indicative. Exchange rates are mid-market. Conventions vary by landlord and building. Always verify a quote's area basis, what's included (service charge, management fee, outgoings), and the current figures before advising a client.

## How it's built

Plain HTML, CSS and JavaScript, with no framework and no build step. The only library is [Motion](https://motion.dev), kept as a local file.

```
index.html               Page structure: Convert, Markets and About
CHANGELOG.md             What changed in each release
app.css                  Colours, type and components, light and dark themes, phone and desktop layout
app.js                   Conversion maths, sheets, pages, exchange rates, feedback
motion/tokens.js         Every animation duration, easing and spring, in one place
vendor/motion-15.0.2.js  The Motion animation library
data.js                  Market conventions, notes and fallback exchange rates
sw.js                    Service worker for offline use
manifest.webmanifest     Home-screen app settings
```

- **Phone first:** on a phone the app fills the screen. On a computer it shows in a phone-sized frame in the middle of the page.
- **Accessibility:** every control is labelled, the answer is announced to screen readers, keyboard focus is visible, and the app respects Reduce Motion. Text boxes use 16px type so iPhone doesn't zoom in when you tap them.
- **Privacy:** there are no accounts, no tracking and no analytics. Your settings and last quote stay on your phone. The app loads exchange rates from open.er-api.com and fonts from Google Fonts. A feedback note, and the email you add to it, are sent to the app's [Supabase](https://supabase.com) database only when you press Send, together with the app version and the two markets on screen. Notes can be added but not read with the key in the app.

### Run it locally

```bash
python3 -m http.server 5178
```

Then open <http://localhost:5178/?test> (`?test` keeps the developer motion panel from loading on your own machine).

### Changing it

After changing any file, bump the `?v=` numbers in `index.html` and `VERSION` in `sw.js`, so that installed copies pick up the change.

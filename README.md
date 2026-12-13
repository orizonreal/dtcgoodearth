# DTC Good Earth landing page

Static HTML and vanilla JavaScript for an authorised DTC Group channel partner. Montserrat and Nunito Sans are self-hosted. The page uses a green and cream palette and serves developer artwork locally.

## Settings

Edit `userassets/js/site-config.js`, then run `node tools/generate-seo.js`. It rebuilds the HTML, metadata, schema, sitemap, robots.txt, llms.txt, manifest and Vercel configuration. Change the dates and prices in the configuration. Supported price formats include `₹48 Lakh` and `₹1.07 Cr`. If pricing changes, rerun optimization to refresh the social image.

Set the production and Vercel host names, channel-partner business details, contact numbers, verified map pin and tracking container. The preview is marked noindex while the production domain is unset. Add the channel-partner identity and RERA number to emit RealEstateAgent structured data. Confirm the remaining project facts before release.

## Leads and tracking

All four forms use `submitLead()` in `userassets/js/site.js`. A configured endpoint receives a JSON POST with name, normalized phone, optional email, unit, timeline, visit day/time, requested item, form ID, consent, page URL, attribution and timestamp. The endpoint should accept JSON and allow the site origin via CORS. With no endpoint, the form opens a WhatsApp message on the configured channel-partner number. A failed endpoint offers a WhatsApp link when that number is configured.

A valid GTM ID adds a deferred head script and the noscript iframe. The data layer receives `generate_lead`, `click_whatsapp`, `click_call` and `open_enquiry_modal`. Verify tracking against the production container once supplied.

Brochure and detailed plan requests go through the enquiry modal. The website accepts the request and the channel-partner team fulfils it. Source artwork and brochure PDFs are excluded from deployments. Store the approved brochure in your private fulfilment workflow.

## Local preview and QA

```shell
python -m http.server 8080
```

Open http://localhost:8080/. After installing the package dependencies, install the browser with `npx playwright install chromium` and run `npm run qa`. Use `npm run lighthouse` while the server is running. Screenshots and Lighthouse JSON go into `qa-screenshots/`. The form checks intercept submissions and exercise both routing paths using test data. For release QA use `npm run qa -- --require-media`. The `--local-files` option lets Playwright serve the project files when local HTTP is restricted.

## Images and video

```shell
node tools/fetch-assets.js
npm install
node tools/optimize-images.js
node tools/generate-seo.js
```

The downloader writes official artwork and an index under `assets/source/`. Its additional-media inventory is `assets/source/extras.json`. The optimizer selects the largest available source for each indexed asset, builds WebP sets and responsive crops, creates icon and social assets, and records dimensions in `assets/optimized/manifest.json`. Update image mappings, captions and verified plan information in `tools/media.json` before optimizing. Set `heroFile` there to use a different official source image.

The site includes DTC Group’s published YouTube walkthrough, `pvcG4UBecT4`, loaded on tap. To switch to self-hosted media, put the source under `assets/source/`, set `videoFile` in `tools/media.json`, and rerun the optimizer with ffmpeg installed. Set `videoSrc` to `assets/video/walkthrough.mp4`. Clear both video settings to hide the section and its nav link.

## Media included in this build

| Page use | Official source |
| --- | --- |
| Hero render | `2025/07/lead.png` |
| Cascading Swimming Pool | `2025/05/1.png` |
| 2 & 3 BHK Homes | `2025/05/3.png` |
| Natural Pond & Floating Deck | `2025/07/03.jpg`, waterfront render |
| Stepped Garden & Reflexology Path | `2025/07/04.jpg`, stepped garden render |
| Gallery | `2025/07/01.jpg`, `02.jpg`, `03.jpg`, `04.jpg`, `06.jpg` |
| Logo and icons | Official white logo on green and official favicon |
| Plan A | Developer plan, 3 BHK 2T, 662 sq ft carpet |
| Additional rendering | `2025/08/Banner-Image-1-scaled.jpg` in source assets |

`2025/05/4.png` depicts storefronts and is kept as source reference pending confirmation of the commercial plaza. The gallery contains the five renders shown on the developer’s live page. `05.jpg` remains an optional download probe.

## Before release

- Enter company name, CP RERA, office address, phone, WhatsApp, production domain, Vercel host, GTM ID, lead endpoint and social links.
- Supply the verified map pin, map artwork, and the official colour logo if preferred.
- Supply the brochure PDF and confirm carpet-area ranges, possession timing, Orchid International School distance, pickup and drop, and whether the infinity pool wording and commercial plaza can be published.
- Retrieve plans B, C, D, E, F, F3 and G. Plan F is labelled 2 BHK by the developer. Verify the other unit labels and printed areas from the images.
- Verify the original `2.png` highlight, `05.jpg` if available, and the WordPress media inventory. The fallback assets above are official developer renders.
- Run the production mobile Lighthouse audit and verify live lead delivery, GTM and SEO after configuration.



## Preview QA results

- Chromium passed all 14 requested widths plus two landscape viewports. Checks covered overflow, loaded images, anchors, menu, stacked enquiry and privacy modals, gallery navigation and Plan A zoom.
- All four forms passed invalid and valid submissions with both a simulated JSON endpoint and a simulated WhatsApp destination.
- Lighthouse mobile (Performance / Accessibility / Best Practices / SEO): 93 / 100 / 100 / 66. LCP 2.80 s, CLS 0.000, and total transfer 546 KiB. The preview uses noindex. Production timing, INP and device-specific browser behaviour require separate verification.
- The available gallery and Plan A were tested. Release QA still requires the other seven plans and location map.

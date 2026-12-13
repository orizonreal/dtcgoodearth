# DTC Good Earth landing page

Static HTML and vanilla JavaScript for an authorised DTC Group channel partner. The site serves developer artwork and self-hosted fonts locally.

## Settings and SEO

The canonical site is `https://www.goodearth-kolkata.in`. Run `npm run seo` after editing `userassets/js/site-config.js` to rebuild HTML, metadata, sitemap and structured data. The generator requires `SITE_URL`. Channel-partner identity, address, social links and GTM are optional.

### If the production domain changes

1. Set `SITE_URL` to the new HTTPS domain in `userassets/js/site-config.js`.
2. Run `npm run seo` and confirm the canonical, social image URLs and sitemap use the new domain.
3. Add and verify the domain in Vercel.
4. Deploy the updated files and verify the redirect from `dtcgoodearth.vercel.app` to the new domain.

If prices change, rerun the optimizer so the social image reflects them.

## Google Sheets leads

The site uses `https://script.google.com/macros/s/AKfycbxCOcIFIGk_gCO9ntViFVvZ6K-blaG83J4HYUk4rcIQL_5ED7CCwu4Sb7vwWW7Wvg4S/exec`. The configured Apps Script writes to **DTC Good Earth Leads** in spreadsheet `1UDtBlPjCvdMm5JJfqITlalzPvU_I1O3-Y2ICdYbDv-4`. The website and the Sheet use the same 18 fields, in this order:

```text
name, phone, email, unit, timeframe, visit_day, visit_time, requested_item,
form_id, page_url, utm_source, utm_medium, utm_campaign, utm_term, utm_content,
gclid, fbclid, website
```

Phone is normalized to `+91XXXXXXXXXX`. Missing fields are empty strings. The `website` input is a honeypot and must remain empty. The contact consent, Privacy Policy and Terms appear under the submit action. The script writes lead values as plain data and escapes formula-like values.

Each form validates, disables submission and pushes `generate_lead` before posting a JSON string as plain text with keepalive. It waits up to 2.5 seconds, then shows **Open WhatsApp** and navigates the same tab to the prepared message, including when the endpoint returns an error or times out. The visitor taps Send in WhatsApp.

To update the script, open **Extensions → Apps Script** from the Sheet, apply `tools/apps-script-lead-endpoint.gs`, then edit the web app deployment to use a new version. Verify the deployed `/exec` endpoint with one agreed test enquiry. The call and WhatsApp numbers come from `userassets/js/site-config.js`.

The enquiry modal handles brochure and detailed plan requests. Keep the approved brochure in the team's fulfilment workflow. A configured GTM container loads after page load and receives `generate_lead`, `click_whatsapp`, `click_call` and `open_enquiry_modal` events.

## Local preview and QA

```shell
npm install
npx playwright install chromium
node tools/generate-seo.js --preview
python -m http.server 8080
```

Run `npm run qa -- --require-media` and `npm run lighthouse` while the server is running. QA writes screenshots and reports to `qa-screenshots/`. The form tests intercept Apps Script and WhatsApp, exercise success, error and timeout, and save screenshots for unexpected visible TODOs or empty boxes. Use `npm run qa -- --local-files --require-media` when local HTTP access is restricted.

## Media

`node tools/fetch-assets.js` retrieves the base media and WordPress extras. `node tools/optimize-images.js --all` generates the published renditions and local reference derivatives. See `assets/source/index.json` and `assets/source/extras.json` for developer provenance. The sources and reference derivatives are excluded from deployments. `tools/media.json` sets image assignments.

| Page use | Developer artwork |
| --- | --- |
| Hero | `2025/08/Banner-Image-1.jpg`, 6048 × 3616 garden render with the logo and headline baked in |
| Logo | `2025/05/Good-Earth-Logo-2.png`, dark logo on white |
| Highlights | `1.png` pool, `3.png` homes, `03.jpg` waterfront, `04.jpg` stepped garden |
| Location | `2025/07/Map.png` |
| Gallery | `01.jpg`, `02.jpg`, `03.jpg`, `04.jpg`, `06.jpg` |
| Walkthrough | DTC Group YouTube `pvcG4UBecT4`, loaded on tap |

### Source inventory

Original media consists of 63 files plus `index.json` and `extras.json`. Scaled, original and small floor-plan variants are present where listed by the developer.

| Directory | Contents |
| --- | --- |
| `2025/02` | White logo and 1536px variant, Rectangle-30 background |
| `2025/05` | Highlights 1–4, Frame-38 and Frame-38-1, dark logo, Group-38-1 and Group-39-1, Rectangle-22/23/27 safety images |
| `2025/06` | Three 3D floor/roof plans and their scaled copies, fire-safety image and icon, Palmgrove map and scaled copy |
| `2025/07` | Gallery 01–04 and 06, plans A–G and F3 with variants, two banners, two favicon sizes, lead artwork, project map and Master.svg |
| `2025/08` | Tall banner render with marketing copy and its scaled copy |

`Use-this-logo.png` and gallery `05.jpg` returned 404. The dark logo in the extras is used in place of the former. `Master.svg` is an empty SVG image container with no embedded image reference or visible plan.

### WordPress extras

| File (original name) | Visual classification |
| --- | --- |
| Banner-Image-1.jpg | Landscaped tower render with an overlaid logo and tagline |
| Banner-1.jpg | Earlier evening exterior tower render |
| Banner.jpg | Alternate evening exterior render with a closer framing |
| Master.svg | Empty SVG image container, no visible artwork |
| DTC_Good-Earth-White-LOGO.png | White project logo |
| Good-Earth-Logo-2.png | Dark project logo used on light surfaces |
| 3BHK-TYPE-2-GROUND-FLOOR.png | 3D ground-floor cutaway |
| 3BHK-TYPE-2-FIRST-FLOOR.png | 3D first-floor cutaway |
| 3BHK-PREMIUM-TYPE-1-ROOF.png | 3D premium roof/terrace cutaway |
| Fire-safety.jpg | Fire-hose reel and extinguisher photo |
| Location-Map_Palmgrove.png | Palmgrove location map kept as reference |
| Frame-38-1.png | Dark leaf-pattern background artwork |
| Frame-38.png | Larger dark leaf-pattern background with accent shapes |
| Group-39-1.png | Darkened poolside render |
| Group-38-1.png | Alternate darkened poolside render |

### Printed carpet areas

The plan captions and displayed ranges are read from `floorPlans` and `carpetRanges` in `userassets/js/site-config.js`.

| Plan | Unit | Carpet area |
| --- | --- | ---: |
| A | 3 BHK | 662 sq ft |
| B | 2 BHK | 551 sq ft |
| C | 2 BHK | 541 sq ft |
| D | 3 BHK | 662 sq ft |
| E | 3 BHK | 752 sq ft |
| F | 2 BHK | 538 sq ft |
| F3 | 3 BHK | 658 sq ft |
| G | 3 BHK | 752 sq ft |

## Before release

- Supply the legal channel-partner name and agent WBRERA registration number if those should be displayed.
- Supply either a GTM or GA4 ID if tracking is needed. GTM takes precedence. Verify one real enquiry reaches the Sheet and opens the configured WhatsApp number.
- Supply optional office address, social links, verified map pin, possession timing, Orchid International School distance and developer intro. Confirm whether pickup and drop should appear.
- Provide the approved brochure PDF for fulfilment. Confirm the infinity pool and commercial plaza details before adding either to the copy.
- Verify the production canonical and sitemap after deployment.

## Site-visit layout and search metadata

The site-visit section uses the alternate evening tower render, with 600, 900 and 1200 px AVIF and WebP variants. Mobile shows the visit benefits and form without the image. The same form posts the existing lead payload and opens WhatsApp.

The answer-first summary, floor-plan sizes, amenities, and structured data use the facts in the site config. Set the optional verification token, video upload date, agent details, exact coordinates, or available-unit count when those values are confirmed.


## Caching and Analytics

Set the GA4 ID in site config to enable page views and the existing enquiry events. Set a GTM ID to use GTM instead. The Google tag loads after the page-load event.

The SEO generator hashes stylesheet and script references. The image optimizer hashes the encoded responsive files and enforces byte budgets. Run the optimizer and then regenerate SEO metadata if source art changes.

## QA results

All 16 viewport checks passed, including the four safety titles and icons, invalid visible values, and image loading. All seven mocked lead paths passed. Separate mocked checks verified the disabled, GA4-only and GTM-precedence configurations.

The local Lighthouse mobile report scored 96 Performance, 100 Accessibility, 100 Best Practices and 100 SEO, with LCP of 2.275 seconds. The image inventory records local file bytes, intrinsic dimensions and the dimensions observed during viewport QA. The externally hosted YouTube thumbnails could not be downloaded for byte-size verification.

# PlayPDF SEO implementation and launch plan

Production domain: **https://playpdf.browserailab.com/**

## Audit and priorities

The live homepage inspected on 17 December 2026 returned HTTP 200 but contained
`robots: noindex, nofollow`, no canonical URL, and no Open Graph metadata. The
previous build required `NEXT_PUBLIC_SITE_URL` to be supplied to enable indexing.
The code changes below are ready for deployment; inspecting the existing live
site does not publish the new build.

1. **Enable discovery:** use the verified production domain by default, allow
   production crawling/indexing, and keep staging builds out of search.
2. **Describe every page:** unique titles and descriptions, canonical URLs,
   Open Graph metadata and Twitter/X large-image cards.
3. **Create share images:** generate a branded 1200 × 630 PNG for every public
   page and routed tool. Images are static files, so social crawlers need no
   JavaScript or image-rendering server.
4. **Explain the site:** Organization and WebSite JSON-LD, WebApplication data
   for the homepage, Studio and tool pages, a dashboard collection, and tool
   breadcrumbs. Keep the existing readable instructions, limitations, FAQs and
   related-tool links. Correct the outdated FAQ about editing existing PDF text.
5. **Prevent regressions:** check the actual exported HTML and images after
   every build; test production and preview indexing rules and crawler access.

## Implemented

- `lib/site.ts`: validated canonical origin; production domain fallback;
  development, Vercel preview and explicit staging builds are noindexed.
- `lib/seo.ts`: one metadata registry for the eight main pages and a shared
  metadata generator for tools. Each page includes matching search/OG/Twitter
  titles and descriptions, its own canonical and image, image dimensions and
  alt text, and Googlebot preview directives.
- `app/og/[image]/route.ts`: build-time PNG generation, using the existing logo
  and site colors. All 37 social images are exported to `out/og/`.
- `app/robots.ts`, `app/sitemap.ts`: production crawl access and 34 canonical,
  indexable URLs. The three experimental tools stay noindexed and outside the
  sitemap. Planned tools have no public production routes. Modification dates
  are omitted because reliable content change dates are not tracked.
- `lib/structured-data.ts`, `components/site/JsonLd.tsx`: escaped JSON-LD with
  real site features and free pricing. No fabricated ratings or reviews.
- `public/favicon.ico`, `public/brand-icon.png`,
  `public/apple-touch-icon.png`: raster brand icons alongside the SVG favicon.
- The 404 response stays noindexed and does not inherit the homepage canonical.
- `scripts/check-seo.mjs`: build checks for unique titles/descriptions,
  canonicals, OG/Twitter metadata, real PNG dimensions, parseable JSON-LD,
  server-rendered headings, sitemap membership and crawler directives.
- Unit and desktop/mobile browser tests cover indexing defaults, staging
  exclusions, crawler-visible HTML without JavaScript, image responses,
  client navigation, filtered dashboard canonicals and genuine 404 responses.

## Build and verify

```sh
npm run build
npm run seo:check
npm run lint
npm run typecheck
npm test
npx playwright test tests/e2e/seo.spec.ts
```

`npm run build` automatically runs the export audit after CSP hardening.
`npm run seo:check` additionally requires an indexable production homepage.

For a staging build on a host other than Vercel:

```sh
PLAYPDF_NOINDEX=1 npm run build
```

Keep `NEXT_PUBLIC_SITE_URL` set to the production origin for preview canonicals.
Vercel's `VERCEL_ENV=preview` / `development` disables indexing automatically.
An origin other than the verified production domain is also noindexed. A future
domain migration must update `PRODUCTION_URL` in `lib/site.ts` and configure
permanent redirects on the hosting platform. Canonicals point to HTTPS URLs
with the trailing-slash convention already configured in Next.js.

Optional verification tokens can be set with `GOOGLE_SITE_VERIFICATION` and
`BING_SITE_VERIFICATION`; see `.env.example`. These are webmaster verification
values, not analytics scripts. Rebuild after changing them.

## Production launch and follow-up

1. Deploy the updated production build through the site's existing pipeline.
   Ensure `PLAYPDF_NOINDEX` is unset or `0` in production and `VERCEL_ENV` is
   `production` when supplied by the host.
2. Check the live homepage and representative tool pages for `index, follow`,
   their canonical URL, and a working public OG image. Confirm
   `/robots.txt` permits crawling and `/sitemap.xml` contains production URLs.
   A missing URL must return HTTP 404 rather than a successful fallback page.
3. Verify the domain in Google Search Console, using a DNS record or the
   optional HTML verification token. Submit
   **https://playpdf.browserailab.com/sitemap.xml**. Inspect the homepage,
   Studio and important tools, and request indexing after the new build is live.
   Optionally add the site and sitemap to Bing Webmaster Tools.
4. Validate representative pages with Google's Rich Results Test and the
   Schema.org validator. Application markup describes the real product;
   without genuine ratings/reviews it does not establish eligibility for
   Google's software-app rich result. Do not invent reviews to satisfy it.
5. Refresh cached social previews with the platform's debugger/inspector after
   deployment. Confirm both the homepage and a tool show their own image/title.
6. Monitor Search Console indexing, search queries and Core Web Vitals. Measure
   mobile performance using PageSpeed Insights after release and prioritize
   observed issues. These changes add no client-side SEO package or analytics.
7. Keep tool descriptions, limitations, internal links and readiness status
   accurate as features change. Write useful original content for real PDF
   tasks; avoid duplicate doorway pages or keyword stuffing.

Search engine discovery, ranking and rich-result display are controlled by the
search engines and cannot be guaranteed by code changes. Search Console access,
index submission, real-user performance and ongoing content work remain part
of the launch and maintenance process.

## References

- [Google SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
- [Google SoftwareApplication guidelines](https://developers.google.com/search/docs/appearance/structured-data/software-app)
- [Google Rich Results Test](https://search.google.com/test/rich-results)
- [Schema Markup Validator](https://validator.schema.org/)
- Next.js implementation follows the installed 16.4.6 documentation in
  `node_modules/next/dist/docs/`, especially metadata, JSON-LD and static exports.

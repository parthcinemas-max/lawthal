# Newsroom requests from the publisher

Every newsroom run reads this file FIRST and works through every open request before its regular screen.
Mark a request done (with the slug, or the reason it was dropped) when finished. Requests override the
7-day window: research them whatever their date (up to 60 days back).

## Open

1. Supreme Court: Twinstar Technologies Ltd v. Bank of Maharashtra & Ors., 2026 INSC 1214, judgment of
   16 November 2026 (Videocon group CIRP). Debentures are not "payment" to dissenting financial creditors
   under s.30(2)(b) IBC; CoC not functus officio; NCLAT remand guardrails; NCLT cannot cure by directing cash;
   foreign oil and gas assets of subsidiaries outside the CIRP. Judgment PDF from api.sci.gov.in / sci.gov.in.
2. GIFT City & IFSC: Department of Economic Affairs notifications S.O. 6195(E) and S.O. 6196(E) of
   13 November 2026 (commodity trading as a financial service / financial product in IFSC). Source: e-Gazette
   or IFSCA.
3. GIFT City & IFSC (or the section that fits best): MCA amendment rules of November 2026 on direct overseas
   listing of Indian companies (including listing on IFSC exchanges). Source: e-Gazette or mca.gov.in.
4. Catch-up sweep: for every section, screen from the day after its latest piece back to 45 days for any other
   decided or issued development rating 6/10 or more not yet covered. Official sources first (IFSCA What's
   New, circulars, regulations; giftgujarat.in/updates; e-Gazette; sezindia.gov.in; sci.gov.in; Gujarat HC).

5. The bar is now 6/10 (publisher's decision, 13 Dec 2026). Reconsider the items the 13 December runs dropped
   only for rating 6-7.5 (see content/newsroom-log/2026-12-13-2105.md), for example: Union of India v. Vedanta
   Ltd (Delhi HC, 10 Dec, Ssangyong); PISLA v. Haldia Coke (NCLT Special Bench, 7 Dec, applying Videocon);
   IFSCA circular IFSCA-CMIR/63/2026-CMIR (11 Dec, ODI in capital market intermediaries); IFSCA CERT-In
   advisories circular (25 Nov); Naval Overseas v. ITO (Gujarat HC, 10 Dec); Mukesh Malhotra v. Ramniwas
   Rawat (SC, 9 Dec); Accelarated Freeze Drying v. CIT (SC, 8 Dec, slump sale); IOCL v. Madan Ram (Calcutta HC,
   11 Dec); Pr. CIT v. Teras Ispat (Delhi HC, 7 Dec). Also every item rated 6 to 7.5 in content/newsroom-log/2026-12-13-2132-catchup.md, starting with the MCA
   G.S.R. 968(E) overseas-listing rules (already researched and verified, re-rated 7) and the Supreme Court items
   rated 7-7.5 there (Kanhaiya Lal, Seclink/Dharavi tender, Dhanalakshmi Srinivasan Trust, Muhammed Ayoob v. BPCL,
   Sucheta Dalal, IOCL v. Karnataka) and the High Court items rated 7 (Jiostar v. CCI, Karrvin Power v. RBI, DGFT v.
   Alstom, Kit Cat v. Mars etc.). Publish those that reach 6 and pass every other gate
   (official primary source, verified, compliance). Still drop anything pending, interim or reserved.
: use `--catch-up` with both `node scripts/newsroom-add.mjs` and
`node scripts/schedule.mjs`.

## Done

- Request 1 (Twinstar, 2026 INSC 1214): published as supreme-court-debentures-are-not-payment-to-dissenting-creditors-and-v-20261116 (significance 7). Judgment read from the IBBI copy (api.sci.gov.in URL not located).
- Request 2 (S.O. 6195(E)/6196(E)): published by another session as ifsc-commodity-trading-notified-financial-service-product-20261113.
- Request 3 (MCA G.S.R. 968(E)): published as direct-listing-at-gift-ifsc-widens-to-debentures-preference-shares-and-20261103 (significance 6).
- Request 4 (45-day sweep): done in the 21:40 run; nothing else rated 6 or more found beyond the items already listed in the 2132 catch-up log (see content/newsroom-log/2026-12-13-2140.md).

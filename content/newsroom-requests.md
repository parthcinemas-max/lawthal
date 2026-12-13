# Newsroom requests from the publisher

Every newsroom run reads this file FIRST and works through every open request before its regular screen.
Mark a request done (with the slug, or the reason it was dropped) when finished. Requests override the
7-day window: research them whatever their date (up to 60 days back).

## Open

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

## Request 6 (13 Dec 2026, publisher): fresh coverage only
The publisher removed every piece from the original launch batch. Do not re-add any of these slugs or re-cover their subjects, the front-of-pack food-labelling judgment above all: sc-front-of-pack-*, gujarat-hc-ca-firm-is-industry-*, sc-balance-sheet-entries-*, karnataka-hc-bnss-223-*, gujarat-hc-successor-bank-*, gujarat-hc-penal-charges-*, ifsca-gpu-ai-data-centre-*, sez-third/fourth/fifth-amendment-rules-2026-*, analysis-exam-brief-section-7-*, delhi-hc-interim-order-facial-recognition-*. Fill the site with fresh developments, newest first.

## Request 7 (13 Dec 2026, publisher): archive of at least 100 more pieces
Being done by eight one-off "Lawthal archive desk" sessions, one partition each. The daily newsroom must NOT work these partitions; it continues with new developments only. Each desk marks its line done here with its count.
- A. supreme-court, decided 1 Nov - 13 Dec 2026
- B. supreme-court, decided 1 Sep - 31 Oct 2026
- C. supreme-court, decided 1 Jul - 31 Aug 2026
- D. high-courts (other than Gujarat), decided 1 Nov - 13 Dec 2026
- E. high-courts (other than Gujarat), decided 1 Aug - 31 Oct 2026
- F. gujarat (Gujarat High Court, GSTAT/NCLT Ahmedabad, Gujarat tribunals), decided 1 Aug - 13 Dec 2026
- G. gift-city (IFSCA regulations, circulars, master circulars, DEA/RBI/SEBI notifications for IFSC), issued 1 Jun - 13 Dec 2026
- H. sez (SEZ Rules amendments, DoC instructions, Board of Approval decisions, SEZ court rulings), issued 1 Jun - 13 Dec 2026
Bar 6/10. Fresh, newest first within each partition. Never re-cover anything listed under Request 6.

## Request 8 (13 Dec 2026, publisher): CURRENT AFFAIRS ONLY. Nothing older than 1 December 2026. Overrides Requests 4, 5 and 7.
Only developments decided or issued on or after 1 December 2026. newsroom-add and the build now refuse anything with an earlier eventDate (site.config.json schedule.minEventDate). Any desk or run whose partition lies wholly before December: stop now, write a one-line log, and push nothing else. Any desk whose partition overlaps December: work only 1 December onwards.
- Desk C (high-courts: Delhi and Bombay High Courts, decided 1-13 Dec 2026): DONE, 5 pieces (see content/newsroom-log/2026-12-13-2215-desk-C.md).

## Request 9 (13 Dec 2026, publisher): SEZ commentary
Every SEZ gets many updates a month: cover them as commentary, bar 3/10 for the sez section (see NEWSROOM.md, "SEZ commentary"). December 2026 onwards. Desk H is doing 1-13 December; the daily newsroom continues it every day.

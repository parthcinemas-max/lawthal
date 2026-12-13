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
   decided or issued development rating 8/10 or more not yet covered. Official sources first (IFSCA What's
   New, circulars, regulations; giftgujarat.in/updates; e-Gazette; sezindia.gov.in; sci.gov.in; Gujarat HC).

Pieces from these requests go live at once: use `--catch-up` with both `node scripts/newsroom-add.mjs` and
`node scripts/schedule.mjs`.

## Done

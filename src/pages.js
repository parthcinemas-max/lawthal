// Standing pages a digital current-affairs publisher in India should carry. Bracketed fields come from
// site.config.json "publisher" and must be completed before launch.
export const PAGES = (cfg) => {
  const p = cfg.publisher, g = p.grievanceOfficer;
  return {
    "why-lawthal": { title: "Why Lawthal", body: `
<figure class="why-fig"><img src="media/lothal.jpg" alt="An artist's impression of the Harappan port of Lothal at sunset: boats in a brick-walled dock, porters carrying goods to a warehouse, the town and the river beyond." loading="lazy"><figcaption>An artist's impression of Lothal, created with the help of AI. It is an illustration, not an archaeological reconstruction.</figcaption></figure>
<p class="why-lede">Four thousand years ago, Lothal in Gujarat was India's gateway to the world's trade. Today, GIFT City and the Special Economic Zones are. Our name, Lawthal, joins <i>law</i> to Lothal: we analyse the law that governs that trade.</p>
<h2>A port built for trade</h2>
<p>Lothal lies in the Bhal region of Gujarat, about 80 kilometres from Ahmedabad, near the old course of the Sabarmati and the Gulf of Khambhat. At the northern edge of the town stands a large brick-built enclosure around a trapezoidal basin. The Archaeological Survey of India, which excavated the site between 1955 and 1960 under the archaeologist S. R. Rao, identified it as a dockyard: by its account, arguably the earliest known in the world.</p>
<p>For decades scholars debated whether the basin really was a dock. In 2024 a study by IIT Gandhinagar traced more than 140 ancient river channels around Lothal and concluded that the town sat on a major water route, supporting the dockyard reading.</p>
<h2>Seals, weights and trust</h2>
<p>Lothal is known for an unusually large number of sealings: lumps of clay pressed with a carved seal over packed goods. Harappan seals, weights and carnelian beads have also been found as far away as Mesopotamia and the Persian Gulf. A sealed bale carried a promise about who sent it, what was inside and that no one had opened it on the way. Standard weights meant that a measure in one town was the same in another.</p>
<p>That, in our reading, is the beginning of commercial law: rules that let strangers trust each other enough to trade across the sea.</p>
<h2>Then Lothal, now GIFT City and the SEZs</h2>
<p>Gujarat is again where Indian business meets the world: in GIFT City and its International Financial Services Centre, in the Special Economic Zones and the ports, and in the courts that settle the rules of trade. At Lothal itself, the Government of India is building the National Maritime Heritage Complex to tell the story of India's maritime past.</p>
<p>The question has not changed in four thousand years: can a trader rely on the rules? ${cfg.name} reads the decided law of India's courts and regulators to answer it, piece by piece, with the evidence for every sentence.</p>
<p><a class="why-cta" href="#">Read today's analysis</a></p>` },
    about: { title: "About", body: `
<h2>Why "Lawthal"</h2>
<p><a href="#why-lawthal">Read the story of the name</a>.</p>
<p>The name joins <i>law</i> to Lothal. Four thousand years ago, Lothal, a Harappan port in present-day Gujarat with one of the earliest known dockyards in the world, was India's gateway to the world's trade. Today GIFT City and the Special Economic Zones are, and Gujarat is again where Indian business meets the world: in GIFT City's International Financial Services Centre, in the Special Economic Zones and in the courts that settle the rules of trade. Our line, <i>Analysis of Indian law for global trade</i>, is that journey, read through the law that governs it. It is written equally for competitive-exam aspirants and law students. The name is a coined word; we have no connection with any heritage site, museum or government project at Lothal.</p>
<h2>What we publish</h2>
<p>${cfg.name} publishes deep analysis of significant decided developments in the courts of Gujarat, the Supreme Court of India and the High Courts, GIFT City and its International Financial Services Centre, and India's Special Economic Zones. It is written for corporate counsel, investors, competitive-exam aspirants and law students in India and abroad.</p>

${p.publisherName ? `<p>${cfg.name} is founded and published by ${p.publisherName}, who is responsible for the publication and its standards. Each analysis is researched, written and checked by AI systems under the standards set out in our editorial policy; pieces carry the byline of the Lawthal Analysis Desk.</p>` : ""}
<p>${cfg.name} is an independent publication. It is not affiliated with, endorsed by or acting for any court, tribunal, government, regulator or the International Financial Services Centres Authority, and it does not use any court or State emblem.</p>
<p>Reader tools (My Desk, quizzes, the briefing tracker) work entirely in your browser. Quizzes test what our pieces state; they are for learning and are not legal advice.</p>
<p>Publisher: ${p.legalName}, ${p.address}. Contact: ${p.contactEmail}.</p>` },
    "editorial-policy": { title: "Editorial policy", body: `
<h2>How pieces are made</h2>
<p>We publish analysis, not news. Each piece explains a judgment, enacted law or issued regulation that has already been decided or issued: its reasoning, what it changes and what remains open. Pieces are researched, written and checked by AI systems. They search and read public sources, including court websites, the Official Gazette, regulators' circulars and reputable legal reporting. An independent AI fact-check compares every statement with those sources and screens each piece against the standards below. A piece that is not fully verified and cleared is not published. Pieces are not reviewed by a human before publication.</p>
<p>Because errors remain possible, every piece links its sources, and readers should rely on the official text. Errors reported to us are corrected promptly.</p>
<h2>Standards</h2>
<ul>
<li>Every analysis runs to at least 1,000 words. Pieces first published before 9 December 2026 under our earlier, shorter format have been rewritten to this standard; each shows the date it was revised.</li>
<li>Every development is read through the same lenses: what was decided, the reasoning, the lineage of the rule, its effect on trade and capital, its second-order effects, the question it leaves open, the strongest alternative reading, how it looks from abroad, and what to watch. An unconventional angle is always analysis drawn from sourced facts, never speculation.</li>
<li>Every analysis is evidence-based. From 9 December 2026, each sentence we publish, whether a fact, our analysis, an assumption or a question we raise, carries numbered evidence. Select a number, or open “Evidence” under a paragraph, to see the source, its publication and byline, its date and the short passage it rests on. Every quotation is checked against its source page by a separate check before publication.</li>
<li>Our evidence comes from court records, official publications and media and legal publications worldwide. We write in our own words and name the publication and the author's byline wherever we rely on their reporting or view. We quote other publications only as evidence, verbatim and briefly: no more than 30 words in a single quotation and no more than 150 words from any one source in a piece, always attributed and linked to the original. Where a source carries no byline, we name the publication.</li>
<li>A view taken from another writer is attributed to them and is never presented as ours or as fact. Where a detail could not be verified, we leave it out.</li>
<li>Allegations are attributed and never stated as fact.</li>
<li>We analyse only decided or issued matters. We do not analyse the merits of pending, interim or reserved matters or predict their outcome; where one is mentioned, it is labelled as pending and described without comment.</li>
<li>We do not identify victims of sexual offences, children, juveniles or any party a court has anonymised or heard in camera.</li>
<li>Photographs are licensed and representational. We do not use images of identifiable people to illustrate allegations or litigation.</li>
<li>Reader tools are for understanding, not prediction. Quiz questions test only what a piece itself states, and we run no polls, votes or comment threads on the outcome of any case.</li>
<li>We comply with the Code of Ethics for digital news publishers under the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, to the extent applicable.</li>
</ul>` },
    disclaimer: { title: "Disclaimer", body: `
<p>Content on ${cfg.name} is for general information and education only. It is not legal, tax, investment or professional advice, and it does not create any advocate–client or other professional relationship. Readers should consult the official text of any judgment, order, notification or circular and take professional advice before acting.</p>
<p>Summaries may not capture every nuance of a decision. Later events, appeals or amendments may change the position described. Links to third-party sites are provided for reference; we are not responsible for their content.</p>
<p>${cfg.name} does not solicit legal work and does not advertise the services of any advocate.</p>` },
    grievance: { title: "Grievance redressal", body: `
<p>If you have a grievance about any content on ${cfg.name}, including a concern about accuracy, privacy, a reporting restriction or a court order, please contact our Grievance Officer.</p>
${p.grievanceWhatsApp ? `<p><a class="wa-btn wa-big" href="https://wa.me/${String(p.grievanceWhatsApp).replace(/\D/g, "")}?text=${encodeURIComponent(`Grievance about content on ${cfg.name} (${cfg.siteUrl})\n\nLink to the piece:\n\nWhat is wrong:\n\nMy name:\nNationality:\nCity:`)}" target="_blank" rel="noopener noreferrer">Lodge a grievance on WhatsApp</a></p>
<p class="soft">This opens WhatsApp with a message to our Grievance Officer. Add the link to the piece, what is wrong with it, your name, nationality and city, and press send. You can also write to the email address below.</p>` : ""}
<dl class="kv"><dt>Grievance Officer</dt><dd>${g.name}</dd><dt>Email</dt><dd>${g.email}</dd><dt>Telephone and WhatsApp</dt><dd>${g.phone}</dd><dt>Address</dt><dd>${p.address}</dd></dl>
<p>We acknowledge every grievance within 24 hours and aim to resolve it within 15 days, in line with the timelines under the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021. Where a court order or a lawful direction requires content to be removed or modified, we act on it promptly.</p>
<p>Every message to this address receives an automatic acknowledgement with a reference number. Each grievance is analysed with the help of an AI system against the piece concerned, the Code of Ethics and this site's editorial policy, and the decision is taken by the publisher. If no decision has been taken by the thirteenth day, the piece concerned is withdrawn as a precaution while it is reviewed.</p>` },
    corrections: { title: "Corrections", body: `
<p>We correct factual errors promptly and transparently. Corrected pieces carry a note stating what was changed and when. To report an error, write to ${p.contactEmail} with the piece's link and the source that shows the correct position.</p>` },
    privacy: { title: "Privacy", body: `
<p>${cfg.name} does not require an account and does not use advertising or tracking cookies. To count visits, it uses Cloudflare Web Analytics, which sets no cookies and does not identify or follow individual readers: it records page views, the referring site, country and type of device, in aggregate. The reader tools (saved pieces, the sections you follow on My Desk, the pieces you have read, and your quiz answers) are kept only in your own browser's local storage. They are never sent to us, and you can clear them at any time by clearing this site's data in your browser.</p>
<h2>The ${cfg.name} Android app</h2>
<p>The app works the same way. It has no accounts, advertising, analytics, crash reporting or third-party code that collects data. What you save, follow and read, your quiz answers, and your settings (theme, text size, listening speed, alerts) are kept only on your phone and are excluded from cloud backups and device transfers. Settings › Your data erases them; uninstalling the app also removes them.</p>
<p>The app connects only to ${cfg.name}'s own site, to fetch new pieces and their images, and to a source's own website when you choose to open it. These requests carry no identifier for you or your phone. Listen reads pieces aloud with your phone's own text-to-speech engine. Alerts, if you turn them on, are produced on your phone by comparing the newest pieces with the sections you follow; no push service or device token is used. The app asks for permission to show notifications only when you turn alerts on.</p>
<p>The share buttons are plain links: nothing is sent to LinkedIn, X, WhatsApp or your email program unless you click one, and then only the piece's title and link.</p>
<p>If you write to us, we use your email only to respond and keep it no longer than needed. We will process personal data in accordance with the Digital Personal Data Protection Act, 2023 and the rules made under it. Requests about your data can be sent to ${g.email}.</p>` },
    credits: { title: "Image credits", body: `
<p>Photographs are licensed from Adobe Stock under its standard licence and are used as representational images. They do not depict the courts, parties or people in the pieces. Each image's Adobe Stock number is shown on the piece.</p>
<p>The painting of Lothal on the opening screen and on the Why Lawthal page is an artist's impression created for ${cfg.name} with the help of AI (Canva). It is an illustration, not an archaeological reconstruction.</p>` },
  };
};

# Compliance checklist

This platform reports on courts and regulators in India, so the law on court reporting,
digital news and data protection applies to it. The software enforces what it can; the items
marked **Publisher** need a person or a decision from you. This checklist is a starting point,
not legal advice: have a practising advocate review it before launch.

## Built into the software

| Rule | How it is enforced |
|---|---|
| Never identify victims of sexual offences, children or juveniles (BNS ss. 72–73; POCSO Act s. 23; Juvenile Justice Act, 2015 s. 74) | The writer and the independent checker are instructed never to do so. Any story that mentions such a matter is **hard-blocked** and never auto-published (`complianceFlags` in `scripts/lib/content.mjs`). |
| Respect in-camera and anonymised proceedings (e.g. Hindu Marriage Act s. 22) | The same hard block applies. |
| Fair and accurate reporting of judicial proceedings; no prejudice to pending cases (Contempt of Courts Act, 1971, ss. 3–5, 7) | Pending and interim matters are flagged; the checker must confirm the story is labelled interim, attributes the record and offers no view on the merits. |
| No scandalising of courts | The house style forbids attributing motives to judges; criticism must be of reasoning only. |
| Allegations are not facts | Allegations must be attributed; nobody is called guilty unless convicted. |
| Accuracy | Every statement must be supported by the research dossier; any unverified story is withheld. Sources are printed with every story. |
| 500-word limit | Enforced in code (`articleWords`); longer stories become numbered series, and a series is published only if every part passes. |
| Copyright | Stories paraphrase reports in original words and link sources. Judgments may be reproduced (Copyright Act, 1957, s. 52(1)(q)). Images are licensed from Adobe Stock and credited. |
| No identifiable people in illustrations | The image library holds no photographs of identifiable people. |
| No court or State emblems | None are used (State Emblem of India (Prohibition of Improper Use) Act, 2005). |
| AI disclosure | The editorial policy and footer state that stories are produced and checked by AI without human review. |
| Privacy | No accounts, no tracking or advertising cookies; saved stories stay in the reader's browser. |
| Takedown | `node scripts/review.mjs takedown <slug> --reason "..."` then rebuild. |

## Publisher actions before launch

1. **Publisher**: Fill in `publisher` in `site.config.json`: legal name, address, contact email.
2. **Publisher**: Appoint a real **Grievance Officer** and publish their name and contact details. The IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 require a grievance mechanism for digital news publishers: acknowledgement within 24 hours and disposal within 15 days. Someone must actually read and act on complaints.
3. **Publisher**: Check with counsel whether you must furnish details of the publication to the Ministry of Information and Broadcasting under the 2021 Rules, and register as required.
4. **Publisher**: If any promoter or contributor is an advocate, confirm the site complies with Bar Council of India Rules (rule 36, no solicitation or advertising of legal services).
5. **Publisher**: Have counsel confirm the DPDP Act, 2023 and DPDP Rules position if you later add newsletters, accounts or analytics.
6. **Publisher**: Monitor the grievance inbox and court orders daily, and use the takedown command at once when needed.

## Known limits

- Automated checks reduce risk; they cannot guarantee that every story is correct or compliant. Publishing without human review is a risk the publisher accepts.
- Secondary reports can be wrong. The research step prefers primary sources (court websites, the Gazette, regulators) but cannot always reach them.

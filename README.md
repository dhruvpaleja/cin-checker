# CIN Checker

Paste a list of Indian company CINs and LLPINs, one per line, and see for each one:

- whether it is well-formed, and if not, exactly which characters are wrong (with a suggested fix when one is obvious)
- company or LLP
- listed or unlisted
- state
- year of incorporation
- company type (public, private, One Person Company, government, foreign subsidiary, Section 8, guarantee, unlimited)
- the industry division from the NIC code

**Live:** https://dhruvpaleja.github.io/cin-checker/

It runs entirely in the browser. Nothing you paste is uploaded.

> A format check is not a registry check. CINs have no check digit, so a number can be well-formed and still not belong to any company, or belong to one that is struck off. Confirm in MCA's master data.

## Run it

No build step. Open `index.html`, or serve the folder:

```
python -m http.server 8000
```

## Tests

```
node --test
```

Plain `node:test`, no dependencies (Node 18+). The tests cover every ownership code, the newer state/RoC codes, each error type, LLPIN/FLLPIN, messy pastes, CSV escaping and a 5,000-line timing check.

## Files

| File | What it does |
| --- | --- |
| `cin.js` | All parsing and checking. Works in the browser (`window.CINCheck`) and in Node (`require`). |
| `app.js` | Page behaviour: live checking with a debounce, filters, expand, fixes, CSV and copy. |
| `index.html`, `styles.css` | The page. Vanilla HTML/CSS, no framework. |
| `test/cin.test.js` | Unit tests. |

## The format

### CIN (21 characters)

`L 17110 MH 1973 PLC 019786`

| Characters | Part | Rule |
| --- | --- | --- |
| 1 | Listing status | `L` listed, `U` unlisted |
| 2–6 | Industry | 5-digit NIC code |
| 7–8 | State | State/UT code, or an RoC code (list below) |
| 9–12 | Year | Year of incorporation, 1850 (first Companies Act) to the current year |
| 13–15 | Ownership | One of 12 codes (below) |
| 16–21 | Registration number | 6 digits from the Registrar |

There is no check digit. The listing status and type are as at the last time the CIN was issued; MCA issues a new CIN when a company lists, delists, converts between public and private, or moves state.

**Ownership codes.** `PLC` public, `PTC` private, `OPC` One Person Company, `GOI` Central Government company, `SGC` State Government company, `FLC` public subsidiary of a foreign company, `FTC` private subsidiary of a foreign company, `NPL` Section 8 not-for-profit, `GAP` / `GAT` public / private company limited by guarantee, `ULL` / `ULT` public / private unlimited company. Several blogs describe FLC as "financial lease company"; I went with the MCA category reading (public subsidiary of a foreign company), which matches how FTC is used for the private equivalent.

**State codes.** The usual state/UT codes, plus some that people do not expect:

| Code | Meaning |
| --- | --- |
| `TG`, `TS` | Telangana. TG for companies moved from AP in 2014, TS for recent ones |
| `OR`, `OD` | Odisha, older and newer |
| `UR`, `UT` | Uttarakhand, older (Uttaranchal) and newer |
| `LH` | Ladakh (not `LA`, the ISO code). Older Ladakh companies carry `JK` |
| `DN`, `DD` | Dadra and Nagar Haveli, Daman and Diu. Still used after the 2020 merger; I found no CIN using `DH` |
| `CT` | Chhattisgarh (not `CG`, the vehicle code) |
| `PN`, `TZ` | RoC Pune (Maharashtra), RoC Coimbatore (Tamil Nadu) |
| `DC`, `MR`, `ME`, `UW`, `WR` | RoC Delhi-II, Mumbai-II, Nagpur, Uttar Pradesh-II and Kolkata-II, used since the RoC split of 16 February 2026 |

`LA`, `DH`, `UK` and `CG` get a specific explanation instead of a bare "unknown code".

**Industry (NIC).** CINs were issued under NIC 2004 for years and NIC 2008 later, and the CIN does not say which. The two editions number their divisions differently, so the page shows both when they disagree. Reliance's `17110` is a good example: 17 is "Paper" in NIC 2008 but "Textiles" in NIC 2004, and Reliance began as a textile company in 1973. `99999` is shown as "not classified".

### LLPIN

Three letters, a hyphen, four digits: `AAA-1234`. It is a serial number (issued from `AAA-0001` in 2009) and carries no state, year or type. LLPINs typed without the hyphen, with a space, or with an en dash are accepted and normalised. Foreign LLPs get an FLLPIN; MCA does not publish its pattern, so the checker reads an F-prefixed LLPIN as foreign and says so.

### Other numbers people paste

PAN, GSTIN, DIN and FCRN (`F` + 5 digits, foreign companies) are recognised and named rather than just rejected.

## Messy input

Lower case, surrounding spaces, tabs, blank lines, commas, semicolons, pipes, quotes, brackets, `CIN:` labels, column headers, non-breaking and zero-width spaces, full-width characters, en dashes, IDs inside other text (`Reliance Industries Ltd L17110MH1973PLC019786`), and IDs typed with spaces. Duplicates are flagged against the first line they appeared on. Letter O / digit 0, I / 1 and a few other look-alikes are pointed out by character position, with a suggested fix that you can apply in one click.

Exported CSV cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet will not run them as formulas.

## Sources

- Ministry of Corporate Affairs, [master data](https://www.mca.gov.in/content/mca/global/en/mca/master-data/MDS.html) (login needed) and LLP lists such as [List of LLPs 2012](https://www.mca.gov.in/Ministry/pdf/List%20of%20LLPs-2012.pdf)
- Falcon Ebiz, [CIN number meaning, format and state codes](https://www.falconebiz.com/blogs/cin-number-meaning-format-and-state-codes-explained.html) (state/RoC codes and ownership codes)
- Statoids, [States of India](https://statoids.com/uin.html) (ISO and vehicle codes, used to explain LA/DH/UK/CG)
- Real CINs on company-data sites (Zauba Corp, Tofler and similar) to confirm codes in use: `TS` (U62013TS2024PTC183285), `LH` (U55101LH2021PTC011272), `OD` (U62013OD2023PTC043881), `UT` (U71100UT2023PTC015696), `DN`/`DD` in 2022 (U40101DN2022GOI005707, U17299DD2022PTC009929), `DC` (U47594DC2026PTC472736), `MR` (U20210MR2026PTC475219), `ME` (U58200ME2026PTC473959), `UW` (U82300UW2026PTC251929), `WR` (U20232WR2026PTC292486), `PN` (U72900PN2012FTC145395), FCRN (F00471)
- TaxGuru / ICSI notices on the [new RoC jurisdictions from 16 February 2026](https://taxguru.in/company-law/mca-establishes-rocs-companies-act-2013.html)
- MoSPI, National Industrial Classification 2004 and 2008; UN Statistics Division, [ISIC Rev. 3.1](https://unstats.un.org/unsd/classifications/Econ/Structure/Detail/en/2/1711) (the basis of NIC 2004)

## Licence

MIT. Independent project, not affiliated with the Ministry of Corporate Affairs.

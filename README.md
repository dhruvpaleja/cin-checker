# CIN & LLPIN Checker

Paste Indian Corporate Identity Numbers (CINs) and LLP IDs, one per line. For each one it shows whether the format is valid and, if not, exactly which characters are wrong. For valid CINs it also shows listed or unlisted, state, year of incorporation, company type and the industry (NIC) code. Built as an assignment for FileSure.

**Live:** https://dhruvpaleja.github.io/cin-checker/

## How a CIN is read

`L 17110 MH 1973 PLC 019786` = 1 + 5 + 2 + 4 + 3 + 6 = 21 characters:

| Part | Characters | Meaning |
|---|---|---|
| L / U | 1 | Listed or Unlisted on a stock exchange |
| 17110 | 2–6 | Industry code (NIC) |
| MH | 7–8 | State or UT of registration |
| 1973 | 9–12 | Year of incorporation |
| PLC | 13–15 | Company type (PLC, PTC, OPC, GOI, SGC, NPL, FTC, FLC, GAP, GAT, ULL, ULT) |
| 019786 | 16–21 | Registration number |

An LLPIN is `AAA-1234`. It doesn't encode a state or year.

## Design decisions
- **Results update as you type.** There's no submit button, and nothing leaves the browser, which matters for client data.
- **It shows where the error is, not just that there is one.** The bad characters are highlighted inside the ID, and the message names the character positions.
- **It catches a logic check, not just the pattern.** A CIN that says Listed (L) but has a private type (PTC/OPC) is flagged, because a private company can't be listed.
- **It works for 500+ lines.** There are All / Valid / Invalid tabs, a search box, duplicate detection, CSV export, and rendering in pages of 200.
- **On a phone,** each table row becomes a card.

## Limits
The check is format-only. A well-formed CIN may not belong to a real company, so confirm the record on filesure.in or the MCA portal.

Single file (`index.html`), no build step, no dependencies.

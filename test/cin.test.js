// Run with: node --test   (from the cin-checker folder)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../cin.js');

const OPTS = { currentYear: 2026 };
const one = (s) => C.checkOne(s, { currentYear: 2026 });
const codes = (r) => r.errors.map((e) => e.code);

// ------------------------------------------------------------ valid CINs
// Real CINs (from MCA-derived public listings) where available; synthetic
// ones are marked and only exercise the format.
const VALID = [
  ['L17110MH1973PLC019786', 'PLC', 'Listed', 'Maharashtra', 1973, 'Public'], // Reliance Industries
  ['U62013TS2024PTC183285', 'PTC', 'Unlisted', 'Telangana', 2024, 'Private'],
  ['U74999DL2019OPC345678', 'OPC', 'Unlisted', 'Delhi', 2019, 'One Person Company'], // synthetic
  ['L74899DL1993GOI054155', 'GOI', 'Listed', 'Delhi', 1993, 'Government (Central)'], // ONGC
  ['U45309UR2017SGC007687', 'SGC', 'Unlisted', 'Uttarakhand', 2017, 'Government (State)'],
  ['U65990MH1995FLC089123', 'FLC', 'Unlisted', 'Maharashtra', 1995, 'Public, foreign subsidiary'], // synthetic
  ['U72900PN2012FTC145395', 'FTC', 'Unlisted', 'Maharashtra', 2012, 'Private, foreign subsidiary'],
  ['U92490LH2021NPL011277', 'NPL', 'Unlisted', 'Ladakh', 2021, 'Section 8 (not for profit)'],
  ['U91110KA1990GAP011223', 'GAP', 'Unlisted', 'Karnataka', 1990, 'Public, limited by guarantee'], // synthetic
  ['U85110TN2001GAT046512', 'GAT', 'Unlisted', 'Tamil Nadu', 2001, 'Private, limited by guarantee'], // synthetic
  ['U67120WB1946ULL013579', 'ULL', 'Unlisted', 'West Bengal', 1946, 'Public, unlimited'], // synthetic
  ['U74140GJ2008ULT052311', 'ULT', 'Unlisted', 'Gujarat', 2008, 'Private, unlimited'] // synthetic
];

test('every ownership code is recognised with the right fields', () => {
  assert.equal(VALID.length, Object.keys(C.TYPES).length, 'one sample per ownership code');
  for (const [cin, code, listing, state, year, type] of VALID) {
    const r = one(cin);
    assert.equal(r.status, 'valid', cin + ' ' + JSON.stringify(r.errors));
    assert.equal(r.kind, 'cin');
    assert.equal(r.fields.entity, 'Company');
    assert.equal(r.fields.typeCode, code);
    assert.equal(r.fields.listing, listing);
    assert.equal(r.fields.state, state);
    assert.equal(r.fields.year, year);
    assert.equal(r.fields.type, type);
    assert.equal(r.segments.length, 6);
  }
});

test('newer and RoC-level state codes are accepted', () => {
  const cases = {
    U62090TS2025PTC197830: 'Telangana', U40106TG2011PTC072676: 'Telangana',
    U62013OD2023PTC043881: 'Odisha', U70101OR2010PTC012330: 'Odisha',
    U71100UT2023PTC015696: 'Uttarakhand', U70109UR2017PTC008121: 'Uttarakhand',
    U55101LH2021PTC011272: 'Ladakh', U17299DD2022PTC009929: 'Daman and Diu',
    U36900DN2020PTC005613: 'Dadra and Nagar Haveli', U47594DC2026PTC472736: 'Delhi',
    U20210MR2026PTC475219: 'Maharashtra', U58200ME2026PTC473959: 'Maharashtra',
    U82300UW2026PTC251929: 'Uttar Pradesh', U20232WR2026PTC292486: 'West Bengal',
    L17111TZ2003PLC010518: 'Tamil Nadu'
  };
  for (const [cin, state] of Object.entries(cases)) {
    const r = one(cin);
    assert.equal(r.status, 'valid', cin);
    assert.equal(r.fields.state, state, cin);
  }
});

test('the NIC division shows both editions when they disagree', () => {
  const r = one('L17110MH1973PLC019786');
  assert.equal(r.fields.industry.nic2008, 'Paper and paper products');
  assert.equal(r.fields.industry.nic2004, 'Textiles'); // Reliance started as a textile company
  assert.match(r.fields.industry.summary, /NIC 2008.*NIC 2004/);
  assert.equal(C.industryFor('62099').nic2008, 'Software and IT services');
  assert.match(C.industryFor('99999').summary, /Not classified/);
});

// --------------------------------------------------------------- errors
test('letter O / digit 0 and I / 1 typos are pinpointed and fixed', () => {
  let r = one('L17110MH19O3PLC019786');
  assert.equal(r.status, 'invalid');
  assert.deepEqual(codes(r), ['char-class']);
  assert.deepEqual(r.errors[0].positions, [10]);
  assert.match(r.errors[0].message, /character 11 is the letter O \(did you mean 0\?\)/);
  assert.equal(r.suggestion, 'L17110MH1903PLC019786');

  r = one('L17110MH1973P1C019786');
  assert.match(r.errors[0].message, /Ownership code .*character 14 is the digit 1 \(did you mean I\?\)/);
  assert.equal(r.suggestion, null, 'PIC is not a real code, so no suggestion');

  r = one('L1711OMH1973PLC0I9786');
  assert.equal(r.errors.length, 2);
  assert.equal(r.suggestion, 'L17110MH1973PLC019786');
});

test('wrong listing character', () => {
  const r = one('X17110MH1973PLC019786');
  assert.deepEqual(codes(r), ['listing']);
  assert.match(r.errors[0].message, /must be L \(listed\) or U \(unlisted\)/);
});

test('unknown and look-alike state codes', () => {
  let r = one('U74999ZZ2015PTC123456');
  assert.deepEqual(codes(r), ['state']);
  r = one('U74999LA2021PTC123456');
  assert.match(r.errors[0].message, /ISO code for Ladakh.*LH/);
  assert.equal(r.suggestion, 'U74999LH2021PTC123456');
  r = one('U74999DH2021PTC123456');
  assert.match(r.errors[0].message, /DN or DD/);
  assert.equal(r.suggestion, null, 'DH is ambiguous between DN and DD');
  r = one('U74999CG2021PTC123456');
  assert.equal(r.suggestion, 'U74999CT2021PTC123456');
});

test('year must be between 1850 and this year', () => {
  assert.deepEqual(codes(one('U74999MH2031PTC123456')), ['year-future']);
  assert.deepEqual(codes(one('U74999MH1720PTC123456')), ['year-early']);
  assert.equal(one('U74999MH2026PTC123456').status, 'valid');
  assert.equal(one('U74999MH1850PTC123456').status, 'valid');
  assert.equal(C.checkOne('U74999MH2027PTC123456', { currentYear: 2027 }).status, 'valid');
});

test('unknown ownership code with suggestions', () => {
  let r = one('U74999DL2015PVT123456');
  assert.deepEqual(codes(r), ['type']);
  assert.match(r.errors[0].message, /Did you mean PTC\?/);
  assert.equal(r.suggestion, 'U74999DL2015PTC123456');
  r = one('U74999DL2015XYZ123456');
  assert.equal(r.suggestion, null);
});

test('wrong length says which part is too long or short', () => {
  let r = one('U72900KA2010PTC05234');
  assert.deepEqual(codes(r), ['length']);
  assert.match(r.errors[0].message, /Has 20 characters.*1 missing.*Registration number .05234. has 5 digits instead of 6/);
  r = one('U7290KA2010PTC052340');
  assert.match(r.errors[0].message, /Industry \(NIC\) code .7290. has 4 digits instead of 5/);
  r = one('U72900KA2010PTC0523401');
  assert.match(r.errors[0].message, /Has 22 characters.*1 too many/);
});

test('stray characters are reported by position', () => {
  const r = one('U72900KA2010PTC05234@');
  assert.deepEqual(codes(r), ['bad-chars']);
  assert.match(r.errors[0].message, /“@” at character 21/);
});

test('other Indian identifiers are named, not just rejected', () => {
  assert.equal(one('27AAACR5055K1ZO').kind, 'gstin');
  assert.match(one('27AAACR5055K1Z7').errors[0].message, /GSTIN.*PAN \(AAACR5055K\)/);
  assert.equal(one('AAACR5055K').kind, 'pan');
  assert.equal(one('01234567').kind, 'din');
  const f = one('F00471');
  assert.equal(f.kind, 'fcrn');
  assert.equal(f.status, 'valid');
});

test('garbage and very long input', () => {
  assert.deepEqual(codes(one('hello')), ['unknown']);
  assert.deepEqual(codes(one('x'.repeat(5000))), ['too-long']);
  assert.deepEqual(codes(one('<script>alert(1)</script>')), ['bad-chars']);
});

// ----------------------------------------------------------- warnings
test('soft warnings keep the result valid', () => {
  let r = one('L17110MH1973PTC019786');
  assert.equal(r.status, 'valid');
  assert.deepEqual(r.warnings.map((w) => w.code), ['listed-private']);
  r = one('U74999MH2010OPC123456');
  assert.deepEqual(r.warnings.map((w) => w.code), ['opc-year']);
  r = one('U74999MH2010PTC000000');
  assert.deepEqual(r.warnings.map((w) => w.code), ['regno-zero']);
  r = one('U00999MH2010PTC123456');
  assert.deepEqual(r.warnings.map((w) => w.code), ['nic']);
});

// --------------------------------------------------------------- LLPs
test('LLPIN and FLLPIN', () => {
  let r = one('ACO-5667');
  assert.equal(r.status, 'valid');
  assert.equal(r.kind, 'llpin');
  assert.equal(r.fields.entity, 'LLP');
  assert.equal(r.fields.listing, 'Not applicable');
  assert.equal(r.fields.year, null);

  r = one('aaz4872');
  assert.equal(r.status, 'valid');
  assert.equal(r.normalized, 'AAZ-4872');
  assert.ok(r.notes.some((n) => /Added the hyphen/.test(n)));

  r = one('AAZ 4872');
  assert.equal(r.normalized, 'AAZ-4872');

  r = one('AAZ–4872'); // en dash pasted from Word
  assert.equal(r.status, 'valid');
  assert.equal(r.normalized, 'AAZ-4872');

  r = one('ＡＣＯ－５６６７'); // full-width ＡＣＯ－５６６７
  assert.equal(r.status, 'valid');
  assert.equal(r.normalized, 'ACO-5667');

  r = one('FAA-1234');
  assert.equal(r.kind, 'fllpin');
  assert.equal(r.fields.entity, 'Foreign LLP');

  r = one('XYZ-1234');
  assert.equal(r.status, 'valid');
  assert.deepEqual(r.warnings.map((w) => w.code), ['llp-series']);
});

test('LLPIN typos and wrong lengths', () => {
  let r = one('AA0-1234');
  assert.equal(r.status, 'invalid');
  assert.match(r.errors[0].message, /character 3 is the digit 0 \(did you mean O\?\)/);
  assert.equal(r.suggestion, 'AAO-1234');
  r = one('AAA-12O4');
  assert.match(r.errors[0].message, /character 7 is the letter O \(did you mean 0\?\)/);
  assert.equal(r.suggestion, 'AAA-1204');
  r = one('AAA-12345');
  assert.deepEqual(codes(r), ['length']);
  assert.match(r.errors[0].message, /after the hyphen there are 5 characters instead of 4 digits/);
  r = one('AA-1234');
  assert.match(r.errors[0].message, /before the hyphen there are 2 characters/);
});

// -------------------------------------------------------- messy input
test('messy paste: case, spaces, tabs, blank lines, commas, quotes, headers, labels', () => {
  const text = [
    'CIN',
    '  l17110mh1973plc019786  ',
    '',
    '\t\tACO-5667\t',
    'U72900PN2012FTC145395, U92490LH2021NPL011277; aaz4872 | F00471',
    '"L74899DL1993GOI054155"',
    'CIN: U45309UR2017SGC007687',
    'Reliance Industries Ltd L17110MH1973PLC019786',
    'L17110 MH 1973 PLC 019786',
    ' U62013TS2024PTC183285​',
    '   '
  ].join('\r\n');
  const out = C.checkAll(text, OPTS);
  assert.equal(out.skippedHeaders, 1);
  assert.equal(out.counts.total, 11);
  assert.equal(out.counts.invalid, 0, JSON.stringify(out.results.filter((r) => r.status !== 'valid')));
  assert.equal(out.counts.duplicates, 2);
  const lines = out.results.map((r) => r.line);
  assert.deepEqual(lines, [2, 4, 5, 5, 5, 5, 6, 7, 8, 9, 10]);
  const dup = out.results.filter((r) => r.duplicateOf);
  assert.deepEqual(dup.map((r) => [r.line, r.duplicateOf]), [[8, 2], [9, 2]]);
  assert.ok(out.results.find((r) => r.line === 8).notes[0].includes('surrounding text'));
});

test('several IDs separated by spaces on one line', () => {
  const out = C.checkAll('U72900PN2012FTC145395 ACO-5667 L17110MH1973PLC019786', OPTS);
  assert.equal(out.counts.total, 3);
  assert.equal(out.counts.valid, 3);
});

test('empty input', () => {
  assert.equal(C.checkAll('', OPTS).counts.total, 0);
  assert.equal(C.checkAll('\n\n  \t\n', OPTS).counts.total, 0);
});

// ----------------------------------------------------------------- CSV
test('CSV escapes quotes, commas and formula injection', () => {
  // Commas separate entries, so a pasted formula arrives as its own entry.
  const out = C.checkAll('=SUM(A1:A9)\n@cmd\nL17110MH1973PLC019786', OPTS);
  const csv = C.toCSV(out.results);
  const rows = csv.trim().split('\r\n');
  assert.equal(rows.length, 4);
  assert.ok(rows[0].startsWith('Line,Input,'));
  assert.ok(rows[1].startsWith("1,'=SUM(A1:A9)"), rows[1]);
  assert.ok(rows[2].startsWith("2,'@cmd"), rows[2]);
  assert.ok(rows[3].includes('L17110MH1973PLC019786'));
  // A message with a comma or quote must be wrapped in quotes.
  assert.ok(rows[1].includes('"Contains'), rows[1]);
});

// --------------------------------------------------------- performance
test('5,000 mixed lines check in well under a second', () => {
  const samples = VALID.map((v) => v[0]).concat(['AAA-1234', 'aa0-1234', 'U74999DL2015PVT123456', 'junk', 'L17110MH19O3PLC019786']);
  const lines = [];
  for (let i = 0; i < 5000; i++) lines.push(samples[i % samples.length]);
  const t0 = process.hrtime.bigint();
  const out = C.checkAll(lines.join('\n'), OPTS);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.equal(out.counts.total, 5000);
  assert.ok(ms < 1000, 'took ' + ms + ' ms');
});

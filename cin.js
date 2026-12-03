/*
 * cin.js: format checks for Indian company and LLP identifiers.
 *
 * Works in the browser (window.CINCheck) and in Node (require('./cin.js')).
 * No dependencies. Everything here is a FORMAT check: a well-formed number
 * can still belong to no company, or to one that has been struck off.
 *
 * CIN  = L/U + 5-digit NIC code + 2-letter state/RoC code + 4-digit year
 *        + 3-letter ownership code + 6-digit registration number (21 chars).
 * LLPIN = 3 letters + hyphen + 4 digits (AAA-1234). It is a serial number:
 *        it carries no state, year or industry.
 * CINs have no check digit, so typos can only be caught when they break the
 * pattern or use a code that does not exist.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CINCheck = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN_YEAR = 1850; // Joint Stock Companies Act, 1850

  // ---------------------------------------------------------------- states
  // Characters 7-8 of a CIN. Mostly state/UT codes, but a few are RoC codes
  // (PN = RoC Pune, TZ = RoC Coimbatore, and the 2026 RoC split codes).
  var STATES = {
    AN: { name: 'Andaman and Nicobar Islands' },
    AP: { name: 'Andhra Pradesh' },
    AR: { name: 'Arunachal Pradesh' },
    AS: { name: 'Assam' },
    BR: { name: 'Bihar' },
    CH: { name: 'Chandigarh' },
    CT: { name: 'Chhattisgarh' },
    DC: { name: 'Delhi', note: 'DC is the RoC Delhi-II code, in use since February 2026.' },
    DD: { name: 'Daman and Diu', note: 'Daman and Diu merged with Dadra and Nagar Haveli in 2020; CINs still use DD.' },
    DL: { name: 'Delhi' },
    DN: { name: 'Dadra and Nagar Haveli', note: 'Dadra and Nagar Haveli merged with Daman and Diu in 2020; CINs still use DN.' },
    GA: { name: 'Goa' },
    GJ: { name: 'Gujarat' },
    HP: { name: 'Himachal Pradesh' },
    HR: { name: 'Haryana' },
    JH: { name: 'Jharkhand' },
    JK: { name: 'Jammu and Kashmir', note: 'Ladakh companies registered before the 2019 split can also carry JK.' },
    KA: { name: 'Karnataka' },
    KL: { name: 'Kerala' },
    LD: { name: 'Lakshadweep' },
    LH: { name: 'Ladakh' },
    ME: { name: 'Maharashtra', note: 'ME is the RoC Nagpur code, in use since February 2026.' },
    MH: { name: 'Maharashtra' },
    ML: { name: 'Meghalaya' },
    MN: { name: 'Manipur' },
    MP: { name: 'Madhya Pradesh' },
    MR: { name: 'Maharashtra', note: 'MR is the RoC Mumbai-II code, in use since February 2026.' },
    MZ: { name: 'Mizoram' },
    NL: { name: 'Nagaland' },
    OD: { name: 'Odisha', note: 'OD is the newer Odisha code; older CINs use OR.' },
    OR: { name: 'Odisha', note: 'OR is the older Odisha (Orissa) code; newer CINs use OD.' },
    PB: { name: 'Punjab' },
    PN: { name: 'Maharashtra', note: 'PN is the RoC Pune code.' },
    PY: { name: 'Puducherry' },
    RJ: { name: 'Rajasthan' },
    SK: { name: 'Sikkim' },
    TG: { name: 'Telangana', note: 'TG is the older Telangana code (companies moved over from AP in 2014); newer CINs use TS.' },
    TN: { name: 'Tamil Nadu' },
    TR: { name: 'Tripura' },
    TS: { name: 'Telangana', note: 'TS is the newer Telangana code; older CINs use TG.' },
    TZ: { name: 'Tamil Nadu', note: 'TZ is the RoC Coimbatore code.' },
    UP: { name: 'Uttar Pradesh' },
    UR: { name: 'Uttarakhand', note: 'UR is the older Uttarakhand (Uttaranchal) code; newer CINs use UT.' },
    UT: { name: 'Uttarakhand', note: 'UT is the newer Uttarakhand code; older CINs use UR.' },
    UW: { name: 'Uttar Pradesh', note: 'UW is the RoC Uttar Pradesh-II code, in use since February 2026.' },
    WB: { name: 'West Bengal' },
    WR: { name: 'West Bengal', note: 'WR is the RoC Kolkata-II code, in use since February 2026.' }
  };

  // Codes people expect but that MCA does not put in CINs.
  var STATE_LOOKALIKES = {
    LA: { fix: 'LH', msg: 'LA is the ISO code for Ladakh. CINs use LH (or JK for companies registered before 2019).' },
    DH: { fix: null, msg: 'DH is the ISO code for Dadra and Nagar Haveli and Daman and Diu. CINs use DN or DD.' },
    UK: { fix: null, msg: 'UK is the vehicle-plate code for Uttarakhand. CINs use UR or UT.' },
    CG: { fix: 'CT', msg: 'CG is the vehicle-plate code for Chhattisgarh. CINs use CT.' }
  };

  // ------------------------------------------------------ ownership codes
  var TYPES = {
    PLC: { short: 'Public', long: 'Public limited company' },
    PTC: { short: 'Private', long: 'Private limited company' },
    OPC: { short: 'One Person Company', long: 'One Person Company (OPC)' },
    GOI: { short: 'Government (Central)', long: 'Government company owned by the Central Government' },
    SGC: { short: 'Government (State)', long: 'Government company owned by a State Government' },
    FLC: { short: 'Public, foreign subsidiary', long: 'Public company that is a subsidiary of a foreign company' },
    FTC: { short: 'Private, foreign subsidiary', long: 'Private company that is a subsidiary of a foreign company' },
    NPL: { short: 'Section 8 (not for profit)', long: 'Not-for-profit company licensed under Section 8 (Section 25 of the 1956 Act)' },
    GAP: { short: 'Public, limited by guarantee', long: 'Public company limited by guarantee (guarantee and association)' },
    GAT: { short: 'Private, limited by guarantee', long: 'Private company limited by guarantee (guarantee and association)' },
    ULL: { short: 'Public, unlimited', long: 'Public company with unlimited liability' },
    ULT: { short: 'Private, unlimited', long: 'Private company with unlimited liability' }
  };
  var PRIVATE_TYPES = { PTC: 1, OPC: 1, FTC: 1, GAT: 1, ULT: 1 };
  var TYPE_ALIASES = { PVT: 'PTC', PUB: 'PLC', NPO: 'NPL' };

  // ---------------------------------------------------- NIC 2-digit divisions
  // CINs were issued with NIC 2004 codes for many years and NIC 2008 codes
  // later, and the CIN does not say which. The two editions use different
  // division numbers (17 = textiles in 2004, paper in 2008), so we show both.
  var NIC2008 = {
    '01': 'Crop and animal production', '02': 'Forestry and logging', '03': 'Fishing and aquaculture',
    '05': 'Coal and lignite mining', '06': 'Crude petroleum and natural gas', '07': 'Metal ore mining',
    '08': 'Other mining and quarrying', '09': 'Mining support services', '10': 'Food products',
    '11': 'Beverages', '12': 'Tobacco products', '13': 'Textiles', '14': 'Wearing apparel',
    '15': 'Leather products', '16': 'Wood products (except furniture)', '17': 'Paper and paper products',
    '18': 'Printing and recorded media', '19': 'Coke and refined petroleum', '20': 'Chemicals',
    '21': 'Pharmaceuticals', '22': 'Rubber and plastics', '23': 'Non-metallic mineral products',
    '24': 'Basic metals', '25': 'Fabricated metal products', '26': 'Computers, electronics and optical products',
    '27': 'Electrical equipment', '28': 'Machinery and equipment', '29': 'Motor vehicles',
    '30': 'Other transport equipment', '31': 'Furniture', '32': 'Other manufacturing',
    '33': 'Repair and installation of machinery', '35': 'Electricity, gas and steam supply',
    '36': 'Water supply', '37': 'Sewerage', '38': 'Waste collection and recycling', '39': 'Remediation',
    '41': 'Construction of buildings', '42': 'Civil engineering', '43': 'Specialised construction',
    '45': 'Motor vehicle trade and repair', '46': 'Wholesale trade', '47': 'Retail trade',
    '49': 'Land transport', '50': 'Water transport', '51': 'Air transport', '52': 'Warehousing and transport support',
    '53': 'Postal and courier', '55': 'Accommodation', '56': 'Food and beverage service',
    '58': 'Publishing', '59': 'Film, video, TV and music production', '60': 'Broadcasting',
    '61': 'Telecommunications', '62': 'Software and IT services', '63': 'Information services',
    '64': 'Financial services', '65': 'Insurance and pensions', '66': 'Auxiliary financial services',
    '68': 'Real estate', '69': 'Legal and accounting', '70': 'Head offices and management consultancy',
    '71': 'Architecture and engineering', '72': 'Scientific research and development',
    '73': 'Advertising and market research', '74': 'Other professional and technical services',
    '75': 'Veterinary', '77': 'Rental and leasing', '78': 'Employment services',
    '79': 'Travel agencies and tour operators', '80': 'Security and investigation',
    '81': 'Building and landscape services', '82': 'Office support and business services',
    '84': 'Public administration and defence', '85': 'Education', '86': 'Human health',
    '87': 'Residential care', '88': 'Social work', '90': 'Creative arts and entertainment',
    '91': 'Libraries, archives and museums', '92': 'Gambling and betting', '93': 'Sports and recreation',
    '94': 'Membership organisations', '95': 'Repair of computers and household goods',
    '96': 'Other personal services', '97': 'Households as employers', '98': 'Households producing for own use',
    '99': 'Extraterritorial organisations'
  };
  var NIC2004 = {
    '01': 'Agriculture and hunting', '02': 'Forestry and logging', '05': 'Fishing',
    '10': 'Coal, lignite and peat', '11': 'Crude petroleum and natural gas', '12': 'Uranium and thorium ores',
    '13': 'Metal ores', '14': 'Other mining and quarrying', '15': 'Food products and beverages',
    '16': 'Tobacco products', '17': 'Textiles', '18': 'Wearing apparel', '19': 'Leather and footwear',
    '20': 'Wood products (except furniture)', '21': 'Paper and paper products',
    '22': 'Publishing and printing', '23': 'Coke, refined petroleum and nuclear fuel', '24': 'Chemicals',
    '25': 'Rubber and plastics', '26': 'Non-metallic mineral products', '27': 'Basic metals',
    '28': 'Fabricated metal products', '29': 'Machinery and equipment', '30': 'Office and computing machinery',
    '31': 'Electrical machinery', '32': 'Radio, TV and communication equipment',
    '33': 'Medical, precision and optical instruments', '34': 'Motor vehicles', '35': 'Other transport equipment',
    '36': 'Furniture and other manufacturing', '37': 'Recycling', '40': 'Electricity, gas and hot water supply',
    '41': 'Water supply', '45': 'Construction', '50': 'Motor vehicle trade and repair; fuel retail',
    '51': 'Wholesale trade', '52': 'Retail trade and household repair', '55': 'Hotels and restaurants',
    '60': 'Land transport and pipelines', '61': 'Water transport', '62': 'Air transport',
    '63': 'Transport support and travel agencies', '64': 'Post and telecommunications',
    '65': 'Financial intermediation', '66': 'Insurance and pensions', '67': 'Auxiliary financial services',
    '70': 'Real estate', '71': 'Renting of machinery and goods', '72': 'Computer and related activities',
    '73': 'Research and development', '74': 'Other business activities',
    '75': 'Public administration and defence', '80': 'Education', '85': 'Health and social work',
    '90': 'Sewage and refuse disposal', '91': 'Membership organisations', '92': 'Recreation, culture and sport',
    '93': 'Other service activities', '95': 'Households with employed persons',
    '96': 'Households producing goods for own use', '97': 'Households producing services for own use',
    '99': 'Extraterritorial organisations'
  };

  function industryFor(code) {
    var div = code.slice(0, 2);
    var a = NIC2008[div] || null;
    var b = NIC2004[div] || null;
    if (code === '99999') {
      return { code: code, division: div, known: true, nic2008: null, nic2004: null,
        summary: 'Not classified (99999 is a catch-all code)' };
    }
    var summary;
    if (!a && !b) summary = null;
    else if (a && b && a === b) summary = a;
    else if (a && b) summary = a + ' (NIC 2008) or ' + b + ' (NIC 2004)';
    else if (a) summary = a + ' (NIC 2008)';
    else summary = b + ' (NIC 2004)';
    return { code: code, division: div, known: !!(a || b), nic2008: a, nic2004: b, summary: summary };
  }

  // ------------------------------------------------------------- helpers
  var DIGIT_FOR = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8' };
  var LETTER_FOR = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '6': 'G', '8': 'B' };

  function isDigit(c) { return c >= '0' && c <= '9'; }
  function isLetter(c) { return c >= 'A' && c <= 'Z'; }

  function quote(s) { return '“' + s + '”'; }

  function hamming(a, b) {
    if (a.length !== b.length) return 99;
    var d = 0;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
    return d;
  }

  function nearestTypes(code) {
    if (TYPE_ALIASES[code]) return [TYPE_ALIASES[code]];
    return Object.keys(TYPES).filter(function (t) { return hamming(t, code) === 1; });
  }

  function charRange(start, end) { // 0-based [start,end) -> "characters 2-6"
    return end - start === 1 ? 'character ' + (start + 1) : 'characters ' + (start + 1) + '–' + end;
  }

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  // Strip invisible characters and fold full-width / unicode dashes.
  function cleanText(s) {
    s = String(s == null ? '' : s);
    if (s.normalize) s = s.normalize('NFKC');
    return s
      .replace(/[​-‍⁠﻿­]/g, '')
      .replace(/[‐-―−﹘﹣－]/g, '-')
      .replace(/ /g, ' ');
  }

  // ------------------------------------------------------- input splitting
  var HEADER_RE = /^(s\.?\s*no\.?|sr\.?\s*no\.?|#|cin|cins|llpin|llpins|fllpin|cin\s*\/\s*llpin|cin\s*or\s*llpin|cin\s*no\.?|cin\s*number|llpin\s*no\.?|company\s*cin|corporate\s*identi(ty|fication)\s*number|identifier|id|company\s*name|name)$/i;
  var LABEL_RE = /^(cin|llpin|fllpin|fcrn|llp\s*in)\s*(no\.?|number)?\s*[:#=]?\s+|^(cin|llpin|fllpin|fcrn)\s*(no\.?|number)?\s*[:#=]\s*/i;
  var EMBED_CIN_RE = /[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}/gi;
  var EMBED_LLP_RE = /(^|[^A-Z0-9])([A-Z]{3}-[0-9]{4})(?![A-Z0-9])/gi;

  function looksLikeId(tok) {
    return tok.length >= 6 && /\d/.test(tok) && /[A-Za-z]/.test(tok);
  }

  function stripWrapping(s) {
    var prev;
    var PAIRS = { ')': '(', ']': '[', '}': '{', '>': '<' };
    do {
      prev = s;
      s = s.trim().replace(/^["'`‘’“”(\[{<]+/, '').replace(/["'`‘’“”.:;]+$/, '').trim();
      // Drop a closing bracket only when its opening partner is not inside,
      // so "(AAA-1234)" loses both but "=SUM(A1)" keeps its ")".
      var last = s.charAt(s.length - 1);
      if (PAIRS[last] && s.indexOf(PAIRS[last]) === -1) s = s.slice(0, -1);
    } while (s !== prev);
    return s;
  }

  /**
   * Split pasted text into candidate identifiers.
   * Returns { tokens: [{raw, line, extracted?}], skippedHeaders: n }.
   * Lines are 1-based and refer to the original text.
   */
  function splitInput(text) {
    var lines = cleanText(text).split(/\r\n|\r|\n/);
    var tokens = [];
    var skippedHeaders = 0;
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      if (!line.trim()) continue;
      var parts = line.split(/[,;\t|]+/);
      for (var pi = 0; pi < parts.length; pi++) {
        var part = stripWrapping(parts[pi]);
        if (!part) continue;
        if (HEADER_RE.test(part)) { skippedHeaders++; continue; }
        part = part.replace(LABEL_RE, '').trim();
        if (!part) continue;
        var words = part.split(/\s+/);
        if (words.length > 1) {
          // Several IDs separated by spaces?
          if (words.every(looksLikeId)) {
            for (var wi = 0; wi < words.length; wi++) tokens.push({ raw: stripWrapping(words[wi]), line: li + 1 });
            continue;
          }
          // An ID spelt with spaces ("L17110 MH 1973 PLC 019786", "AAA 1234")?
          var compact = part.replace(/[\s\-./]/g, '');
          if (compact.length === 21 || /^[A-Za-z0-9]{3}\s*-?\s*[A-Za-z0-9]{4}$/.test(part)) {
            tokens.push({ raw: part, line: li + 1 });
            continue;
          }
          // An ID inside other text ("Reliance Industries Ltd L17110MH1973PLC019786")?
          var found = [];
          var m;
          EMBED_CIN_RE.lastIndex = 0;
          while ((m = EMBED_CIN_RE.exec(part))) found.push(m[0]);
          EMBED_LLP_RE.lastIndex = 0;
          while ((m = EMBED_LLP_RE.exec(part))) found.push(m[2]);
          if (found.length) {
            for (var fi = 0; fi < found.length; fi++) tokens.push({ raw: found[fi], line: li + 1, extracted: true });
            continue;
          }
        }
        tokens.push({ raw: part, line: li + 1 });
      }
    }
    return { tokens: tokens, skippedHeaders: skippedHeaders };
  }

  // ------------------------------------------------------------ CIN check
  var CIN_SEGMENTS = [
    { key: 'listing', label: 'Listing status', start: 0, end: 1, kind: 'letter' },
    { key: 'industry', label: 'Industry (NIC) code', start: 1, end: 6, kind: 'digit' },
    { key: 'state', label: 'State code', start: 6, end: 8, kind: 'letter' },
    { key: 'year', label: 'Year of incorporation', start: 8, end: 12, kind: 'digit' },
    { key: 'type', label: 'Ownership code', start: 12, end: 15, kind: 'letter' },
    { key: 'regno', label: 'Registration number', start: 15, end: 21, kind: 'digit' }
  ];

  function newResult(raw, line) {
    return {
      line: line, raw: raw, normalized: '', kind: 'unknown', status: 'invalid',
      errors: [], warnings: [], notes: [], suggestion: null, duplicateOf: null,
      fields: null, segments: null
    };
  }

  function err(r, code, message, positions) { r.errors.push({ code: code, message: message, positions: positions || [] }); }
  function warn(r, code, message) { r.warnings.push({ code: code, message: message }); }

  // Check that every character of a segment has the right class. Returns the
  // fixed segment text (or null if no unambiguous fix exists).
  function checkSegmentClass(r, s, seg, fixedChars) {
    var bad = [];
    var fixable = true;
    for (var i = seg.start; i < seg.end; i++) {
      var c = s[i];
      var ok = seg.kind === 'digit' ? isDigit(c) : isLetter(c);
      if (!ok) {
        bad.push(i);
        var f = seg.kind === 'digit' ? DIGIT_FOR[c] : LETTER_FOR[c];
        if (f) fixedChars[i] = f; else fixable = false;
      }
    }
    if (!bad.length) return true;
    var want = seg.kind === 'digit' ? 'digits' : 'letters';
    var parts = bad.map(function (i) {
      var c = s[i];
      var what = isDigit(c) ? 'the digit ' + c : isLetter(c) ? 'the letter ' + c : quote(c);
      var f = seg.kind === 'digit' ? DIGIT_FOR[c] : LETTER_FOR[c];
      return 'character ' + (i + 1) + ' is ' + what + (f ? ' (did you mean ' + f + '?)' : '');
    });
    err(r, 'char-class',
      seg.label + ' (' + charRange(seg.start, seg.end) + ') should be ' + (seg.end - seg.start) + ' ' + want +
      ', but ' + parts.join('; ') + '.', bad);
    return fixable ? 'fixable' : false;
  }

  function checkCin21(r, s, opts, isRetry) {
    var fixedChars = {};
    var classOk = {};
    var allFixable = true;
    CIN_SEGMENTS.forEach(function (seg) {
      var res = checkSegmentClass(r, s, seg, fixedChars);
      classOk[seg.key] = res === true;
      if (res === false) allFixable = false;
    });

    var suggestionChars = s.split('');
    Object.keys(fixedChars).forEach(function (i) { suggestionChars[i] = fixedChars[i]; });

    var listing = s[0], nic = s.slice(1, 6), st = s.slice(6, 8), year = s.slice(8, 12),
      type = s.slice(12, 15), regno = s.slice(15, 21);

    // listing
    if (classOk.listing && listing !== 'L' && listing !== 'U') {
      err(r, 'listing', 'Character 1 must be L (listed) or U (unlisted), but it is ' + listing + '.', [0]);
      allFixable = false;
    }
    // state
    var stateInfo = null;
    if (classOk.state) {
      stateInfo = STATES[st] || null;
      if (!stateInfo) {
        var look = STATE_LOOKALIKES[st];
        if (look) {
          err(r, 'state', 'State code ' + st + ' (characters 7–8) is not used in CINs. ' + look.msg, [6, 7]);
          if (look.fix) { suggestionChars[6] = look.fix[0]; suggestionChars[7] = look.fix[1]; } else allFixable = false;
        } else {
          err(r, 'state', 'State code ' + st + ' (characters 7–8) is not a state, union territory or RoC code used in CINs.', [6, 7]);
          allFixable = false;
        }
      }
    }
    // year
    var y = null;
    var currentYear = opts.currentYear;
    if (classOk.year) {
      y = parseInt(year, 10);
      if (y > currentYear) {
        err(r, 'year-future', 'Year ' + year + ' (characters 9–12) is in the future.', [8, 9, 10, 11]);
        allFixable = false;
      } else if (y < MIN_YEAR) {
        err(r, 'year-early', 'Year ' + year + ' (characters 9–12) is before ' + MIN_YEAR + ', when company registration began in India.', [8, 9, 10, 11]);
        allFixable = false;
      }
    }
    // ownership type
    var typeInfo = null;
    if (classOk.type) {
      typeInfo = TYPES[type] || null;
      if (!typeInfo) {
        var near = nearestTypes(type);
        var hint = near.length ? ' Did you mean ' + near.join(' or ') + '?' : ' Valid codes: ' + Object.keys(TYPES).join(', ') + '.';
        err(r, 'type', 'Ownership code ' + type + ' (characters 13–15) is not one MCA uses.' + hint, [12, 13, 14]);
        if (near.length === 1) { suggestionChars[12] = near[0][0]; suggestionChars[13] = near[0][1]; suggestionChars[14] = near[0][2]; } else allFixable = false;
      }
    }

    var industry = classOk.industry ? industryFor(nic) : null;

    if (!r.errors.length) {
      r.status = 'valid';
      if (industry && !industry.known) warn(r, 'nic', 'Industry code ' + nic + ' starts with ' + nic.slice(0, 2) + ', which is not a division in NIC 2004 or NIC 2008.');
      if (PRIVATE_TYPES[type] && listing === 'L') warn(r, 'listed-private', 'The CIN says listed (L) but ' + type + ' is a private-company code. Private companies cannot list their shares, so check character 1.');
      if (type === 'OPC' && y < 2014) warn(r, 'opc-year', 'One Person Companies exist only since April 2014, so a ' + y + ' OPC must have converted later. Worth a check on MCA.');
      if (regno === '000000') warn(r, 'regno-zero', 'Registration number 000000 is not a real RoC number.');
      if (stateInfo && stateInfo.note) r.notes.push(stateInfo.note);
    } else if (!isRetry && allFixable) {
      var cand = suggestionChars.join('');
      if (cand !== s) {
        var test = newResult(cand, r.line);
        checkCin21(test, cand, opts, true);
        if (test.status === 'valid') r.suggestion = cand;
      }
    }

    r.fields = {
      entity: 'Company',
      listing: listing === 'L' ? 'Listed' : listing === 'U' ? 'Unlisted' : null,
      stateCode: classOk.state ? st : null,
      state: stateInfo ? stateInfo.name : null,
      year: y !== null && !r.errors.some(function (e) { return e.code.indexOf('year') === 0; }) ? y : null,
      typeCode: classOk.type ? type : null,
      type: typeInfo ? typeInfo.short : null,
      typeLong: typeInfo ? typeInfo.long : null,
      industry: industry,
      regNo: classOk.regno ? regno : null
    };
    r.segments = CIN_SEGMENTS.map(function (seg) {
      var bad = r.errors.some(function (e) { return e.positions.some(function (p) { return p >= seg.start && p < seg.end; }); });
      return { key: seg.key, label: seg.label, start: seg.start, end: seg.end, text: s.slice(seg.start, seg.end), ok: !bad };
    });
  }

  // CIN with the wrong number of characters: compare letter/digit runs to
  // the expected shape so we can say WHICH part is too long or too short.
  function checkCinLength(r, s) {
    var n = s.length;
    var runs = [];
    var re = /[A-Z]+|[0-9]+/g, m;
    while ((m = re.exec(s))) runs.push({ text: m[0], start: m.index, letter: isLetter(m[0][0]) });
    var expected = [1, 5, 2, 4, 3, 6];
    var labels = ['Listing status', 'Industry (NIC) code', 'State code', 'Year', 'Ownership code', 'Registration number'];
    var unit = ['letter', 'digit', 'letter', 'digit', 'letter', 'digit'];
    var detail = '';
    var positions = [];
    if (runs.length === 6 && runs[0].letter && runs.map(function (x) { return x.text; }).join('') === s) {
      var diffs = [];
      for (var i = 0; i < 6; i++) {
        var len = runs[i].text.length;
        if (len !== expected[i]) {
          diffs.push(labels[i] + ' ' + quote(runs[i].text) + ' has ' + plural(len, unit[i]) + ' instead of ' + expected[i]);
          for (var p = runs[i].start; p < runs[i].start + len; p++) positions.push(p);
        }
      }
      if (diffs.length) detail = ' ' + diffs.join('; ') + '.';
    }
    var off = n - 21;
    err(r, 'length', 'Has ' + n + ' characters; a CIN has exactly 21 (' + Math.abs(off) + (off > 0 ? ' too many' : ' missing') + ').' + detail, positions);
    r.fields = { entity: 'Company', listing: s[0] === 'L' ? 'Listed' : s[0] === 'U' ? 'Unlisted' : null };
  }

  // ---------------------------------------------------------- LLPIN check
  function checkLlp(r, core, sepFound, opts) {
    // core: 7 chars without separator
    var s = core.slice(0, 3) + '-' + core.slice(3);
    r.normalized = s;
    var fixed = s.split('');
    var fixable = true;
    var badL = [], badD = [];
    for (var i = 0; i < 3; i++) if (!isLetter(s[i])) { badL.push(i); if (LETTER_FOR[s[i]]) fixed[i] = LETTER_FOR[s[i]]; else fixable = false; }
    for (var j = 4; j < 8; j++) if (!isDigit(s[j])) { badD.push(j); if (DIGIT_FOR[s[j]]) fixed[j] = DIGIT_FOR[s[j]]; else fixable = false; }
    function describe(list, wantDigit) {
      return list.map(function (i) {
        var c = s[i];
        var f = wantDigit ? DIGIT_FOR[c] : LETTER_FOR[c];
        return 'character ' + (i + 1) + ' is ' + (isDigit(c) ? 'the digit ' : 'the letter ') + c + (f ? ' (did you mean ' + f + '?)' : '');
      }).join('; ');
    }
    if (badL.length) err(r, 'char-class', 'The first 3 characters of an LLPIN should be letters, but ' + describe(badL, false) + '.', badL);
    if (badD.length) err(r, 'char-class', 'The last 4 characters of an LLPIN should be digits, but ' + describe(badD, true) + '.', badD);

    var foreign = s[0] === 'F';
    r.kind = foreign ? 'fllpin' : 'llpin';
    if (!r.errors.length) {
      r.status = 'valid';
      if (!sepFound) r.notes.push('Added the hyphen: LLPINs are written ' + s + '.');
      else if (sepFound !== '-') r.notes.push('Replaced ' + quote(sepFound) + ' with a hyphen.');
      if (foreign) {
        r.notes.push('Read as a foreign LLP (FLLPIN) because it starts with F. MCA does not publish the FLLPIN pattern, so confirm on MCA.');
      } else if (s[0] !== 'A') {
        warn(r, 'llp-series', 'LLPINs are issued in sequence from AAA-0001 (2009) and the series has not left the A block yet, so one starting with ' + s[0] + ' is unlikely.');
      }
      if (s.slice(4) === '0000') warn(r, 'llp-zero', 'The number part 0000 is never issued.');
    } else if (fixable) {
      var cand = fixed.join('');
      if (/^[A-Z]{3}-[0-9]{4}$/.test(cand)) r.suggestion = cand;
    }
    r.fields = {
      entity: foreign ? 'Foreign LLP' : 'LLP',
      listing: 'Not applicable',
      state: null, year: null,
      type: foreign ? 'Foreign LLP' : 'LLP',
      typeLong: foreign ? 'Foreign limited liability partnership registered in India' : 'Limited liability partnership'
    };
    r.segments = [
      { key: 'series', label: 'Series letters', start: 0, end: 3, text: s.slice(0, 3), ok: !badL.length },
      { key: 'sep', label: 'Hyphen', start: 3, end: 4, text: '-', ok: true },
      { key: 'serial', label: 'Serial number', start: 4, end: 8, text: s.slice(4), ok: !badD.length }
    ];
  }

  // ------------------------------------------------------- main entry
  function checkOne(raw, opts, line) {
    opts = opts || {};
    if (!opts.currentYear) opts.currentYear = new Date().getFullYear();
    var r = newResult(String(raw), line || null);
    var t = stripWrapping(cleanText(raw)).replace(LABEL_RE, '').trim();
    if (!t) { err(r, 'empty', 'Empty entry.'); return r; }
    var upper = t.toUpperCase();
    var hadLower = upper !== t;
    var noSpace = upper.replace(/\s+/g, '');
    var hadSpace = noSpace !== upper;

    if (t.length > 60) {
      r.normalized = noSpace.slice(0, 40);
      err(r, 'too-long', 'Has ' + t.length + ' characters. A CIN has 21 and an LLPIN has 8 (AAA-1234), so this is not one ID. Put one ID on each line.');
      return r;
    }

    // ---- LLP family: 3 + optional separator + 4
    var llp = noSpace.match(/^([A-Z0-9]{3})([-_./]?)([A-Z0-9]{4})$/);
    if (llp && (isLetter(llp[1][0]) || llp[2])) {
      if (hadLower) r.notes.push('Converted to capitals.');
      if (hadSpace) r.notes.push('Removed spaces.');
      checkLlp(r, llp[1] + llp[3], llp[2], opts);
      return r;
    }
    // LLP with the wrong number of characters around a hyphen
    var llpBad = noSpace.match(/^([A-Z0-9]{1,6})-([A-Z0-9]{1,8})$/);
    if (llpBad && llpBad[1].length <= 5 && llpBad[2].length <= 7 && !(llpBad[1].length === 3 && llpBad[2].length === 4)) {
      r.normalized = noSpace;
      r.kind = 'llpin';
      var msgs = [];
      if (llpBad[1].length !== 3) msgs.push('before the hyphen there are ' + plural(llpBad[1].length, 'character') + ' instead of 3 letters');
      if (llpBad[2].length !== 4) msgs.push('after the hyphen there are ' + plural(llpBad[2].length, 'character') + ' instead of 4 digits');
      err(r, 'length', 'An LLPIN looks like AAA-1234, but ' + msgs.join(' and ') + '.', []);
      r.fields = { entity: 'LLP', listing: 'Not applicable', type: 'Limited liability partnership' };
      return r;
    }

    // ---- CIN family
    var compact = noSpace.replace(/[-./_]/g, '');
    var hadSeparators = compact !== noSpace;
    var badChars = [];
    for (var i = 0; i < compact.length; i++) if (!isLetter(compact[i]) && !isDigit(compact[i])) badChars.push(i);
    r.normalized = compact;

    if (badChars.length) {
      var shown = badChars.slice(0, 5).map(function (p) { return quote(compact[p]) + ' at character ' + (p + 1); });
      err(r, 'bad-chars', 'Contains ' + shown.join(', ') + (badChars.length > 5 ? ' and more' : '') + '. CINs and LLPINs only use letters, digits and (for LLPINs) one hyphen.', badChars);
      return r;
    }

    if (compact.length === 21) {
      r.kind = 'cin';
      if (hadLower) r.notes.push('Converted to capitals.');
      if (hadSpace || hadSeparators) r.notes.push('Removed spaces and separators.');
      checkCin21(r, compact, opts, false);
      return r;
    }

    // ---- Other Indian identifiers people paste by mistake
    if (/^F[0-9]{5}$/.test(compact)) {
      r.kind = 'fcrn';
      r.status = 'valid';
      r.notes.push('This is an FCRN (Foreign Company Registration Number), given to foreign companies with a place of business in India. It has no state, year or type inside it.');
      r.fields = { entity: 'Foreign company', listing: 'Not applicable', type: 'Foreign company', typeLong: 'Foreign company with a place of business in India (FCRN)' };
      return r;
    }
    if (/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(compact)) {
      r.kind = 'gstin';
      err(r, 'other-id', 'This is a GSTIN (GST number), not a CIN. Characters 3–12 are the PAN (' + compact.slice(2, 12) + '); the CIN is a different number, so look it up on MCA by company name.');
      return r;
    }
    if (/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(compact)) {
      r.kind = 'pan';
      err(r, 'other-id', 'This is a PAN, not a CIN. Look up the CIN on MCA by company name.');
      return r;
    }
    if (/^[0-9]{8}$/.test(compact)) {
      r.kind = 'din';
      err(r, 'other-id', 'Eight digits looks like a DIN (Director Identification Number), not a CIN or LLPIN.');
      return r;
    }
    if (/@/.test(t) || /^https?:/i.test(t)) {
      err(r, 'other-id', 'This is not a CIN or LLPIN.');
      return r;
    }

    // CIN-shaped but wrong length
    if ((/^[A-Z][0-9]/.test(compact) || /^[A-Z][0-9A-Z]{4,}[A-Z]{2}[0-9]{4}/.test(compact)) && compact.length >= 15 && compact.length <= 27) {
      r.kind = 'cin';
      checkCinLength(r, compact);
      return r;
    }

    // Unrecognisable
    err(r, 'unknown', 'Not a CIN or LLPIN. A CIN has 21 characters (like L17110MH1973PLC019786); an LLPIN looks like AAA-1234. This has ' + plural(compact.length, 'character') + '.');
    return r;
  }

  /**
   * Check a whole pasted text. Returns { results, counts, skippedHeaders }.
   * opts.currentYear can be set for tests.
   */
  function checkAll(text, opts) {
    opts = opts || {};
    if (!opts.currentYear) opts.currentYear = new Date().getFullYear();
    var split = splitInput(text);
    var seen = Object.create(null);
    var counts = { total: 0, valid: 0, invalid: 0, duplicates: 0, warnings: 0, companies: 0, llps: 0 };
    var results = split.tokens.map(function (tok) {
      var r = checkOne(tok.raw, opts, tok.line);
      if (tok.extracted) r.notes.unshift('Picked this ID out of the surrounding text on the line.');
      var key = r.normalized || r.raw.toUpperCase();
      if (key) {
        if (seen[key]) { r.duplicateOf = seen[key]; counts.duplicates++; }
        else seen[key] = r.line;
      }
      counts.total++;
      if (r.status === 'valid') counts.valid++; else counts.invalid++;
      if (r.status === 'valid' && r.warnings.length) counts.warnings++;
      if (r.status === 'valid' && r.kind === 'cin') counts.companies++;
      if (r.status === 'valid' && (r.kind === 'llpin' || r.kind === 'fllpin')) counts.llps++;
      return r;
    });
    return { results: results, counts: counts, skippedHeaders: split.skippedHeaders };
  }

  // -------------------------------------------------------------- CSV
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  var CSV_HEADER = ['Line', 'Input', 'Normalised', 'Result', 'Entity', 'Listed', 'State', 'State code', 'Year',
    'Ownership code', 'Company type', 'NIC code', 'Industry', 'Registration no.', 'Duplicate of line', 'Problems', 'Warnings and notes', 'Suggested fix'];

  function toRows(results) {
    return results.map(function (r) {
      var f = r.fields || {};
      return [
        r.line, r.raw, r.normalized, r.status === 'valid' ? 'Valid' : 'Invalid', f.entity || '', f.listing || '',
        f.state || '', f.stateCode || '', f.year || '', f.typeCode || '', f.typeLong || f.type || '',
        f.industry ? f.industry.code : '', f.industry ? (f.industry.summary || '') : '', f.regNo || '',
        r.duplicateOf || '', r.errors.map(function (e) { return e.message; }).join(' | '),
        r.warnings.map(function (w) { return w.message; }).concat(r.notes).join(' | '), r.suggestion || ''
      ];
    });
  }

  function toCSV(results) {
    return [CSV_HEADER].concat(toRows(results)).map(function (row) { return row.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }

  return {
    checkOne: checkOne,
    checkAll: checkAll,
    splitInput: splitInput,
    toCSV: toCSV,
    toRows: toRows,
    CSV_HEADER: CSV_HEADER,
    industryFor: industryFor,
    STATES: STATES,
    TYPES: TYPES,
    NIC2008: NIC2008,
    NIC2004: NIC2004,
    MIN_YEAR: MIN_YEAR
  };
});

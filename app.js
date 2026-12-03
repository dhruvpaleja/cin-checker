/* app.js: page behaviour. All checking lives in cin.js. */
(function () {
  'use strict';
  var C = window.CINCheck;
  var PAGE = 300;

  var SAMPLE = [
    'L17110MH1973PLC019786',
    'U62013TS2024PTC183285',
    'L74899DL1993GOI054155',
    'U72900PN2012FTC145395',
    'U92490LH2021NPL011277',
    'U45309UR2017SGC007687',
    'ACO-5667',
    'aaz4872',
    'l17110mh1973plc019786',
    'U74999DL2015PVT123456',
    'L17110MH19O3PLC019786',
    'U55101LA2021PTC011272',
    'U72900KA2010PTC05234',
    'U74999MH2031PTC123456',
    '27AAACR5055K1Z7',
    'F00471'
  ].join('\n');

  var $ = function (id) { return document.getElementById(id); };
  var ta = $('ids');
  var state = { out: null, filter: 'all', shown: PAGE, expanded: Object.create(null) };

  // --------------------------------------------------------------- utils
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return n.toLocaleString('en-IN'); }
  function debounce(fn) {
    var t;
    return function () {
      clearTimeout(t);
      var delay = ta.value.length > 40000 ? 350 : 160;
      t = setTimeout(fn, delay);
    };
  }
  var toastTimer;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2400);
  }

  // ------------------------------------------------------------- check
  function run() {
    var text = ta.value;
    var nonEmpty = 0;
    if (text) text.split(/\r\n|\r|\n/).forEach(function (l) { if (l.trim()) nonEmpty++; });
    $('lineCount').textContent = nonEmpty ? fmt(nonEmpty) + (nonEmpty === 1 ? ' line' : ' lines') : '';

    var out = C.checkAll(text);
    out.results.forEach(function (r, i) { r.index = i; });
    state.out = out;
    state.shown = PAGE;
    var c = out.counts;

    var empty = c.total === 0;
    $('emptyState').hidden = !empty;
    $('resultsBody').hidden = empty;

    $('cAll').textContent = fmt(c.total);
    $('cValid').textContent = fmt(c.valid);
    $('cInvalid').textContent = fmt(c.invalid);
    $('cDup').textContent = fmt(c.duplicates);
    $('cWarn').textContent = fmt(c.warnings);
    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (b) {
      var f = b.getAttribute('data-filter');
      b.disabled = f !== 'all' && !({ valid: c.valid, invalid: c.invalid, duplicates: c.duplicates, warnings: c.warnings })[f];
    });

    // A filter with nothing in it falls back to All.
    var map = { valid: c.valid, invalid: c.invalid, duplicates: c.duplicates, warnings: c.warnings };
    if (state.filter !== 'all' && !map[state.filter]) setFilter('all', true);

    var live = empty ? (text.trim() ? 'No identifiers found.' : '') :
      fmt(c.total) + ' checked: ' + fmt(c.valid) + ' valid, ' + fmt(c.invalid) + ' invalid' +
      (c.duplicates ? ', ' + fmt(c.duplicates) + ' duplicate' + (c.duplicates === 1 ? '' : 's') : '') + '.';
    $('liveStatus').textContent = live;

    // Text is there but nothing in it looks like an ID (only headers or separators).
    var note = $('emptyNote');
    note.hidden = !(empty && text.trim());
    if (!note.hidden) note.textContent = out.skippedHeaders
      ? 'Only a column header so far. Add CINs or LLPINs below it, one per line.'
      : 'Nothing to check yet: the box only has separators in it.';
    render();
  }

  function summaryText(c, skipped) {
    var parts = [];
    if (c.companies) parts.push(fmt(c.companies) + (c.companies === 1 ? ' company' : ' companies'));
    if (c.llps) parts.push(fmt(c.llps) + (c.llps === 1 ? ' LLP' : ' LLPs'));
    var others = c.valid - c.companies - c.llps;
    if (others) parts.push(fmt(others) + ' foreign company ' + (others === 1 ? 'number' : 'numbers'));
    var s = parts.length ? 'Valid: ' + parts.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.' : 'None of these are valid yet.';
    if (c.duplicates) s += ' ' + fmt(c.duplicates) + ' repeated ' + (c.duplicates === 1 ? 'entry is' : 'entries are') + ' marked and left out of “Copy valid IDs”.';
    if (skipped) s += ' Skipped ' + skipped + ' header ' + (skipped === 1 ? 'line' : 'lines') + '.';
    return s;
  }

  function filtered() {
    var rs = state.out ? state.out.results : [];
    switch (state.filter) {
      case 'valid': return rs.filter(function (r) { return r.status === 'valid'; });
      case 'invalid': return rs.filter(function (r) { return r.status === 'invalid'; });
      case 'duplicates': return rs.filter(function (r) { return r.duplicateOf; });
      case 'warnings': return rs.filter(function (r) { return r.status === 'valid' && r.warnings.length; });
      default: return rs;
    }
  }

  // ------------------------------------------------------------ render
  function idHtml(r, open) {
    var s = r.normalized || r.raw;
    if (open && r.status === 'valid' && r.segments) {
      return r.segments.map(function (g) {
        return '<span class="seg seg--' + (g.key === 'sep' ? 'sep' : g.key) + '">' + esc(g.text) + '</span>';
      }).join('');
    }
    var long = s.length > 34;
    if (long) s = s.slice(0, 32);
    var bad = Object.create(null);
    r.errors.forEach(function (e) { e.positions.forEach(function (p) { bad[p] = true; }); });
    var html = '';
    for (var i = 0; i < s.length; i++) {
      html += bad[i] ? '<span class="bad">' + esc(s[i]) + '</span>' : esc(s[i]);
    }
    return html + (long ? '…' : '');
  }

  function cell(label, value, cls) {
    var empty = value == null || value === '';
    return '<td class="c-field' + (cls ? ' ' + cls : '') + (empty ? ' is-empty' : '') + '" data-label="' + label + '"><span' +
      (empty ? ' class="na">—' : '>' + esc(value)) + '</span></td>';
  }
  // "n/a" with the reason for screen readers and on hover.
  function naCell(label, why, cls) {
    return '<td class="c-field' + (cls ? ' ' + cls : '') + '" data-label="' + label + '"><span class="na" title="' + esc(why) + '">n/a<span class="visually-hidden"> (' + esc(why) + ')</span></span></td>';
  }

  function breakdownHtml(r) {
    var f = r.fields || {};
    var items = [];
    if (r.kind === 'cin' && r.segments) {
      var seg = {};
      r.segments.forEach(function (s) { seg[s.key] = s.text; });
      items.push(['listing', seg.listing, f.listing === 'Listed' ? 'Listed company' : 'Unlisted company']);
      items.push(['industry', seg.industry, f.industry && f.industry.summary ? f.industry.summary : 'Unknown division']);
      items.push(['state', seg.state, f.state]);
      items.push(['year', seg.year, 'Incorporated in ' + seg.year]);
      items.push(['type', seg.type, f.typeLong]);
      items.push(['regno', seg.regno, 'Registrar’s serial number']);
    } else if ((r.kind === 'llpin' || r.kind === 'fllpin') && r.segments) {
      items.push(['series', r.segments[0].text, 'Series letters']);
      items.push(['serial', r.segments[2].text, 'Serial number']);
    }
    if (!items.length) return '';
    return '<dl class="breakdown">' + items.map(function (it) {
      return '<div class="b-' + it[0] + '"><dt>' + esc(it[1]) + '</dt><dd>' + esc(it[2]) + '</dd></div>';
    }).join('') + '</dl>' + (r.kind === 'cin' ? '' : '<p class="b-none">An LLPIN is only a serial number. State, year and type are not part of it; look them up in the LLP master data on MCA.</p>');
  }

  function rowHtml(r, idx) {
    var f = r.fields || {};
    var valid = r.status === 'valid';
    var hasProblems = !valid || r.warnings.length > 0;
    var canExpand = valid;
    var key = r.line + ':' + r.normalized;
    var open = !!state.expanded[key];
    var showDetail = hasProblems || open;
    var detailId = 'd' + idx;

    var tags = '';
    if (r.duplicateOf) tags += '<span class="tag tag--dup">Repeat of line ' + r.duplicateOf + '</span>';
    if (valid && r.warnings.length) tags += '<span class="tag tag--warn">Check</span>';

    var idInner = idHtml(r, open);
    var idCell = canExpand
      ? '<button type="button" class="expand" data-expand="' + esc(key) + '" aria-expanded="' + open + '" aria-controls="' + detailId + '" aria-label="' + esc((r.normalized || r.raw) + ', show breakdown') + '"><span class="idtext">' + idInner + '</span></button>'
      : '<span class="idtext">' + idInner + '</span>';

    var html = '<tr class="row' + (valid ? ' is-valid' : ' is-invalid') + (showDetail ? ' has-detail' : '') + '">' +
      '<td class="c-line"><button type="button" class="lineno" data-goto="' + r.line + '" aria-label="Go to line ' + r.line + ' in your list">' + r.line + '</button></td>' +
      '<td class="c-id idcell">' + idCell + '</td>' +
      '<td class="c-status"><span class="pill pill--' + r.status + '">' + (valid ? 'Valid' : 'Invalid') + '</span>' + (tags ? '<div class="tags">' + tags + '</div>' : '') + '</td>';

    if (!valid) {
      html += cell('Entity', null, 'col-entity') + cell('Listed', null) + cell('State', null) + cell('Year', null) + cell('Company type', null);
    } else if (r.kind === 'cin') {
      html += cell('Entity', f.entity, 'col-entity') + cell('Listed', f.listing) + cell('State', f.state) + cell('Year', f.year) + cell('Company type', f.type);
    } else if (r.kind === 'llpin' || r.kind === 'fllpin') {
      html += cell('Entity', f.entity, 'col-entity') + naCell('Listed', 'LLPs cannot list') + naCell('State', 'not in an LLPIN') + naCell('Year', 'not in an LLPIN') + cell('Company type', f.type);
    } else {
      html += cell('Entity', f.entity, 'col-entity') + naCell('Listed', 'not in an FCRN') + naCell('State', 'not in an FCRN') + naCell('Year', 'not in an FCRN') + cell('Company type', f.type);
    }
    html += '</tr>';

    if (showDetail) {
      var msgs = r.errors.map(function (e) { return '<li class="err">' + esc(e.message) + '</li>'; })
        .concat(r.warnings.map(function (w) { return '<li class="warn">' + esc(w.message) + '</li>'; }));
      if (open || !valid) msgs = msgs.concat(r.notes.map(function (n) { return '<li class="note">' + esc(n) + '</li>'; }));
      var fix = r.suggestion
        ? '<div class="fix"><span>Did you mean <code>' + esc(r.suggestion) + '</code>?</span><button type="button" class="btn btn--small" data-fix="' + idx + '">Use this on line ' + r.line + '</button></div>'
        : '';
      html += '<tr class="detail' + (!valid ? ' is-invalid' : r.warnings.length ? ' is-warn' : '') + '" id="' + detailId + '"><td colspan="8"><div class="detail__box">' +
        (open ? breakdownHtml(r) : '') +
        (msgs.length ? '<ul class="msgs">' + msgs.join('') + '</ul>' : '') + fix + '</div></td></tr>';
    }
    return html;
  }

  function render() {
    var out = state.out;
    if (!out || !out.counts.total) { $('rows').innerHTML = ''; return; }
    $('summaryLine').textContent = summaryText(out.counts, out.skippedHeaders);
    var list = filtered();
    var slice = list.slice(0, state.shown);
    var html = '';
    for (var i = 0; i < slice.length; i++) html += rowHtml(slice[i], slice[i].index);
    $('rows').innerHTML = html;
    $('noMatch').hidden = list.length > 0;
    var left = list.length - slice.length;
    $('moreWrap').hidden = left <= 0;
    if (left > 0) $('moreBtn').textContent = 'Show ' + fmt(Math.min(left, PAGE)) + ' more (' + fmt(left) + ' left)';
    $('csvBtn').textContent = state.filter === 'all' ? 'Download CSV' : 'Download CSV (' + fmt(list.length) + ')';
  }

  function setFilter(f, silent) {
    state.filter = f;
    state.shown = PAGE;
    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === f));
    });
    if (!silent) render();
  }

  // ------------------------------------------------------- interactions
  function lineBounds(n) {
    var v = ta.value;
    var start = 0;
    for (var i = 1; i < n; i++) {
      var nl = v.indexOf('\n', start);
      if (nl === -1) return null;
      start = nl + 1;
    }
    var end = v.indexOf('\n', start);
    if (end === -1) end = v.length;
    if (v[end - 1] === '\r') end--;
    return { start: start, end: end };
  }

  function gotoLine(n) {
    var b = lineBounds(n);
    if (!b) return;
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(b.start, b.end);
    var lh = parseFloat(getComputedStyle(ta).lineHeight) || 24;
    ta.scrollTop = Math.max(0, (n - 1) * lh - ta.clientHeight / 2);
    if (window.matchMedia('(max-width: 960px)').matches) ta.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function applyFix(idx) {
    var r = state.out.results[idx];
    if (!r || !r.suggestion) return;
    var b = lineBounds(r.line);
    if (!b) return;
    var line = ta.value.slice(b.start, b.end);
    var at = line.indexOf(r.raw);
    if (at === -1) at = line.toUpperCase().indexOf(r.raw.toUpperCase());
    var newLine = at === -1 ? r.suggestion : line.slice(0, at) + r.suggestion + line.slice(at + r.raw.length);
    ta.value = ta.value.slice(0, b.start) + newLine + ta.value.slice(b.end);
    run();
    toast('Line ' + r.line + ' changed to ' + r.suggestion);
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      t.remove();
    });
  }

  ta.addEventListener('input', debounce(run));

  function loadSample() {
    ta.value = SAMPLE;
    run();
    if (window.matchMedia('(max-width: 960px)').matches) $('results').scrollIntoView({ behavior: 'smooth' });
  }
  $('sampleBtn').addEventListener('click', loadSample);
  $('sampleBtn2').addEventListener('click', loadSample);
  $('clearBtn').addEventListener('click', function () { ta.value = ''; run(); ta.focus(); });
  $('fileBtn').addEventListener('click', function () { $('fileInput').click(); });
  $('fileInput').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast('That file is over 5 MB. Paste a smaller list.'); return; }
    var reader = new FileReader();
    reader.onload = function () { ta.value = String(reader.result); run(); toast('Loaded ' + file.name); };
    reader.readAsText(file);
    this.value = '';
  });

  document.querySelector('.filters').addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (b) setFilter(b.getAttribute('data-filter'));
  });

  $('rows').addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-goto')) gotoLine(+t.getAttribute('data-goto'));
    else if (t.hasAttribute('data-fix')) applyFix(+t.getAttribute('data-fix'));
    else if (t.hasAttribute('data-expand')) {
      var k = t.getAttribute('data-expand');
      state.expanded[k] = !state.expanded[k];
      render();
      var again = document.querySelector('[data-expand="' + (window.CSS && CSS.escape ? CSS.escape(k) : k) + '"]');
      if (again) again.focus();
    }
  });

  $('moreBtn').addEventListener('click', function () { state.shown += PAGE; render(); });

  $('csvBtn').addEventListener('click', function () {
    var list = filtered();
    var d = new Date();
    var stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    download('cin-check-' + stamp + '.csv', '﻿' + C.toCSV(list), 'text/csv;charset=utf-8');
    toast('Downloaded ' + fmt(list.length) + (list.length === 1 ? ' row' : ' rows'));
  });

  $('copyBtn').addEventListener('click', function () {
    var ids = state.out.results.filter(function (r) { return r.status === 'valid' && !r.duplicateOf; })
      .map(function (r) { return r.normalized; });
    if (!ids.length) { toast('No valid IDs to copy yet'); return; }
    copyText(ids.join('\n')).then(function () {
      toast('Copied ' + fmt(ids.length) + ' valid ' + (ids.length === 1 ? 'ID' : 'IDs') + ', cleaned and without repeats');
    }, function () { toast('Copy was blocked by the browser'); });
  });

  // ------------------------------------------------------ reference tables
  (function fillReference() {
    var tb = document.querySelector('#typeTable tbody');
    tb.innerHTML = Object.keys(C.TYPES).map(function (k) {
      return '<tr><td>' + k + '</td><td>' + esc(C.TYPES[k].long) + '</td></tr>';
    }).join('');
    var sb = document.querySelector('#stateTable tbody');
    sb.innerHTML = Object.keys(C.STATES).sort().map(function (k) {
      var s = C.STATES[k];
      return '<tr><td>' + k + '</td><td>' + esc(s.name) + (s.note ? '<br><span class="muted small">' + esc(s.note) + '</span>' : '') + '</td></tr>';
    }).join('');
  })();

  run();
})();

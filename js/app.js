(function () {
  'use strict';

  // Fallback avatar (inline, so it can never 404)
  var DEFAULT_PHOTO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    '<rect width="100" height="100" fill="#e6dcf5"/>' +
    '<circle cx="50" cy="38" r="18" fill="#9b86c4"/>' +
    '<path d="M14 100c0-24 16-38 36-38s36 14 36 38z" fill="#9b86c4"/></svg>');

  var $ = function (id) { return document.getElementById(id); };
  var familySel = $('family'), filterSel = $('filter'), searchBox = $('search');
  var statusEl = $('status'), chartEl = $('chart');

  var cache = {};          // family key -> array of people
  var chart = null;        // google OrgChart instance
  var visible = [];        // people currently drawn, in row order
  var lastQuery = '', lastMatchIndex = -1;

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function properCase(s) {
    return String(s).toLowerCase().replace(/(^|[\s.'-])([a-z])/g, function (_, sep, ch) {
      return sep + ch.toUpperCase();
    });
  }

  function setStatus(msg, isError) {
    statusEl.textContent = msg || '';
    statusEl.className = isError ? 'error' : '';
  }

  function phoneDigits(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    return d.length === 10 ? '91' + d : d;   // assume India (+91) for bare 10-digit numbers
  }

  /* ---------- data ---------- */

  function loadFamily(key) {
    if (cache[key]) return Promise.resolve(cache[key]);
    return fetch('data/' + key + '.json').then(function (res) {
      if (!res.ok) throw new Error('Could not load data/' + key + '.json (HTTP ' + res.status + ')');
      return res.json();
    }).then(function (people) {
      cache[key] = people;
      return people;
    });
  }

  // "Male only" = the male line: a man is shown only if his parent is shown too,
  // so the chart never ends up with orphaned nodes (which makes Google OrgChart fail).
  function maleLine(people) {
    var keep = {}, out = [];
    people.forEach(function (p) {            // parents are listed before children
      if (p.gender !== 'M') return;
      if (p.parent === '' || keep[p.parent]) { keep[p.id] = true; out.push(p); }
    });
    return out;
  }

  /* ---------- rendering ---------- */

  function nodeHtml(p) {
    var name = esc(properCase(p.name)) + (p.gender === 'F' ? ' (F)' : '');
    var html = '<div class="person" title="' + esc(p.name) + '">' +
      '<img class="photo" loading="lazy" alt="' + esc(p.name) + '" src="' + esc(p.photo || DEFAULT_PHOTO) + '"' +
      ' onerror="this.onerror=null;this.src=\'' + DEFAULT_PHOTO.replace(/'/g, '%27') + '\'">' +
      name;

    if (p.birthday) html += '<span class="bday">\uD83C\uDF82 ' + esc(p.birthday) + '</span>';

    var actions = '';
    if (p.mobile)   actions += '<a href="tel:' + esc(String(p.mobile).replace(/[^\d+]/g, '')) + '" title="Call">\uD83D\uDCDE</a>';
    var wa = phoneDigits(p.whatsapp && /\d/.test(p.whatsapp) ? p.whatsapp : p.mobile);
    if (p.whatsapp && wa) actions += '<a href="https://wa.me/' + wa + '" target="_blank" rel="noopener" title="WhatsApp">\uD83D\uDCAC</a>';
    if (p.email)    actions += '<a href="mailto:' + esc(p.email) + '" title="Email">\u2709\uFE0F</a>';
    if (actions) html += '<div class="actions">' + actions + '</div>';

    return html + '</div>';
  }

  function draw() {
    var key = familySel.value;
    setStatus('Loading\u2026');

    loadFamily(key).then(function (people) {
      visible = filterSel.value === 'MALE' ? maleLine(people) : people;

      var data = new google.visualization.DataTable();
      data.addColumn('string', 'Person');
      data.addColumn('string', 'Parent');
      data.addColumn('string', 'Tooltip');

      visible.forEach(function (p, i) {
        data.addRow([{ v: p.id, f: nodeHtml(p) }, p.parent, p.name]);
        data.setRowProperty(i, 'style', p.alive
          ? 'background:#DABFFF;border-color:#AE8CFF'
          : 'background:#D8D8D8;border-color:#B5B5B5');
      });

      chart = new google.visualization.OrgChart(chartEl);
      google.visualization.events.addListener(chart, 'error', function (e) {
        setStatus('Chart error: ' + e.message, true);
      });
      chart.draw(data, { allowHtml: true, allowCollapse: true, size: 'medium' });

      setStatus(visible.length + ' people');
      lastQuery = ''; lastMatchIndex = -1;
    }).catch(function (err) {
      console.error(err);
      setStatus(err.message || 'Something went wrong while loading the tree.', true);
    });
  }

  /* ---------- search ---------- */

  function search() {
    var q = searchBox.value.trim().toLowerCase();
    if (!q || !chart) return;

    var start = (q === lastQuery) ? lastMatchIndex + 1 : 0;   // Enter again = next match
    var found = -1, i;
    for (i = 0; i < visible.length; i++) {
      var idx = (start + i) % visible.length;
      if (visible[idx].name.toLowerCase().indexOf(q) !== -1) { found = idx; break; }
    }

    if (found === -1) { setStatus('No match for "' + searchBox.value.trim() + '" in this view.'); return; }

    lastQuery = q; lastMatchIndex = found;
    chart.setSelection([{ row: found, column: null }]);
    var sel = chartEl.querySelector('.google-visualization-orgchart-nodesel');
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    setStatus('Found: ' + properCase(visible[found].name));
  }

  /* ---------- URL hash: index.html#koliwada shows one family only ---------- */

  function applyHash() {
    var h = location.hash.replace('#', '').toLowerCase();
    var known = Array.prototype.some.call(familySel.options, function (o) { return o.value === h; });
    if (known) familySel.value = h;
    $('familyLabel').hidden = known;
  }

  /* ---------- start ---------- */

  function init() {
    applyHash();
    familySel.addEventListener('change', draw);
    filterSel.addEventListener('change', draw);
    searchBox.addEventListener('keydown', function (e) { if (e.key === 'Enter') search(); });
    window.addEventListener('hashchange', function () { applyHash(); draw(); });
    draw();
  }

  if (window.__chartsFailed || !window.google || !google.charts) {
    setStatus('Could not load Google Charts. Check your internet connection and reload.', true);
  } else {
    google.charts.load('current', { packages: ['orgchart'] });
    google.charts.setOnLoadCallback(init);
  }
})();

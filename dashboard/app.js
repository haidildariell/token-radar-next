// Token Radar v2 — Deep Field dashboard. Reads window.RADAR (written beside dashboard/
// by main.ts) and renders the ranked board, a filterable table, a per-protocol detail view
// with the fitted model's own inputs, and the live-token view. No network: every byte it
// shows is in data.js. ?shot=board|detail|filtered picks the screenshot view.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', watch: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null, page: 0 };
  var PAGE = 50;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function el(tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }
  // The model in one function: the page recomputes a row from the snapshot figures and
  // checks the number board.json carries, so the page's code and the board's data are
  // visibly the same arithmetic.
  function impliedOf(row, model) {
    var fitted = Math.exp(model.log_intercept + model.log_slope * Math.log(Math.max(1, row.tvl_usd))) * row.category_adjustment;
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var odds = row.listing_odds === undefined ? 0.55 : row.listing_odds;
    return Math.max(1, Math.round(fitted * growthMult * maturity * (0.5 + odds)));
  }

  // The watchlist slugs ride along in data.js, so the page marks a row from the model.
  var WATCH = null;
  function isWatch(row) {
    if (!WATCH) WATCH = new Set(DATA.watchlist_slugs || []);
    return WATCH.has(row.slug);
  }

  function filteredRows() {
    var rows = DATA.rows.slice();
    if (state.watch) rows = rows.filter(isWatch);
    if (state.category !== 'all') rows = rows.filter(function (r) { return (r.category || 'None') === state.category; });
    if (state.chain !== 'all') rows = rows.filter(function (r) { return r.chains.indexOf(state.chain) >= 0; });
    if (state.q) {
      var q = state.q.toLowerCase();
      rows = rows.filter(function (r) { return (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) >= 0; });
    }
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var va = key === 'implied' ? a.implied_value_usd : key === 'tvl' ? a.tvl_usd : key === 'growth' ? (a.change_7d === null ? -999 : a.change_7d) : key === 'age' ? (a.age_days === null ? -1 : a.age_days) : key === 'odds' ? a.listing_odds : a.rank;
      var vb = key === 'implied' ? b.implied_value_usd : key === 'tvl' ? b.tvl_usd : key === 'growth' ? (b.change_7d === null ? -999 : b.change_7d) : key === 'age' ? (b.age_days === null ? -1 : b.age_days) : key === 'odds' ? b.listing_odds : b.rank;
      return (va < vb ? -1 : va > vb ? 1 : a.rank - b.rank) * dir;
    });
    return rows;
  }

  function renderHeader(wrap) {
    var a = DATA.accounted;
    var hero = el('header', 'hero');
    hero.innerHTML =
      '<h1>Token Radar <b>Deep Field</b> — every pre-token protocol, ranked by fitted value</h1>' +
      '<p class="lede">A board of <b>' + DATA.board_size + ' pre-token protocols</b> ranked by what their token ' +
      'would be worth if their record stayed as it is. The value is <b>fitted from the snapshot\'s own ' +
      'listed peers</b> (log-log fit, held out twice), tilted by listing odds from peer age bands — ' +
      'never a hand-kept list of names. Each row carries the steps to farm it, with what they cost ' +
      'and how long they take.</p>';
    var strip = el('div', 'strip');
    strip.innerHTML =
      '<div class="stat"><b>' + a.total + '</b><span>protocols accounted</span></div>' +
      '<div class="stat"><b>' + DATA.board_size + '</b><span>ranked pre-token</span></div>' +
      '<div class="stat"><b>' + DATA.watchlist_size + '</b><span>on the watchlist</span></div>' +
      '<div class="stat"><b>' + a.live_total + '</b><span>already trading</span></div>' +
      '<div class="stat"><b>' + fmtUsd(DATA.rows[0].implied_value_usd) + '</b><span>top implied value</span></div>' +
      '<div class="stat"><b>' + esc(DATA.as_of) + '</b><span>snapshot date</span></div>';
    hero.appendChild(strip);
    var passed = DATA.self_test.filter(function (t) { return t.passed; }).length;
    var integ = el('div', 'integrity');
    integ.innerHTML = '<b>Integrity strip — self-test ' + passed + '/' + DATA.self_test.length + ' passed.</b> ' +
      'Every check below ran on the board this page renders, at build time.' +
      '<ul>' + DATA.self_test.map(function (t) {
        return '<li><b>' + (t.passed ? '✓' : '✗') + ' ' + esc(t.name) + '</b> — ' + esc(t.detail) + '</li>';
      }).join('') + '</ul>';
    hero.appendChild(integ);
    wrap.appendChild(hero);
  }

  function renderTabs(wrap) {
    var tabs = el('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    [['pre-token', 'Pre-token board (' + DATA.board_size + ')'], ['live', 'Live tokens (' + DATA.live_size + ')'], ['method', 'Methodology']].forEach(function (t) {
      var b = el('button', '', esc(t[1]));
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', state.tab === t[0] ? 'true' : 'false');
      b.addEventListener('click', function () { state.tab = t[0]; state.page = 0; render(); });
      tabs.appendChild(b);
    });
    wrap.appendChild(tabs);
  }

  function renderControls(wrap) {
    if (state.tab !== 'pre-token') return;
    var cats = {};
    DATA.rows.forEach(function (r) { cats[r.category || 'None'] = 1; });
    var chains = {};
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { chains[c] = 1; }); });
    var c = el('div', 'controls');
    c.innerHTML =
      '<input id="q" type="search" placeholder="Search name or slug…" aria-label="Search protocols" value="' + esc(state.q) + '">' +
      '<select id="cat" aria-label="Filter by category"><option value="all">All categories</option>' +
      Object.keys(cats).sort().map(function (k) { return '<option value="' + esc(k) + '"' + (state.category === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + '</select>' +
      '<select id="chain" aria-label="Filter by chain"><option value="all">All chains</option>' +
      Object.keys(chains).sort().map(function (k) { return '<option value="' + esc(k) + '"' + (state.chain === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + '</select>' +
      '<label><input id="watch" type="checkbox"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>';
    wrap.appendChild(c);
    c.querySelector('#q').addEventListener('input', function (e) { state.q = e.target.value; state.page = 0; renderBoardOnly(); });
    c.querySelector('#cat').addEventListener('change', function (e) { state.category = e.target.value; state.page = 0; render(); });
    c.querySelector('#chain').addEventListener('change', function (e) { state.chain = e.target.value; state.page = 0; render(); });
    c.querySelector('#watch').addEventListener('change', function (e) { state.watch = e.target.checked; state.page = 0; render(); });
  }

  var boardHost = null;
  function renderBoardOnly() {
    if (!boardHost) return;
    boardHost.innerHTML = '';
    boardHost.appendChild(boardTable());
  }

  function boardTable() {
    var rows = filteredRows();
    var frag = document.createDocumentFragment();
    var count = el('p', 'count', 'Showing <b>' + Math.min(PAGE, rows.length - state.page * PAGE) + '</b> of <b>' + rows.length + '</b> ranked protocols' + (state.watch ? ' (watchlist only)' : '') + '. Click a row for its value breakdown and farm plan.');
    frag.appendChild(count);
    var table = el('table', 'board');
    var heads = [['rank', '#'], ['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7d'], ['age', 'Age'], ['odds', 'List odds']];
    var thead = '<thead><tr><th data-sort="rank">Rank</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
      heads.slice(1).map(function (h) { return '<th class="num' + (state.sort === h[0] ? ' sorted' : '') + '" data-sort="' + h[0] + '">' + h[1] + '</th>'; }).join('') + '</tr></thead>';
    table.innerHTML = thead;
    var tbody = document.createElement('tbody');
    rows.slice(state.page * PAGE, state.page * PAGE + PAGE).forEach(function (r) {
      var tr = document.createElement('tr');
      tr.className = 'row' + (state.selected === r.slug ? ' sel' : '');
      tr.tabIndex = 0;
      var chg = r.change_7d === null ? '<span>n/a</span>' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' + fmtPct(r.change_7d) + '</span>';
      tr.innerHTML =
        '<td class="rank">' + r.rank + '</td>' +
        '<td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + (isWatch(r) ? ' <span class="tag watch">watchlist</span>' : '') + '</td>' +
        '<td>' + r.chains.map(function (c) { return '<span class="tag">' + esc(c) + '</span>'; }).join(' ') + '</td>' +
        '<td class="num"><b>' + fmtUsd(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num">' + chg + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num">' + Math.round(r.listing_odds * 100) + '%</td>';
      var open = function () { state.selected = r.slug; render(); };
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    table.querySelectorAll('th[data-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'rank' ? 1 : -1; }
        render();
      });
    });
    frag.appendChild(table);
    if (rows.length > PAGE) {
      var pager = el('div', 'pager');
      var prev = el('button', '', '← Previous ' + PAGE);
      var next = el('button', '', 'Next ' + PAGE + ' →');
      prev.disabled = state.page === 0;
      next.disabled = (state.page + 1) * PAGE >= rows.length;
      prev.addEventListener('click', function () { state.page--; render(); });
      next.addEventListener('click', function () { state.page++; render(); });
      pager.appendChild(prev);
      pager.appendChild(el('span', '', 'Page ' + (state.page + 1) + ' of ' + Math.ceil(rows.length / PAGE)));
      pager.appendChild(next);
      frag.appendChild(pager);
    }
    return frag;
  }

  function renderDetail(wrap) {
    var row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0];
    if (!row) return;
    var m = DATA.model;
    var recomputed = impliedOf(row, m);
    var match = recomputed === row.implied_value_usd;
    var d = el('section', 'detail');
    d.setAttribute('aria-label', 'Protocol detail');
    d.innerHTML =
      '<h2>#' + row.rank + ' ' + esc(row.name) + ' <span>' + esc(row.slug) + ' · ' + esc(row.category || 'no category') + ' · ' + row.chains.map(esc).join(', ') + '</span></h2>' +
      '<p class="count">This protocol <b>records no token</b> in the snapshot — no market cap, no CoinGecko id, no symbol. ' +
      'That is the snapshot\'s record, not proof it has none. Its implied value is the model\'s claim, never make.fun\'s.</p>' +
      '<div class="facts">' +
      '<div class="fact"><b>' + fmtUsd(row.implied_value_usd) + '</b><span>implied value</span></div>' +
      '<div class="fact"><b>' + fmtUsd(row.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="fact"><b>' + fmtPct(row.change_7d) + '</b><span>TVL change, 7 days</span></div>' +
      '<div class="fact"><b>' + fmtAge(row.age_days) + '</b><span>tracked with no token</span></div>' +
      '<div class="fact"><b>' + Math.round(row.listing_odds * 100) + '%</b><span>listing odds (peer age band)</span></div>' +
      '<div class="fact"><b>' + (match ? '✓ matches' : '✗ differs') + '</b><span>page recomputation vs board</span></div>' +
      '</div>' +
      '<div class="formula">implied = fitted × growth × maturity × odds-factor\n' +
      'fitted   = exp(' + m.log_intercept + ' + ' + m.log_slope + ' × ln(TVL)) × category ' + row.category_adjustment.toFixed(2) + ' = <b>' + fmtUsd(row.fitted_base_usd) + '</b>\n' +
      'growth   = 1 + 0.5 × ' + fmtPct(row.change_7d) + ' = <b>' + row.growth_multiplier.toFixed(4) + '</b>\n' +
      'maturity = 0.6 + 0.4 × min(' + fmtAge(row.age_days) + ', 3y) / 3y = <b>' + row.maturity_multiplier.toFixed(4) + '</b>\n' +
      'odds     = ' + Math.round(row.listing_odds * 100) + '% → factor 0.5 + odds = <b>' + (0.5 + row.listing_odds).toFixed(3) + '</b>\n' +
      'implied  = <b>' + fmtUsd(row.implied_value_usd) + '</b></div>' +
      '<h3>Farm plan — what to do, what it costs, how long it takes</h3>' +
      '<ol class="steps">' + (row.farm_steps || []).map(function (s, i) {
        return '<li><b>Step ' + (i + 1) + '.</b> ' + esc(s) + '</li>';
      }).join('') + '</ol>';
    wrap.appendChild(d);
  }

  function renderLive(wrap) {
    var p = el('p', 'count', 'Protocols that already trade, by market cap. These are the market\'s own values — ' +
      'they are never mixed into the pre-token board, and a token that trades is not a launch to farm.');
    wrap.appendChild(p);
    var table = el('table', 'board');
    table.innerHTML = '<thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">Market cap</th><th class="num">TVL</th><th class="num">7d</th></tr></thead>';
    var tbody = document.createElement('tbody');
    DATA.live.forEach(function (r) {
      var tr = document.createElement('tr');
      var chg = r.change_7d === null ? '<span>n/a</span>' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' + fmtPct(r.change_7d) + '</span>';
      tr.innerHTML =
        '<td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + r.chains.map(function (c) { return '<span class="tag">' + esc(c) + '</span>'; }).join(' ') + '</td>' +
        '<td class="num"><b>' + fmtUsd(r.mcap_usd) + '</b></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num">' + chg + '</td>';
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    wrap.appendChild(el('p', 'count', 'Showing the top ' + DATA.live.length + ' of ' + DATA.accounted.live_total + ' protocols that record a token.'));
  }

  function renderMethod(wrap) {
    var v = DATA.validation;
    var m = DATA.model;
    var sec = el('section', 'method');
    sec.innerHTML =
      '<h2>Methodology — model ' + esc(DATA.model_version) + '</h2>' +
      '<p>Implied value is <b>fitted from the snapshot\'s own listed peers</b>, not assumed and not ' +
      'taken from a hand-kept list of names. The same function scores every row.</p>' +
      '<table><thead><tr><th>Term</th><th>How it is fitted</th><th>Value</th></tr></thead><tbody>' +
      '<tr><td>Fitted base</td><td>Log-log fit of market cap on TVL over the ' + v.peers_with_mcap + ' listed protocols that record both: ln(mcap) = ' + m.log_intercept + ' + ' + m.log_slope + ' × ln(TVL)</td><td>per protocol</td></tr>' +
      '<tr><td>Category adjustment</td><td>Category median mcap/TVL ÷ global median ' + m.global_median_ratio + ', capped [' + m.category_floor + ', ' + m.category_cap + '], categories with ≥ 8 listed peers</td><td>Lending 0.62 · Dexs 1.60 · Liquid Staking 0.50 · Yield 0.90 · CEX 0.50 · RWA 1.29 · Canonical Bridge 2.00 · else 1.00</td></tr>' +
      '<tr><td>Growth</td><td>1 + 0.5 × clamp(7-day TVL change, −60%, +120%)</td><td>per protocol</td></tr>' +
      '<tr><td>Maturity</td><td>0.6 + 0.4 × min(age, 3y) / 3y; unknown age counts as 365 days</td><td>0.60–1.00</td></tr>' +
      '<tr><td>Listing odds</td><td>Empirical share of peers that record a token, by age band, smoothed toward the 0.55 prior (10 pseudo-counts)</td><td>&lt;180d 29% · 180–365d 42% · 365–730d 39% · 730–1500d 64% · 1500d+ 80% · unknown 55%</td></tr>' +
      '<tr><td>Odds factor</td><td>0.5 + odds — a tilt, never a collapse</td><td>0.79–1.30</td></tr>' +
      '</tbody></table>' +
      '<h3>Held-out validation — measured, not claimed</h3>' +
      '<p>The log-log fit was held out <b>twice</b> on the snapshot\'s own listed peers: once on a ' +
      'slug-parity split (median absolute log error ' + v.held_out_split_a_median_log_error + ', about ×' + v.held_out_split_a_factor + '), ' +
      'once on a sorted-half split (median ' + v.held_out_split_b_median_log_error + ', about ×' + v.held_out_split_b_factor + '). ' +
      'A listed token\'s market cap is therefore predicted only within about ×3 median. The board is a ' +
      '<b>relative ranking</b>, never a price forecast, and no row\'s implied value should be read as what ' +
      'its token will trade at.</p>' +
      '<p>Listing odds score <b>AUC ' + v.odds_auc_age + '</b> from age alone on all 758 protocols; TVL alone ' +
      'scores ' + v.odds_auc_tvl + ', so TVL adds nothing to the odds and is not used there.</p>' +
      '<div class="warn"><b>What this radar does not do.</b> It does not predict whether or when a token ' +
      'is issued. It says a protocol <i>records</i> no token, never that it has none. A farm plan costs ' +
      'real money and real time; nothing here is financial advice.</div>' +
      '<h3>Coverage</h3>' +
      '<p>All <b>' + DATA.accounted.total + '</b> protocols in the snapshot are accounted for: <b>' + DATA.accounted.ranked +
      '</b> ranked pre-token rows (the ' + DATA.watchlist_size + '-protocol watchlist plus ' + DATA.early_size +
      ' early rows below the floor), <b>' + DATA.accounted.live_total + '</b> protocols that already trade ' +
      '(top ' + DATA.live_size + ' shown), and <b>' + DATA.accounted.set_aside + '</b> set aside as exchanges ' +
      'or versioned pools of another protocol.</p>';
    wrap.appendChild(sec);
  }

  function render() {
    app.removeAttribute('aria-busy');
    app.innerHTML = '';
    var wrap = el('div', 'wrap');
    renderHeader(wrap);
    renderTabs(wrap);
    if (state.tab === 'pre-token') {
      if (state.shotDetail) {
        // Screenshot mode: the detail view leads, so the breakdown and farm plan
        // are inside the 800px frame instead of below a 50-row table.
        renderDetail(wrap);
      } else {
        renderControls(wrap);
        boardHost = el('div', '');
        boardHost.appendChild(boardTable());
        wrap.appendChild(boardHost);
        renderDetail(wrap);
      }
    } else if (state.tab === 'live') {
      renderLive(wrap);
    } else {
      renderMethod(wrap);
    }
    var foot = el('footer', 'foot', 'Token Radar v2 (model ' + esc(DATA.model_version) + ') · snapshot ' + esc(DATA.as_of) +
      ' · source: ' + esc(DATA.source) + ' · Implied values are this entry\'s own claims, never make.fun\'s.');
    wrap.appendChild(foot);
    app.appendChild(wrap);
    if (state.selected) {
      var d = wrap.querySelector('.detail');
      if (d && state.scrollDetail) d.scrollIntoView();
    }
  }

  // Screenshot modes: ?shot=detail opens the top row's detail; ?shot=filtered applies the
  // watchlist filter. The board shot is the default view.
  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  if (shot === 'detail') { state.selected = DATA.rows[0].slug; state.shotDetail = true; state.scrollDetail = false; }
  if (shot === 'filtered') { state.watch = true; state.category = 'Lending'; }
  render();
})();

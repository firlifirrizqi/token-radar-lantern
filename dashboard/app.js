// Lantern's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board beside a detail panel, a filterable table, a
// per-protocol detail view with the model's own inputs and the protocol's farm
// plan. No network: every byte it shows is in data.js.
//
// The model is recomputed here, in the open, from the same snapshot figures
// main.ts used — impliedOf, tokenOdds, farmSteps, actionFor, farmVerdict —
// so the page's code and the board's data are visibly the same arithmetic.
// A protocol records no token (DefiLlama, 14 Nov 2026); that is the record,
// never a claim that it has none.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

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
    if (days === null || days === undefined) return 'unknown — assumed 365d';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // The model in one function: an OLS fit of ln(mcap) on ln(tvl) over the
  // live-token protocols, times growth, maturity and token odds, recomputed
  // from the row's own snapshot figures. The page checks the number
  // board.json carries against this arithmetic.
  function impliedOf(row, fit, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var base = Math.exp(fit.intercept) * Math.pow(row.tvl_usd, fit.slope);
    return Math.max(1, Math.round(base * growthMult * maturity * row.token_odds));
  }
  function growthMultOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    return 1 + (growth / 100) * model.growth_weight;
  }
  function maturityMultOf(row, model) {
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    return model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json:
  // category, chains, TVL and age decide the action, the capital, the hold
  // and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 200;
    if (p.tvl_usd >= 1e9) return 120;
    if (p.tvl_usd >= 1e8) return 75;
    return 40;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 90) return 90;
    if (age < 365) return 60;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('payment') >= 0) return 'Open a payment channel through ' + name + ' on ' + chain + ', route one real payment, and keep the channel funded.';
    if (c.indexOf('chain') >= 0 && c.indexOf('cross') < 0) return 'Run a ' + name + ' node on ' + chain + ', keep it online, and use its own wallet to sign one transaction a week.';
    if (c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' of USDC into a ' + name + ' basis position on ' + chain + ' and keep it open.';
    if (c.indexOf('cede') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  // The farm's economics: gas spent over the hold, minutes of attention, and
  // the cost per hour of that attention — before any token value, which no
  // farm can promise. Break-even needs a launch worth more than the cash.
  function farmVerdict(p) {
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weeks = Math.max(1, Math.round(hold / 7));
    var setupGas = 3 + (capital >= 120 ? 8 : 4);
    var cash = setupGas + 2 * weeks;
    var minutes = 5 + 15 + 10 * weeks + 10 + 5;
    var perHour = cash / (minutes / 60);
    return {
      text: 'Net about -$' + cash + ' of gas over ' + hold + ' days for ' + minutes + ' minutes of attention — roughly $' + perHour.toFixed(0) + ' per hour of your time, before any token value. ' +
        'The farm only pays if a future token is worth more than $' + cash + ' in total; the $' + capital + ' of locked capital earns nothing in this sum. ' +
        'Assumes $2 of gas a week and no yield counted.',
      cash: cash, minutes: minutes
    };
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var verdict = farmVerdict(p);
    var last = p.lane === 'set-aside'
      ? 'Check the economics before you farm: this protocol is set aside (' + (p.set_aside_reason || 'excluded by the watchlist rule') + '), so treat it as a read, not a farm target. ' + verdict.text
      : 'Check the economics before you farm. ' + verdict.text;
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 120 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: last, cost: 'about $' + verdict.cash + ' of gas over ' + hold + ' days', time: verdict.minutes + ' minutes of attention' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.selected) params.set('p', state.selected);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.token_odds; bv = b.token_odds; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function laneBadge(r) {
    if (r.lane === 'watchlist') return el('span', { class: 'badge watch', text: 'watchlist' });
    if (r.lane === 'set-aside') return el('span', { class: 'badge set', text: 'set aside' });
    return el('span', { class: 'badge', text: 'early' });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Lantern · token launch radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Every pre-token protocol, ranked by what its launch would be worth' }),
        el('p', { text: 'The watchlist is the floor: 40 protocols with at least $50M of TVL and no token on record. Lantern ranks 198 of them — the watchlist plus every early protocol the watchlist\u2019s own rule keeps — values each from a fit over the live-token protocols, and costs every farm plan in dollars per hour. Implied value is a model, not a promise, and no token is predicted.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows ranked' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Total expected implied value' }), el('b', { text: fmtUsd(DATA.total_implied_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Median token odds (peers)' }), el('b', { text: (DATA.median_odds * 100).toFixed(1) + '%' })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols' }), el('b', { text: String(DATA.live_total) + ' · ' + DATA.live_size + ' shown' }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' of ' + DATA.live_total + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; writeHash(); render(); } })
      ));
    }
    var max = DATA.rows.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 1);
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { selectRow(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectRow(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('div', null,
            el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
            el('div', { class: 'range num', text: fmtUsd(r.implied_low_usd) + ' – ' + fmtUsd(r.implied_high_usd) })
          )
        )),
        el('td', { class: 'num', text: (r.token_odds * 100).toFixed(1) + '%' }),
        el('td', null, laneBadge(r))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Pre-token protocols, strongest expected implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Expected implied'),
            sortHeader('odds', 'Odds'),
            el('th', { scope: 'col', text: 'Lane' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'badge', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Token live, top ' + DATA.live.length + ' of ' + DATA.live_total + ' by market cap: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking, and their values are the comps the model is fitted on.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function detailPanel() {
    var row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0] || DATA.rows[0];
    if (!row) return el('aside', { class: 'panel detail' }, el('p', { class: 'sub', text: 'No protocol selected.' }));
    var steps = farmSteps(row);
    var recomputed = impliedOf(row, DATA.fit, DATA.model);
    var match = recomputed === row.implied_value_usd;
    var laneText = row.lane === 'watchlist' ? 'Watchlist' : row.lane === 'early' ? 'Early radar' : 'Set aside';
    var panel = el('aside', { class: 'panel detail' },
      el('div', null,
        el('span', { class: 'kicker', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + laneText }),
        el('h2', { text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · records no token (DefiLlama, 14 Nov 2026)' })
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Expected implied value' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Value fit (ln mcap on ln TVL)' }), el('b', { class: 'num', text: 'exp(' + DATA.fit.intercept + ') x TVL^' + DATA.fit.slope })),
          el('div', null, el('span', { text: 'Category median mcap/TVL' }), el('b', { class: 'num', text: row.category_ratio.toFixed(3) + 'x (' + (row.category || 'Other') + ')' })),
          el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
          el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(growthMultOf(row, DATA.model).toFixed(4)) })),
          el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
          el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(maturityMultOf(row, DATA.model).toFixed(4)) })),
          el('div', null, el('span', { text: 'Token odds (peers)' }), el('b', { class: 'num', text: (row.token_odds * 100).toFixed(1) + '%' })),
          el('div', { class: 'total' }, el('span', { text: 'Expected implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
          el('div', null, el('span', { text: 'Range (low – high)' }), el('b', { class: 'num', text: fmtUsd(row.implied_low_usd) + ' – ' + fmtUsd(row.implied_high_usd) }))
        ),
        el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (match ? ', the same number board.json carries.' : ' — the data would be stale.') + ' An estimate, not a price; odds come from the peers\u2019 record, not a prediction.' })
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Farm plan' }),
        el('ol', { class: 'steps' }, steps.map(function (s) {
          var at = s.indexOf(' Cost: ');
          var action = at >= 0 ? s.slice(0, at) : s;
          var tail = at >= 0 ? s.slice(at + 1) : '';
          return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
        })),
        el('div', { class: 'verdict', text: row.farm_verdict })
      )
    );
    if (row.lane === 'set-aside' && row.set_aside_reason) {
      panel.appendChild(el('div', { class: 'note', text: 'Set aside: ' + row.set_aside_reason + '. It stays on the board so every pre-token protocol is accounted for, but it is not a farm target.' }));
    }
    return panel;
  }

  function modelPanel() {
    var m = DATA.model;
    var f = DATA.fit;
    var tests = DATA.held_out.map(function (t) { return t.name + ': median error x' + t.median_factor + ' (n=' + t.tested + ')'; }).join('; ');
    var ratios = DATA.category_ratios.slice(0, 8).map(function (c) { return c.category + ' ' + c.ratio.toFixed(3) + 'x (' + c.peers + ' peers)'; }).join(', ');
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How this is valued' }),
      el('p', { class: 'sub', text: 'One function scores every row, from the snapshot\u2019s own figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'expected = round( exp(' + f.intercept + ') x tvl_usd^' + f.slope + ' x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') x token odds )'
      ),
      el('p', { class: 'sub', text: 'Value fit: ordinary least squares of ln(mcap) on ln(tvl) over ' + f.live_peers + ' live-token protocols — a big protocol\u2019s token is worth less per TVL dollar than a small one\u2019s. Token odds: the category\u2019s smoothed live share, falling with age. Age is the time since first listing; an unlisted age uses ' + m.unknown_age_days + ' days. Range: the fit\u2019s residual spread (x' + Math.exp(f.residual_spread).toFixed(2) + '). Snapshot 14 Nov 2026, DefiLlama protocol index.' }),
      el('p', { class: 'sub', text: 'Held-out tests (predicted live market caps from TVL alone, log space): ' + tests + '. The fit beats the flat-ratio baseline (leave-one-out x' + DATA.held_out_global_loo + ') on all three tests, so it stays; a category-ratio term was tried and dropped — it did not beat the fit held out.' }),
      el('p', { class: 'sub', text: 'Category medians for reference: ' + ratios + '.' })
    );
  }

  function integrityStrip() {
    var items = DATA.set_aside_breakdown.map(function (b) { return el('li', { text: b.reason + ': ' + b.rows + ' rows' }); });
    return el('section', { class: 'panel strip' },
      el('h2', { text: 'What is set aside, and why' }),
      el('p', { class: 'sub', text: 'All 758 protocols are accounted for: ' + DATA.board_size + ' pre-token rows ranked (' + DATA.watchlist_size + ' watchlist, ' + DATA.early_size + ' early), ' + DATA.set_aside_size + ' pre-token rows set aside below, ' + DATA.symbol_only_size + ' that record a symbol but no CoinGecko id or market cap (mostly versioned pools of a token that already trades, such as Aave V3 or Aerodrome Slipstream), and ' + DATA.live_total + ' live-token protocols (' + DATA.live_size + ' shown with their market caps). The set-aside rows are not ranked: a wrapped or bridged product\u2019s value already trades, so ranking it as a launch would miss the point.' }),
      el('ul', null, items)
    );
  }

  function selectRow(slug) {
    state.selected = slug;
    writeHash();
    render();
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    var layout = el('div', { class: 'layout' },
      el('div', null, state.tab === 'pre-token' ? boardTable() : liveTable()),
      state.tab === 'pre-token' ? detailPanel() : el('aside', { class: 'panel detail' },
        el('h2', { text: 'Live token, set apart' }),
        el('p', { class: 'sub', text: 'These protocols already trade. Their market caps are facts, and their mcap/TVL ratios are the comps the model is fitted on — see “How this is valued” below.' })
      )
    );
    shell.appendChild(layout);
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    shell.appendChild(integrityStrip());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () { readHash(); render(); });
})();

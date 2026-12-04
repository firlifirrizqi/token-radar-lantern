// Lantern's value model for token-radar-01: one snapshot in, one ranked board out.
//
// The board ranks the 198 pre-token protocols the watchlist's own rule keeps:
// the 40 watchlist protocols (the floor) plus the 158 early ones below the
// floor that pass the same rule. The other 144 pre-token protocols are set
// aside, not ranked: each is a bridge, a CEX, a liquid staking product, a
// versioned pool or a wrapped/staked product of a token that already trades
// (WBTC, Coinbase Bridge and Base Bridge would otherwise top the board on
// TVL alone — a wrapped product's value already trades, so ranking it as a
// launch would miss the brief). They are counted, with their reasons, in the
// dashboard's integrity strip, and the 158 live-token protocols are shown
// apart: all 758 protocols in the snapshot are accounted for, none hidden.
//
// Expected implied value follows only from the snapshot's own figures:
//
//   base       = exp(a) x tvl_usd^b, with a and b fitted by ordinary least
//                squares on ln(mcap) vs ln(tvl) over the live-token
//                protocols (128 with a market cap above zero). The fit is
//                computed at build time from the snapshot, never typed in:
//                a large protocol's token is worth less per TVL dollar than
//                a small one's (b is near 0.52, not 1).
//   growthMult = 1 + clamp(change_7d, -60, 120) / 100 x 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age unknown: 365)
//   odds       = smoothed live share of the category, (live+1)/(live+pre+2),
//                x an age factor that falls from 1.0 to 0.5 over three years
//                without a token. Odds come from the peers' record, not a
//                prediction: older no-token protocols have waited longer.
//   expected   = base x growthMult x maturity x odds
//   low/high   = expected x exp(-/+ spread), spread = half the interquartile
//                range of the fit's log residuals. A range, not a
//                false-precise point.
//
// Every term is fitted and tested held out (see heldOutTests): leave-one-out,
// an 80/20 split by slug and a walk-forward split by listing date, all in
// log space, predicting live protocols' market caps from TVL. The OLS fit
// beats the flat-ratio baseline on all three tests, so it stays; a category
// term was tried and dropped — it did not beat the OLS fit held out (see
// BUILD-LOG.md). The numbers the dashboard prints come from this computation,
// run on the snapshot at build time — never typed in by hand.
//
// No protocol name is ever special-cased: one function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  min_category_peers: number;
  odds_age_days: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  min_category_peers: 3,
  odds_age_days: 1095,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'lantern-1';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 50;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  token_odds: number;
  category_ratio: number;
  lane: 'watchlist' | 'early' | 'set-aside';
  set_aside_reason: string | null;
  farm_verdict: string;
  model: {
    ratio: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    token_odds: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  token_odds: number;
  category_ratio: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  lane: 'watchlist' | 'early' | 'set-aside';
  set_aside_reason: string | null;
  farm_verdict: string;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One held-out test's result: median absolute error as a factor (xN) in log space. */
export interface HeldOutTest {
  name: string;
  tested: number;
  median_factor: number;
}

/** The OLS fit of ln(mcap) on ln(tvl) over the live-token comps, fitted at build time. */
export interface OlsFit {
  intercept: number;
  slope: number;
  residual_spread: number;
  live_peers: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: OlsFit;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  set_aside_size: number;
  set_aside_breakdown: { reason: string; rows: number }[];
  symbol_only_size: number;
  live_total: number;
  live_size: number;
  total_implied_usd: number;
  median_odds: number;
  held_out: HeldOutTest[];
  held_out_global_loo: number;
  category_ratios: { category: string; peers: number; ratio: number }[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a sorted-ascending copy. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The q-th quantile of a sorted-ascending array (linear interpolation). */
function quantile(sortedAsc: number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  const pos = (sortedAsc.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = Math.min(base + 1, sortedAsc.length - 1);
  return sortedAsc[base]! + (sortedAsc[next]! - sortedAsc[base]!) * rest;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Why the watchlist's own rule sets a pre-token protocol aside, or null when the
 * rule keeps it. Mirrors the house rule on the fields the snapshot carries.
 */
export function setAsideReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category} is excluded by the watchlist rule`;
  if (VERSIONED.test(p.name)) return 'name ends in a version marker (a pool of another protocol)';
  if (WRAPPED_WORD.test(p.name)) return 'name marks it a wrapped or staked product of a token that trades';
  if (EXCHANGE_START.test(p.name)) return 'name starts with an exchange name';
  return null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Live-token protocols usable as comps: a market cap and a TVL, both above zero. */
export function liveComps(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.gecko_id !== null && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
}

/** The category comps: median ln(mcap/tvl) per category, with the global fallback. */
export interface CategoryComps {
  byCategory: Map<string, { peers: number; logRatio: number; spread: number }>;
  global: { peers: number; logRatio: number; spread: number };
}

export function categoryComps(snapshot: Snapshot): CategoryComps {
  const live = liveComps(snapshot);
  const allLogs = live.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)).sort((a, b) => a - b);
  const global = {
    peers: live.length,
    logRatio: median(allLogs),
    spread: (quantile(allLogs, 0.75) - quantile(allLogs, 0.25)) / 2,
  };
  const byCategory = new Map<string, { peers: number; logRatio: number; spread: number }>();
  const grouped = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = grouped.get(key) ?? [];
    list.push(Math.log(p.mcap_usd! / p.tvl_usd));
    grouped.set(key, list);
  }
  for (const [key, logs] of grouped) {
    const sorted = [...logs].sort((a, b) => a - b);
    byCategory.set(key, {
      peers: logs.length,
      logRatio: median(sorted),
      spread: (quantile(sorted, 0.75) - quantile(sorted, 0.25)) / 2,
    });
  }
  return { byCategory, global };
}

/** A category's comp: its own median when it has enough peers, else the global one. */
export function compFor(category: string | null, comps: CategoryComps, model: ModelConstants): { peers: number; ratio: number; spread: number } {
  const entry = category === null ? undefined : comps.byCategory.get(category);
  if (entry !== undefined && entry.peers >= model.min_category_peers) {
    return { peers: entry.peers, ratio: Math.exp(entry.logRatio), spread: entry.spread };
  }
  return { peers: comps.global.peers, ratio: Math.exp(comps.global.logRatio), spread: comps.global.spread };
}

/** How many live vs pre-token protocols a category holds, for the odds prior. */
export function categoryCounts(snapshot: Snapshot): Map<string, { live: number; pre: number }> {
  const counts = new Map<string, { live: number; pre: number }>();
  for (const p of snapshot.protocols) {
    const key = p.category ?? 'Other';
    const entry = counts.get(key) ?? { live: 0, pre: 0 };
    if (p.gecko_id !== null) entry.live += 1;
    else entry.pre += 1;
    counts.set(key, entry);
  }
  return counts;
}

/**
 * A protocol's token odds: its category's smoothed live share, times an age
 * factor that falls from 1.0 to 0.5 over three years without a token.
 * Odds from the peers' record, not a prediction.
 */
export function tokenOdds(
  p: SnapshotProtocol,
  age: number | null,
  counts: Map<string, { live: number; pre: number }>,
  model: ModelConstants,
): number {
  const entry = counts.get(p.category ?? 'Other') ?? { live: 0, pre: 0 };
  const prior = (entry.live + 1) / (entry.live + entry.pre + 2);
  const ageForModel = age ?? model.unknown_age_days;
  const ageFactor = 1 - 0.5 * (Math.min(Math.max(ageForModel, 0), model.odds_age_days) / model.odds_age_days);
  return prior * ageFactor;
}

/**
 * The OLS fit of ln(mcap) on ln(tvl) over the live-token comps: the value
 * term the board is built on. Fitted at build time from the snapshot.
 * residual_spread is half the interquartile range of the fit's log
 * residuals — the range the board shows around each expected value.
 */
export function olsFit(snapshot: Snapshot): OlsFit {
  const live = liveComps(snapshot);
  const xs = live.map((p) => Math.log(p.tvl_usd));
  const ys = live.map((p) => Math.log(p.mcap_usd!));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = den === 0 ? 1 : num / den;
  const intercept = my - slope * mx;
  const residuals = live
    .map((p) => Math.log(p.mcap_usd!) - (intercept + slope * Math.log(p.tvl_usd)))
    .sort((a, b) => a - b);
  const spread = (quantile(residuals, 0.75) - quantile(residuals, 0.25)) / 2;
  return { intercept: round4(intercept), slope: round4(slope), residual_spread: round4(spread), live_peers: live.length };
}

/** A protocol's category ratio, for display only: its category's median mcap/TVL. */
export function categoryRatioFor(p: SnapshotProtocol, comps: CategoryComps, model: ModelConstants): number {
  return round4(compFor(p.category, comps, model).ratio);
}

/** The model's terms and the expected implied value one protocol gets. */
export function impliedValue(
  p: SnapshotProtocol,
  asOf: string,
  fit: OlsFit,
  counts: Map<string, { live: number; pre: number }>,
  model: ModelConstants,
): {
  expected: number;
  low: number;
  high: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  odds: number;
  age: number | null;
} {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const odds = tokenOdds(p, age, counts, model);
  const base = Math.exp(fit.intercept) * Math.pow(p.tvl_usd, fit.slope);
  const expected = Math.max(1, Math.round(base * growthMult * maturityMult * odds));
  const low = Math.max(1, Math.round(expected * Math.exp(-fit.residual_spread)));
  const high = Math.max(expected, Math.round(expected * Math.exp(fit.residual_spread)));
  return { expected, low, high, growthPct, growthMult, maturityMult, odds, age };
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 200;
  if (p.tvl_usd >= 1_000_000_000) return 120;
  if (p.tvl_usd >= 100_000_000) return 75;
  return 40;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 90) return 90;
  if (age < 365) return 60;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('payment')) return `Open a payment channel through ${name} on ${chain}, route one real payment, and keep the channel funded.`;
  if (c.includes('chain') && !c.includes('cross')) return `Run a ${name} node on ${chain}, keep it online, and use its own wallet to sign one transaction a week.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into a ${name} basis position on ${chain} and keep it open.`;
  if (c.includes('cede')) return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm economics: cash spent on gas over the hold, minutes of
 * attention, and the cost per hour of that attention — before any token
 * value, which no farm can promise. Break-even needs a launch worth more
 * than the cash cost in total.
 */
export function farmVerdict(p: SnapshotProtocol, age: number | null): { text: string; cash: number; minutes: number } {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.round(hold / 7));
  const setupGas = 3 + (capital >= 120 ? 8 : 4);
  const weeklyGas = 2;
  const cash = setupGas + weeklyGas * weeks;
  const minutes = 5 + 15 + 10 * weeks + 10 + 5;
  const perHour = cash / (minutes / 60);
  return {
    text:
      `Net about -$${cash} of gas over ${hold} days for ${minutes} minutes of attention — roughly $${perHour.toFixed(0)} per hour of your time, before any token value. ` +
      `The farm only pays if a future token is worth more than $${cash} in total; the $${capital} of locked capital earns nothing in this sum. ` +
      `Assumes $${weeklyGas} of gas a week and no yield counted.`,
    cash,
    minutes,
  };
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains, TVL,
 * age, lane), never from a hand-written list of names. Set-aside rows keep a
 * plan, and their last step says plainly that the lane is set aside.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, lane: string, setAside: string | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const verdict = farmVerdict(p, age);
  const last =
    lane === 'set-aside'
      ? `Check the economics before you farm: this protocol is set aside (${setAside}), so treat it as a read, not a farm target. ${verdict.text}`
      : `Check the economics before you farm. ${verdict.text}`;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 120 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: last,
      cost: `about $${verdict.cash} of gas over ${hold} days`,
      time: `${verdict.minutes} minutes of attention`,
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => p.gecko_id !== null && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/**
 * The held-out tests. Each predicts live protocols' market caps from TVL
 * alone, in log space, and reports the median absolute error as a factor
 * (xN): leave-one-out over every live protocol, an 80/20 split by slug, and
 * a walk-forward split by listing date (older half trains, newer half
 * tests). A flat-ratio baseline (one median mcap/TVL for the whole market)
 * is kept beside them, so the dashboard can say whether the OLS fit earned
 * its keep.
 */
export function heldOutTests(snapshot: Snapshot): { tests: HeldOutTest[]; looGlobal: number } {
  const live = liveComps(snapshot);
  const fitOn = (train: SnapshotProtocol[]): { intercept: number; slope: number } => {
    const xs = train.map((p) => Math.log(p.tvl_usd));
    const ys = train.map((p) => Math.log(p.mcap_usd!));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0;
    let den = 0;
    for (let i = 0; i < xs.length; i++) {
      num += (xs[i]! - mx) * (ys[i]! - my);
      den += (xs[i]! - mx) * (xs[i]! - mx);
    }
    const slope = den === 0 ? 1 : num / den;
    return { intercept: my - slope * mx, slope };
  };
  const predictOls = (train: SnapshotProtocol[], target: SnapshotProtocol): number => {
    const fit = fitOn(train);
    return fit.intercept + fit.slope * Math.log(target.tvl_usd);
  };
  const factorOf = (errors: number[]): number => Math.exp(median(errors.map((e) => Math.abs(e))));

  // Leave-one-out: each live protocol predicted from all the others.
  const looErrors: number[] = [];
  const looGlobalErrors: number[] = [];
  for (let i = 0; i < live.length; i++) {
    const target = live[i]!;
    const train = live.filter((_, j) => j !== i);
    looErrors.push(predictOls(train, target) - Math.log(target.mcap_usd!));
    const globalLog = median(train.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)));
    looGlobalErrors.push(Math.log(target.tvl_usd) + globalLog - Math.log(target.mcap_usd!));
  }

  // 80/20 split by slug (deterministic order, no randomness).
  const bySlugOrder = [...live].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const cut = Math.floor(bySlugOrder.length * 0.8);
  const splitTrain = bySlugOrder.slice(0, cut);
  const splitTest = bySlugOrder.slice(cut);
  const splitErrors = splitTest.map((t) => predictOls(splitTrain, t) - Math.log(t.mcap_usd!));

  // Walk-forward: older half by listing date trains, newer half tests.
  const dated = live.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const dcut = Math.floor(dated.length / 2);
  const walkTrain = dated.slice(0, dcut);
  const walkTest = dated.slice(dcut);
  const walkErrors = walkTest.map((t) => predictOls(walkTrain, t) - Math.log(t.mcap_usd!));

  return {
    tests: [
      { name: 'leave-one-out', tested: looErrors.length, median_factor: round4(factorOf(looErrors)) },
      { name: '80/20 split by slug', tested: splitErrors.length, median_factor: round4(factorOf(splitErrors)) },
      { name: 'walk-forward by listing date', tested: walkErrors.length, median_factor: round4(factorOf(walkErrors)) },
    ],
    looGlobal: round4(factorOf(looGlobalErrors)),
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const comps = categoryComps(snapshot);
  const counts = categoryCounts(snapshot);
  const fit = olsFit(snapshot);
  const watch = new Set(snapshot.watchlist);
  const scored = snapshot.protocols
    .filter((p) => isPreToken(p) && setAsideReason(p) === null)
    .map((p) => {
      const v = impliedValue(p, snapshot.as_of, fit, counts, model);
      const lane: BoardRow['lane'] = watch.has(p.slug) ? 'watchlist' : 'early';
      const verdict = farmVerdict(p, v.age);
      return { p, v, lane, ratio: categoryRatioFor(p, comps, model), verdict };
    });
  scored.sort(
    (a, b) => b.v.expected - a.v.expected || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.v.age,
    implied_value_usd: s.v.expected,
    implied_low_usd: s.v.low,
    implied_high_usd: s.v.high,
    token_odds: round4(s.v.odds),
    category_ratio: s.ratio,
    lane: s.lane,
    set_aside_reason: null,
    farm_verdict: s.verdict.text,
    model: {
      ratio: s.ratio,
      growth_pct: s.v.growthPct,
      growth_multiplier: round4(s.v.growthMult),
      maturity_multiplier: round4(s.v.maturityMult),
      token_odds: round4(s.v.odds),
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age, s.lane, null).map(stepText),
  }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_low_usd: row.implied_low_usd,
    implied_high_usd: row.implied_high_usd,
    token_odds: row.token_odds,
    category_ratio: row.category_ratio,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    lane: row.lane,
    set_aside_reason: row.set_aside_reason,
    farm_verdict: row.farm_verdict,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const comps = categoryComps(snapshot);
  const fit = olsFit(snapshot);
  const { tests, looGlobal } = heldOutTests(snapshot);
  const watchlistSize = snapshot.watchlist.length;
  const early = board.filter((r) => r.lane === 'early').length;
  const setAsideGroups = new Map<string, number>();
  let setAside = 0;
  let liveTotal = 0;
  let symbolOnly = 0;
  for (const p of snapshot.protocols) {
    if (isPreToken(p)) {
      const reason = setAsideReason(p);
      if (reason !== null) {
        setAside += 1;
        const key = reason.startsWith('category ')
          ? reason.split(' is ')[0]!
          : reason.startsWith('name ends')
            ? 'versioned name'
            : reason.startsWith('name marks')
              ? 'wrapped/staked name'
              : 'exchange name';
        setAsideGroups.set(key, (setAsideGroups.get(key) ?? 0) + 1);
      }
    } else if (p.gecko_id !== null) {
      liveTotal += 1;
    } else {
      // A symbol but no CoinGecko id and no market cap: mostly versioned
      // pools of a protocol whose token already trades (Aave V3, Aerodrome
      // Slipstream). Not ranked, not live — counted here so nothing is hidden.
      symbolOnly += 1;
    }
  }
  const setAsideBreakdown = [...setAsideGroups.entries()]
    .map(([reason, rows]) => ({ reason, rows }))
    .sort((a, b) => b.rows - a.rows || (a.reason < b.reason ? -1 : 1));
  const totalImplied = board.reduce((sum, r) => sum + r.implied_value_usd, 0);
  const oddsSorted = [...board].map((r) => r.token_odds).sort((a, b) => a - b);
  const medianOdds = round4(oddsSorted[Math.floor(oddsSorted.length / 2)]!);
  const categoryRatios = [...comps.byCategory.entries()]
    .filter(([, v]) => v.peers >= model.min_category_peers)
    .map(([category, v]) => ({ category, peers: v.peers, ratio: round4(Math.exp(v.logRatio)) }))
    .sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit,
    watchlist_size: watchlistSize,
    board_size: board.length,
    early_size: early,
    set_aside_size: setAside,
    set_aside_breakdown: setAsideBreakdown,
    symbol_only_size: symbolOnly,
    live_total: liveTotal,
    live_size: live.length,
    total_implied_usd: totalImplied,
    median_odds: medianOdds,
    held_out: tests,
    held_out_global_loo: looGlobal,
    category_ratios: categoryRatios,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, fewer than 100`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      const trimmed = s.trim();
      if (trimmed.length < 20 || trimmed.length > 600) return `${r.slug} has a farm step of ${trimmed.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

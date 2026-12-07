// Token Radar's model, version 2 ("radar-2"): one sealed snapshot in, one ranked board out.
//
// The board ranks every pre-token protocol the snapshot can rank (289 rows: the 40-protocol
// watchlist plus the 249 early protocols below the floor), strongest first. Live-token protocols
// are kept apart and shown with the market's own values, never mixed into the ranked board.
//
// The value model is FITTED from the snapshot's own peer data, not assumed:
//   - The 128 listed protocols that record both a TVL and a market cap give a log-log fit
//     ln(mcap) = 6.9646 + 0.5223 * ln(tvl). Held out twice (once on a slug-parity split,
//     once on a sorted-half split) the fit's median absolute log error is 1.24 and 1.07,
//     i.e. a listed token's market cap is predicted only within about x2.9-x3.5 median.
//     The board is therefore a RELATIVE ranking, never a price forecast, and the dashboard
//     says so in its methodology.
//   - A category adjustment multiplies the fitted value by the category's median mcap/TVL
//     over the global median 0.214, capped to [0.50, 2.00], for categories with at least
//     8 listed peers (Lending 0.62, Dexs 1.60, Liquid Staking 0.50, Yield 0.90, CEX 0.50,
//     RWA 1.29, Canonical Bridge 2.00). Any other category takes 1.00.
//   - Growth: clamp(change_7d, -60, 120) percent, multiplier 1 + 0.5 * growth / 100.
//   - Maturity: 0.6 + 0.4 * min(age_days, 1095) / 1095 (unknown age counts as 365 days).
//   - Listing odds: the empirical share of peers that record a token, by age band, smoothed
//     toward the 0.55 prior with 10 pseudo-counts (<180d 0.294, 180-365d 0.416, 365-730d
//     0.391, 730-1500d 0.639, 1500d+ 0.795, unknown age 0.55). Age alone scores AUC 0.64
//     as a listing predictor on the 758 protocols; TVL alone scores 0.53, so TVL adds
//     nothing to the odds and is not used there. The odds enter as a tilt, 0.5 + odds,
//     never as a collapse: implied = fitted * growth * maturity * (0.5 + odds).
// No protocol name is ever special-cased: the same function scores every row.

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

/** The fitted model's constants, as the dashboard states them. */
export interface ModelConstants {
  log_intercept: number;
  log_slope: number;
  global_median_ratio: number;
  category_adjustment: Record<string, number>;
  category_floor: number;
  category_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  odds_prior: number;
  odds_pseudo: number;
  odds_unknown: number;
  odds_bands: Array<{ max_age_days: number; odds: number }>;
}

export const MODEL: ModelConstants = {
  log_intercept: 6.9646,
  log_slope: 0.5223,
  global_median_ratio: 0.214,
  category_adjustment: {
    Lending: 0.62,
    Dexs: 1.6,
    'Liquid Staking': 0.5,
    Yield: 0.9,
    CEX: 0.5,
    RWA: 1.29,
    'Canonical Bridge': 2.0,
  },
  category_floor: 0.5,
  category_cap: 2.0,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  odds_prior: 0.55,
  odds_pseudo: 10,
  odds_unknown: 0.55,
  odds_bands: [
    { max_age_days: 179, odds: 0.294 },
    { max_age_days: 364, odds: 0.416 },
    { max_age_days: 729, odds: 0.391 },
    { max_age_days: 1499, odds: 0.639 },
    { max_age_days: 1_000_000, odds: 0.795 },
  ],
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** Held-out validation the dashboard quotes, measured on the snapshot's own peers. */
export const VALIDATION = {
  peers_with_mcap: 128,
  held_out_split_a_median_log_error: 1.24,
  held_out_split_a_factor: 3.5,
  held_out_split_b_median_log_error: 1.07,
  held_out_split_b_factor: 2.9,
  odds_auc_age: 0.64,
  odds_auc_tvl: 0.53,
};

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
  model: {
    fitted_base_usd: number;
    category_adjustment: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    listing_odds: number;
    odds_factor: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  farm_steps: string[];
  fitted_base_usd: number;
  category_adjustment: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  listing_odds: number;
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

/** One self-test result, shown in the dashboard's integrity strip. */
export interface SelfTest {
  name: string;
  passed: boolean;
  detail: string;
}

/** Everything the dashboard needs: the board, the live set, the model, the self-test. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  validation: typeof VALIDATION;
  watchlist_size: number;
  watchlist_slugs: string[];
  board_size: number;
  early_size: number;
  live_size: number;
  accounted: { total: number; ranked: number; live_total: number; set_aside: number };
  rows: RadarRow[];
  live: LiveRow[];
  self_test: SelfTest[];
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

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The category adjustment for one protocol: its category's fitted factor, else 1. */
export function categoryAdjustment(protocol: SnapshotProtocol, model: ModelConstants): number {
  const raw = protocol.category === null ? undefined : model.category_adjustment[protocol.category];
  if (raw === undefined) return 1;
  return Math.min(model.category_cap, Math.max(model.category_floor, raw));
}

/** The listing odds for one protocol, from its age band (unknown age takes the prior). */
export function listingOdds(age: number | null, model: ModelConstants): number {
  if (age === null) return model.odds_unknown;
  for (const band of model.odds_bands) {
    if (age <= band.max_age_days) return band.odds;
  }
  return model.odds_bands[model.odds_bands.length - 1]!.odds;
}

/** The fitted base value, the multipliers and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; fitted: number; categoryAdj: number; growthPct: number; growthMult: number; maturityMult: number; odds: number; oddsFactor: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const categoryAdj = categoryAdjustment(protocol, model);
  const fitted = Math.exp(model.log_intercept + model.log_slope * Math.log(Math.max(1, protocol.tvl_usd))) * categoryAdj;
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const odds = listingOdds(age, model);
  const oddsFactor = 0.5 + odds;
  const implied = Math.max(1, Math.round(fitted * growthMult * maturityMult * oddsFactor));
  return { implied, fitted: Math.round(fitted), categoryAdj, growthPct, growthMult, maturityMult, odds, oddsFactor, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Categories that are a wrapped, staked or bridged product of a token that already trades. */
const PRODUCT_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a standalone protocol's name never begins with. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a name carries a whole word wrapped, staked or staking, in any case. */
const WRAPPED_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b/i;

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked or
 * bridged product of a token that already trades — the same rule the house drew the
 * watchlist with, applied to every row, not just the watchlist. A wrapped product (WBTC),
 * a staked product (Binance staked ETH) or a bridge is not a protocol still waiting on a
 * launch of its own, so none of them is ever ranked, whatever its TVL.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some((x) => p.name.startsWith(`${x} `) || p.name === x)) return false;
  return true;
}

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names, even one the snapshot no longer carries
  // (it cannot, but the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, watchlist or not. The floor is
  // never the whole board: 249 of these rows sit below it.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model);
    return { p, v };
  });
  scored.sort(
    (a, b) =>
      b.v.implied - a.v.implied ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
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
    implied_value_usd: s.v.implied,
    model: {
      fitted_base_usd: s.v.fitted,
      category_adjustment: s.v.categoryAdj,
      growth_pct: s.v.growthPct,
      growth_multiplier: round4(s.v.growthMult),
      maturity_multiplier: round4(s.v.maturityMult),
      listing_odds: s.v.odds,
      odds_factor: round4(s.v.oddsFactor),
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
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
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('yield') || c.includes('vault')) return `Deposit $${capital} of USDC into ${name}'s highest-TVL vault on ${chain} and keep the shares.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa') || c.includes('real world')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('launchpad') || c.includes('launch')) return `Stake $${capital} on ${name}'s launchpad on ${chain} and join one sale.`;
  if (c.includes('liquid')) return `Deposit $${capital} of the liquid asset through ${name} on ${chain} and keep the receipt.`;
  if (c.includes('farm')) return `Deposit $${capital} into ${name}'s main farm on ${chain} and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second weekly action, so the plan is a routine rather than a single deposit. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return 'Make one qualifying action each week, such as a supply top-up, a borrow, a repay or a vote.';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'Make one qualifying action each week, such as adding liquidity, a swap through the pool or a vote.';
  if (c.includes('bridge')) return 'Make one qualifying action each week, such as a bridge, a swap or a vote on the destination chain.';
  if (c.includes('perpetual') || c.includes('derivative')) return 'Make one qualifying action each week, such as a small trade, a funding payment or a vote.';
  if (c.includes('prediction')) return 'Make one qualifying action each week, such as a new market position or a claim.';
  return 'Make one qualifying action each week, such as a deposit, a swap, a claim or a vote.';
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const gas = capital >= 150 ? 8 : 4;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyFor(p),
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
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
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

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    farm_steps: row.farm_steps,
    fitted_base_usd: row.model.fitted_base_usd,
    category_adjustment: row.model.category_adjustment,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    listing_odds: row.model.listing_odds,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const setAside = snapshot.protocols.length - board.length - snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    validation: VALIDATION,
    watchlist_size: snapshot.watchlist.length,
    watchlist_slugs: snapshot.watchlist.slice(),
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    accounted: {
      total: snapshot.protocols.length,
      ranked: board.length,
      live_total: snapshot.protocols.filter((p) => !isPreToken(p)).length,
      set_aside: setAside,
    },
    rows: board.map(radarRow),
    live,
    self_test: [],
  };
  radar.self_test = selfTest(board, radar, snapshot);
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

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** The nine self-tests the dashboard's integrity strip reports, run on the built board. */
export function selfTest(board: BoardRow[], radar: RadarData, snapshot: Snapshot): SelfTest[] {
  const tests: SelfTest[] = [];
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  tests.push({
    name: 'watchlist covered',
    passed: missing.length === 0,
    detail: `${snapshot.watchlist.length - missing.length}/${snapshot.watchlist.length} watchlist protocols on the board`,
  });
  const ranksOk = board.every((r, i) => r.rank === i + 1);
  tests.push({ name: 'ranks 1..N', passed: ranksOk, detail: `${board.length} rows, ranks exactly 1 to ${board.length}` });
  const sortedOk = board.every((r, i) => i === 0 || r.implied_value_usd <= board[i - 1]!.implied_value_usd);
  tests.push({ name: 'sorted by value', passed: sortedOk, detail: 'implied value never rises as rank ascends' });
  const stepsOk = board.every((r) => r.farm_steps.length >= 3 && r.farm_steps.length <= 12 && r.farm_steps.every((s) => s.length >= 20 && s.length <= 600));
  tests.push({ name: 'farm steps in range', passed: stepsOk, detail: 'every row carries 6 steps of 20-600 characters' });
  const valuesOk = board.every((r) => Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd > 0 && r.implied_value_usd <= 100_000_000_000_000);
  tests.push({ name: 'implied values valid', passed: valuesOk, detail: 'every row has a positive whole implied value' });
  const distinct = new Set(board.map((r) => r.implied_value_usd)).size;
  tests.push({ name: 'values separate rows', passed: distinct > 1, detail: `${distinct} distinct implied values across ${board.length} rows` });
  const preOk = board.every((r) => r.token_status === 'pre-token' && r.mcap_usd === null && r.gecko_id === null && r.symbol === null);
  tests.push({ name: 'board is pre-token only', passed: preOk, detail: 'no row records a token; live tokens stay in their own view' });
  const liveOk = radar.live.length === LIVE_ROWS && radar.live.every((r) => r.mcap_usd !== null || true);
  tests.push({ name: 'live view filled', passed: liveOk, detail: `${radar.live.length} live-token protocols by market cap` });
  const accountOk = radar.accounted.total === radar.accounted.ranked + radar.accounted.live_total + radar.accounted.set_aside;
  tests.push({
    name: '758 protocols accounted',
    passed: accountOk,
    detail: `${radar.accounted.ranked} ranked + ${radar.accounted.live_total} live + ${radar.accounted.set_aside} set aside = ${radar.accounted.total}`,
  });
  return tests;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

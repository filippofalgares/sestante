// Opzioni europee (Black-Scholes-Merton) e obbligazioni a cedola fissa.
const pdf = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
export function cdf(x) {
  const t = 1 / (1 + .2316419 * Math.abs(x));
  const p = pdf(x) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}
export function option({ S, K, days, vol, r, div, type }) {
  const T = days / 365, s = vol / 100, R = r / 100, q = div / 100, w = type === 'put' ? -1 : 1;
  if (!(S > 0 && K > 0 && T > 0 && s > 0)) return null;
  const d1 = (Math.log(S / K) + (R - q + s * s / 2) * T) / (s * Math.sqrt(T)), d2 = d1 - s * Math.sqrt(T);
  const eq = Math.exp(-q * T), er = Math.exp(-R * T);
  return {
    price: w * (S * eq * cdf(w * d1) - K * er * cdf(w * d2)), delta: w * eq * cdf(w * d1),
    gamma: eq * pdf(d1) / (S * s * Math.sqrt(T)), vega: S * eq * pdf(d1) * Math.sqrt(T) / 100,
    theta: (-S * eq * pdf(d1) * s / (2 * Math.sqrt(T)) - w * R * K * er * cdf(w * d2) + w * q * S * eq * cdf(w * d1)) / 365,
    rho: w * K * T * er * cdf(w * d2) / 100, prob: cdf(w * d2) * 100,
  };
}
export function impliedVol(p, target) {
  const f = v => option({ ...p, vol: v })?.price;
  let a = .1, b = 500;
  if (!(target > f(a) && target < f(b))) return null;
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; f(m) < target ? a = m : b = m; }
  return (a + b) / 2;
}
export function bond({ coupon, years, freq, yield: y }) {
  const n = Math.round(years * freq), c = coupon / freq, i = y / 100 / freq;
  if (!(n > 0) || i <= -1) return null;
  let P = 0, D = 0, C = 0;
  for (let k = 1; k <= n; k++) { const v = (c + (k === n ? 100 : 0)) / (1 + i) ** k; P += v; D += v * k / freq; C += v * k * (k + 1); }
  const mac = D / P;
  return { price: P, mac, mod: mac / (1 + i), conv: C / (P * freq ** 2 * (1 + i) ** 2), current: coupon / P * 100, dv01: P * mac / (1 + i) / 1e4 };
}
export function bondYield(p, target) {
  const f = y => bond({ ...p, yield: y })?.price;
  let a = -20, b = 200;
  if (!(target > 0) || !(target < f(a) && target > f(b))) return null;
  for (let i = 0; i < 100; i++) { const m = (a + b) / 2; f(m) > target ? a = m : b = m; }
  return (a + b) / 2;
}

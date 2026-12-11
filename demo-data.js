/* Demo dataset — SYNTHETIC, shaped like real Solana launch distributions.
   Clearly labelled in the UI; never presented as live data.
   Deterministic (seeded) so screenshots and the demo video are stable. */
(function () {
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rnd = mulberry32(20261211);
  const DEXES = [
    { id: "pump-fun", name: "Pump.fun / PumpSwap", weight: 0.52, survivalBias: 0.55 },
    { id: "raydium", name: "Raydium", weight: 0.22, survivalBias: 1.15 },
    { id: "meteora", name: "Meteora", weight: 0.11, survivalBias: 1.3 },
    { id: "orca", name: "Orca", weight: 0.07, survivalBias: 1.45 },
    { id: "launchlab", name: "Raydium LaunchLab", weight: 0.08, survivalBias: 0.8 },
  ];
  const WORDS = ["MOON", "CAT", "DOG", "PEPE", "AI", "SOL", "BONK", "WIF", "FROG", "ROCKET", "GOLD", "BABY", "TURBO", "MEGA", "CHAD", "WOJAK", "BANANA", "SHARK", "PANDA", "DRAGON"];
  const SUFFIX = ["", "2.0", "INU", "COIN", "X", "AI", "SOL", "MAX"];
  const now = Date.now();
  const pools = [];
  const N = 640;
  for (let i = 0; i < N; i++) {
    // pick dex by weight
    let r = rnd(), dex = DEXES[0];
    for (const d of DEXES) { if (r < d.weight) { dex = d; break; } r -= d.weight; }
    // age: log-uniform between 1 hour and 90 days
    const ageDays = Math.exp(Math.log(1 / 24) + rnd() * (Math.log(90) - Math.log(1 / 24)));
    // survival probability decays with age, scaled by dex bias
    const pAlive = Math.min(0.97, Math.exp(-ageDays / 16) * dex.survivalBias + 0.07);
    const alive = rnd() < pAlive;
    let reserve, volume;
    if (alive) {
      reserve = Math.exp(8.2 + rnd() * 3.4);            // ~$3.6k .. $110k
      volume = reserve * (0.15 + rnd() * 2.4);
    } else {
      reserve = Math.exp(2.5 + rnd() * 4.2);            // ~$12 .. $800
      volume = reserve * rnd() * 0.6;
    }
    const symbol = WORDS[Math.floor(rnd() * WORDS.length)] + SUFFIX[Math.floor(rnd() * SUFFIX.length)];
    pools.push({
      address: "demo" + i.toString(36) + "pool",
      name: symbol + " / SOL",
      symbol,
      dexId: dex.id,
      dexName: dex.name,
      createdAt: new Date(now - ageDays * 86400000).toISOString(),
      reserveUsd: Math.round(reserve),
      volume24hUsd: Math.round(volume),
      priceChange24h: alive ? Math.round((rnd() - 0.42) * 160) : Math.round((rnd() - 0.85) * 120),
    });
  }
  window.DEMO_POOLS = pools;
})();

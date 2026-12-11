/* Launchpad Survival Index
   Live mode: CoinGecko onchain API (Solana). Demo mode: synthetic dataset.
   Data by CoinGecko API. */
(function () {
  "use strict";
  const ALIVE_RESERVE = 1000;   // USD
  const ALIVE_VOLUME = 100;     // USD / 24h
  const $ = (id) => document.getElementById(id);

  const state = {
    key: localStorage.getItem("cg_api_key") || "",
    plan: localStorage.getItem("cg_plan") || "pro",
    pools: [],
    live: false,
  };

  /* ---------- formatting ---------- */
  const fmtUsd = (v) => {
    if (v == null || isNaN(v)) return "—";
    if (v >= 1e6) return "$" + (v / 1e6).toFixed(2) + "M";
    if (v >= 1e3) return "$" + (v / 1e3).toFixed(1) + "k";
    return "$" + Math.round(v);
  };
  const fmtPct = (v) => (v == null || isNaN(v) ? "—" : v.toFixed(1) + "%");
  const median = (arr) => {
    if (!arr.length) return null;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  const ageDays = (p) => (Date.now() - new Date(p.createdAt).getTime()) / 86400000;
  const isAlive = (p) => p.reserveUsd >= ALIVE_RESERVE && p.volume24hUsd >= ALIVE_VOLUME;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- CoinGecko live fetch ---------- */
  function apiBase() {
    return state.plan === "demo"
      ? "https://api.coingecko.com/api/v3/onchain"
      : "https://pro-api.coingecko.com/api/v3/onchain";
  }
  async function cgGet(path) {
    const headers = { accept: "application/json" };
    headers[state.plan === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key"] = state.key;
    const res = await fetch(apiBase() + path, { headers });
    if (!res.ok) throw new Error("CoinGecko API " + res.status + " on " + path);
    return res.json();
  }
  function normalize(json) {
    const included = {};
    (json.included || []).forEach((i) => { included[i.id] = i; });
    return (json.data || []).map((d) => {
      const a = d.attributes || {};
      const dexId = d.relationships && d.relationships.dex && d.relationships.dex.data
        ? d.relationships.dex.data.id : "unknown";
      const dex = included[dexId];
      return {
        address: a.address || d.id,
        name: a.name || "Unknown / SOL",
        symbol: (a.name || "?").split("/")[0].trim(),
        dexId,
        dexName: dex && dex.attributes ? dex.attributes.name : dexId,
        createdAt: a.pool_created_at || new Date().toISOString(),
        reserveUsd: parseFloat(a.reserve_in_usd) || 0,
        volume24hUsd: a.volume_usd ? parseFloat(a.volume_usd.h24) || 0 : 0,
        priceChange24h: a.price_change_percentage ? parseFloat(a.price_change_percentage.h24) : null,
      };
    });
  }
  async function fetchLivePools() {
    const jobs = [];
    if (state.plan === "pro") {
      // Analyst megafilter age-window cohorts, ordered by creation time only.
      // Deliberately NO trending/top-volume/reserve filters: those select for
      // survivors and would inflate old-cohort survival toward 100%.
      const windows = [[0, 24], [24, 72], [72, 168], [168, 336], [336, 720], [720, 1440]];
      windows.forEach(([hMin, hMax]) => {
        for (let page = 1; page <= 3; page++)
          jobs.push(cgGet(`/pools/megafilter?networks=solana&include=dex&sort=pool_created_at_desc` +
            `&pool_created_hour_min=${hMin}&pool_created_hour_max=${hMax}&page=${page}`));
      });
    } else {
      // Demo plan has no megafilter; best-effort sample (survival-biased, labelled in UI copy).
      for (let page = 1; page <= 5; page++)
        jobs.push(cgGet(`/networks/solana/new_pools?include=dex&page=${page}`));
      for (let page = 1; page <= 3; page++)
        jobs.push(cgGet(`/networks/solana/trending_pools?include=dex&page=${page}&duration=24h`));
      for (let page = 1; page <= 3; page++)
        jobs.push(cgGet(`/networks/solana/pools?include=dex&page=${page}&sort=h24_volume_usd_desc`));
    }
    const results = await Promise.allSettled(jobs);
    const byAddr = new Map();
    let ok = 0;
    results.forEach((r) => {
      if (r.status === "fulfilled") { ok++; normalize(r.value).forEach((p) => byAddr.set(p.address, p)); }
    });
    if (!ok || !byAddr.size) throw new Error("No pool data returned — check the API key and plan.");
    return [...byAddr.values()];
  }

  /* ---------- analysis ---------- */
  function cohort(pools, minAge) {
    const c = pools.filter((p) => ageDays(p) >= minAge);
    if (!c.length) return { n: 0, pct: null };
    return { n: c.length, pct: (c.filter(isAlive).length / c.length) * 100 };
  }
  function analyze(pools) {
    const alive = pools.filter(isAlive);
    const dead = pools.filter((p) => !isAlive(p));
    const buckets = [
      { label: "<1d", min: 0, max: 1 }, { label: "1–3d", min: 1, max: 3 },
      { label: "3–7d", min: 3, max: 7 }, { label: "7–14d", min: 7, max: 14 },
      { label: "14–30d", min: 14, max: 30 }, { label: "30d+", min: 30, max: Infinity },
    ].map((b) => {
      const inB = pools.filter((p) => { const a = ageDays(p); return a >= b.min && a < b.max; });
      return { ...b, n: inB.length, pct: inB.length ? (inB.filter(isAlive).length / inB.length) * 100 : null };
    });
    const byDex = {};
    pools.forEach((p) => { (byDex[p.dexName] = byDex[p.dexName] || []).push(p); });
    const dexRows = Object.entries(byDex).map(([name, ps]) => ({
      name, n: ps.length,
      alivePct: (ps.filter(isAlive).length / ps.length) * 100,
      c7: cohort(ps, 7), c30: cohort(ps, 30),
      medReserve: median(ps.map((p) => p.reserveUsd)),
      medVolume: median(ps.map((p) => p.volume24hUsd)),
    })).sort((a, b) => b.n - a.n);
    return {
      total: pools.length, alive, dead, buckets, dexRows,
      c7: cohort(pools, 7), c30: cohort(pools, 30),
      medAliveReserve: median(alive.map((p) => p.reserveUsd)),
      medDeadReserve: median(dead.map((p) => p.reserveUsd)),
    };
  }

  /* ---------- rendering ---------- */
  function renderChart(buckets) {
    const W = 720, H = 260, padL = 48, padB = 34, padT = 16, padR = 34;
    const iw = W - padL - padR, ih = H - padT - padB;
    const pts = buckets.filter((b) => b.pct != null);
    const x = (i) => padL + (pts.length === 1 ? iw / 2 : (i / (pts.length - 1)) * iw);
    const y = (v) => padT + ih - (v / 100) * ih;
    let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
    [0, 25, 50, 75, 100].forEach((g) => {
      svg += `<line x1="${padL}" y1="${y(g)}" x2="${W - padR}" y2="${y(g)}" stroke="#232d45"/>` +
             `<text x="${padL - 8}" y="${y(g) + 4}" fill="#93a0b8" font-size="11" text-anchor="end">${g}%</text>`;
    });
    if (pts.length) {
      const line = pts.map((b, i) => `${x(i)},${y(b.pct)}`).join(" ");
      svg += `<polygon points="${padL},${y(0)} ${line} ${x(pts.length - 1)},${y(0)}" fill="rgba(20,241,149,.12)"/>`;
      svg += `<polyline points="${line}" fill="none" stroke="#14f195" stroke-width="2.5"/>`;
      pts.forEach((b, i) => {
        svg += `<circle cx="${x(i)}" cy="${y(b.pct)}" r="4.5" fill="#0b0e14" stroke="#14f195" stroke-width="2"/>` +
               `<text x="${x(i)}" y="${y(b.pct) - 11}" fill="#e8ecf4" font-size="12" font-weight="700" text-anchor="middle">${b.pct.toFixed(0)}%</text>` +
               `<text x="${x(i)}" y="${H - 12}" fill="#93a0b8" font-size="11.5" text-anchor="middle">${b.label} (n=${b.n})</text>`;
      });
    }
    svg += "</svg>";
    $("curveChart").innerHTML = svg;
    $("curveLegend").innerHTML =
      `<span><b>Alive</b> = reserve ≥ $1k &amp; 24h volume ≥ $100</span>` +
      `<span>Buckets show pools sampled at that age today — a cross-section of cohorts, refreshed on every load.</span>`;
  }

  function poolLi(p, right) {
    return `<li><span><span class="pool-name">${esc(p.name)}</span>` +
      `<span class="pool-meta">${esc(p.dexName)} · ${ageDays(p).toFixed(ageDays(p) < 2 ? 1 : 0)}d old</span></span>` +
      `<span class="pool-nums">${right}</span></li>`;
  }

  function render(a) {
    $("kpiSampled").textContent = a.total.toLocaleString();
    $("kpiSampledNote").textContent = state.live ? "live Solana pools, deduped" : "synthetic demo cohort";
    $("kpiAlive7").textContent = fmtPct(a.c7.pct);
    $("kpiAlive30").textContent = fmtPct(a.c30.pct);
    $("kpiMedianReserve").textContent = fmtUsd(a.medAliveReserve);
    $("kpiMedianNote").textContent = "dead pools: " + fmtUsd(a.medDeadReserve);

    const deadBy7 = a.c7.pct != null ? 100 - a.c7.pct : null;
    $("heroHeadline").textContent = deadBy7 != null
      ? `${deadBy7.toFixed(0)}% of Solana launches are economically dead within a week.`
      : "How long do Solana launches actually live?";
    $("heroSub").textContent =
      `Of ${a.total.toLocaleString()} sampled Solana pools, only ${fmtPct(a.c7.pct)} of those at least 7 days old ` +
      `still hold ≥$1k reserve with real volume — and ${fmtPct(a.c30.pct)} survive 30 days. ` +
      (state.live ? "Live data by CoinGecko API." : "Showing labelled demo data — add a CoinGecko API key for live numbers.");

    renderChart(a.buckets);

    const best = [...a.dexRows].filter((d) => d.c30.n >= 5).sort((x, y) => (y.c30.pct || 0) - (x.c30.pct || 0))[0];
    const worst = [...a.dexRows].filter((d) => d.c7.n >= 5).sort((x, y) => (x.c7.pct || 0) - (y.c7.pct || 0))[0];
    $("insightText").textContent =
      `🧬 Solana launch survival: ${fmtPct(a.c7.pct)} of launches are still liquid after 7 days, ` +
      `${fmtPct(a.c30.pct)} after 30. ` +
      (best ? `${best.name} launches survive best long-term (${fmtPct(best.c30.pct)} at 30d). ` : "") +
      (worst ? `${worst.name} has the harshest first week (${fmtPct(worst.c7.pct)} alive at 7d). ` : "") +
      `Median reserve of a survivor: ${fmtUsd(a.medAliveReserve)}. Data by CoinGecko API.`;

    $("dexTable").querySelector("tbody").innerHTML = a.dexRows.map((d) => {
      const cls = (v) => v == null ? "" : v >= 25 ? "pct-good" : v < 10 ? "pct-bad" : "";
      return `<tr><td>${esc(d.name)}</td><td>${d.n}</td>` +
        `<td class="${cls(d.alivePct)}">${fmtPct(d.alivePct)}</td>` +
        `<td class="${cls(d.c7.pct)}">${fmtPct(d.c7.pct)} <small>(n=${d.c7.n})</small></td>` +
        `<td class="${cls(d.c30.pct)}">${fmtPct(d.c30.pct)} <small>(n=${d.c30.n})</small></td>` +
        `<td>${fmtUsd(d.medReserve)}</td><td>${fmtUsd(d.medVolume)}</td></tr>`;
    }).join("");

    const survivors = a.alive.filter((p) => ageDays(p) >= 30)
      .sort((x, y) => y.reserveUsd - x.reserveUsd).slice(0, 6);
    $("survivorList").innerHTML = survivors.length
      ? survivors.map((p) => poolLi(p, `<b>${fmtUsd(p.reserveUsd)}</b> reserve<br>${fmtUsd(p.volume24hUsd)} vol 24h`)).join("")
      : `<li><span class="pool-meta">No 30d+ survivors in this sample yet — widen the sample in live mode.</span></li>`;

    const graveyard = a.dead.filter((p) => ageDays(p) >= 3)
      .sort((x, y) => x.reserveUsd - y.reserveUsd).slice(0, 6);
    $("graveyardList").innerHTML = graveyard.length
      ? graveyard.map((p) => poolLi(p, `<b>${fmtUsd(p.reserveUsd)}</b> reserve<br>${fmtUsd(p.volume24hUsd)} vol 24h`)).join("")
      : `<li><span class="pool-meta">No dead pools in this sample.</span></li>`;

    $("updatedAt").textContent = "Updated " + new Date().toLocaleString() +
      (state.live ? " · live CoinGecko onchain data (Solana)" : " · demo dataset (synthetic)");
    const badge = $("modeBadge");
    badge.textContent = state.live ? "● LIVE — CoinGecko API" : "DEMO DATA";
    badge.className = "badge " + (state.live ? "badge-live" : "badge-demo");
  }

  /* ---------- load ---------- */
  async function load() {
    $("refreshBtn").disabled = true;
    try {
      if (state.key) {
        state.pools = await fetchLivePools();
        state.live = true;
        $("configMsg").textContent = "";
      } else {
        state.pools = window.DEMO_POOLS || [];
        state.live = false;
      }
      render(analyze(state.pools));
    } catch (e) {
      state.live = false;
      state.pools = window.DEMO_POOLS || [];
      render(analyze(state.pools));
      $("configPanel").classList.remove("hidden");
      $("configMsg").textContent = "Live fetch failed (" + e.message + "). Showing demo data instead.";
    } finally {
      $("refreshBtn").disabled = false;
    }
  }

  /* ---------- wiring ---------- */
  $("configBtn").addEventListener("click", () => $("configPanel").classList.toggle("hidden"));
  $("refreshBtn").addEventListener("click", load);
  $("saveKeyBtn").addEventListener("click", () => {
    const k = $("apiKeyInput").value.trim();
    if (!k) { $("configMsg").textContent = "Paste a key first, or use demo data."; return; }
    state.key = k; state.plan = $("planSelect").value;
    localStorage.setItem("cg_api_key", k);
    localStorage.setItem("cg_plan", state.plan);
    $("configMsg").textContent = "Key saved in this browser only. Fetching live Solana pools…";
    load();
  });
  $("clearKeyBtn").addEventListener("click", () => {
    state.key = "";
    localStorage.removeItem("cg_api_key");
    $("apiKeyInput").value = "";
    $("configMsg").textContent = "Key removed. Demo data active.";
    load();
  });
  $("copyInsightBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("insightText").textContent);
      $("copyMsg").textContent = "Copied ✓";
    } catch (_) {
      $("copyMsg").textContent = "Select the text and copy manually.";
    }
    setTimeout(() => { $("copyMsg").textContent = ""; }, 2500);
  });
  if (state.key) $("planSelect").value = state.plan;
  load();
})();

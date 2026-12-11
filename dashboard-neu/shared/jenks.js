/** Exact Jenks/Fisher classification: minimize within-class squared deviations.
 * Equal values stay together. Returns upper inclusive bounds (last maximum omitted).
 * https://pro.arcgis.com/en/pro-app/3.4/help/mapping/layer-properties/data-classification-methods.htm
 */
export function jenksBreaks(values, classes = 5) {
  if (!Number.isInteger(classes) || classes < 1) throw new RangeError('classes must be a positive integer');
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const unique = [], weights = [];
  for (const v of sorted) {
    if (unique.length && v === unique.at(-1)) weights[weights.length - 1]++;
    else { unique.push(v); weights.push(1); }
  }
  const n = unique.length, k = Math.min(classes, n);
  if (k < 2) return [];
  // Weighted Welford recurrence avoids cancellation in the variance calculation.
  const costs = Array.from({length:n}, () => new Float64Array(n));
  for (let start = 0; start < n; start++) {
    let count = 0, mean = 0, variance = 0;
    for (let end = start; end < n; end++) {
      const w = weights[end], delta = unique[end] - mean;
      const next = count + w;
      variance += delta * delta * count * w / next;
      mean += delta * w / next;
      count = next;
      costs[start][end] = variance;
    }
  }
  const dp = Array.from({length:k+1}, () => new Float64Array(n+1).fill(Infinity));
  const cuts = Array.from({length:k+1}, () => new Int32Array(n+1));
  dp[0][0] = 0;
  for (let c = 1; c <= k; c++) for (let end = c; end <= n; end++) {
    for (let start = c-1; start < end; start++) {
      const cost = dp[c-1][start] + costs[start][end-1];
      if (cost < dp[c][end]) { dp[c][end] = cost; cuts[c][end] = start; }
    }
  }
  const breaks = [];
  for (let c = k, end = n; c > 1; c--) {
    end = cuts[c][end]; breaks.unshift(unique[end-1]);
  }
  return breaks;
}

/** Smallest class count reaching 90% goodness of variance fit, capped for readability. */
export function autoJenks(values, target = .9, maxClasses = 9) {
  const finite = values.filter(Number.isFinite);
  const mean = finite.reduce((s,v) => s+v,0) / (finite.length || 1);
  const total = finite.reduce((s,v) => s+(v-mean)**2,0);
  if (!total) return {limits:[], classes:finite.length ? 1 : 0, gvf:1};
  const max = Math.min(maxClasses, new Set(finite).size);
  let result;
  for (let k=1; k<=max; k++) {
    const limits=jenksBreaks(finite,k), groups=Array.from({length:k},()=>[]);
    for (const value of finite) {const i=limits.findIndex(b=>value<=b);groups[i<0?k-1:i].push(value);}
    const within=groups.reduce((sum,g)=>{const m=g.reduce((s,v)=>s+v,0)/g.length;return sum+g.reduce((s,v)=>s+(v-m)**2,0);},0);
    result={limits,classes:k,gvf:Math.max(0,1-within/total)};
    if(result.gvf>=target)break;
  }
  return result;
}

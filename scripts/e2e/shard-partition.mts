export function parseShardSpec(spec: string): { current: number; total: number } {
  const match = /^(?<current>\d+)\/(?<total>\d+)$/u.exec(spec);
  const current = Number(match?.groups?.current);
  const total = Number(match?.groups?.total);

  if (!match || current < 1 || total < 1 || current > total) {
    throw new Error(`Invalid --shard value "${spec}". Expected "<current>/<total>" (1-based).`);
  }

  return { current, total };
}

function lightestBinIndex(loads: readonly number[]): number {
  return loads.reduce((best, load, index) => (load < (loads[best] ?? Infinity) ? index : best), 0);
}

export function partitionWeightedItems({
  current,
  items,
  total,
}: {
  current: number;
  items: readonly { key: string; weight: number }[];
  total: number;
}): string[] {
  const bins: string[][] = Array.from({ length: total }, () => []);
  const loads: number[] = Array.from({ length: total }, () => 0);

  const ordered = items.toSorted(
    (left, right) => right.weight - left.weight || left.key.localeCompare(right.key),
  );

  for (const { key, weight } of ordered) {
    const target = lightestBinIndex(loads);
    bins[target]?.push(key);
    loads[target] = (loads[target] ?? 0) + weight;
  }

  return (bins[current - 1] ?? []).toSorted((left, right) => left.localeCompare(right));
}

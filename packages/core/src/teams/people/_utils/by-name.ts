type Named = { id?: string; name: string };

const { compare } = new Intl.Collator(undefined, { numeric: true });

/** The one order teams and people are listed in. The database can't count, and puts "Shop 10" before "Shop 2". */
export function byName(a: Named, b: Named): number {
  return compare(a.name, b.name) || compare(a.id ?? "", b.id ?? "");
}

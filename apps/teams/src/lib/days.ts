/** A calendar day, which core keeps at UTC midnight, as "2027-01-15". */
export function toIsoDay(day: Date): string {
  return day.toISOString().slice(0, "2027-01-15".length);
}

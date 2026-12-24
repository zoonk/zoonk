export function notExcusedOn(day: Date) {
  return { OR: [{ excusedUntil: null }, { excusedUntil: { lt: day } }] };
}

/** Works nobody excused somebody from until that day or later, for whatever counts them or writes about them. */
export function notExcusedOn(day: Date) {
  return { OR: [{ excusedUntil: null }, { excusedUntil: { lt: day } }] };
}

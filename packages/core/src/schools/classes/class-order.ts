/** 2A before 10A, in any language. */
export function byClassName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true });
}

/** Students of several classes: each class's together, by name. */
export function byClassAndName(
  a: { className: string; name: string },
  b: { className: string; name: string },
): number {
  return byClassName(a.className, b.className) || a.name.localeCompare(b.name);
}

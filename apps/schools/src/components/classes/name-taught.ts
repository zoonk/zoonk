const WHOLE_CLASS = 3;

/** What somebody teaches in a class. Whoever teaches it nearly everything has the class, and no list of subjects. */
export function nameTaught(names: readonly string[]): string | null {
  return names.length > 0 && names.length < WHOLE_CLASS ? names.join(", ") : null;
}

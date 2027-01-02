/** The first word is what someone is called by, until a person says better. */
export function splitName(name: string): { familyName: string; givenName: string } {
  const [givenName = "", ...rest] = name.trim().split(/\s+/u);
  return { familyName: rest.join(" "), givenName };
}

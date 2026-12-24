export function getFirstName(name: string): string {
  return name.trim().split(/\s+/u)[0] ?? name;
}

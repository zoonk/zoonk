export const TODAY = "2027-01-05";

export const ADDRESS = "demo";

export function toId(number: number): string {
  return `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
}

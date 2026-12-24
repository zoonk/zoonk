/** The tables a company downloads: everything given to everybody, and a month's planned minutes for payroll. */
export type FileKind = "payroll" | "training";

export function getFilePath(company: string, kind: FileKind, month?: string): string {
  const query = new URLSearchParams({ company, ...(month && { month }) }).toString();
  return `/api/tables/${kind}?${query}`;
}

export type FileKind = "payroll" | "training";

export function getFilePath(company: string, kind: FileKind, month?: string): string {
  const query = new URLSearchParams({ company, ...(month && { month }) }).toString();
  return `/api/tables/${kind}?${query}`;
}

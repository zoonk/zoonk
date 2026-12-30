/** What someone picked on the new lesson's page, for the page where they go on with it. */
const picked = new Map<string, readonly File[]>();

export function leaveFiles(id: string, files: readonly File[]): void {
  picked.set(id, files);
}

export function takeFiles(id: string): readonly File[] {
  const files = picked.get(id) ?? [];
  picked.delete(id);
  return files;
}

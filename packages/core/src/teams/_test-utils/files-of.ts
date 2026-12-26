import { randomUUID } from "node:crypto";

export function sheetOf(organizationId: string): string {
  return `https://files.private.blob.vercel-storage.com/teams/${organizationId}/${randomUUID()}.jpg`;
}

export function certificateOf(whose: { organizationId: string; personId: string }): string {
  return `https://files.private.blob.vercel-storage.com/teams-people/${whose.organizationId}-${whose.personId}/${randomUUID()}.jpg`;
}

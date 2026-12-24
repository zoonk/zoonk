import { randomUUID } from "node:crypto";

/** Where the photo of a signed sheet of this company is. */
export function sheetOf(organizationId: string): string {
  return `https://files.private.blob.vercel-storage.com/teams/${organizationId}/${randomUUID()}.jpg`;
}

/** Where the photo of somebody's own certificate is. */
export function certificateOf(whose: { organizationId: string; personId: string }): string {
  return `https://files.private.blob.vercel-storage.com/teams-people/${whose.organizationId}-${whose.personId}/${randomUUID()}.jpg`;
}

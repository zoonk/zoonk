import { getHashedUuid } from "./hashed-uuid";

/**
 * Where the pictures of someone's public page are, in the public store. Anyone can read a picture's
 * address, so the folder never says whose account it is.
 */
export function getPagePictureFolder(userId: string): string {
  return `people/${getHashedUuid(`page-pictures:${userId}`)}/`;
}

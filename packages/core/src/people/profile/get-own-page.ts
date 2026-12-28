import "server-only";
import { cacheTag } from "next/cache";
import {
  getCertificatesCacheTag,
  getPersonCacheTag,
  getUserProgressCacheTag,
  getUserSessionCacheTag,
} from "../../cache/tags";
import { loadOwnPage } from "./_utils/own-page";
import { readPageOwner } from "./_utils/page-owner";
import { type OwnPage } from "./contract";
import { type OwnPageRefusal } from "./write-result";

export type OwnPageResult = OwnPageRefusal | { page: OwnPage; status: "ready" };

export async function getOwnPage(): Promise<OwnPageResult> {
  "use cache: private";

  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;

  cacheTag(
    getCertificatesCacheTag(userId),
    getPersonCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSessionCacheTag(userId),
  );

  return { page: await loadOwnPage(userId), status: "ready" };
}

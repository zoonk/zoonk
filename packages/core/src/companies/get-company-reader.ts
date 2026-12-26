import "server-only";
import { cacheTag } from "next/cache";
import { brandTeamTag } from "../cache/tags";
import { getCompanyEditor } from "./get-company-editor";

/** For a page's read, inside its own `"use cache: private"`: it carries the tag the team's writes expire. */
export async function getCompanyReader(
  organizationId?: string,
): ReturnType<typeof getCompanyEditor> {
  const reader = await getCompanyEditor({ organizationId, role: "member" });

  if (reader.status === "ready") {
    cacheTag(brandTeamTag(reader.organizationId));
  }

  return reader;
}

import "server-only";
import { getChildren } from "@zoonk/core/schools/families/get-family";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getExtracted } from "next-intl/server";
import { getChildPath } from "./family-paths";

/** From a page opened from a child's: a parent with one child finds all there is about them on Today. */
export async function getChildBack(personId: string): Promise<{ href: string; label: string }> {
  const [t, mine, children] = await Promise.all([getExtracted(), getMySchools(), getChildren()]);
  const list = children.status === "ready" ? children.data : [];
  const worksHere = mine?.schools.some(({ roles }) => roles.length > 0) ?? false;

  return list.length === 1 && !worksHere
    ? { href: "/today", label: t("Today") }
    : {
        href: getChildPath(personId),
        label: list.find(({ id }) => id === personId)?.name ?? t("Your child"),
      };
}

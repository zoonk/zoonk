import "server-only";
import { getExtracted } from "next-intl/server";

/** What an adult is to a student. A relation the school wrote itself shows as it is. */
export async function getRelationNames(): Promise<Partial<Record<string, string>>> {
  const t = await getExtracted();

  return {
    aunt: t("Aunt"),
    father: t("Father"),
    grandfather: t("Grandfather"),
    grandmother: t("Grandmother"),
    guardian: t("Guardian"),
    mother: t("Mother"),
    uncle: t("Uncle"),
  };
}

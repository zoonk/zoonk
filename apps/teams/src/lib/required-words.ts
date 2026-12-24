import "server-only";
import { getExtracted } from "next-intl/server";

/** The place every page here goes back to. */
export async function getRequiredTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page of trainings a law or the company asks everybody for.",
    message: "Required",
  });
}

/** What's written and waits for a company to pick it. */
export async function getLibraryTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title over mandatory courses that are written and nobody was given yet.",
    message: "Ready to give",
  });
}

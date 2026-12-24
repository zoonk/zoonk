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

/** What a company hands over when somebody asks for proof. */
export async function getInspectorTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description:
      "Row that opens what a company hands to a government inspector who asks for proof of training.",
    message: "Proof for an inspector",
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

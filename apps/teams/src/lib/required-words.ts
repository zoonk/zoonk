import "server-only";
import { getExtracted } from "next-intl/server";

export async function getRequiredTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page of trainings a law or the company asks everybody for.",
    message: "Required",
  });
}

export async function getLawsTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page that lists the laws on training at work, of the place a company is in.",
    message: "Training laws",
  });
}

export async function getInspectorTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description:
      "Row that opens what a company hands to a government inspector who asks for proof of training.",
    message: "Proof for an inspector",
  });
}

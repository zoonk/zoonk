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
    description:
      "Title of the page that lists the trainings the laws of a company's place ask for, by what its people do.",
    message: "What does the law ask of you?",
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

export async function getPastTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Row that brings in what people were taught before the company used Zoonk.",
    message: "Training from before Zoonk",
  });
}

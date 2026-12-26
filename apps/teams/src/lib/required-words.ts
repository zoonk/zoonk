import "server-only";
import { getExtracted } from "next-intl/server";

export async function getRequiredTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page of trainings a law or the company asks everybody for.",
    message: "Required",
  });
}

export async function getCheckTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title over the trainings laws ask of the company whose page this is.",
    message: "What the law asks of you",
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

export async function getLibraryTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description:
      "Title of the page where a company picks mandatory training for its list, opened by “Add”.",
    message: "Add training",
  });
}

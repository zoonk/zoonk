import "server-only";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** What Results is called, on its page and on the way back to it. */
export async function getResultsTitle(): Promise<string> {
  const t = await getExtracted();
  return t({ description: "How the whole school is doing.", message: "Results" });
}

export async function getResultsMetadata(): Promise<Metadata> {
  return { title: await getResultsTitle() };
}

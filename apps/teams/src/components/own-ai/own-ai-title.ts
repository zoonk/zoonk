import { getExtracted } from "next-intl/server";

export async function getOwnAiTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title over what a company lets its own AI, such as Claude, do.",
    message: "Your own AI",
  });
}

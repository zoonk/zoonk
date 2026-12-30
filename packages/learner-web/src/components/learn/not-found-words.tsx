import { SearchXIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

export const NOT_FOUND_ICON = <SearchXIcon aria-hidden="true" />;

export async function getNotFoundWords() {
  const t = await getExtracted();

  return {
    description: t("The link may be old or mistyped."),
    home: t("Go to the home page"),
    learn: t({
      description: "The name of the app's home, where the learner's next lesson is. A verb.",
      id: "learnPage",
      message: "Learn",
    }),
    title: t("This page isn’t here"),
  };
}

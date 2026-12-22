import { SearchXIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

export const NOT_FOUND_ICON = <SearchXIcon aria-hidden="true" />;

export async function getNotFoundWords() {
  const t = await getExtracted();

  return {
    description: t("The link may be old or mistyped."),
    home: t("Go to the home page"),
    title: t("This page isn’t here"),
    today: t("Today"),
  };
}

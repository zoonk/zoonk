import { getExtracted } from "next-intl/server";

/** On its own, so a page that can answer "not found" doesn't ship the app's search and buddy with it. */
export async function getNotFoundWords() {
  const t = await getExtracted();

  return {
    description: t("The link may be old or mistyped."),
    home: t("Go to the home page"),
    title: t("This page isn’t here"),
    today: t("Today"),
  };
}

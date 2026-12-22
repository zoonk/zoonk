import { Page } from "@zoonk/learn/_components/page";
import { SearchXIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { NotFoundBuddy, NotFoundSearch } from "./not-found-search";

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

/** Inside the app, with its bars: the learner's buddy puzzled, and a search for what they were after. */
export async function PageNotFound({ search }: { search?: React.ReactNode }) {
  const words = await getNotFoundWords();

  return (
    <Page className="flex-1">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 pb-16 text-center">
        <NotFoundBuddy />
        <h1 className="text-title">{words.title}</h1>
        {search ?? <NotFoundSearch />}
      </div>
    </Page>
  );
}

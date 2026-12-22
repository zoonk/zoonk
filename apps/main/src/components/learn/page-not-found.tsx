import { Page } from "@zoonk/learn/_components/page";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";
import { NotFoundBuddy, SiteNotFoundSearch } from "./not-found-parts";

/** Inside the app, with its bars: the learner's buddy puzzled, and a search for what they were after. */
export async function PageNotFound({ search }: { search?: React.ReactNode }) {
  const words = await getNotFoundWords();

  return (
    <Page className="flex-1">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 pb-16 text-center">
        <NotFoundBuddy />
        <h1 className="text-title">{words.title}</h1>
        {search ?? <SiteNotFoundSearch />}
      </div>
    </Page>
  );
}

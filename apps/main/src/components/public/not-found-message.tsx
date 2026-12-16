import { StatusMessage } from "@/components/errors/status-message";
import { Page } from "@zoonk/learn/_components/page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { SearchXIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { NotFoundBuddy, NotFoundSearch } from "./not-found-search";

export const NOT_FOUND_ICON = <SearchXIcon aria-hidden="true" />;

export async function getNotFoundWords(locale?: SupportedLocale) {
  const t = await getExtracted(locale ? { locale } : undefined);

  return {
    description: t("The link may be old or mistyped."),
    home: t("Go to the home page"),
    title: t("This page isn't here"),
    today: t("Today"),
  };
}

/**
 * With no frame at all, or under the public header (`underHeader`), where the way home is outlined:
 * on a public page the header's start button is the one filled action.
 */
export async function NotFoundMessage({
  locale,
  underHeader = false,
}: {
  locale?: SupportedLocale;
  underHeader?: boolean;
}) {
  const words = await getNotFoundWords(locale);
  const button = buttonVariants({ size: "lg", variant: underHeader ? "outline" : "default" });

  // A full load also resets whatever broke the route. The signed-in look is set before the first
  // paint, so a learner is offered Today and a visitor the home page.
  return (
    <StatusMessage description={words.description} icon={NOT_FOUND_ICON} title={words.title}>
      {/* oxlint-disable-next-line next/no-html-link-for-pages -- See above. */}
      <a className={cn(button, "signed-in:hidden")} href="/">
        {words.home}
      </a>
      {/* oxlint-disable-next-line next/no-html-link-for-pages -- See above. */}
      <a className={cn(button, "signed-in:inline-flex hidden")} href="/today">
        {words.today}
      </a>
    </StatusMessage>
  );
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

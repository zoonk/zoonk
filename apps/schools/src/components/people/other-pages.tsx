import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";
import { type PeopleKind } from "./people-list";
import { getPeoplePath } from "./people-path";

const PAGE = 60;

/** The rest of a list that's longer than a page. */
export async function OtherPages({
  hasMore,
  kind,
  query,
  skip,
}: {
  hasMore: boolean;
  kind: PeopleKind;
  query: string;
  skip: number;
}) {
  const t = await getExtracted();

  if (skip === 0 && !hasMore) {
    return null;
  }

  return (
    <nav className="flex justify-between gap-2">
      {skip > 0 ? (
        <LearnLink
          className={buttonVariants({ variant: "outline" })}
          href={getPeoplePath({ kind, query, skip: Math.max(0, skip - PAGE) })}
        >
          {t("Previous")}
        </LearnLink>
      ) : (
        <span />
      )}
      {hasMore && (
        <LearnLink
          className={buttonVariants({ variant: "outline" })}
          href={getPeoplePath({ kind, query, skip: skip + PAGE })}
        >
          {t({
            description: "[navigation-action] Goes to the next one of a list, a class or a lesson.",
            message: "Next",
          })}
        </LearnLink>
      )}
    </nav>
  );
}

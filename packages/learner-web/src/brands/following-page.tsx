import { listBrands } from "@zoonk/core/brands/directory/list-brands";
import { listFollowedBrands } from "@zoonk/core/brands/following/list-followed-brands";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Page, PageTitle } from "@zoonk/learn/_components/page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { JourneyPageBar } from "../components/learn/journey-page-bar";
import { LearnNoGoal } from "../frame/learn-no-goal";
import { getAppLocale } from "../i18n/locale";
import { FollowingClient } from "./following-client";

const PENDING_ROWS = ["first", "second", "third", "fourth"] as const;

export async function getFollowingMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Brands") };
}

async function FollowingBody() {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  const [followed, brands] = await Promise.all([
    listFollowedBrands({ language }),
    listBrands({ language }),
  ]);

  if (followed.status !== "ready") {
    return (
      <LearnNoGoal
        bar={<JourneyPageBar root title={t("Brands")} />}
        description={t("Follow the brands you use, and see what’s new to learn from them.")}
        next="/following"
        title={t("Brands")}
      />
    );
  }

  return (
    <>
      <JourneyPageBar listed root title={t("Brands")} />
      <Page measure="column">
        <PageTitle>{t("Brands")}</PageTitle>
        <FollowingClient
          following={followed.following}
          matches={Object.fromEntries(brands.map(({ id, match }) => [id, match]))}
          more={followed.more}
        />
      </Page>
    </>
  );
}

async function FollowingSkeleton() {
  const t = await getExtracted();

  return (
    <div aria-busy="true" className="contents">
      <JourneyPageBar listed root title={t("Brands")} />
      <Page measure="column">
        <PageTitle>{t("Brands")}</PageTitle>
        <Skeleton className="h-control w-full rounded-lg" />
        <ListGroup>
          {PENDING_ROWS.map((row) => (
            <div className="flex min-h-14 items-center gap-3" key={row}>
              <Skeleton className="size-10 rounded-[22%]" />
              <Skeleton className="h-3.5 w-32 rounded-sm" />
            </div>
          ))}
        </ListGroup>
      </Page>
    </div>
  );
}

/** Brands, in the app: the ones someone follows with what's new, then more to follow. */
export function FollowingPage() {
  return (
    <Suspense fallback={<FollowingSkeleton />}>
      <FollowingBody />
    </Suspense>
  );
}

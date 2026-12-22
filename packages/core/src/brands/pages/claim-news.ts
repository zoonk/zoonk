import "server-only";
import { sendBrandClaimNews } from "@zoonk/auth/brand-claim-emails";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { endPlanOfLostPage } from "../billing/handle-company-event";
import { finishDomain } from "../domains/lifecycle";
import { type FormerTeam } from "./give-page";

type News = Omit<Parameters<typeof sendBrandClaimNews>[0], "to">;

/** The page has already changed hands or not, so mail that doesn't leave is reported, never undone. */
export async function tellAboutClaim(news: News & { to: readonly string[] }): Promise<void> {
  const { to, ...message } = news;

  await Promise.all(
    to.map((address) =>
      sendBrandClaimNews({ ...message, to: address }).catch((error: unknown) => {
        reportFailure("Company claim email failed", { error, key: news.news });
      }),
    ),
  );
}

/** The page is already someone else's, so what doesn't work here is owed and tried again. */
export async function finishHandover({
  former: { domain, emails, hiddenId, planEnded, tags },
  news,
}: {
  former: FormerTeam;
  news: Omit<News, "news">;
}): Promise<void> {
  revalidateCourseContent(tags);

  await Promise.all([
    tellAboutClaim({ ...news, news: "lost", planEnded, to: emails }),
    endPlanOfLostPage(hiddenId),
    domain && finishDomain(domain),
  ]);
}

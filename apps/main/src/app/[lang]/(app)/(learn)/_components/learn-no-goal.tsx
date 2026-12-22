import { getSession } from "@zoonk/core/users/get-session";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { StopsLine } from "@zoonk/learn/_components/stops-line";
import { AuthGatePage, GatedPage } from "@zoonk/learner-web/components/auth-gate";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";

/** Someone without a session may have a goal in their account, so they're asked to log in first. */
export async function LearnNoGoal({
  bar,
  description,
  next,
  title,
}: {
  bar?: React.ReactNode;
  description: string;
  next: string;
  title: string;
}) {
  const t = await getExtracted();
  const session = await getSession();

  if (!session) {
    return (
      <>
        {bar}
        <AuthGatePage description={description} next={next} title={title} />
      </>
    );
  }

  return (
    <>
      {bar}
      <GatedPage
        description={t(
          "Tell us what you want to learn, and we’ll plan your lessons until you get there.",
        )}
        title={title}
      >
        <div className="@container/preview w-full max-w-md">
          <StopsLine
            className="p-2 @max-[14rem]/preview:zoom-[0.5]"
            label={t("Start with a goal")}
            stops={[
              { kind: "lesson", state: "next" },
              { kind: "practice", state: "later" },
              { kind: "review", state: "later" },
              { kind: "challenge", state: "later" },
            ]}
          />
        </div>

        <BottomBar>
          <BottomBarActions>
            <EnterLink href="/today">{t("New goal")}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      </GatedPage>
    </>
  );
}

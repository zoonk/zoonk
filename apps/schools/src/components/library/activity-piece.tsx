import { getGivePath } from "@/lib/school-paths";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { notFound } from "next/navigation";
import { MaterialActivity } from "../plan/material-activity";
import { PrintPage } from "../plan/sheet-view";
import { listDetails } from "./list-details";
import { WritingView } from "./writing-view";
import { WrittenWith } from "./written-with";

/** What a class does with no screens: its activity, and something to write, which can be given and printed. */
export function ActivityPiece({
  back,
  page,
  place,
  school,
}: {
  back: { href: string; label: string };
  page: LibraryPage;
  place: string;
  school: { crestUrl: string | null; name: string };
}) {
  const t = useExtracted();
  const { plan, task, track } = page;
  const activity = plan?.content.plan.activity;

  if (!activity && !task) {
    notFound();
  }

  return (
    <PlaceChildPage
      action={task && <PrintPage />}
      back={back}
      bar={
        task &&
        track && (
          <BottomBar>
            <BottomBarActions>
              <EnterLink
                href={getGivePath({
                  classId: track.classId,
                  subjectId: track.classSubjectId,
                  taskId: task.id,
                })}
              >
                {t({
                  description:
                    "[button] Opens giving a class something to write, already filled in.",
                  message: "Give the writing to {name}",
                  values: { name: track.className },
                })}
              </EnterLink>
            </BottomBarActions>
          </BottomBar>
        )
      }
      title={
        <span lang={plan?.language ?? task?.language}>
          {activity?.title ?? task?.content.title}
        </span>
      }
    >
      {plan && activity && (
        <div lang={plan.language}>
          <MaterialActivity activity={activity} language={plan.language} />
        </div>
      )}
      {task && (
        <PageSection>
          {activity && (
            <PageSectionTitle>
              <span lang={task.language}>{task.content.title}</span>
            </PageSectionTitle>
          )}
          <WritingView
            details={listDetails({ page, written: task.language })}
            place={place}
            school={school}
            task={task}
          />
        </PageSection>
      )}
      <WrittenWith sources={plan?.content.sources ?? []} />
    </PlaceChildPage>
  );
}

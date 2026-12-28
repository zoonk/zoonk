import { getItemPath, getNewPlanPath, getPlanPath } from "@/lib/school-paths";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { ReportProblemItem } from "@zoonk/learn/feedback/report-problem-item";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { NotWritten } from "../plan/not-written";
import { ContentReports } from "./content-reports";
import { FoundItems } from "./found-items";
import { OfficialCredit, OfficialText } from "./official-text";
import { ReadyList } from "./ready-list";
import { WrittenWith } from "./written-with";

/** Where its one button goes: the plan the class has, or a new one on its next free day. */
function PlanAction({ page: { item, planned, track } }: { page: LibraryPage }) {
  const t = useExtracted();

  if (!track) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterLink
          href={
            planned
              ? getPlanPath(planned.id)
              : getNewPlanPath({
                  gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
                  itemId: item.id,
                  subjectId: track.classSubjectId,
                })
          }
        >
          {planned
            ? t({
                description: "[button] Opens the plan a class already has. {name} is the class.",
                message: "Open {name}’s plan",
                values: { name: track.className },
              })
            : t({
                description: "[button] Plans a topic for a class. {name} is the class.",
                message: "Plan it for {name}",
                values: { name: track.className },
              })}
        </EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}

/** One page for an official item in any country: what it asks, what's ready, and one thing to do next. */
export function ItemView({
  gradeNames,
  page,
  standing,
}: {
  /** By grade key, for the topics an exam's code asks about. */
  gradeNames: Record<string, string>;
  page: LibraryPage;
  standing: React.ReactNode;
}) {
  const t = useExtracted();
  const { asksAbout, item, lessons, others, plan, task, track, wait } = page;
  const classes = track ? [track, ...others] : [];
  // A lesson that's here says for itself that somebody writes for this age.
  const saysWait = wait && !(wait.kind === "tooYoung" && lessons.length > 0);
  const hasOurs = item.isShared && (plan !== null || task !== null || lessons.length > 0);

  const inOrder = classes.toSorted((a, b) =>
    a.className.localeCompare(b.className, undefined, { numeric: true }),
  );

  return (
    <PlaceChildPage
      actions={
        hasOurs &&
        track && (
          <ContentReports classSubjectId={track.classSubjectId} itemId={item.id}>
            <TaskHeaderMenu>
              <ReportProblemItem screen="library" />
            </TaskHeaderMenu>
          </ContentReports>
        )
      }
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      bar={<PlanAction page={page} />}
      title={<ItemLine locale={item.language} text={item.title} />}
    >
      {others.length > 0 && (
        <PageTabs
          label={t({ description: "The groups of students a school teaches.", message: "Classes" })}
        >
          {inOrder.map(({ className, classSubjectId, gradeKey }) => (
            <PageTab
              current={classSubjectId === track?.classSubjectId}
              href={getItemPath({ itemId: item.id, subjectId: classSubjectId })}
              key={`${classSubjectId}:${gradeKey}`}
            >
              {className}
            </PageTab>
          ))}
        </PageTabs>
      )}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-9">
          <OfficialText item={item} />
          <ReadyList {...page} />
          {asksAbout.length > 0 && <FoundItems gradeNames={gradeNames} items={asksAbout} />}
          {/* The next page says it too, beside the button that has it written. */}
          {saysWait && !(track && !page.planned && wait.kind === "notWritten") && (
            <NotWritten isWriting={item.isWriting && !task} wait={wait} />
          )}
          <div className="flex flex-col gap-3 empty:hidden">
            {(plan ?? task) && <WrittenWith sources={plan?.content.sources ?? []} />}
            <OfficialCredit item={item} />
          </div>
        </div>
        {standing}
      </div>
    </PlaceChildPage>
  );
}

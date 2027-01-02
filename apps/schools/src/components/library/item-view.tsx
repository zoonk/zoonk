import { type ForClass, getPiecePath } from "@/lib/school-paths";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { ReportProblemItem } from "@zoonk/learn/feedback/report-problem-item";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { getSubjectPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useWaitWords } from "../plan/use-wait-words";
import { CodeTag } from "./code-tag";
import { ContentReports } from "./content-reports";
import { FoundItems } from "./found-items";
import { type ClassToUse, UseIt } from "./use-it";

function useTopicLine({
  isWritten,
  page: { plan, planned, track, wait },
}: {
  isWritten: boolean;
  page: LibraryPage;
}): { language?: string; words: string | null } {
  const t = useExtracted();
  const whyNot = useWaitWords(wait);

  if (plan) {
    return { language: plan.language, words: plan.content.plan.goal };
  }

  if (wait?.kind === "writing") {
    return {
      words: planned
        ? t({
            description: "A class's plan is being written. Today is the app's first page.",
            message: "We’re making it. You’ll find it on Today.",
          })
        : t("We’re making it."),
    };
  }

  if (wait?.kind === "notWritten" && track && !isWritten) {
    return { words: t("Ready in about 10 minutes") };
  }

  return { words: whyNot };
}

/** What's in a topic, each a page of its own. One with nothing in it isn't there, but for questions, a press away. */
function TopicDoors({
  asked,
  page: { item, lessons, moreLessons, moreWriting, plan, questions, task },
}: {
  asked: Omit<ForClass, "itemId">;
  page: LibraryPage;
}) {
  const t = useExtracted();
  const at = { ...asked, itemId: item.id };
  const activity = plan?.content.plan.steps.find(({ kind }) => kind === "activity");
  const minutes = lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);

  return (
    <Doors>
      {(lessons.length > 0 || plan) && (
        <Door
          kind="lesson"
          open={{ href: getPiecePath({ ...at, piece: "lesson" }) }}
          title={t("Lesson")}
        >
          {moreLessons
            ? t({
                description: "Some lessons of a topic are still being written.",
                message: "More on the way",
              })
            : minutes > 0 && t("{minutes, number} min", { minutes })}
        </Door>
      )}
      {(activity ?? task) && (
        <Door
          kind={activity ? "activity" : "writing"}
          open={{ href: getPiecePath({ ...at, piece: "activity" }) }}
          title={
            activity
              ? t({
                  description: "What a class does together, with no screens.",
                  message: "Class activity",
                })
              : t({ description: "A text for students to write.", message: "Writing" })
          }
        >
          {moreWriting
            ? t({
                description: "Some lessons of a topic are still being written.",
                message: "More on the way",
              })
            : activity && t("{minutes, number} min", { minutes: activity.minutes })}
        </Door>
      )}
      {plan && (
        <Door
          kind="worksheet"
          open={{ href: getPiecePath({ ...at, piece: "sheet" }) }}
          title={t("Worksheet")}
        >
          {t("{count, plural, one {# exercise} other {# exercises}}", {
            count: plan.content.worksheet.exercises.length,
          })}
        </Door>
      )}
      {questions !== null && (
        <Door
          kind="test"
          open={{ href: getPiecePath({ ...at, piece: "questions" }) }}
          title={t({
            description: "[question-label] The questions there are for a test.",
            message: "Questions",
          })}
        >
          {questions > 0 && questions}
        </Door>
      )}
    </Doors>
  );
}

/** One topic in any country: what it's about, the class it can go to, and what's in it. */
export function ItemView({
  asked,
  back,
  classes,
  gradeNames,
  languages,
  page,
  timeZone,
}: {
  /** The time of a class they came from. */
  asked: Omit<ForClass, "itemId">;
  back: { href: string; label: string };
  classes: readonly ClassToUse[];
  /** By grade key, for the topics an exam's code asks about. */
  gradeNames: Record<string, string>;
  /** The school's. */
  languages: readonly string[];
  page: LibraryPage;
  /** The school's. */
  timeZone: string;
}) {
  const { asksAbout, item, lessons, plan, task, track, wait } = page;
  const isWritten = plan !== null || task !== null || lessons.length > 0;
  const line = useTopicLine({ isWritten, page });
  const [first, ...others] = classes;

  if (item.isExam) {
    return (
      <PlaceChildPage actions={<CodeTag item={item} />} back={back} title={item.title}>
        <FoundItems gradeNames={gradeNames} items={asksAbout} />
      </PlaceChildPage>
    );
  }

  return (
    <PlaceChildPage
      actions={
        item.isShared &&
        isWritten &&
        track && (
          <ContentReports classSubjectId={track.classSubjectId} itemId={item.id}>
            <TaskHeaderMenu>
              <ReportProblemItem screen="library" />
            </TaskHeaderMenu>
          </ContentReports>
        )
      }
      back={back}
      header={
        <CoverShelf>
          <SchoolCover
            actions={
              first && (
                <UseIt
                  asked={{ day: asked.day, slot: asked.slot }}
                  classes={[first, ...others]}
                  isNew={!isWritten && wait?.kind === "notWritten"}
                  itemId={item.id}
                  timeZone={timeZone}
                />
              )
            }
            chip={<CodeTag item={item} startsRow={!line.words} />}
            ground={isWritten ? "next" : "unwritten"}
            isPageTitle
            line={line.words && <span lang={line.language}>{line.words}</span>}
            picture={
              item.picture ??
              getSubjectPicture({ languages, subjectKey: item.subjectKeys[0] ?? null })
            }
            title={item.title}
          />
        </CoverShelf>
      }
    >
      {(isWritten || page.questions !== null) && <TopicDoors asked={asked} page={page} />}
    </PlaceChildPage>
  );
}

import { SchoolOnly } from "@/components/app/school-only";
import { ItemQuestionsView } from "@/components/library/item-questions";
import { ReadPage } from "@/components/library/page-skeleton";
import { WritingView } from "@/components/library/writing-view";
import { WrittenWith } from "@/components/library/written-with";
import { ActivityWords } from "@/components/plan/activity-words";
import { CheckQuestions } from "@/components/plan/check-questions";
import { PrintPage, SheetView } from "@/components/plan/sheet-view";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type ItemPiece, getGivePath, getItemPath, getPiecePath } from "@/lib/school-paths";
import { type LibraryPage, getLibraryPage } from "@zoonk/core/schools/library/get-library";
import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { getSharedPlan } from "@zoonk/core/schools/library/shared-items";
import { getGradeAge } from "@zoonk/core/schools/places/grade-age";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getItemQuestions } from "@zoonk/core/schools/tests/question-bank";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/library/[itemId]/[piece]">;

const PIECES = [
  "activity",
  "check",
  "questions",
  "sheet",
  "writing",
] as const satisfies readonly ItemPiece[];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

type School = CurrentSchool["school"];

/** What the paper says it's for: the class's grade, and the code or the topic. */
function listDetails({
  language,
  page: { item, track },
  written,
}: {
  language: string;
  page: LibraryPage;
  /** The language what's printed is in. */
  written: string;
}): string[] {
  return [
    track ? readName({ language, languages: [written], name: track.gradeName }) : "",
    item.code ?? item.title,
  ].filter(Boolean);
}

/** Something to write, and the way to give it to the class it's opened for. */
async function Writing({
  back,
  language,
  page,
  school,
}: {
  back: { href: string; label: string };
  language: string;
  page: LibraryPage;
  school: School;
}) {
  const t = await getExtracted();
  const { task, track } = page;

  if (!task) {
    notFound();
  }

  return (
    <PlaceChildPage
      back={back}
      bar={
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
                  description: "[button] Starts giving a class something to write.",
                  message: "Give it to {name}",
                  values: { name: track.className },
                })}
              </EnterLink>
            </BottomBarActions>
          </BottomBar>
        )
      }
      action={<PrintPage />}
      title={task.content.title}
    >
      <div className="flex flex-col gap-10">
        <WritingView
          details={listDetails({ language, page, written: task.language })}
          place={school.place}
          school={{ crestUrl: school.crestUrl, name: school.name }}
          task={task}
        />
        <WrittenWith sources={[]} />
      </div>
    </PlaceChildPage>
  );
}

/** What the bank asks about it, for a test of the class it's opened for. */
async function Questions({
  back,
  gradeKey,
  language,
  page: { item, track },
  school,
}: {
  back: { href: string; label: string };
  gradeKey: string | undefined;
  language: string;
  page: LibraryPage;
  school: School;
}) {
  const t = await getExtracted();
  const age = track?.age ?? getGradeAge({ gradeKey, place: school.place });

  const questions = readyOrMissing(
    await getItemQuestions({
      age,
      classSubjectId: track?.classSubjectId ?? null,
      itemId: item.id,
      schoolId: school.id,
    }),
  );

  if (questions.bank.questions.length === 0) {
    notFound();
  }

  return (
    <PlaceChildPage
      back={back}
      title={t({
        description: "The questions about a topic a teacher can put in a test.",
        message: "Questions for a test",
      })}
    >
      <ItemQuestionsView
        age={age}
        itemId={item.id}
        key={track?.classSubjectId}
        questions={questions}
        schoolId={school.id}
        subject={
          track ? readName({ language, languages: [item.language], name: track.subjectName }) : ""
        }
      />
    </PlaceChildPage>
  );
}

async function nameTitle({
  content,
  piece,
}: {
  content: PlanContent;
  piece: Exclude<ItemPiece, "questions" | "writing">;
}) {
  const t = await getExtracted();

  return {
    activity: content.plan.activity.title,
    check: t("Quick check"),
    sheet: content.worksheet.title,
  }[piece];
}

async function Piece({
  gradeKey,
  itemId,
  piece,
  planId,
  school,
  subjectId,
}: {
  gradeKey: string | undefined;
  itemId: string;
  piece: ItemPiece;
  planId: string | undefined;
  school: School;
  subjectId: string | undefined;
}) {
  const language = await getAppLocale();

  const page = readyOrMissing(
    await getLibraryPage({ classSubjectId: subjectId, itemId, schoolId: school.id }),
  );

  const back = { href: getItemPath({ itemId, subjectId }), label: page.item.title };

  if (piece === "writing") {
    return <Writing back={back} language={language} page={page} school={school} />;
  }

  if (piece === "questions") {
    return (
      <Questions back={back} gradeKey={gradeKey} language={language} page={page} school={school} />
    );
  }

  // Another version is only shown for the item it's about.
  const asked = planId ? await getSharedPlan(planId) : null;
  const plan = (asked?.itemIds.includes(itemId) ? asked : page.plan) ?? notFound();
  const { content } = plan;

  return (
    <PlaceChildPage
      back={back}
      action={piece === "sheet" && <PrintPage />}
      title={await nameTitle({ content, piece })}
    >
      <div className="flex flex-col gap-10">
        <div lang={plan.language}>
          {piece === "activity" && <ActivityWords activity={content.plan.activity} />}
          {piece === "check" && <CheckQuestions check={content.check} icons={content.icons} />}
          {piece === "sheet" && (
            <SheetView
              content={content}
              details={listDetails({ language, page, written: plan.language })}
              language={plan.language}
              place={school.place}
              school={{ crestUrl: school.crestUrl, name: school.name }}
            />
          )}
        </div>
        <WrittenWith sources={content.sources} />
      </div>
    </PlaceChildPage>
  );
}

async function PieceOf({ params, searchParams }: Props) {
  const [{ itemId: askedItem, piece: askedPiece }, query] = await Promise.all([
    params,
    searchParams,
  ]);

  const itemId = readId(askedItem) ?? notFound();
  const piece = PIECES.find((one) => one === askedPiece) ?? notFound();

  return (
    <SchoolOnly can={canUseLibrary} next={getPiecePath({ itemId, piece })}>
      {({ school }) => (
        <Piece
          gradeKey={typeof query.grade === "string" ? query.grade : undefined}
          itemId={itemId}
          piece={piece}
          planId={readId(query.plan)}
          school={school}
          subjectId={readId(query.class)}
        />
      )}
    </SchoolOnly>
  );
}

export default function PiecePage(props: Props) {
  return (
    <ReadPage from="library">
      <PieceOf {...props} />
    </ReadPage>
  );
}

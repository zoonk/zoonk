import { SchoolOnly } from "@/components/app/school-only";
import { ActivityPiece } from "@/components/library/activity-piece";
import { CodeTag } from "@/components/library/code-tag";
import { ItemQuestionsView } from "@/components/library/item-questions";
import { LessonPiece } from "@/components/library/lesson-piece";
import { listDetails } from "@/components/library/list-details";
import { ReadPage } from "@/components/library/page-skeleton";
import { WrittenWith } from "@/components/library/written-with";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { PrintPage, SheetView } from "@/components/plan/sheet-view";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { readId, readPlanPlace } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import {
  type ItemPiece,
  getItemPath,
  getPiecePath,
  getQuestionShelfPath,
} from "@/lib/school-paths";
import { type LibraryPage, getLibraryPage } from "@zoonk/core/schools/library/get-library";
import { getSharedPlan } from "@zoonk/core/schools/library/shared-items";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { getGradeAge } from "@zoonk/core/schools/places/grade-age";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getItemQuestions } from "@zoonk/core/schools/tests/question-bank";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/library/[itemId]/[piece]">;

const PIECES = ["activity", "lesson", "questions", "sheet"] as const satisfies readonly ItemPiece[];

/** Where a topic's other two uses are now, for an address somebody kept. */
const MOVED: Partial<Record<string, ItemPiece>> = { check: "lesson", writing: "activity" };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

type School = CurrentSchool["school"];

/** What the bank asks about it, for a test of the class it's opened for. */
async function Questions({
  back,
  gradeKey,
  isFromBank,
  language,
  page: { board, item, track },
  school,
}: {
  back: { href: string; label: string };
  gradeKey: string | undefined;
  isFromBank: boolean;
  language: string;
  page: LibraryPage;
  school: School;
}) {
  const t = await getExtracted();
  const age = track?.age ?? getGradeAge({ gradeKey, place: school.place });
  const askedFor = track?.classSubjectId ?? board?.classSubjectId ?? null;
  const [subjectKey] = item.subjectKeys;

  const questions = readyOrMissing(
    await getItemQuestions({
      age,
      askedFor,
      classSubjectId: track?.classSubjectId ?? null,
      itemId: item.id,
      schoolId: school.id,
    }),
  );

  if (questions.bank.questions.length === 0 && !questions.bank.making) {
    notFound();
  }

  const label = t({
    description: "[question-label] The questions there are for a test.",
    message: "Questions",
  });

  // The way back says one of them, so the title says the other.
  const place = isFromBank
    ? { back: { href: getQuestionShelfPath({ gradeKey, subjectKey }), label }, title: item.title }
    : { back, title: label };

  return (
    <PlaceChildPage {...place}>
      <ItemQuestionsView
        age={age}
        askedFor={askedFor}
        code={item.code && <CodeTag item={item} startsRow />}
        itemId={item.id}
        key={track?.classSubjectId}
        picture={
          item.picture ??
          getSubjectPicture({
            languages: findPlace({ code: school.place }).languages,
            subjectKey: subjectKey ?? null,
          })
        }
        questions={questions}
        schoolId={school.id}
        subject={
          track ? readName({ language, languages: [item.language], name: track.subjectName }) : ""
        }
      />
    </PlaceChildPage>
  );
}

async function Piece({
  at,
  isFromBank,
  itemId,
  piece,
  planId,
  school,
}: {
  at: ReturnType<typeof readPlanPlace> & { subjectId: string | undefined };
  isFromBank: boolean;
  itemId: string;
  piece: ItemPiece;
  planId: string | undefined;
  school: School;
}) {
  const { gradeKey, subjectId } = at;
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  const page = readyOrMissing(
    await getLibraryPage({ classSubjectId: subjectId, gradeKey, itemId, schoolId: school.id }),
  );

  const back = { href: getItemPath({ ...at, itemId }), label: page.item.title };

  if (piece === "questions") {
    return (
      <Questions
        back={back}
        gradeKey={gradeKey}
        isFromBank={isFromBank}
        language={language}
        page={page}
        school={school}
      />
    );
  }

  if (piece === "lesson") {
    return <LessonPiece at={at} back={back} page={page} />;
  }

  // Another version is only shown for the item it's about.
  const asked = planId ? await getSharedPlan(planId) : null;
  const plan = asked?.itemIds.includes(itemId) ? asked : page.plan;
  const ofSchool = { crestUrl: school.crestUrl, name: school.name };

  if (piece === "activity") {
    return <ActivityPiece back={back} page={page} place={school.place} school={ofSchool} />;
  }

  if (!plan) {
    notFound();
  }

  const { content } = plan;

  return (
    <PlaceChildPage action={<PrintPage />} back={back} title={t("Worksheet")}>
      <div className="flex flex-col gap-10">
        <div lang={plan.language}>
          <SheetView
            content={content}
            details={listDetails({ page, written: plan.language })}
            language={plan.language}
            place={school.place}
            school={ofSchool}
          />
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
  const piece = PIECES.find((one) => one === askedPiece) ?? MOVED[askedPiece] ?? notFound();

  const at = { ...readPlanPlace(query), subjectId: readId(query.class) };
  const planId = readId(query.plan);
  const isFromBank = query.from === "bank";

  return (
    <SchoolOnly
      can={canUseLibrary}
      next={getPiecePath({ ...at, isFromBank, itemId, piece, planId })}
    >
      {({ school }) => (
        <Piece
          at={at}
          isFromBank={isFromBank}
          itemId={itemId}
          piece={piece}
          planId={planId}
          school={school}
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

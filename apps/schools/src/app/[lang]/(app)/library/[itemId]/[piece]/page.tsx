import { SchoolOnly } from "@/components/app/school-only";
import { LibraryChildSkeleton } from "@/components/library/page-skeleton";
import { WrittenWith } from "@/components/library/written-with";
import { ActivityWords } from "@/components/plan/activity-words";
import { CheckQuestions } from "@/components/plan/check-questions";
import { PrintPage, SheetView } from "@/components/plan/sheet-view";
import { type CurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type ItemPiece, getItemPath, getPiecePath } from "@/lib/school-paths";
import { getLibraryPage } from "@zoonk/core/schools/library/get-library";
import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { getSharedPlan } from "@zoonk/core/schools/library/shared-items";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/library/[itemId]/[piece]">;

const PIECES = ["activity", "check", "sheet"] as const satisfies readonly ItemPiece[];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

async function readPiece({
  itemId,
  planId,
  school,
  subjectId,
}: Pick<CurrentSchool, "school"> & {
  itemId: string;
  planId: string | undefined;
  subjectId: string | undefined;
}) {
  const language = await getAppLocale();

  const page = readyOrMissing(
    await getLibraryPage({ classSubjectId: subjectId, itemId, language, schoolId: school.id }),
  );

  // Another version is only shown for the item it's about.
  const asked = planId ? await getSharedPlan(planId) : null;
  const plan = asked?.itemIds.includes(itemId) ? asked : page.plan;
  return { language, page, plan: plan ?? notFound() };
}

async function nameTitle({ content, piece }: { content: PlanContent; piece: ItemPiece }) {
  const t = await getExtracted();

  return {
    activity: content.plan.activity.title,
    check: t("Quick check"),
    sheet: content.worksheet.title,
  }[piece];
}

async function Piece({
  piece,
  school,
  ...asked
}: Pick<CurrentSchool, "school"> & {
  itemId: string;
  piece: ItemPiece;
  planId: string | undefined;
  subjectId: string | undefined;
}) {
  const { language, page, plan } = await readPiece({ school, ...asked });
  const { content } = plan;
  const { item, track } = page;

  return (
    <PlaceChildPage
      back={{ href: getItemPath(asked), label: item.title }}
      readout={piece === "sheet" && <PrintPage />}
      title={await nameTitle({ content, piece })}
    >
      <div className="flex flex-col gap-10">
        <div lang={plan.language}>
          {piece === "activity" && <ActivityWords activity={content.plan.activity} />}
          {piece === "check" && <CheckQuestions check={content.check} icons={content.icons} />}
          {piece === "sheet" && (
            <SheetView
              content={content}
              details={[
                track
                  ? readName({ language, languages: [plan.language], name: track.gradeName })
                  : "",
                item.code ?? item.title,
              ].filter(Boolean)}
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
    <SchoolOnly
      can={({ teaching }) => teaching === "change"}
      next={getPiecePath({ itemId, piece })}
    >
      {({ school }) => (
        <Piece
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

export default async function PiecePage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <LibraryChildSkeleton
          back={{
            href: "/library",
            label: t({ description: "A school's official topics.", message: "Library" }),
          }}
        />
      }
    >
      <PieceOf {...props} />
    </Suspense>
  );
}

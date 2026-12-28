import { SchoolOnly } from "@/components/app/school-only";
import { ClassStanding } from "@/components/library/class-standing";
import { ItemView } from "@/components/library/item-view";
import { ReadPage } from "@/components/library/page-skeleton";
import { canUseLibrary } from "@/lib/can-open";
import { getGradeNames } from "@/lib/grade-names";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getItemPath, getNewPlanPath } from "@/lib/school-paths";
import { getLibraryPage } from "@zoonk/core/schools/library/get-library";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/library/[itemId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

async function Item({ params, searchParams }: Props) {
  const [{ itemId: asked }, query] = await Promise.all([params, searchParams]);

  const itemId = readId(asked) ?? notFound();

  return (
    <SchoolOnly can={canUseLibrary} next={getItemPath({ itemId })}>
      {async ({ school }) => {
        const page = readyOrMissing(
          await getLibraryPage({
            classSubjectId: readId(query.class),
            itemId,
            schoolId: school.id,
          }),
        );

        const { lessons, others, plan, planned, task, track, wait } = page;

        // With nothing to look at first and one class it's for, the topic's page is where it's created.
        if (
          track &&
          !planned &&
          others.length === 0 &&
          wait?.kind === "notWritten" &&
          !(plan ?? task) &&
          lessons.length === 0
        ) {
          return redirect({
            href: getNewPlanPath({
              gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
              itemId,
              subjectId: track.classSubjectId,
            }),
            locale: await getAppLocale(),
          });
        }

        return (
          <ItemView
            gradeNames={getGradeNames({ language: await getAppLocale(), place: school.place })}
            page={page}
            standing={
              page.track && (
                <Suspense fallback={null}>
                  <ClassStanding itemId={itemId} track={page.track} />
                </Suspense>
              )
            }
          />
        );
      }}
    </SchoolOnly>
  );
}

export default function ItemPage(props: Props) {
  return (
    <ReadPage from="library">
      <Item {...props} />
    </ReadPage>
  );
}

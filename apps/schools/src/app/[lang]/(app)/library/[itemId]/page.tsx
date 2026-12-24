import { SchoolOnly } from "@/components/app/school-only";
import { ClassStanding } from "@/components/library/class-standing";
import { ItemView } from "@/components/library/item-view";
import { LibraryChildSkeleton } from "@/components/library/page-skeleton";
import { getGradeNames } from "@/lib/grade-names";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getItemPath } from "@/lib/school-paths";
import { getLibraryPage } from "@zoonk/core/schools/library/get-library";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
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
    <SchoolOnly can={({ teaching }) => teaching === "change"} next={getItemPath({ itemId })}>
      {async ({ school }) => {
        const page = readyOrMissing(
          await getLibraryPage({
            classSubjectId: readId(query.class),
            itemId,
            schoolId: school.id,
          }),
        );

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

export default async function ItemPage(props: Props) {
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
      <Item {...props} />
    </Suspense>
  );
}

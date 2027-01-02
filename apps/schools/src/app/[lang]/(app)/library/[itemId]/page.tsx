import { SchoolOnly } from "@/components/app/school-only";
import { ItemView } from "@/components/library/item-view";
import { ReadPage } from "@/components/library/page-skeleton";
import { type ClassToUse } from "@/components/library/use-it";
import { canUseLibrary } from "@/lib/can-open";
import { getGradeNames } from "@/lib/grade-names";
import { getSubjectShelfPath } from "@/lib/library-paths";
import { readId, readPlanPlace } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath, getItemPath } from "@/lib/school-paths";
import {
  type ClassForItem,
  type LibraryPage,
  getLibraryPage,
} from "@zoonk/core/schools/library/get-library";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/library/[itemId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

function toUse({ planned, time, track }: ClassForItem, grades: Record<string, string>): ClassToUse {
  return {
    className: track.isOneOfSeveral
      ? [track.className, grades[track.gradeKey] ?? track.gradeKey].join(", ")
      : track.className,
    classSubjectId: track.classSubjectId,
    gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
    plannedDay: planned?.day ?? null,
    plannedId: planned?.id ?? null,
    time,
  };
}

/** The class they came from alone, or every one that could have it. */
function listClasses({
  askedFor,
  grades,
  page: { others, planned, time, track },
}: {
  askedFor: string | undefined;
  grades: Record<string, string>;
  page: LibraryPage;
}): ClassToUse[] {
  const mine = track ? [toUse({ planned, time, track }, grades)] : [];

  return askedFor
    ? mine
    : [...mine, ...others.map((one) => toUse(one, grades))].toSorted((a, b) =>
        a.className.localeCompare(b.className, undefined, { numeric: true }),
      );
}

/** The class's calendar for whoever came from it, and the topic's subject otherwise. */
async function findBack({
  askedFor,
  page: { item, track },
  place,
}: {
  askedFor: string | undefined;
  page: LibraryPage;
  place: string;
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);
  const [key] = item.subjectKeys;
  const { languages, subjects } = findPlace({ code: place });
  const name = track?.subjectName ?? subjects.find((one) => one.key === key)?.name;

  if (askedFor && track) {
    return {
      href: getClassPlanPath(track.classId, {
        gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
        subjectId: askedFor,
      }),
      label: track.className,
    };
  }

  return key && name
    ? {
        href: getSubjectShelfPath({
          gradeKey: item.gradeKeys.find((one) => one === track?.gradeKey) ?? item.gradeKeys[0],
          subjectKey: key,
        }),
        label: readName({ language, languages, name }),
      }
    : {
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      };
}

async function Item({ params, searchParams }: Props) {
  const [{ itemId: asked }, query] = await Promise.all([params, searchParams]);
  const itemId = readId(asked) ?? notFound();
  const askedFor = readId(query.class);
  const at = { ...readPlanPlace(query), subjectId: askedFor };

  return (
    <SchoolOnly can={canUseLibrary} next={getItemPath({ ...at, itemId })}>
      {async ({ school }) => {
        const page = readyOrMissing(
          await getLibraryPage({
            classSubjectId: askedFor,
            gradeKey: at.gradeKey,
            itemId,
            schoolId: school.id,
          }),
        );

        const { place, timeZone } = school;
        const grades = getGradeNames({ language: await getAppLocale(), place });

        return (
          <ItemView
            asked={at}
            back={await findBack({ askedFor, page, place })}
            classes={listClasses({ askedFor, grades, page })}
            gradeNames={grades}
            languages={findPlace({ code: place }).languages}
            page={page}
            timeZone={timeZone}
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

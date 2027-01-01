import { SchoolOnly } from "@/components/app/school-only";
import { ItemView } from "@/components/library/item-view";
import { ReadPage } from "@/components/library/page-skeleton";
import { type ClassToUse } from "@/components/library/use-it";
import { canUseLibrary } from "@/lib/can-open";
import { getGradeNames } from "@/lib/grade-names";
import { getSubjectShelfPath } from "@/lib/library-paths";
import { readDay, readId } from "@/lib/read-query";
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

function toUse({ planned, time, track }: ClassForItem): ClassToUse {
  return {
    className: track.className,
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
  page: { others, planned, time, track },
}: {
  askedFor: string | undefined;
  page: LibraryPage;
}): ClassToUse[] {
  const mine = track ? [toUse({ planned, time, track })] : [];

  return askedFor && track?.classSubjectId === askedFor
    ? mine
    : [...mine, ...others.map((one) => toUse(one))].toSorted((a, b) =>
        a.className.localeCompare(b.className, undefined, { numeric: true }),
      );
}

/** The class's calendar for whoever came from it, and the topic's subject otherwise. */
async function findBack({
  day,
  page: { item, track },
  place,
}: {
  day: string | undefined;
  page: LibraryPage;
  place: string;
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);
  const [key] = item.subjectKeys;
  const { languages, subjects } = findPlace({ code: place });
  const name = track?.subjectName ?? subjects.find((one) => one.key === key)?.name;

  if (day && track) {
    return { href: getClassPlanPath(track.classId), label: track.className };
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
  const day = readDay(query.day);

  return (
    <SchoolOnly can={canUseLibrary} next={getItemPath({ itemId })}>
      {async ({ school }) => {
        const page = readyOrMissing(
          await getLibraryPage({ classSubjectId: askedFor, itemId, schoolId: school.id }),
        );

        const { place, timeZone } = school;

        return (
          <ItemView
            asked={{ day, slot: Number(query.slot) || undefined }}
            back={await findBack({ day, page, place })}
            classes={listClasses({ askedFor, page })}
            gradeNames={getGradeNames({ language: await getAppLocale(), place })}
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

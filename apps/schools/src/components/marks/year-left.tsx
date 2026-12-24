import { getAttendancePath, getClassSetupPath, getGradesPath } from "@/lib/school-paths";
import { type ClassPapers } from "@zoonk/core/schools/marks/get-marks";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

type Left = NonNullable<ClassPapers["year"]["left"]>["subjects"][number];

const WHOLE_YEAR = "year";

/** What the class's year still waits for, each a tap from where it's done. */
export function YearLeft({ papers, words }: { papers: ClassPapers; words: Words }) {
  const t = useExtracted();
  const locale = useAppLocale();

  const {
    classId,
    facts: { languages, subjects, terms },
    mayPrintAll: mayChangeClass,
    year: { left },
  } = papers;

  if (!left || (!left.attendance && left.subjects.length === 0)) {
    return null;
  }

  const say = (name: Parameters<typeof readName>[0]["name"]) =>
    readName({ language: locale, languages, name });

  const toRow = ({ id, isUnused, owesRecovery, terms: open }: Left) => {
    const [termKey = WHOLE_YEAR] = open;

    if (isUnused && mayChangeClass) {
      return {
        href: getClassSetupPath(classId),
        waitsFor: t("Nobody used it. Take it out of the class."),
      };
    }

    return {
      href: getGradesPath({ classId, subjectId: id, termKey }),
      waitsFor: [
        ...terms.filter(({ key }) => open.includes(key)).map(({ name }) => say(name)),
        ...(owesRecovery ? [words.recovery] : []),
      ].join(" · "),
    };
  };

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over what a class still misses before its school year can be closed.",
          message: "Before the year closes",
        })}
      </PageSectionTitle>
      <ListGroup>
        {left.subjects.map((one) => {
          const { href, waitsFor } = toRow(one);

          return (
            <ListRowLink href={href} key={one.id}>
              <ListRowContent>
                <ListRowTitle>
                  {say(subjects.find(({ id }) => id === one.id)?.name ?? {})}
                </ListRowTitle>
                <ListRowDescription>{waitsFor}</ListRowDescription>
              </ListRowContent>
            </ListRowLink>
          );
        })}
        {left.attendance && (
          <ListRowLink href={getAttendancePath(classId)}>
            <ListRowContent>
              <ListRowTitle>{words.attendance}</ListRowTitle>
              <ListRowDescription>{t("Nobody took it this year")}</ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        )}
      </ListGroup>
    </PageSection>
  );
}

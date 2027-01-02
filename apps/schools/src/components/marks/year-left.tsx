import { getAttendancePath, getClassPath, getGradesPath } from "@/lib/school-paths";
import { WHOLE_YEAR } from "@zoonk/core/schools/diary/whole-year";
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
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";

type Left = NonNullable<ClassPapers["year"]["left"]>["subjects"][number];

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

  const nameOf = ({ id }: Left) => say(subjects.find((one) => one.id === id)?.name ?? {});
  const unused = left.subjects.filter(({ isUnused }) => isUnused && mayChangeClass);
  const toFinish = left.subjects.filter((one) => !unused.includes(one));

  const listOpen = ({ owesRecovery, terms: open }: Left) => [
    ...terms.filter(({ key }) => open.includes(key)).map(({ name }) => say(name)),
    ...(owesRecovery ? [words.recovery] : []),
  ];

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over what a class still misses before its school year can be closed.",
          message: "Before the year closes",
        })}
      </PageSectionTitle>
      <ListGroup>
        {toFinish.map((one) => (
          <ListRowLink
            href={getGradesPath({
              classId,
              subjectId: one.id,
              termKey: one.terms[0] ?? WHOLE_YEAR,
            })}
            key={one.id}
          >
            <ListRowContent>
              <ListRowTitle>{nameOf(one)}</ListRowTitle>
              <ListRowDescription>
                <FactSegments facts={listOpen(one)} />
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
        {unused.length > 0 && (
          <ListRowLink href={getClassPath(classId)}>
            <ListRowContent>
              <ListRowTitle>{t("Take out what nobody taught")}</ListRowTitle>
              <ListRowDescription>
                {new Intl.ListFormat(locale).format(unused.map((one) => nameOf(one)))}
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        )}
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

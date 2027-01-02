import { ChildRow } from "@/components/family/child-row";
import { FamilyQuestions } from "@/components/family/family-questions";
import { getFamilyWords } from "@zoonk/core/schools/messages/family-words/family-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { toInitials } from "@zoonk/ui/components/company-mark";
import { getExtracted } from "next-intl/server";
import { SchoolApp, SchoolRoot } from "./school-app";
import { TODAY, getCast, toId } from "./school-data";
import { FamilyLetter, PickTime } from "./school-family-letter";
import { SCHOOLS, type SchoolId } from "./school-frame";

const toSchool = (id: SchoolId) => ({ ...SCHOOLS[id], crestUrl: null, id });

/** What a family opens from a message: the question, and answers to tap. */
export async function AbsenceQuestion() {
  const language = await getAppLocale();
  const cast = getCast(language);
  const words = getFamilyWords(language);

  return (
    <FamilyLetter
      message={{
        choices: [
          { key: "sick", label: words.sick },
          { key: "later", label: words.later },
          { key: "unknown", label: words.unknown },
        ],
        kind: "absence",
        language,
        state: "asked",
        title: words.away.replace("{child}", cast.away),
        words: words.what,
      }}
      school={cast.look}
      sender={cast.teacher}
      words={words}
    />
  );
}

/** What the teachers wrote. Beside English words it's in Spanish, since the page says each family reads its own language. */
export async function FamilyReport() {
  const [t, locale] = await Promise.all([getExtracted("schoolDemo"), getAppLocale()]);
  const cast = getCast(locale);
  const spanish = locale === "en";
  const language = spanish ? "es" : locale;
  const words = getFamilyWords(language);

  return (
    <FamilyLetter
      message={{
        kind: "report",
        language,
        lines: [
          {
            subject: spanish ? "Lenguajes" : t("Language"),
            subjectKey: "spanish",
            words: spanish
              ? `${cast.reported} lee muy bien en voz alta y ayuda a su mesa con las palabras difíciles.`
              : t("{child} reads aloud very well and helps their table with the hard words.", {
                  child: cast.reported,
                }),
          },
          {
            subject: spanish ? "Matemáticas" : t("Math"),
            subjectKey: "math",
            words: spanish
              ? "Ya suma fracciones con dibujos. Ahora practica cuando los números de abajo cambian."
              : t(
                  "Now adds fractions with drawings, and is practicing when the bottom numbers change.",
                ),
          },
        ],
        reportOf: toId(1),
        title: words.report.replace("{child}", cast.reported),
      }}
      school={cast.look}
      sender={cast.teacher}
      words={words}
    />
  );
}

/** Times a teacher offered, one of them picked. */
export async function MeetingTimes() {
  const language = await getAppLocale();
  const cast = getCast(language);
  const words = getFamilyWords(language);

  return (
    <PickTime
      asker={cast.teacher}
      school={cast.look}
      title={words.meeting.replace("{child}", cast.children[0]).replace("{teacher}", cast.teacher)}
    />
  );
}

/** Two children, two schools, one page: the question first, and each of them at school. */
export async function FamilyToday() {
  const [t, language] = await Promise.all([getExtracted("schoolDemo"), getAppLocale()]);
  const { children, parent, school, siblingSchool, teacher } = getCast(language);
  const [older, younger] = children;
  const words = getFamilyWords(language);

  const toChild = (id: string, name: string, schoolId: string) => ({
    classDays: [],
    className: null,
    coming: [],
    fullName: name,
    id,
    initials: toInitials(`${name} ${parent.split(" ").at(-1)}`, 2),
    languages: [language],
    name,
    nextClassDay: null,
    saidAway: [],
    schoolId,
    today: { at: `${TODAY}T09:06:00.000Z`, day: TODAY, isOver: false, state: "here" as const },
  });

  return (
    <SchoolApp at="/today" who="family">
      <SchoolRoot hidesTitleOnPhone person={{ name: parent }} who="family" title={t("Today")}>
        <div className="flex flex-col gap-5">
          <FamilyQuestions
            questions={[
              {
                answer: words.answer,
                children: [{ id: toId(3), initials: "", name: younger }],
                choices: [
                  { key: "yes", label: words.yes },
                  { key: "no", label: words.no },
                ],
                deliveryId: toId(1),
                from: { id: toId(4), initials: "", name: teacher },
                isTeacher: true,
                kind: "yesNo",
                language,
                school: toSchool(siblingSchool),
                schoolId: siblingSchool,
                title: words.about.replace("{child}", younger),
                words: t({
                  description: "What a school asks a family. Sara is their child.",
                  message: "Can Sara go to the museum on Friday?",
                }),
              },
            ]}
            together={[]}
          />
          <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
            <ChildRow
              child={toChild(toId(2), older, school)}
              school={toSchool(school)}
              timeZone="UTC"
            />
            <ChildRow
              child={toChild(toId(3), younger, siblingSchool)}
              school={toSchool(siblingSchool)}
              timeZone="UTC"
            />
          </div>
        </div>
      </SchoolRoot>
    </SchoolApp>
  );
}

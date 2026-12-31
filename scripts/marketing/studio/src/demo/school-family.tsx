import { ChildSection } from "@/components/family/child-section";
import { QuestionCard } from "@/components/family/question-card";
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
      school={cast.look}
      title={words.meeting.replace("{child}", cast.children[0]).replace("{teacher}", cast.teacher)}
    />
  );
}

/** Two children, two schools, one page. */
export async function FamilyToday() {
  const [t, language] = await Promise.all([getExtracted("schoolDemo"), getAppLocale()]);
  const { children, parent, school, siblingSchool } = getCast(language);
  const [older, younger] = children;
  const words = getFamilyWords(language);

  const shared = {
    languages: [language],
    nextClassDay: null,
    saidAway: [],
    today: { at: `${TODAY}T09:06:00.000Z`, day: TODAY },
  };

  return (
    <SchoolApp at="/today" who="family">
      <SchoolRoot person={{ name: parent }} who="family" title={t("Today")}>
        <div className="flex flex-col gap-10">
          <QuestionCard
            question={{
              answer: words.answer,
              choices: [
                { key: "yes", label: words.yes },
                { key: "no", label: words.no },
              ],
              deliveryId: toId(1),
              kind: "yesNo",
              language,
              schoolId: siblingSchool,
              title: words.about.replace("{child}", younger),
              words: t({
                description: "What a school asks a family. Sara is their child.",
                message: "Can Sara go to the museum on Friday?",
              }),
            }}
          />
          <ChildSection
            child={{
              ...shared,
              className: "6A",
              coming: [
                {
                  day: "2027-03-12",
                  kind: "test",
                  lessonId: null,
                  name: null,
                  opensOn: null,
                  picture: null,
                  title: t("Ratios test"),
                },
                {
                  day: "2027-03-15",
                  kind: "work",
                  lessonId: null,
                  name: null,
                  opensOn: null,
                  picture: null,
                  title: t("Ten questions on ratios"),
                },
              ],
              id: toId(2),
              initials: toInitials(`${older} ${parent.split(" ").at(-1)}`, 2),
              name: older,
              schoolId: school,
              today: { ...shared.today, state: "here" },
            }}
            school={toSchool(school)}
            timeZone="UTC"
          />
          <ChildSection
            child={{
              ...shared,
              className: "2B",
              coming: [
                {
                  day: "2027-03-12",
                  kind: "work",
                  lessonId: null,
                  name: null,
                  opensOn: null,
                  picture: null,
                  title: t("My street, drawn"),
                },
              ],
              id: toId(3),
              initials: toInitials(`${younger} ${parent.split(" ").at(-1)}`, 2),
              name: younger,
              schoolId: siblingSchool,
              today: { ...shared.today, state: "here" },
            }}
            school={toSchool(siblingSchool)}
            timeZone="UTC"
          />
        </div>
      </SchoolRoot>
    </SchoolApp>
  );
}

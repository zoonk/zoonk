import { getCurrentSchool } from "@/lib/current-school";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMyDay } from "@zoonk/core/schools/student/get-my-day";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LanguageStudent } from "../language/language-student";
import { isYoung } from "./student-ages";
import { StudentDay } from "./student-day";
import { YoungDay } from "./young-day";

/** Reads a student's day. Nothing for one who's in no class yet. */
export async function StudentToday() {
  const [answer, me, current, locale] = await Promise.all([
    getMyDay(),
    getMyName(),
    getCurrentSchool(),
    getAppLocale(),
  ]);

  if (answer.status !== "ready" || !me) {
    return null;
  }

  const { day, events, goal, languages, today } = answer.data;

  const { catchUp, speaking, top } = day;
  const [first] = speaking;

  // A language goes at its own pace, so it's what's now whenever nothing of the class's is.
  const language = !top && first && (
    <LanguageStudent
      classSubjectId={first.subject.id}
      courseId={first.courseId}
      name={readName({ language: locale, languages, name: first.subject.name })}
    />
  );

  if (isYoung(me.age)) {
    return language && !catchUp ? (
      <CoverShelf>{language}</CoverShelf>
    ) : (
      <YoungDay day={day} events={events} languages={languages} />
    );
  }

  return (
    <StudentDay
      hasLessons={Boolean(current?.school.hasLessons)}
      day={day}
      events={events}
      goal={goal}
      language={language}
      languages={languages}
      me={me}
      today={today}
    />
  );
}

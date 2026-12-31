import { getCurrentSchool } from "@/lib/current-school";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMyDay } from "@zoonk/core/schools/student/get-my-day";
import { isYoung } from "./student-ages";
import { StudentDay } from "./student-day";
import { YoungDay } from "./young-day";

/** Reads a student's day. Nothing for one who's in no class yet. */
export async function StudentToday() {
  const [answer, me, current] = await Promise.all([getMyDay(), getMyName(), getCurrentSchool()]);

  if (answer.status !== "ready" || !me) {
    return null;
  }

  const { events, goal, languages, today, ...day } = answer.data;

  if (isYoung(me.age)) {
    return <YoungDay day={day} events={events} languages={languages} />;
  }

  return (
    <StudentDay
      hasLessons={Boolean(current?.school.hasLessons)}
      day={day}
      events={events}
      goal={goal}
      languages={languages}
      me={me}
      today={today}
    />
  );
}

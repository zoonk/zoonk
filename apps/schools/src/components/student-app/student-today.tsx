import { getCurrentSchool } from "@/lib/current-school";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMyDay } from "@zoonk/core/schools/student/get-my-day";
import { StudentDay } from "./student-day";

/** Reads a student's day. Nothing for one who's in no class yet. */
export async function StudentToday() {
  const [answer, me, current] = await Promise.all([getMyDay(), getMyName(), getCurrentSchool()]);

  if (answer.status !== "ready" || !me) {
    return null;
  }

  const { events, goal, languages, today, ...day } = answer.data;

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

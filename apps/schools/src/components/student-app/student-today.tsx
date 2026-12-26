import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMyDay } from "@zoonk/core/schools/student/get-my-day";
import { StudentDay } from "./student-day";

/** Reads a student's day. Nothing for one who's in no class yet. */
export async function StudentToday() {
  const [answer, me] = await Promise.all([getMyDay(), getMyName()]);

  if (answer.status !== "ready" || !me) {
    return null;
  }

  const { events, goal, languages, today, ...day } = answer.data;

  return (
    <StudentDay day={day} events={events} goal={goal} languages={languages} me={me} today={today} />
  );
}

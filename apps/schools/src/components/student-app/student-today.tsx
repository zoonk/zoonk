import { getMyDay } from "@zoonk/core/schools/student/get-my-day";
import { StudentDay } from "./student-day";

/** Reads a student's day. Nothing for one who's in no class yet. */
export async function StudentToday() {
  const answer = await getMyDay();

  if (answer.status !== "ready") {
    return null;
  }

  const { languages, today, ...day } = answer.data;
  return <StudentDay day={day} languages={languages} today={today} />;
}

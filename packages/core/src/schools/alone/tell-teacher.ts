import "server-only";
import { type TeacherNews, sendTeacherNews } from "@zoonk/auth/teacher-alone-emails";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { workInSchool } from "../access/work-in-school";
import { readHelperAddress } from "../safety/helper-address";
import { getSchoolsApp } from "../schools-app";
import { readTeacherAlone } from "./open-admission";

/** Whoever asked last. They may be away from the app when it changes, and what changed holds whether or not the email goes. */
export async function tellTeacher({
  news,
  schoolId,
}: {
  news: TeacherNews;
  schoolId: string;
}): Promise<void> {
  const { error } = await safeAsync(async () => {
    const teacher = await workInSchool(schoolId, ({ db }) => readTeacherAlone(db));

    const address = teacher && (await readHelperAddress({ personId: teacher.personId, schoolId }));

    if (address) {
      const { email, language } = address;
      const path = news === "letIn" ? "/today" : `/setup/${schoolId}/students`;
      const url = new URL(path, getSchoolsApp()).toString();
      await sendTeacherNews({ email, language, news, url });
    }
  });

  if (error) {
    reportFailure("A teacher alone wasn't told about their students' logins", { error, key: news });
  }
}

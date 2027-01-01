import "server-only";
import { type TeacherNews, sendTeacherNews } from "@zoonk/auth/teacher-alone-emails";
import { db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { readHelperAddress } from "../safety/helper-address";
import { getSchoolsApp } from "../schools-app";

/** Whoever asked last. They may be away from the app when it changes, and what changed holds whether or not the email goes. */
export async function tellTeacher({
  news,
  schoolId,
}: {
  news: TeacherNews;
  schoolId: string;
}): Promise<void> {
  const { error } = await safeAsync(async () => {
    const asked = await db.query.schoolAdmissions.findFirst({
      columns: { askedById: true },
      orderBy: { createdAt: "desc" },
      where: { schoolId },
    });

    const address = asked && (await readHelperAddress({ personId: asked.askedById, schoolId }));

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

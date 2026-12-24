import "server-only";
import { prisma } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type SchoolsDb } from "./in-schools";

type LibraryDb = Pick<
  SchoolsDb,
  | "$queryRaw"
  | "curriculumFramework"
  | "curriculumItem"
  | "curriculumItemLesson"
  | "curriculumItemSkill"
  | "readingText"
  | "teachingPlan"
>;

/** What's everyone's: official curricula, their links and Zoonk's plans, and no school's own. */
export function readSharedLibrary<T>(run: (db: LibraryDb) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;

    await tx.$executeRaw`
      SELECT set_config('app.school_ids', '{}', true), set_config('app.school_id', '', true),
        set_config('role', 'zoonk_schools', true)`;

    return run(tx);
  });
}

/** For our loaders and writers only: what a school makes is its own, and goes through a capability. */
export function changeSharedLibrary<T>(run: (db: LibraryDb) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT set_config('app.school_ids', '{}', true), set_config('app.school_id', ${SHARED_LIBRARY}, true),
        set_config('app.keeps_records', 'off', true), set_config('role', 'zoonk_schools', true)`;

    return run(tx);
  });
}

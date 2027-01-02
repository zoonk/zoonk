import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** For a page about one test, a teacher's or a student's. */
export async function getTestMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[school-test] A test a teacher gives a class.",
      id: "schoolTest",
      message: "Test",
    }),
  };
}

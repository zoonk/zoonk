import "server-only";
import { type MindMapsPage } from "@zoonk/learn/mind-maps/_utils/mind-maps-page";
import { getExtracted } from "next-intl/server";

/** A science plan's Mind maps page: a map for every lesson so far, grouped by chapter. */
export async function getMindMapsStory(): Promise<MindMapsPage> {
  const t = await getExtracted("marketing");

  const chapters = [
    {
      count: 5,
      id: "00000000-0000-4000-8000-0000000005c1",
      title: t({
        description: "A chapter's title in an example science study plan, on a public page.",
        message: "Atoms and matter",
      }),
    },
    {
      count: 4,
      id: "00000000-0000-4000-8000-0000000005c2",
      title: t({
        description: "A chapter's title in an example science study plan, on a public page.",
        message: "Elements and the periodic table",
      }),
    },
    {
      count: 3,
      id: "00000000-0000-4000-8000-0000000005c3",
      title: t({
        description: "A chapter's title in an example science study plan, on a public page.",
        message: "How atoms bond",
      }),
    },
  ];

  return {
    chapters: chapters.map((chapter, index) => ({
      chapterId: chapter.id,
      lessonsToWrite: 0,
      position: index + 1,
      saved: false,
      status: "available",
      subject: null,
      thumbnailUrl: null,
      title: chapter.title,
    })),
    createOffer: { eligible: 0, needLessons: 0, startable: 0, stop: null },
    firstTab: "lessons",
    goal: { id: "00000000-0000-4000-8000-0000000005c0" },
    lessonGroups: chapters.map((chapter, index) => ({
      chapterId: chapter.id,
      count: chapter.count,
      lessonIds: Array.from(
        { length: chapter.count },
        (_, lesson) => `00000000-0000-4000-8000-0000000005${index + 1}${lesson}`,
      ),
    })),
    saved: [],
  };
}

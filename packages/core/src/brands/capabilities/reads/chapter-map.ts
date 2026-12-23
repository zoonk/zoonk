import "server-only";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { chaptersOwnedBy } from "../../../library/_utils/content-organization";
import { contentSeenBy } from "../../_utils/team-only";
import { defineCapability } from "../define-capability";

export const getChapterMap = defineCapability({
  command: "chapter map",
  description:
    "The map of a chapter, which people see after finishing it: its words, branch by branch. Many chapters have none, since it's drawn when someone asks.",
  effect: "read",
  input: z.strictObject({ chapterId: uuidSchema() }),
  name: "get_chapter_map",
  output: z.object({
    hasPicture: z.boolean(),
    id: uuidSchema().meta({ description: "The ChapterMindMap id" }),
    structure: mindMapStructureSchema,
  }),
  path: "/chapters/{chapterId}/map",
  role: "member",
  run: async (actor, { chapterId }) => {
    const map = await prisma.chapterMindMap.findFirst({
      where: {
        chapter: {
          ...chaptersOwnedBy(actor.organizationId),
          ownerId: null,
          ...contentSeenBy(actor),
        },
        chapterId,
      },
    });

    const structure = mindMapStructureSchema.safeParse(map?.structure);

    return map && structure.success
      ? {
          data: { hasPicture: map.imageUrl !== null, id: map.id, structure: structure.data },
          status: "ok",
        }
      : { message: "That chapter has no map yet, or isn't yours.", status: "notFound" };
  },
  summary: "One chapter's map",
  title: "Chapter map",
});

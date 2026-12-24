import "server-only";
import { prisma } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type LawCard } from "../../requirements/requirement-contract";
import { systemDb } from "../access/system-db";
import { getEdition } from "../trainings/get-edition";
import { findVisitorPlace } from "./visitor";

export type OurLesson = { id: string | null; minutes: number; title: string };

/**
 * In the reader's language when the course has one. Anybody may read them, with an account or not
 * (`openTriedLesson`). Null for a law with no course of ours yet.
 */
export async function listOurLessons({
  cardId,
  locale,
}: {
  cardId: LawCard["id"];
  locale: SupportedLocale;
}): Promise<OurLesson[] | null> {
  const organizationId = await findVisitorPlace();

  const training = organizationId
    ? await systemDb(prisma, organizationId).teamsTraining.findFirst({
        where: { cardId, state: "ready" },
      })
    : null;

  const edition =
    training && organizationId
      ? await getEdition({ language: locale, organizationId, trainingId: training.id })
      : null;

  return edition && edition.lessons.length > 0
    ? edition.lessons.map(({ id, isWritten, minutes, title }) => ({
        id: isWritten ? id : null,
        minutes,
        title,
      }))
    : null;
}

import "server-only";
import { db } from "@zoonk/db";
import { writeLessonPictures } from "@zoonk/db/seed";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { getLawPicture } from "../../requirements/law-pictures";
import { lawCards, requirements } from "../../requirements/requirements";
import { seedClinicaIpe } from "./clinica-ipe";
import { seedFinchHome } from "./finch-home";

/**
 * A company that's there already stays as it was left, so seeding again never undoes what somebody did in it:
 * delete its organization to have it back as new.
 */
export async function seedTeams(now: Date): Promise<void> {
  await writeLessonPictures({
    db,
    named: [
      ...lawCards.map((card) => getLawPicture(card)),
      ...requirements.flatMap(({ lessons }) => lessons.map(({ picture }) => picture)),
      "exam paper",
      ...READY_SITUATIONS.map(({ picture }) => picture),
    ],
  });

  await seedFinchHome(now);
  await seedClinicaIpe(now);
}

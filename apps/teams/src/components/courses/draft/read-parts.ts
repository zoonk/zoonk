import { type SeenTraining } from "@/components/courses/seen-training";
import { getSituations } from "@/lib/my-practice";
import { getDocuments, getLessonsToAdd, getPoints, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { listToAdd } from "../list-to-add";

/** What whoever writes a course needs to change it or settle what's open in it. */
export async function readParts(company: string, training: SeenTraining) {
  const trainingId = training.id;

  const [cost, situations, documents, points] = await Promise.all([
    getWritingCost({ company, trainingId }).then(readyOrMissing),
    getSituations(company).then(readyOrMissing),
    getDocuments(company).then(readyOrMissing),
    training.left.openPoints > 0
      ? getPoints({ company, trainingId }).then((seen) => readyOrMissing(seen).points)
      : [],
  ]);

  const pointIds = listToAdd(points).map(({ id }) => id);

  return {
    cost,
    points,
    signable: documents.filter(({ isWhole }) => isWhole).map(({ id, title }) => ({ id, title })),
    situations,
    toWrite: pointIds.length > 0 ? await getLessonsToAdd({ company, pointIds, trainingId }) : null,
  };
}

import { getDocuments, getTrainings } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type Shelved } from "./courses-page";
import { DocumentShelf } from "./document-shelf";

export async function OurDocuments({ company, isClosed, tabs }: Shelved) {
  const [documents, trainings] = await Promise.all([
    getDocuments(company).then(readyOrMissing),
    getTrainings(company).then(readyOrMissing),
  ]);

  const trainingOf = new Map(trainings.map((training) => [training.id, training]));

  return (
    <>
      {tabs}
      <DocumentShelf
        canAdd={!isClosed}
        company={company}
        documents={documents.map((document) => {
          const itsCourses = document.courses.flatMap(({ id }) => trainingOf.get(id) ?? []);

          return {
            ...document,
            isChanged: itsCourses.some(({ open, state }) => state === "ready" && open > 0),
            picture: itsCourses.find(({ picture }) => picture !== null)?.picture ?? null,
          };
        })}
      />
    </>
  );
}

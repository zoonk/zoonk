import { z } from "zod";
import { type Curriculum, type CurriculumItem } from "../curriculum";
import lists from "./saeb-2001.json" with { type: "json" };

const askSchema = z.strictObject({
  code: z.string(),
  covers: z.array(z.string()),
  name: z.string(),
  picture: z.string(),
  text: z.string(),
});

const topicSchema = z.strictObject({ descriptors: z.array(askSchema), name: z.string() });

/** One list for each grade and subject the exam asks, as Inep prints them. Its codes start over in each. */
const listsSchema = z.array(
  z.strictObject({ grade: z.string(), subject: z.string(), topics: z.array(topicSchema) }),
);

export const SAEB = "saeb-2001";

/** Each code was tied by hand to the BNCC's: those whose own question would answer it, up to that grade. */
export function readSaeb(): Curriculum {
  const items = listsSchema.parse(lists).flatMap(({ grade, subject, topics }) =>
    topics.flatMap(({ descriptors, name }, index): Omit<CurriculumItem, "order">[] => {
      const topic = `${SAEB}:${subject}:${grade}:${index + 1}`;

      const shared = {
        grades: [grade],
        otherCodes: [],
        replacedBy: null,
        shortTitle: null,
        subjects: [subject],
        teachable: false,
      };

      return [
        { ...shared, code: null, id: topic, kind: "tópico", parent: null, text: name },
        ...descriptors.map(({ name: shortTitle, ...descriptor }) => ({
          ...shared,
          ...descriptor,
          id: `${SAEB}:${subject}:${grade}:${descriptor.code}`,
          kind: "descritor",
          parent: topic,
          shortTitle,
        })),
      ];
    }),
  );

  return {
    framework: {
      credit: "Matrizes de Referência do Saeb, Inep.",
      id: SAEB,
      isExam: true,
      language: "pt",
      license: null,
      name: "Saeb",
      place: "BR",
      publisher: "Inep",
      source:
        "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/saeb/matrizes-e-escalas",
      textUse: "show",
      validFrom: null,
      validTo: null,
      version: "2001",
    },
    items: items.map((item, order) => ({ ...item, order })),
  };
}

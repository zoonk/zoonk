import { z } from "zod";
import { type StoredChange } from "../../../content-fixes/contract";
import { type ReviewItem, type ReviewPart } from "./review-item";
import { type ReviewNames } from "./review-names";
import { screenItem } from "./review-screens";

function said(after: string, part: ReviewPart | null = null): ReviewItem {
  return { after, before: null, kind: "field", part };
}

/** Ids of ours that say where it goes, which `besideItem` tells by name. */
const ownIds = {
  itemId: z.string().optional(),
  language: z.string().optional(),
  lessonId: z.string().optional(),
  stepId: z.string().optional(),
};

/** Strict, so a field added to one of these fails here until the approver sees it. */
const createdParts = {
  AnswerExplanation: z.strictObject({ ...ownIds, answer: z.string(), explanation: z.string() }),
  BrandTopic: z.strictObject({
    courses: z.array(z.object({ id: z.string() })),
    names: z.record(z.string(), z.string()),
  }),
  Item: z.strictObject({
    content: z.json(),
    lessonId: z.string(),
    originId: z.string().optional(),
    /** `content` as practice keeps it. */
    question: z.unknown(),
    skillId: z.string(),
  }),
  ProductUse: z.strictObject({
    productId: z.string(),
    topicId: z.string().nullable(),
    words: z.record(z.string(), z.strictObject({ line: z.string().nullable(), title: z.string() })),
  }),
  TutorSharedAnswer: z.strictObject({ ...ownIds, answer: z.string(), suggestion: z.string() }),
};

/** Something added beside a lesson's screens, or to the page; null for what has a title of its own. */
export function createdPart(
  change: Extract<StoredChange, { op: "create" }>,
  names: ReviewNames,
): ReviewItem[] | null {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Everything else is told by its fields.
  switch (change.model) {
    case "AnswerExplanation": {
      const { answer, explanation } = createdParts.AnswerExplanation.parse(change.row);
      return [{ change: "created", kind: "presence" }, said(answer), said(explanation)];
    }
    case "BrandTopic": {
      const { courses, names: topic } = createdParts.BrandTopic.parse(change.row);

      return [
        { change: "created", kind: "presence" },
        ...Object.values(topic).map((name) => said(name, "brandTopic")),
        ...courses.map(({ id }) => said(names.titles.get(id) ?? "", "course")),
      ];
    }
    case "ProductUse": {
      const { productId, topicId, words } = createdParts.ProductUse.parse(change.row);
      const [product, topic] = [names.titles.get(productId), names.titles.get(topicId ?? "")];

      return [
        { change: "created", kind: "presence" },
        ...(product ? [said(product, "product")] : []),
        ...(topic ? [said(topic, "brandTopic")] : []),
        ...Object.values(words).flatMap(({ line, title }) => [
          said(title, "title"),
          ...(line ? [said(line, "line")] : []),
        ]),
      ];
    }
    case "TutorSharedAnswer": {
      const { answer, suggestion } = createdParts.TutorSharedAnswer.parse(change.row);

      return [
        { change: "created", kind: "presence" },
        said(suggestion, "suggestion"),
        said(answer),
      ];
    }
    case "Item":
      return [
        { change: "created", kind: "presence" },
        screenItem({
          after: createdParts.Item.parse(change.row).content,
          before: null,
          names,
          pictures: { after: null, before: null },
          position: 1,
        }),
      ];
    default:
      return null;
  }
}

import "server-only";
import { answerFromMaterial } from "@zoonk/ai/tasks/material/answer-from-material";
import { prisma } from "@zoonk/db";
import { after } from "next/server";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { type UsageDecision } from "../../entitlements/contract";
import { runMetered } from "../../entitlements/run-metered";
import { type LearnerScope, getLearnerScope } from "../../learner/_utils/learner-scope";
import {
  type MaterialPage,
  findMaterialPage,
  formatMaterialPages,
  selectMaterialPages,
  toMaterialPages,
} from "./material-pages";
import {
  type MaterialCitation,
  type MaterialQuestionAnswer,
  type MaterialQuestionInput,
} from "./material-question-contract";
import { findOwnSources } from "./own-sources";
import { materialSourceFields, toReadableMaterial } from "./readable-material";

export type MaterialQuestionResult =
  | { answer: MaterialQuestionAnswer; status: "answered" }
  | { status: "notFound" }
  | { status: "materialReading" }
  | Exclude<UsageDecision, { status: "allowed" }>;

async function findOwnMaterial({ sourceIds, ...learner }: LearnerScope & { sourceIds: string[] }) {
  const { resolved } = await findOwnSources({ ...learner, sourceIds });

  const sources = await prisma.source.findMany({
    select: materialSourceFields,
    where: { id: { in: resolved } },
  });

  return resolved.flatMap((sourceId) => sources.find((source) => source.id === sourceId) ?? []);
}

function toCitations({
  pages,
  refs,
}: {
  pages: readonly MaterialPage[];
  refs: readonly string[];
}): MaterialCitation[] {
  return refs.flatMap((ref) => {
    const page = findMaterialPage({ pages, ref });
    return page ? [{ page: page.page, title: page.title, unit: page.unit }] : [];
  });
}

export async function answerMaterialQuestion(
  input: MaterialQuestionInput,
): Promise<MaterialQuestionResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const { userId } = learner;
  const sources = await findOwnMaterial({ ...learner, sourceIds: input.sourceIds });

  if (sources.some((source) => source.readState === "owed")) {
    return { status: "materialReading" };
  }

  const material = toReadableMaterial(sources);

  if (material.length === 0) {
    return { status: "notFound" };
  }

  const result = await runMetered({
    kind: "tutorMessage",
    run: async () => {
      const pages = selectMaterialPages({
        pages: toMaterialPages(material),
        query: input.question,
      });

      after(() =>
        trackLearnerEvents({
          events: [{ name: "Tutor Asked", properties: { scope: "material" } }],
          userId,
        }),
      );

      const { data } = await answerFromMaterial({
        analytics: { contentScope: "personal", distinctId: userId },
        language: input.language,
        material: formatMaterialPages(pages),
        question: input.question,
      });

      return { data, pages };
    },
  });

  if (result.status !== "ready") {
    return result;
  }

  const { data, pages } = result.value;
  const citations = toCitations({ pages, refs: data.refs });

  return {
    answer: { answer: data.answer, citations, found: data.found && citations.length > 0 },
    status: "answered",
  };
}

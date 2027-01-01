import { type TransactionClient, tables } from "../../../index";
import { SEED_LANGUAGES, t } from "../../_utils/localize";
import { SEED_PROVENANCE } from "../../_utils/provenance";
import { seedId } from "../../_utils/seed-id";
import { libraryIds } from "../library-ids";

const SLUG = t("enem", "enem-pt");

const DESCRIPTION = t(
  "Brazil's national high school exam: four areas of 45 questions each and an essay, over two Sundays.",
  "O Exame Nacional do Ensino Médio: quatro áreas com 45 questões cada e uma redação, em dois domingos.",
);

const LANDING_PAGE = {
  audience: [
    t("High school students taking ENEM", "Estudantes do ensino médio que vão fazer o ENEM"),
    t("People back at school for a degree", "Quem voltou a estudar para entrar na faculdade"),
    t("Anyone retaking ENEM", "Quem vai fazer o ENEM de novo"),
  ],
  outcomes: [
    t("Solve percentage problems with confidence", "Resolver questões de porcentagem"),
    t("Read charts, maps and short texts", "Interpretar gráficos, mapas e textos curtos"),
    t(
      "Explain energy, circuits and food chains",
      "Explicar energia, circuitos e cadeias alimentares",
    ),
    t("Plan an essay with a clear proposal", "Planejar uma redação com proposta clara"),
  ],
  search: {
    description: t(
      "Prepare for ENEM with short lessons on math, science, reading and the essay, and a study plan that starts from what you already know.",
      "Prepare-se para o ENEM com aulas curtas de matemática, ciências, leitura e redação, em um plano de estudos que parte do que você já sabe.",
    ),
    title: t("Online ENEM Prep Course", "Curso Preparatório Online para o ENEM"),
  },
  valueProposition: t(
    "Answer ENEM's questions, read its texts and data, and write a clear essay.",
    "Resolver questões do ENEM, interpretar textos e dados e escrever uma redação clara.",
  ),
};

/** Written after the courses: a database from before the page existed still has its address on one. */
export async function writeEnemPage(
  db: TransactionClient,
  {
    createdAt,
    examId,
    organizationId,
  }: { createdAt: Date; examId: string; organizationId: string },
) {
  const familyId = seedId("family:enem-page");

  await db.insert(tables.courseFamilies).values({ id: familyId }).onConflictDoNothing();

  await Promise.all(
    SEED_LANGUAGES.map(async (language) => {
      const id = libraryIds.course("enem-page", language);

      const data = {
        createdAt,
        description: DESCRIPTION.in(language),
        detailsRunId: SEED_PROVENANCE.runId,
        examId,
        familyId,
        format: "exam" as const,
        imageUrl: "/catalog/chapters/exams.webp",
        isPublished: true,
        landingPage: {
          audience: LANDING_PAGE.audience.map((line) => line.in(language)),
          outcomes: LANDING_PAGE.outcomes.map((line) => line.in(language)),
          search: {
            description: LANDING_PAGE.search.description.in(language),
            title: LANDING_PAGE.search.title.in(language),
          },
          valueProposition: LANDING_PAGE.valueProposition.in(language),
        },
        language,
        normalizedTitle: "enem",
        organizationId,
        outlineStatus: "completed" as const,
        slug: SLUG.in(language),
        title: "ENEM",
        visibility: "public" as const,
      };

      await db
        .insert(tables.courses)
        .values({ id, ...data })
        .onConflictDoUpdate({ set: data, target: tables.courses.id });

      await db
        .insert(tables.courseCategories)
        .values({ category: "exams", courseId: id })
        .onConflictDoNothing();
    }),
  );
}

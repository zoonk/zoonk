import "server-only";
import { prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { goldenSituations } from "../library/simulations/situation-fixtures";
import { type Situation } from "../library/steps/contract/simulation-content";

type SeedScreen = { content: object; kind: "explanation" | "simulation" };

const screen = (situation: Situation, kind: "run" | "wayBack"): SeedScreen => ({
  content: { screen: { kind }, situation },
  kind: "simulation",
});

const explanation = (title: string, text: string): SeedScreen => ({
  content: { text, title },
  kind: "explanation",
});

const { atomicLight, casaAbril, parcelamento } = goldenSituations;

const SITUATION_LESSONS = [
  {
    description: "Uma compra parcelada num mês apertado, decidida e refeita.",
    key: "situation-parcelamento",
    language: "pt",
    steps: [
      explanation(
        "Parcelar é pagar em partes",
        "Parcelar é pagar uma compra em partes iguais, uma por mês. A máquina de lavar custa R$ 480: em 6x, são 6 parcelas de R$ 80.",
      ),
      explanation(
        "O que sobra em cada mês",
        "**Livre por mês** é o que sobra do salário depois das contas fixas. Muda de um mês para o outro. A parcela sai todo mês, inclusive nos meses em que sobra menos.",
      ),
      screen(parcelamento, "run"),
      explanation(
        "Reserva",
        "Uma parcela fixa pesa mais no mês em que sobra menos. Guardar no começo cobre o mês em que a parcela pesa mais. Esse dinheiro guardado é uma **reserva**.",
      ),
      screen(parcelamento, "wayBack"),
      {
        content: { screen: { kind: "rule", slot: "reserveRule" }, situation: parcelamento },
        kind: "simulation",
      },
      {
        content: { screen: { kind: "twist", twist: "twelve" }, situation: parcelamento },
        kind: "simulation",
      },
    ] satisfies SeedScreen[],
    title: "Parcelamento e orçamento futuro",
  },
  {
    description: "Um gasto a mais num mês com parcela, decidido e refeito.",
    key: "situation-casa-abril",
    language: "pt",
    steps: [
      explanation(
        "Abril em casa",
        "Em abril sobram **R$ 100 livres** do salário. Se a máquina de lavar foi parcelada, a parcela de R$ 80 continua saindo. O que você guardou antes continua guardado e cobre um mês em que falta dinheiro.",
      ),
      explanation(
        "Um gasto a mais",
        "A parcela continua saindo todo mês, junto com qualquer outro gasto. A Carla chamou para uma pizza: a grande custa R$ 30 e a média, R$ 20.",
      ),
      screen(casaAbril, "run"),
      explanation(
        "O que cabe no mês",
        "Cabe o gasto que não passa do que sobra no mês. Com a parcela, sobram R$ 20 em abril: a média cabe, e a grande só cabe com dinheiro guardado.",
      ),
      screen(casaAbril, "wayBack"),
      {
        content: { screen: { kind: "twist", twist: "promo" }, situation: casaAbril },
        kind: "simulation",
      },
    ] satisfies SeedScreen[],
    title: "Um gasto a mais no mês",
  },
  {
    description:
      "Pick a lamp for a gas, see whether its atoms take the light in, and change one thing.",
    key: "situation-atomic-light",
    language: "en",
    steps: [
      explanation(
        "Atoms have energy levels",
        "An electron in an atom can only sit on certain energy levels. The difference between two levels is a **gap**. Sodium's gap is 2.1 eV.",
      ),
      explanation(
        "A photon's energy is its color",
        "Light comes in photons. Each color carries one energy: red photons carry 1.9 eV, yellow 2.1 eV and blue 2.6 eV. A brighter lamp sends more photons, each with the same energy.",
      ),
      screen(atomicLight, "run"),
      explanation(
        "Only a matching photon is taken in",
        "An atom takes in a photon only when its energy matches a gap between two levels. An excited atom gives the energy back as a photon of the same energy, in any direction.",
      ),
      screen(atomicLight, "wayBack"),
      {
        content: { screen: { kind: "twist", twist: "blueGas" }, situation: atomicLight },
        kind: "simulation",
      },
    ] satisfies SeedScreen[],
    title: "What if? Atomic energy states and light",
  },
] as const;

const PROVENANCE = { model: "seed", promptVersion: "seed", runId: "seed-situations" };

/** Seed tooling only: a walk opens them at /learn/{id}. */
export async function writeSituationLessons(): Promise<Record<string, string>> {
  const written = await Promise.all(
    SITUATION_LESSONS.map(async (lesson) => {
      const data = {
        contentStatus: "completed" as const,
        description: lesson.description,
        estimatedMinutes: 5,
        level: "beginner" as const,
        normalizedTitle: normalizeString(lesson.title),
        slug: lesson.key,
        specStatus: "completed" as const,
        title: lesson.title,
        ...PROVENANCE,
      };

      const row = await prisma.lesson.upsert({
        create: { ...data, identityKey: lesson.key, language: lesson.language },
        update: data,
        where: { languageIdentity: { identityKey: lesson.key, language: lesson.language } },
      });

      await prisma.$transaction([
        prisma.step.deleteMany({ where: { lessonId: row.id } }),
        prisma.step.createMany({
          data: lesson.steps.map((step, position) => ({
            content: step.content,
            kind: step.kind,
            lessonId: row.id,
            position,
            ...PROVENANCE,
          })),
        }),
      ]);

      return [lesson.key, row.id] as const;
    }),
  );

  return Object.fromEntries(written);
}

import "server-only";
import { tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { workInSchool } from "../access/work-in-school";
import { toJson } from "../work/to-json";
import {
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

/** What classes do on paper a few times a month, by subject. */
const TASKS: Partial<Record<string, readonly string[]>> = {
  math: [
    "O caminho da escola em metros",
    "Troco da feira",
    "Mosaico de triângulos",
    "Gráfico da chuva",
    "Receita para o dobro de pessoas",
    "Planta do meu quarto",
    "Medidas da quadra",
    "Calendário do mês",
  ],
  portuguese: [
    "Bilhete para a vizinha",
    "Resumo do conto",
    "Notícia da rua",
    "Entrevista em casa",
    "Regras de um jogo",
    "Final novo para a fábula",
    "Cartaz da feira do livro",
    "Diário de uma semana",
  ],
  science: [
    "Sombra ao meio-dia",
    "Folhas do quintal",
    "Lixo de um dia",
    "Ciclo da água em desenho",
    "Semente no algodão",
    "Animais da praça",
    "Mapa do vento",
    "Cadeia alimentar do rio",
  ],
};

/** They write and read by themselves from here on. */
const FIRST_GRADE = 4;

const DAYS_BETWEEN = 5;
const FIRST_DAYS_AGO = 2;

const PERCENT = 100;
const FEWEST = 62;
const SPREAD = 34;

/** A number from 0 to 99 that's always the same for the same words. */
const pick = (...parts: string[]) => Number.parseInt(seededId(...parts).slice(0, 6), 16) % PERCENT;

/**
 * Work nobody grades, over the last months: each school's grade has its own share of students who do it, so Results
 * has use to show beside what they learn.
 */
export async function seedHandIns({ classes, key, staff }: SeededSchool): Promise<void> {
  const teacherId = seededPersonId(key, staff[0]?.name ?? ["", ""]);

  const older = classes.filter(({ grade }) => Number(grade) >= FIRST_GRADE);

  const given = older.flatMap(({ grade, name: className, students, subjects }) =>
    subjects.flatMap((subject) =>
      (TASKS[subject] ?? []).map((title, index) => {
        const id = seededId(key, "hand-in", className, subject, title);
        const daysAgo = FIRST_DAYS_AGO + index * DAYS_BETWEEN;
        const share = FEWEST + (pick(key, grade, subject) / PERCENT) * SPREAD;
        const classId = seededClassId(key, className);
        const createdAt = new Date(Date.now() - daysAgo * MS_PER_DAY);

        return {
          assignment: {
            classId,
            classSubjectId: seededSubjectId(key, { name: className, subject }),
            content: toJson({ accepts: ["photo"], prompt: title }),
            createdAt,
            givenById: teacherId,
            id,
            kind: "file" as const,
            title,
          },
          works: students
            .filter((name) => pick(id, ...name) < share)
            .map((name) => ({
              assignmentId: id,
              classId,
              enrollmentId: seededEnrollmentId(key, name),
              finishedAt: new Date(createdAt.getTime() + MS_PER_HOUR),
              id: seededId(id, ...name),
              personId: seededPersonId(key, name),
              startedAt: createdAt,
              state: "finished" as const,
            })),
        };
      }),
    ),
  );

  const works = given.flatMap((one) => one.works);

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    if (given.length > 0) {
      await db
        .insert(tables.assignments)
        .values(given.map(({ assignment }) => assignment))
        .onConflictDoNothing();
    }

    if (works.length > 0) {
      await db.insert(tables.works).values(works).onConflictDoNothing();
    }
  });
}

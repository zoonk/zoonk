import { ClassDiary } from "../documents/class-diary";
import { BRAZIL_SCHOOL, type Sample } from "./schools";

const NAMES = [
  "Ana Beatriz Conceição Araújo",
  "Arthur Lima",
  "Bento Farias",
  "Caio Nogueira",
  "Cecília Prado",
  "Davi Teles",
  "Elisa Monteiro",
  "Enzo Cardoso",
  "Flora Assis",
  "Gael Pimentel",
  "Heitor Brandão",
  "Helena Vaz",
  "Ísis Rocha",
  "João Miguel Sampaio",
  "Lara Peixoto",
  "Lia Dourado",
  "Lorena Castilho",
  "Luan Barreto",
  "Maria Eduarda dos Santos Albuquerque",
  "Miguel Teixeira",
  "Nina Falcão",
  "Otávio Siqueira",
  "Pedro Henrique Moura",
  "Rafaela Couto",
  "Ravi Guimarães",
  "Sofia Bittencourt",
  "Tainá Ferraz",
  "Theo Macedo",
  "Valentina Queiroz",
  "Vicente Amaral",
  "Yasmin Leal",
  "Zeca Portela",
];

const FEBRUARY = "9 10 11 12 13 18 19 20 23 24 25 26 27".split(" ");
const MARCH = "2 3 4 5 6 9 10 11 12 13 16 16 17 18 19 20 23 24 25 26 27 30 30 31".split(" ");

/** `_` is a lesson nobody took attendance in. The last one came in the second week. */
const IN_FEBRUARY = [
  "P P P P P P P _ P P P P P",
  "P P P F P P P _ P P P P P",
  "P P P P P P P _ P FJ P P P",
  "– – – – – P P _ P P P P P",
];

const IN_MARCH = [
  "P P P P P P P _ P P P P P P P P P P P P P P P P",
  "P F P P P P P _ P P F F P P P P P P P P P P P P",
  "P P P P P P P _ P P P P P FJ P P P P P P P P P P",
  "P P P P P P P _ P P P P P P P P P P P P F P P P",
];

const MARKS = [
  { cells: ["5,5", "6,0", "9,0"], result: "6,5" },
  { cells: ["8,5", "9,0", "10,0"], result: "9,0" },
  { cells: ["7,0", "–", "9,0"], result: "7,7" },
];

const TAUGHT = [
  { code: "EF06MA07", days: FEBRUARY, month: "fev.", title: "Compreender e comparar frações" },
  { code: "EF06MA09", days: MARCH, month: "mar.", title: "Calcular a fração de uma quantidade" },
];

const NOT_WRITTEN = "20 de fev.";

function countMissed(cells: readonly string[]): number {
  return cells.filter((cell) => cell.startsWith("F")).length;
}

const STUDENTS = NAMES.map((name, index) => {
  const [february = [], march = []] = [IN_FEBRUARY, IN_MARCH].map((rows) =>
    (rows[index % rows.length] ?? "").split(" ").map((cell) => cell.replace("_", "")),
  );

  return { february, march, name, number: index + 1 };
});

function toTimes(days: readonly string[]) {
  return days.map((day, index) => {
    const isTwice = days.indexOf(day) !== days.lastIndexOf(day);
    return { day, nth: isTwice ? index - days.indexOf(day) + 1 : null };
  });
}

/** The most a page has to hold: 32 names, a month of 24 lessons, and a line nobody wrote. */
export const classDiaryBrazil: Sample = {
  items: [
    {
      content: (
        <ClassDiary
          certifies={null}
          credits={[]}
          details={["6º ano · 6º A", "1º bimestre, 2026"]}
          id="diary"
          lang="pt-BR"
          legend={[
            { code: "P", label: "Presente" },
            { code: "F", label: "Falta" },
            { code: "FJ", label: "Falta justificada" },
            { code: "–", label: "Fora da turma" },
          ]}
          marks={[
            {
              columns: [
                { title: "Prova de frações", weight: "× 2" },
                { title: "Trabalho: a feira", weight: "× 1" },
                { title: "Tarefas", weight: "× 1" },
              ],
              comments: [],
              legend: [],
              rows: STUDENTS.map(({ name, number }, index) => ({
                name,
                number,
                ...(MARKS[index % MARKS.length] ?? { cells: [], result: "" }),
              })),
              subject: "Matemática",
            },
          ]}
          months={[
            {
              name: "fevereiro de 2026",
              rows: STUDENTS.map(({ february, name, number }) => ({
                cells: february,
                missed: countMissed(february),
                missedInTerm: null,
                name,
                number,
              })),
              times: toTimes(FEBRUARY),
            },
            {
              name: "março de 2026",
              rows: STUDENTS.map(({ february, march, name, number }) => ({
                cells: march,
                missed: countMissed(march),
                missedInTerm: countMissed([...february, ...march]),
                name,
                number,
              })),
              times: toTimes(MARCH),
            },
          ]}
          paper="a4"
          school={BRAZIL_SCHOOL}
          signatures={["Marina Alves, Docente", "Direção", "Data"]}
          subjects="Matemática"
          taught={TAUGHT.flatMap(({ code, days, month, title }) =>
            days
              .map((day) => `${day} de ${month}`)
              .map((day) => ({
                day,
                items: day === NOT_WRITTEN ? [] : [{ code, title }],
                note: null,
                subject: null,
              })),
          )}
          term="1º bimestre"
          title="Diário de classe"
          words={{
            absences: "Faltas",
            attendance: "Frequência",
            date: "Data",
            marks: "Notas",
            result: "Resultado",
            subject: "Componente",
            taught: "Conteúdo",
          }}
        />
      ),
      id: "diary",
    },
  ],
  lang: "pt-BR",
  name: "5-class-diary-brazil",
  title: "Diário de classe, 6º A",
};

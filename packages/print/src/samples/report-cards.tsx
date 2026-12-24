import { ReportCard } from "../documents/report-card";
import { type PrintItem } from "../server/print-set";
import { BRAZIL_SCHOOL, type Sample, US_SCHOOL } from "./schools";

const SUBJECTS_IN_PORTUGUESE = [
  ["Língua Portuguesa", "9,0", "8,5", "9,0", "8,8", "2"],
  ["Matemática", "7,5", "8,0", "8,5", "8,0", "2"],
  ["Ciências", "8,0", "7,0", "7,5", "7,5", "3"],
  ["História", "8,5", "8,0", "9,0", "8,5", "1"],
  ["Geografia", "7,0", "7,5", "8,0", "7,5", "0"],
  ["Arte", "10,0", "9,5", "9,5", "9,7", "0"],
  ["Educação Física", "9,0", "9,0", "10,0", "9,3", "4"],
  ["Língua Inglesa", "6,5", "7,0", "7,5", "7,0", "1"],
  ["Computação", "9,5", "9,0", "9,5", "9,3", "0"],
];

function brazilReportCard({ id, student }: { id: string; student: string }): PrintItem {
  return {
    content: (
      <ReportCard
        columns={[
          { label: "Disciplina" },
          { label: "1º tri" },
          { label: "2º tri" },
          { label: "3º tri" },
          { isResult: true, label: "Média" },
          { label: "Faltas" },
        ]}
        comments={[
          {
            from: "Professora Marta Iguaçu",
            text: "Explica bem como pensou e ajuda os colegas. O próximo passo é ler problemas de dois passos com calma, um dado de cada vez.",
          },
        ]}
        details={["6º ano A", "Boletim 2027"]}
        facts={[
          { label: "Presença", value: "97%" },
          { label: "Média para passar", value: "6,0" },
          { label: "Situação", value: "Aprovada" },
        ]}
        id={id}
        lang="pt-BR"
        paper="a4"
        rows={SUBJECTS_IN_PORTUGUESE.map(([label = "", ...values]) => ({ label, values }))}
        school={BRAZIL_SCHOOL}
        signatures={["Direção", "Responsável"]}
        skillColumns={[]}
        skillKey={[]}
        skills={[]}
        student={student}
      />
    ),
    id,
  };
}

export const reportCardBrazil: Sample = {
  items: [brazilReportCard({ id: "ana", student: "Ana Beatriz Conceição Araújo" })],
  lang: "pt-BR",
  name: "4-report-card-brazil",
  title: "Boletim de Ana Beatriz Conceição Araújo",
};

export const reportCardUs: Sample = {
  items: [
    {
      content: (
        <ReportCard
          columns={[{ label: "Subject" }, { label: "Percent" }, { isResult: true, label: "Grade" }]}
          comments={[
            {
              from: "Ms. Lindqvist",
              text: "Ava explains her steps out loud and helps her table. Next: percent problems with two steps.",
            },
          ]}
          details={["Grade 6", "Term 2, 2027"]}
          facts={[
            { label: "Days absent", value: "2" },
            { label: "Days late", value: "1" },
          ]}
          id="ava"
          lang="en"
          paper="letter"
          rows={[
            { label: "Mathematics", values: ["86", "B"] },
            { label: "English language arts", values: ["94", "A"] },
            { label: "Science", values: ["86", "B"] },
            { label: "Social studies", values: ["91", "A−"] },
            { label: "Physical education", values: ["98", "A+"] },
            { label: "Music", values: ["89", "B+"] },
          ]}
          school={US_SCHOOL}
          signatures={["Teacher", "Parent or guardian"]}
          skillColumns={[]}
          skillKey={[]}
          skills={[]}
          student="Ava Brookhollow"
        />
      ),
      id: "ava",
    },
  ],
  lang: "en",
  name: "4-report-card-us",
  title: "Ava Brookhollow, report card",
};

export const reportCardBySkill: Sample = {
  items: [
    {
      content: (
        <ReportCard
          columns={[{ label: "Subject" }]}
          comments={[
            {
              from: "Mathematics",
              text: "Theo explains how he counted and tries a second way when the first one fails.",
            },
          ]}
          details={["Report card · Term 2", "Grade 2 · 2B"]}
          facts={[{ label: "Attendance", value: "96%" }]}
          id="theo"
          lang="en"
          paper="letter"
          rows={[]}
          school={US_SCHOOL}
          signatures={["Principal", "Parent or guardian"]}
          skillColumns={["Term 1", "Term 2"]}
          skillKey={[
            { code: "E", label: "Excellent" },
            { code: "S", label: "Satisfactory" },
            { code: "N", label: "Needs improvement" },
            { code: "U", label: "Unsatisfactory" },
          ]}
          skills={[
            {
              heading: "Mathematics",
              rows: [
                { label: "Adds and subtracts within 100", values: ["Developing", "Proficient"] },
                { label: "Counts by fives, tens and hundreds", values: ["Proficient", "Advanced"] },
                {
                  label: "Measures with a ruler and compares lengths",
                  values: ["–", "Developing"],
                },
              ],
            },
            {
              heading: "English language arts",
              rows: [
                {
                  label: "Asks and answers questions about a story",
                  values: ["Developing", "Proficient"],
                },
                { label: "Reads words with two syllables", values: ["Beginning", "Developing"] },
              ],
            },
            {
              heading: "Habits of work",
              rows: [
                { label: "Works well with others", values: ["S", "E"] },
                { label: "Finishes what was started", values: ["N", "S"] },
              ],
            },
          ]}
          student="Theo Marsh"
        />
      ),
      id: "theo",
    },
  ],
  lang: "en",
  name: "4-report-card-by-skill",
  title: "Theo Marsh, report card",
};

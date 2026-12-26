import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";

const LAW: LawWithoutCourse["texts"][number] = {
  id: "codigo-do-trabalho-131",
  name: "Código do Trabalho",
  readOn: "2026-12-26",
  title: "Código do Trabalho, artigo 131.º, Formação contínua",
  url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?artigo_id=1047A0131&nid=1047&tabela=leis",
};

const source = (article: string) => ({ article, text: LAW.id });

export const ptYearlyTraining: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("artigos 131.º e 133.º")],
      id: "hours",
      words: {
        en: "40 hours a year for each person, on something close to their work",
        pt: "40 horas por ano para cada pessoa, sobre algo próximo do seu trabalho",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [source("artigo 131.º, n.º 5")],
      id: "share",
      todo: {
        en: "Train at least 1 in 10 people this year",
        pt: "Formar pelo menos 1 em cada 10 pessoas este ano",
      },
      words: {
        en: "Training for at least 10% of your people every year",
        pt: "Formação para pelo menos 10% das pessoas em cada ano",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          from: [source("artigo 131.º, n.º 2")],
          kind: "says",
          months: 12,
          words: {
            en: "Every year. The hours can be brought forward or put off by up to 2 years.",
            pt: "Todos os anos. As horas podem ser antecipadas ou adiadas até 2 anos.",
          },
        },
      ],
      first: [{ kind: "notRead" }],
      from: [source("artigo 131.º")],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ from: [source("artigo 131.º, n.º 2")], kind: "says", minutes: 2400 }],
      reaches: [],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody", pt: "Todas as pessoas" },
    },
  ],
  id: "pt-yearly-training",
  languages: ["pt"],
  name: { en: "40 hours of training a year", pt: "40 horas de formação por ano" },
  online: [{ kind: "notRead" }],
  places: [{ country: "PT" }],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: [],
        from: [source("artigos 131.º e 133.º")],
        kind: "says",
        words: {
          en: "Training counts when it ends in a certificate and goes in the person’s skills record, and only some may give it: the company itself, a certified school or a recognized one.",
          pt: "A formação conta quando dá um certificado e fica na caderneta de competências da pessoa, e só alguns a podem dar: a própria empresa, uma entidade certificada ou uma escola reconhecida.",
        },
      },
    ],
  },
  subject: "yearlyTraining",
  texts: [LAW],
  who: {
    from: [source("artigo 131.º")],
    words: {
      en: "Every company in Portugal, of any size.",
      pt: "Todas as empresas em Portugal, de qualquer tamanho.",
    },
  },
});

import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import {
  PORTUGAL_LABOR_CODE,
  PORTUGAL_LABOR_CODE_HOURS,
  PORTUGAL_RGPC,
  PORTUGAL_TRAINING_NOTE,
} from "./texts";

const source = (article: string) => ({ article, text: PORTUGAL_LABOR_CODE.id });
const HOURS = { article: "artigo 131.º, n.º 2", text: PORTUGAL_LABOR_CODE_HOURS.id };
const note = (article: string) => ({ article, text: PORTUGAL_TRAINING_NOTE.id });

export const ptYearlyTraining: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [HOURS, source("artigo 133.º")],
      id: "hours",
      words: {
        en: "40 hours a year for each person, on something close to their work or that you agree on",
        pt: "40 horas por ano para cada pessoa, sobre algo próximo do seu trabalho ou combinado entre os dois",
      },
    },
    {
      by: "company",
      from: [source("artigo 131.º, n.º 1")],
      id: "plan",
      todo: { en: "Write a training plan", pt: "Fazer um plano de formação" },
      words: {
        en: "A training plan for one year or more, after hearing your people",
        pt: "Um plano de formação anual ou plurianual, depois de ouvir as pessoas",
      },
    },
    {
      by: "company",
      from: [
        { article: "art. 9.º, n.º 3", text: PORTUGAL_RGPC.id },
        { article: "art. 2.º, n.º 1, e art. 9.º, n.os 1 e 2", text: PORTUGAL_RGPC.id },
      ],
      id: "corruption-counts",
      todo: {
        en: "Count the hours on corruption too",
        pt: "Contar também as horas sobre corrupção",
      },
      when: { en: "From 50 workers", pt: "A partir de 50 trabalhadores" },
      words: {
        en: "The hours of the training on corruption, which companies with 50 workers or more owe, count here",
        pt: "As horas da formação sobre corrupção, que as empresas com 50 ou mais trabalhadores devem dar, contam aqui",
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
  asksMore: NOT_READ,
  before: [silent(PORTUGAL_LABOR_CODE, PORTUGAL_LABOR_CODE_HOURS)],
  cost: [
    {
      from: [source("artigo 131.º, n.º 10")],
      kind: "says",
      words: {
        en: "It counts as a serious offense. We haven’t read the amounts yet.",
        pt: "Conta como contraordenação grave. Ainda não lemos os valores.",
      },
    },
    {
      from: [source("artigo 132.º, n.os 1 e 6"), source("artigo 134.º")],
      kind: "says",
      words: {
        en: "Hours you haven’t given after two years become paid time off for the person to train on their own. Somebody who leaves is paid for the hours they’re owed.",
        pt: "As horas não dadas ao fim de dois anos passam a crédito de horas, para a pessoa fazer formação por sua conta. A quem sai, pagam-se as horas em falta.",
      },
    },
  ],
  groups: [
    {
      again: [
        {
          from: [HOURS, source("artigo 131.º, n.º 6")],
          kind: "says",
          months: 12,
          words: {
            en: "Hours can come up to two years early. They can come up to two years late only if your training plan says so, and what you give pays off the oldest hours first.",
            pt: "As horas podem ser antecipadas até dois anos. Só podem ser adiadas até dois anos se o plano de formação o previr, e o que se dá conta primeiro para as horas mais antigas.",
          },
        },
      ],
      first: [
        {
          countedFrom: "firstDay",
          from: [HOURS],
          kind: "says",
          limits: [],
          words: { en: "Within each year.", pt: "Em cada ano." },
        },
      ],
      from: [HOURS],
      holds: [silent(PORTUGAL_LABOR_CODE, PORTUGAL_LABOR_CODE_HOURS)],
      id: "everybody",
      isEveryone: true,
      lasts: [
        {
          from: [HOURS],
          kind: "says",
          minutes: 2400,
          words: {
            en: "On a fixed-term contract of three months or more: a share of it, by how long the contract is.",
            pt: "Num contrato a termo de três meses ou mais: uma parte, segundo a duração do contrato.",
          },
        },
      ],
      starts: [silent(PORTUGAL_LABOR_CODE, PORTUGAL_LABOR_CODE_HOURS)],
      who: {
        en: "Everybody. On a fixed-term contract, from three months",
        pt: "Todas as pessoas. Com contrato a termo, a partir de três meses",
      },
    },
  ],
  id: "pt-yearly-training",
  languages: ["pt"],
  name: { en: "40 hours of training a year", pt: "40 horas de formação por ano" },
  online: [silent(PORTUGAL_LABOR_CODE, PORTUGAL_LABOR_CODE_HOURS)],
  places: [{ country: "PT" }],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: [],
        from: [source("artigo 131.º, n.º 3")],
        kind: "says",
        words: {
          en: "A certificate, and a line in the person’s skills record",
          pt: "Um certificado, e o registo na caderneta de competências da pessoa",
        },
      },
      {
        fields: ["content", "hours", "instructors", "place"],
        from: [note("conclusões, certificação"), note("conclusões, registo")],
        kind: "says",
        words: {
          en: "Your company can give the training itself, without being certified. It then keeps who taught it, what, for how long and where, and enters it on the state’s site, SIGO",
          pt: "A própria empresa pode dar a formação, sem ser entidade certificada. Nesse caso, guarda quem a deu, o conteúdo, a duração e o local, e regista-a no SIGO",
        },
      },
    ],
  },
  subject: "yearlyTraining",
  texts: [PORTUGAL_LABOR_CODE, PORTUGAL_LABOR_CODE_HOURS, PORTUGAL_TRAINING_NOTE, PORTUGAL_RGPC],
  who: {
    from: [source("artigo 131.º, n.º 1"), HOURS],
    words: {
      en: "Every company in Portugal, of any size.",
      pt: "Todas as empresas em Portugal, de qualquer tamanho.",
    },
  },
});

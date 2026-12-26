import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { NR_COST, NR_COST_TEXTS } from "./nr-training";
import { SAO_PAULO } from "./places";
import { SP_FIRE, SP_FIRE_BRIGADE } from "./texts/sao-paulo";
import { NR_23 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const BRIGADE_MINUTES = 240;
const BRIGADE_MARK = 0.7;
const DRILL_MONTHS = 12;

const INFORM = [{ article: "23.3.2", text: NR_23.id }];
const brigade = (article: string) => ({ article, text: SP_FIRE_BRIGADE.id });
const saoPaulo = (article: string) => ({ article, text: SP_FIRE.id });
const BRIGADE = { groups: ["brigade"], places: [SAO_PAULO] };

export const brFire: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: INFORM,
      id: "course",
      words: {
        en: "Using the fire equipment there, knowing the alarm, and what to do and how to get out in an emergency",
        pt: "Usar os equipamentos contra incêndio, conhecer o alarme, e o que fazer e como sair numa emergência",
      },
    },
    {
      by: "person",
      for: BRIGADE,
      from: [brigade("4.4.1"), brigade("4.4.7.1")],
      id: "brigade",
      who: {
        en: "A professional accredited by São Paulo’s fire department",
        pt: "Profissional credenciado no Corpo de Bombeiros de São Paulo",
      },
      words: {
        en: "The brigade’s course: putting out a small fire, getting people out and first aid, with practice",
        pt: "O curso de brigada: apagar um princípio de incêndio, tirar as pessoas e primeiros socorros, com prática",
      },
    },
    {
      by: "company",
      for: BRIGADE,
      from: [brigade("4.4.1.3 e 4.4.1.4")],
      id: "attestation",
      todo: {
        en: "Keep the brigade’s attestation in the building",
        pt: "Guardar o atestado de brigada no prédio",
      },
      words: {
        en: "The brigade’s attestation, kept in the building. The fire department asks for one less than 12 months old at an inspection",
        pt: "O atestado de brigada, guardado no prédio. Na vistoria, os bombeiros pedem um de no máximo 12 meses",
      },
    },
    {
      by: "company",
      everyMonths: DRILL_MONTHS,
      for: BRIGADE,
      from: [brigade("4.7.3.1")],
      id: "drill",
      todo: { en: "Run the yearly fire drill", pt: "Fazer o simulado de incêndio do ano" },
      words: {
        en: "Where there’s a brigade: a drill with everybody in the building at least every 12 months, and a meeting with minutes after it",
        pt: "Onde há brigada: um simulado com todo mundo do prédio pelo menos a cada 12 meses, e depois uma reunião com ata",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [silent(NR_23)],
  check: [
    {
      for: BRIGADE,
      from: [brigade("4.4.2")],
      mark: BRIGADE_MARK,
      words: {
        en: "For the brigade: a test, written or in practice, with at least 70% right.",
        pt: "Para a brigada: uma avaliação, escrita ou prática, com pelo menos 70% de aproveitamento.",
      },
    },
  ],
  cost: [
    {
      for: { places: [SAO_PAULO] },
      from: [saoPaulo("art. 42")],
      kind: "says",
      words: {
        en: "The fire department can also warn, fine or take away the building’s license.",
        pt: "Os bombeiros também podem advertir, multar ou cassar a licença do prédio.",
      },
    },
    ...NR_COST,
  ],
  groups: [
    {
      again: [
        {
          for: { places: [SAO_PAULO] },
          from: [saoPaulo("art. 15, III")],
          kind: "says",
          months: "inWords",
          words: {
            en: "From time to time: the decree doesn’t say how often.",
            pt: "Periodicamente: o decreto não diz de quanto em quanto tempo.",
          },
        },
        silent(NR_23),
      ],
      first: [silent(NR_23)],
      from: INFORM,
      holds: [silent(NR_23)],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(NR_23)],
      starts: [silent(NR_23)],
      who: { en: "Everybody", pt: "Todas as pessoas" },
    },
    {
      again: [{ from: [brigade("4.4.1.4.2")], kind: "says", months: 12 }],
      first: [silent(SP_FIRE_BRIGADE)],
      from: [saoPaulo("art. 15, III"), brigade("4.1.1")],
      holds: [silent(SP_FIRE_BRIGADE)],
      id: "brigade",
      lasts: [
        {
          from: [brigade("tabela B.2")],
          kind: "says",
          minutes: BRIGADE_MINUTES,
          round: "first",
          words: {
            en: "1 hour of theory, 2 of practice with fire and 1 of first aid. Buildings with more risk need a longer course.",
            pt: "1 hora de teoria, 2 de prática contra incêndio e 1 de primeiros socorros. Prédios com mais risco pedem um curso mais longo.",
          },
        },
        { kind: "notRead" },
      ],
      places: [SAO_PAULO],
      starts: [
        {
          from: [brigade("4.4.1.4.1"), brigade("4.4.2.1")],
          kind: "says",
          words: {
            en: "When half of the brigade changes. Whoever already took the course and gets 70% in a test first can skip it.",
            pt: "Quando metade da brigada muda. Quem já fez o curso e tira 70% numa prova antes pode ser dispensado.",
          },
        },
      ],
      who: {
        en: "The fire brigade: some people of each shift, by a table of the fire department",
        pt: "A brigada de incêndio: algumas pessoas de cada turno, por uma tabela dos bombeiros",
      },
    },
  ],
  id: "br-fire",
  inPlace: [
    {
      place: SAO_PAULO,
      who: {
        en: "Every company. Most buildings over 750 m² or 12 meters tall need a trained fire brigade, and so do smaller places where the public gathers, such as a restaurant or a theater, for more than 250 people. A hospital or a place where people live in care needs one at any size.",
        pt: "Toda empresa. A maioria dos prédios com mais de 750 m² ou 12 metros de altura precisa de uma brigada treinada, e também os lugares menores que reúnem público, como restaurante ou teatro, para mais de 250 pessoas. Hospital e casa de cuidados precisam em qualquer tamanho.",
      },
    },
  ],
  languages: ["pt"],
  name: {
    en: "NR-23: Fire, what everybody has to know",
    pt: "NR-23: Incêndio, o que todo mundo precisa saber",
  },
  online: [
    {
      for: { places: [SAO_PAULO] },
      from: [brigade("4.4.1.1")],
      kind: "says",
      words: {
        en: "What everybody has to know can be: the rule doesn’t choose a format. For the brigade, only part of the theory, on the fire department’s own site.",
        pt: "O que todo mundo precisa saber pode, porque a norma não escolhe o formato. Para a brigada, só parte da teoria, no site do próprio Corpo de Bombeiros.",
      },
    },
    silent(NR_23),
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [silent(NR_23)],
    keeps: [
      {
        fields: [],
        for: BRIGADE,
        from: [brigade("4.4.1.3 e 4.4.1.4")],
        kind: "says",
        words: {
          en: "The brigade’s attestation, in the building.",
          pt: "O atestado de brigada de incêndio, no prédio.",
        },
      },
      silent(NR_23),
    ],
  },
  subject: "fire",
  texts: [NR_23, NR_1, SP_FIRE, SP_FIRE_BRIGADE, ...NR_COST_TEXTS],
  who: {
    from: [...INFORM, { article: "23.3.1", text: NR_23.id }, saoPaulo("tabela 5"), brigade("2.1")],
    words: {
      en: "Every company. Your state’s fire department can also ask for a trained brigade, and we haven’t read its rules.",
      pt: "Toda empresa. O Corpo de Bombeiros do seu estado também pode pedir uma brigada treinada, e não lemos as regras dele.",
    },
  },
});

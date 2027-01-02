import { type LawGroup, type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  SAO_PAULO_FOOD_ASKS,
  SAO_PAULO_FOOD_CHANGES,
  SAO_PAULO_FOOD_CITIES,
} from "./food-sao-paulo";
import { SAO_PAULO } from "./places";
import {
  CVS_3_NEXT,
  CVS_5,
  CVS_9,
  LEI_6437,
  RDC_216,
  RDC_52,
  SP_CITY_FOOD,
} from "./texts/health-surveillance";

const source = (article: string) => ({ article, text: RDC_216.id });
const state = (article: string) => ({ article, text: CVS_5.id });
const city = (article: string) => ({ article, text: SP_CITY_FOOD.id });

const shared = {
  again: [{ from: [source("4.6.7 e 4.11.8")], kind: "says", months: "companySets" }],
  first: [
    {
      countedFrom: "firstDay",
      for: { places: [SAO_PAULO] },
      from: [state("art. 19")],
      kind: "says",
      limits: [{ days: 0 }],
    },
    silent(RDC_216),
  ],
  from: [source("2.10, 4.2.1, 4.6.7 e 4.12.2"), { article: "art. 2º", text: RDC_52.id }],
  holds: [silent(RDC_216)],
  lasts: [{ from: [source("4.11.8")], kind: "says", minutes: "companySets" }],
  starts: [
    {
      for: { places: [SAO_PAULO] },
      from: [state("art. 19")],
      kind: "says",
      words: { en: "Whenever it’s needed", pt: "Sempre que for preciso" },
    },
    silent(RDC_216),
  ],
} satisfies Partial<LawGroup>;

export const brFood: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("4.6.7 e 4.6.2 a 4.6.6")],
      id: "personal-hygiene",
      words: { en: "Personal hygiene", pt: "Higiene pessoal" },
    },
    {
      by: "lesson",
      from: [source("4.6.7, 4.12.2, c, e 4.8")],
      id: "handling",
      words: { en: "Handling food hygienically", pt: "Manipulação higiênica dos alimentos" },
    },
    {
      by: "lesson",
      from: [source("4.6.7 e 4.12.2, b")],
      id: "illnesses",
      words: { en: "Illnesses carried by food", pt: "Doenças transmitidas por alimentos" },
    },
    {
      by: "lesson",
      for: { groups: ["in-charge"] },
      from: [source("4.12.2, a")],
      id: "contaminants",
      words: { en: "What contaminates food", pt: "O que contamina os alimentos" },
    },
    {
      by: "lesson",
      for: { groups: ["in-charge"] },
      from: [source("4.12.2, d, e 4.11")],
      id: "good-practices",
      words: {
        en: "Good practices and the kitchen’s procedures",
        pt: "Boas práticas e os procedimentos da cozinha",
      },
    },
    {
      by: "lesson",
      for: { groups: ["cleaners"] },
      from: [source("4.2.1 a 4.2.7")],
      id: "cleaning",
      words: {
        en: "Cleaning and disinfecting the kitchen and its equipment",
        pt: "Limpeza e desinfecção da cozinha e dos equipamentos",
      },
    },
    {
      by: "company",
      from: [source("4.11.1, 4.11.4 e 4.11.8")],
      id: "procedures",
      keptAs: "part",
      todo: {
        en: "Write your manual and procedures",
        pt: "Escrever seu manual e seus procedimentos",
      },
      words: {
        en: "Your manual and written procedures, with the hours, the content and how often you train",
        pt: "Seu manual e seus procedimentos por escrito, com as horas, o conteúdo e a frequência do treinamento",
      },
    },
    {
      by: "company",
      from: [source("4.6.7")],
      id: "supervision",
      todo: { en: "Pick who watches over the food", pt: "Escolher quem acompanha a manipulação" },
      words: {
        en: "Somebody who watches over how food is handled",
        pt: "Alguém que acompanhe a manipulação dos alimentos",
      },
    },
    {
      by: "company",
      from: [source("4.12.1"), source("4.12.2")],
      id: "lead",
      keptAs: "part",
      todo: {
        en: "Put somebody with a course in charge",
        pt: "Pôr alguém com curso como responsável",
      },
      words: {
        en: "The owner or an employee in charge of handling, either one with proof of a course",
        pt: "O dono ou um funcionário responsável pela manipulação, qualquer um deles com comprovante de curso",
      },
    },
    ...SAO_PAULO_FOOD_ASKS,
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [silent(RDC_216)],
  changes: SAO_PAULO_FOOD_CHANGES,
  check: [],
  cost: [
    {
      from: [source("art. 6º"), { article: "art. 2º", text: LEI_6437.id }],
      kind: "says",
      words: {
        en: "Health inspectors can warn the company, fine it or close part or all of it.",
        pt: "A vigilância sanitária pode advertir, multar ou interditar parte ou todo o lugar.",
      },
    },
  ],
  groups: [
    {
      ...shared,
      id: "handlers",
      who: {
        en: "Whoever makes, serves or touches food",
        pt: "Quem prepara, serve ou mexe com os alimentos",
      },
    },
    {
      ...shared,
      from: [source("4.12.2")],
      id: "in-charge",
      who: {
        en: "Whoever is in charge of the food",
        pt: "Quem responde pela manipulação dos alimentos",
      },
    },
    {
      ...shared,
      from: [source("4.2.1 a 4.2.7")],
      id: "cleaners",
      who: { en: "Whoever cleans the kitchen", pt: "Quem limpa a cozinha" },
    },
  ],
  id: "br-food",
  inPlace: [
    {
      place: SAO_PAULO,
      who: {
        en: "Restaurants, cafés, bakeries, canteens, caterers and other places that prepare, store, carry, deliver or serve food that’s ready to eat. The state asks for more than the country, and its capital for more still.",
        pt: "Restaurantes, lanchonetes, padarias, cantinas, bufês e outros lugares que preparam, guardam, transportam, entregam ou servem comida pronta. O estado pede mais que o país, e a capital, mais ainda.",
      },
    },
  ],
  languages: ["pt"],
  lessons: [
    {
      covers: ["illnesses", "contaminants"],
      picture: "bacterium",
      title: { en: "How food makes people sick", pt: "Como a comida deixa alguém doente" },
    },
    {
      covers: ["personal-hygiene"],
      picture: "hand",
      title: { en: "Hands, hair and uniform", pt: "Mãos, cabelo e uniforme" },
    },
    {
      covers: ["handling"],
      picture: "meat",
      title: { en: "Raw here, cooked there", pt: "Cru de um lado, pronto do outro" },
    },
    {
      covers: ["handling"],
      picture: "thermometer",
      title: { en: "Hot, cold and thawing", pt: "Quente, frio e descongelamento" },
    },
    {
      covers: ["cleaning"],
      picture: "bucket",
      title: { en: "Clean first, then disinfect", pt: "Primeiro limpar, depois desinfetar" },
    },
    {
      covers: ["good-practices", "procedures"],
      picture: "open book",
      title: { en: "The kitchen’s manual", pt: "O manual da cozinha" },
    },
  ],
  name: { en: "Handling food", pt: "Manipulação de alimentos" },
  needs: [
    {
      id: "procedures",
      words: {
        en: "Your good practices manual and your procedures",
        pt: "Seu manual de boas práticas e seus procedimentos",
      },
    },
    {
      id: "contacts",
      words: { en: "Who’s in charge of handling", pt: "Quem é responsável pela manipulação" },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("art. 2º")],
      kind: "says",
      words: {
        en: "The national rule doesn’t say. States and cities can ask for more, so check with your local health inspector.",
        pt: "A norma nacional não diz. Estados e municípios podem pedir mais, então confira com a vigilância sanitária da sua cidade.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [RDC_216.id] }],
    keeps: [
      {
        fields: ["personName", "content", "hours"],
        for: { places: [SAO_PAULO] },
        from: [state("art. 19"), city("17.2, VII"), city("17.3, II, 17.8 e 17.10")],
        kind: "says",
        when: { en: "In the city of São Paulo", pt: "Na cidade de São Paulo" },
        words: {
          en: "The latest proof of the team’s training and, in a small company, the certificate of whoever is in charge, forever.",
          pt: "O último comprovante da equipe e, em empresa pequena, o certificado do responsável, para sempre.",
        },
      },
      {
        fields: ["personName", "content", "hours"],
        for: { places: [SAO_PAULO] },
        from: [state("art. 19")],
        kind: "says",
      },
      {
        fields: ["personName", "content", "hours"],
        from: [source("4.6.7, 4.11.8 e 4.12.2")],
        kind: "says",
        words: {
          en: "Documents that show the training, and a file with the name of everybody who took part.",
          pt: "Documentos que comprovem o treinamento e um arquivo com o nome de quem participou.",
        },
      },
    ],
  },
  subject: "food",
  texts: [RDC_216, RDC_52, LEI_6437, CVS_5, SP_CITY_FOOD, CVS_3_NEXT, CVS_9],
  who: {
    cities: SAO_PAULO_FOOD_CITIES,
    from: [
      source("2.10, 4.2.1, 4.6.7 e 4.12.2"),
      { article: "art. 2º", text: RDC_52.id },
      city("15.37 e 15.38"),
    ],
    leavesOut: [
      {
        from: [{ article: "art. 2º", text: RDC_52.id }],
        quote:
          "Excluem-se deste Regulamento os lactários, as unidades de Terapia de Nutrição Enteral - TNE, os bancos de leite humano e os estabelecimentos industriais",
        words: {
          en: "Food factories, milk banks, and a hospital’s milk and tube-feeding rooms",
          pt: "Indústria de alimentos, banco de leite, lactário e terapia enteral",
        },
      },
    ],
    words: {
      en: "Restaurants, cafés, bakeries, canteens, caterers and other places that prepare, store, carry, deliver or serve food that’s ready to eat. Your state or city can ask for more, and we haven’t read their rules.",
      pt: "Restaurantes, lanchonetes, padarias, cantinas, bufês e outros lugares que preparam, guardam, transportam, entregam ou servem comida pronta. Seu estado ou sua cidade podem pedir mais, e não lemos essas regras.",
    },
  },
  work: ["food", "restaurantOrBar"],
};

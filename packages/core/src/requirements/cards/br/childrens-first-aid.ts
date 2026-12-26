import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { LEI_13722 } from "./texts/people-protection";

const source = (article: string) => ({ article, text: LEI_13722.id });

export const brChildrensFirstAid: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("art. 2º")],
      id: "course",
      who: {
        en: "A qualified professional. In a public school, a city or state emergency service",
        pt: "Um profissional habilitado. Na escola pública, um órgão especializado do município ou do estado",
      },
      words: {
        en: "What to do in an accident until medical help comes, for the age of the children there",
        pt: "O que fazer num acidente até o socorro médico chegar, para a idade das crianças dali",
      },
    },
    {
      by: "company",
      from: [source("art. 3º")],
      id: "posted",
      todo: {
        en: "In a school, hang the certificate and the names",
        pt: "Na escola, pendurar o certificado e os nomes",
      },
      words: {
        en: "In a school: the certificate and the names of who was trained, where everybody sees them",
        pt: "Na escola: o certificado e o nome de quem fez o curso, em lugar visível",
      },
    },
    {
      by: "company",
      from: [source("art. 2º, § 2º")],
      id: "kit",
      todo: { en: "Have a first aid kit", pt: "Ter um kit de primeiros socorros" },
      words: { en: "A first aid kit", pt: "Um kit de primeiros socorros" },
    },
    {
      by: "company",
      from: [source("art. 5º")],
      id: "referral",
      todo: {
        en: "In a school, agree where to take a child who’s hurt",
        pt: "Na escola, combinar para onde levar quem se machuca",
      },
      words: {
        en: "In a school: a clinic or hospital to send people to, in the emergency services nearby",
        pt: "Na escola: uma unidade de saúde de referência, na rede de urgência da região",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [silent(LEI_13722)],
  cost: [
    {
      from: [source("art. 4º")],
      kind: "says",
      words: {
        en: "A notice, then a fine, doubled the second time. After that, a daycare, a private school or a private play center can lose its license.",
        pt: "Notificação e depois multa, em dobro se repetir. Se continuar, a creche, a escola ou o espaço de recreação particular pode perder o alvará.",
      },
    },
  ],
  groups: [
    {
      again: [{ from: [source("art. 1º, § 1º")], kind: "says", months: 12 }],
      first: [silent(LEI_13722)],
      from: [source("art. 1º"), source("art. 1º, § 1º")],
      holds: [silent(LEI_13722)],
      id: "them",
      lasts: [silent(LEI_13722)],
      reaches: [{ does: ["children"] }],
      starts: [silent(LEI_13722)],
      who: { en: "Part of the teachers and staff", pt: "Parte dos professores e funcionários" },
    },
  ],
  id: "br-childrens-first-aid",
  languages: ["pt"],
  name: { en: "Lei Lucas: First aid in schools", pt: "Lei Lucas: Primeiros socorros em escolas" },
  online: [silent(LEI_13722)],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [silent(LEI_13722)],
    keeps: [
      {
        fields: ["personName"],
        from: [source("art. 3º")],
        kind: "says",
        words: {
          en: "In a school, the certificate and the names on the wall.",
          pt: "Na escola, o certificado e os nomes na parede.",
        },
      },
    ],
  },
  subject: "childrensFirstAid",
  texts: [LEI_13722],
  who: {
    from: [source("art. 1º"), source("art. 1º, § 2º"), source("art. 4º")],
    words: {
      en: "Schools of basic education, public or private, daycare too, and private places where children play. How many people depends on how many staff and children there are, and a regulation sets it. We haven’t read that one.",
      pt: "Escolas de educação básica, públicas ou particulares, creches também, e espaços particulares de recreação infantil. A quantidade de pessoas depende de quantos funcionários e crianças há, e quem define é um regulamento, que não lemos.",
    },
  },
});

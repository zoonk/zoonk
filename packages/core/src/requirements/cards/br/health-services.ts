import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NR_32, RDC_63 } from "./new-texts";

export const brHealthServices: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "32.2.4.9 a 32.2.4.9.2", text: NR_32.id },
        { article: "art. 32 e 33", text: RDC_63.id },
      ],
      id: "course",
      words: {
        en: "How infections spread, how to avoid them, hygiene, protective clothes and what to do after an accident",
        pt: "Como se pega uma infecção, como evitar, higiene, roupa de proteção e o que fazer depois de um acidente",
      },
    },
    {
      by: "person",
      from: [{ article: "32.2.4.16.2", text: NR_32.id }],
      id: "needles",
      who: {
        en: "Somebody who knows the subject and the workplace",
        pt: "Alguém que conhece o assunto e o lugar de trabalho",
      },
      words: {
        en: "Using the needles with a safety device",
        pt: "Usar as agulhas com dispositivo de segurança",
      },
    },
  ],

  id: "br-health-services",
  languages: ["pt"],
  name: { en: "Infections in health services", pt: "Infecções em serviços de saúde" },

  places: [{ country: "BR" }],
  proof: {
    shows: [
      {
        fields: [
          "content",
          "date",
          "hours",
          "instructorQualifications",
          "instructors",
          "personName",
        ],
        from: [{ article: "32.2.4.9.2", text: NR_32.id }],
      },
    ],
    words: {
      en: "The day, the time, how long it took, what was taught, who taught it and why they could, and who took it.",
      pt: "A data, o horário, a carga horária, o conteúdo, quem deu e a formação dessa pessoa, e quem participou.",
    },
  },
  subject: "bloodAndNeedles",
  texts: [NR_32, RDC_63],

  when: {
    first: [
      {
        countedFrom: "newRole",
        days: 0,
        from: [
          { article: "32.2.4.9 a 32.2.4.9.2", text: NR_32.id },
          { article: "art. 32 e 33", text: RDC_63.id },
        ],
      },
    ],
    words: {
      en: "Before starting, and continuously after that. The rule gives no interval.",
      pt: "Antes de começar, e de forma contínua depois. A norma não diz de quanto em quanto tempo.",
    },
  },
  who: {
    conditions: [{ work: ["healthCare"] }],
    from: [
      { article: "32.2.4.9 a 32.2.4.9.2", text: NR_32.id },
      { article: "art. 32 e 33", text: RDC_63.id },
    ],
    people: {
      en: "Whoever works in contact with patients or their material",
      pt: "Quem trabalha em contato com pacientes ou com o material deles",
    },
    words: {
      en: "Clinics, dentists, labs and other health services. Waste from health care has a rule of its own, RDC 222, that we couldn’t open.",
      pt: "Clínicas, consultórios, laboratórios e outros serviços de saúde. O lixo de saúde tem uma norma própria, a RDC 222, que não conseguimos abrir.",
    },
  },
});

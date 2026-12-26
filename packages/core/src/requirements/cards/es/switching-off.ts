import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";

const LAW: LawWithoutCourse["texts"][number] = {
  id: "lo-3-2018",
  name: "Ley Orgánica 3/2018",
  readOn: "2026-12-26",
  title:
    "Ley Orgánica 3/2018, de Protección de Datos Personales y garantía de los derechos digitales",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673",
};

const source = [{ article: "artículo 88.3", text: LAW.id }];

export const esSwitchingOff: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: source,
      id: "course",
      words: {
        en: "Using work phones and apps sensibly, so nobody is worn out by them",
        es: "Usar el móvil y las aplicaciones del trabajo con cabeza, para que nadie acabe agotado",
      },
    },
    {
      by: "company",
      from: source,
      id: "policy",
      todo: { en: "Write your policy on switching off", es: "Escribir tu política de desconexión" },
      words: {
        en: "A policy on switching off after work, made after hearing the staff’s representatives",
        es: "Una política de desconexión, hecha después de escuchar a los representantes del personal",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [LAW.id] }],
      first: [{ kind: "notRead" }],
      from: source,
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "notRead" }],
      reaches: [],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody, managers too", es: "Todo el personal, también la dirección" },
    },
  ],
  id: "es-switching-off",
  languages: ["es"],
  name: { en: "Switching off after work", es: "Desconexión digital" },
  online: [{ kind: "notRead" }],
  places: [{ country: "ES" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "switchingOff",
  texts: [LAW],
  who: {
    from: source,
    words: {
      en: "Every company in Spain, of any size.",
      es: "Toda empresa en España, de cualquier tamaño.",
    },
  },
});

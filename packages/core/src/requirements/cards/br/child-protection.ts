import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { ECA } from "./texts/people-protection";

const source = (article: string) => ({ article, text: ECA.id });

export const brChildProtection: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("art. 70-B"), source("art. 94-A")],
      id: "recognize",
      words: {
        en: "Noticing signs of a crime or of mistreatment against a child or a teenager",
        pt: "Perceber sinais de crime ou de maus-tratos contra uma criança ou adolescente",
      },
    },
    {
      by: "lesson",
      from: [source("art. 70-B"), source("art. 70-B, parágrafo único")],
      id: "report",
      words: {
        en: "Telling the Child Protection Council (Conselho Tutelar), even when it’s only a suspicion",
        pt: "Avisar o Conselho Tutelar, mesmo quando é só uma suspeita",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [
    {
      from: [source("art. 70-B, parágrafo único"), source("art. 71 e 73")],
      kind: "says",
      words: {
        en: "Whoever cares for children and stays silent can be punished, and the company answers too.",
        pt: "Quem cuida de crianças e se cala pode ser punido, e a empresa também responde.",
      },
    },
  ],
  groups: [
    {
      again: [NOT_READ],
      first: [NOT_READ],
      from: [source("art. 70-B")],
      holds: [NOT_READ],
      id: "prepared",
      lasts: [NOT_READ],
      reaches: [{ does: ["children", "healthCare"] }],
      starts: [NOT_READ],
      who: {
        en: "Some of the team. The law doesn’t say how many",
        pt: "Algumas pessoas da equipe. A lei não diz quantas",
      },
    },
  ],
  id: "br-child-protection",
  languages: ["pt"],
  name: { en: "Protecting children", pt: "Proteção de crianças e adolescentes" },
  online: [NOT_READ],
  places: [{ country: "BR" }],
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "childProtection",
  texts: [ECA],
  who: {
    from: [source("art. 70-B"), source("art. 94-A"), source("art. 71 e 73")],
    words: {
      en: "Schools, clinics and other health and education services, public or private. Sports, shows and entertainment for children too, and whoever shelters or takes in children, even for a short time.",
      pt: "Escolas, clínicas e outros serviços de saúde e educação, públicos ou particulares. Esporte, diversão e espetáculos para crianças também, e quem abriga ou recebe crianças, mesmo por pouco tempo.",
    },
  },
});

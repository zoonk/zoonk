import "server-only";
import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";
import { hashPage } from "../../practice/situations";
import { type SeededCompany, writeCompany } from "./write-company";

const at = (name: string) => `ipe-${name}@zoonk.test`;

/** A dentist's clinic in Belo Horizonte, whose owner does everything from a phone. */
const CLINICA_IPE: SeededCompany = {
  address: "clinica-ipe",
  city: "Belo Horizonte",
  color: "#0f766e",
  country: "BR",
  groups: [],
  languages: ["pt"],
  name: "Clínica Ipê",
  pays: "contract",
  people: [
    { email: at("paula"), firstDay: 60, name: "Paula Nunes", role: "owns" },
    { email: at("beto"), firstDay: 58, name: "Beto Lima" },
    { email: at("jessica"), firstDay: 58, name: "Jéssica Alves" },
    { email: at("camila"), firstDay: 58, name: "Camila Rocha" },
    { email: at("davi"), firstDay: 58, name: "Davi Souza" },
    { email: at("lia"), firstDay: 58, name: "Lia Torres" },
    { email: at("rafael"), firstDay: 40, name: "Rafael Dias" },
    // She also works in Finch Home's warehouse, with the same account.
    { email: "finch-carla@zoonk.test", firstDay: 40, name: "Carla Mendes" },
  ],
  region: "MG",
  size: 8,
  timeZone: "America/Sao_Paulo",
  work: [],
};

const DONA_CELIA: PracticePage = {
  goals: ["Descobrir o motivo", "Oferecer outro horário", "Sair com um dia marcado"],
  needsAsking: true,
  offer: "Quinta às 10h ou sexta às 15h. A primeira conversa é só conversa, sem tratamento.",
  opening: "Oi, aqui é a Célia. Quero desmarcar minha consulta de terça.",
  person: {
    about: "educada, com pressa de desligar",
    age: 67,
    gender: "woman",
    name: "Dona Célia",
    relation: "paciente da clínica",
  },
  secrets: [
    {
      cues: [
        { moment: "A ligação começa", reply: "Educada e rápida. Quer desligar logo" },
        { moment: "Perguntam o motivo", reply: "Tem medo do tratamento de canal" },
        { moment: "Só oferecem outro dia", reply: "“Depois eu ligo, tá?”" },
        { moment: "Dizem que é só uma conversa", reply: "Aceita a quinta às 10h" },
        { moment: "Apressam a ligação", reply: "Desliga" },
      ],
      hides: "Tem medo do tratamento de canal e vergonha de dizer.",
      limit: "Marca outro dia se ouvir que a primeira consulta é só uma conversa.",
    },
  ],
  starts: "listening",
  story: "Dona Célia ligou para desmarcar a consulta de terça.",
  title: "Dona Célia quer desmarcar",
  wants: "Desmarcar sem ter que explicar.",
  worse: ["Ouvir que já desmarcou antes", "Ser apressada"],
};

/** What our own test says of a page people may practice. */
const PASSED = { problems: [], wins: { good: 10, lazy: 0, rude: 0 } };

export async function seedClinicaIpe(now: Date): Promise<void> {
  const ipe = await writeCompany(CLINICA_IPE, { now });

  if (!ipe) {
    return;
  }

  const celia = await ipe.db.teamsSituation.create({
    data: {
      channels: ["phone", "chat"],
      isOpen: true,
      language: "pt",
      page: DONA_CELIA,
      state: "ready",
      test: PASSED,
      testedHash: hashPage(DONA_CELIA),
      title: DONA_CELIA.title,
    },
  });

  const confirming = await ipe.addCourse("confirming", {
    keeper: "Paula Nunes",
    situationId: celia.id,
  });

  const given = await ipe.give({
    ago: 9,
    by: "Paula Nunes",
    due: -5,
    kind: "training",
    trainingId: confirming.trainingId,
  });

  await ["Camila Rocha", "Davi Souza", "Lia Torres", "Rafael Dias", "Carla Mendes"].reduce<
    Promise<void>
  >(async (earlier, by, index) => {
    await earlier;

    await ipe.take({
      ago: 8 - index,
      assignmentId: given,
      by,
      course: confirming,
      facts: { practiced: true },
    });
  }, Promise.resolve());

  await ipe.openMonth();
}

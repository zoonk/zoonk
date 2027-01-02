import { t } from "../../_utils/localize";
import { cover } from "../content";

export const trainingCovers = {
  askWhy: cover(
    "notice board",
    t(
      "The wrong answer on the board shows what to teach next.",
      "A resposta errada no quadro mostra o que ensinar a seguir.",
    ),
    t("Ask how", "Pergunte como"),
  ),
  checkAtTheDoor: cover(
    "sticky note",
    t(
      "Three minutes, one question, and you know who needs you tomorrow.",
      "Três minutos, uma pergunta, e você sabe quem precisa de você amanhã.",
    ),
    t("Before they leave", "Antes de saírem"),
  ),
  foldHalves: cover(
    "envelope",
    t(
      "One sheet of paper, folded twice, and nobody has to believe you.",
      "Uma folha dobrada duas vezes, e ninguém precisa acreditar só em você.",
    ),
    t("Fractions on paper", "Frações no papel"),
  ),
};

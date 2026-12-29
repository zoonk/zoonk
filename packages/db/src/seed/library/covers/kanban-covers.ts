import { t } from "../../_utils/localize";
import { cover } from "../content";
import { type SeedCovers } from "../types";

export const kanbanCovers: SeedCovers = {
  "first-board": cover(
    "sticky note",
    t(
      "A customer asks where their order is, and nobody knows. A few sticky notes fix that.",
      "O cliente pergunta do pedido, e ninguém sabe. Alguns papéis colados resolvem isso.",
    ),
    t("Work you can see", "Trabalho à vista"),
  ),
  "print-shop": cover(
    "printer",
    t(
      "Five jobs open at once, and every customer waits longer. Try it with fewer.",
      "Cinco trabalhos abertos ao mesmo tempo, e todo cliente espera mais. Tente com menos.",
    ),
    t("Fewer jobs at once", "Menos coisas de uma vez"),
  ),
  "repair-queue": cover(
    "toolbox",
    t(
      "One long job on the bench, and three quick ones wait behind it.",
      "Um trabalho demorado na bancada, e três rápidos esperando atrás dele.",
    ),
    t("What waits in line", "O que fica esperando"),
  ),
};

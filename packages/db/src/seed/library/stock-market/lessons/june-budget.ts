import { t } from "../../../_utils/localize";
import { option } from "../../content";
import { type SeedLesson } from "../../types";

export const juneBudget: SeedLesson = {
  description: t(
    "See what a monthly choice adds up to in six months.",
    "Veja quanto uma escolha mensal rende em seis meses.",
  ),
  key: "june-budget",
  minutes: 3,
  skills: ["monthly-budget"],
  steps: [
    {
      content: {
        text: t(
          "Start with the money you expect to receive. Subtract bills you’ve already committed to. What’s left can pay for things you enjoy now or go into **savings** for later.",
          "Comece pelo dinheiro que você espera receber. Desconte as contas que já assumiu. O que sobra pode pagar o lazer de hoje ou ir para uma **reserva** para mais tarde.",
        ),
        title: t("Give every real a job", "Cada real com um destino"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          answer: 1200,
          explanation: t(
            "With R$100 for leisure, R$200 goes into savings each month: 200 × 6 = R$1,200. Each extra R$50 for leisure leaves R$300 less after six months.",
            "Com R$ 100 para o lazer, R$ 200 vão para a reserva por mês: 200 × 6 = R$ 1.200. Cada R$ 50 a mais para o lazer deixa a reserva R$ 300 menor em seis meses.",
          ),
          inputs: [{ name: "leisure", value: 100 }],
          kind: "numeric",
          output: "saved",
          question: t("How much is saved after six months?", "Quanto fica guardado em seis meses?"),
          tolerance: { kind: "absolute", value: 0 },
          unit: "R$",
        },
        fields: {
          outputs: [
            {
              formula: "300 - leisure",
              id: "monthly",
              label: t("Savings each month", "Reserva por mês"),
              unit: "R$",
            },
            {
              formula: "(300 - leisure) * 6",
              id: "saved",
              label: t("After six months", "Em seis meses"),
              unit: "R$",
            },
          ],
          plot: { x: "leisure", y: "saved" },
          variables: [
            {
              initial: 300,
              label: t("Leisure each month", "Lazer por mês"),
              max: 300,
              min: 0,
              name: "leisure",
              step: 50,
              unit: "R$",
            },
          ],
        },
        practice: {
          bridge: {
            text: t(
              "It’s June. You’ve covered the essentials and a course. Decide where the last R$300 goes each month.",
              "É junho. As contas essenciais e o curso já têm destino. Decida para onde vão os R$ 300 que sobram por mês.",
            ),
            title: t("Let’s plan a real budget.", "Agora vamos montar um orçamento de verdade."),
          },
          hints: [
            {
              text: t(
                "What you don’t spend on leisure goes into savings.",
                "O que não vai para o lazer entra na reserva.",
              ),
            },
            {
              text: t(
                "Lower the leisure and watch the six-month total grow.",
                "Diminua o lazer e veja o total de seis meses crescer.",
              ),
            },
          ],
        },
        prompt: t(
          "Reach R$1,200 in savings after six months.",
          "Chegue a R$ 1.200 de reserva em seis meses.",
        ),
        template: "formulaModel",
      },
      kind: "activity",
      screen: "application",
    },
    {
      content: {
        basis: null,
        options: [
          option(
            "a",
            t("R$240", "R$ 240"),
            t("Three deposits of R$80 add up to R$240.", "Três depósitos de R$ 80 somam R$ 240."),
            true,
          ),
          option(
            "b",
            t("R$80", "R$ 80"),
            t("That covers just one month.", "Isso cobre só um mês."),
          ),
        ],
        question: t(
          "You save R$80 a month for three months. How much did you set aside?",
          "Você guarda R$ 80 por mês durante três meses. Quanto separou ao todo?",
        ),
      },
      kind: "check",
    },
  ],
  title: t("June’s budget", "Orçamento de junho"),
};

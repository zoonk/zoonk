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
          explanation: t(
            "Every real has a job. Each extra R$50 you spend on leisure each month leaves R$300 less in savings after six months. You decide how much to enjoy now and how much to keep for later.",
            "Cada real tem um destino. A cada R$ 50 a mais por mês para o lazer, a reserva fica R$ 300 menor em seis meses. Você decide quanto aproveitar agora e quanto guardar para depois.",
          ),
          kind: "explore",
        },
        fields: {
          derived: [
            {
              label: t(
                "Savings after six months at this rate",
                "Reserva em 6 meses se repetir a divisão",
              ),
              periods: 6,
              row: "savings",
            },
          ],
          rows: [
            { id: "essentials", initial: 1800, label: t("Essentials", "Contas essenciais") },
            { id: "course", initial: 300, label: t("Course", "Curso") },
            {
              edit: { max: 600, min: 0, step: 50 },
              id: "leisure",
              initial: 0,
              label: t("Leisure", "Lazer"),
            },
            {
              edit: { max: 600, min: 0, step: 50 },
              id: "savings",
              initial: 0,
              label: t("Savings", "Reserva"),
            },
          ],
          total: 2400,
          unit: "BRL",
        },
        practice: {
          bridge: {
            text: t(
              "It’s June. You’ve covered the essentials and a course.\n\nDecide where the last R$300 goes. There’s no single right answer. See how your choice changes your savings over six months.",
              "É junho. As contas essenciais e o curso já têm destino.\n\nVocê decide para onde vão os R$ 300 que sobram. Não existe uma única resposta certa. Veja como a sua escolha muda a reserva em seis meses.",
            ),
            title: t("Let’s plan a real budget.", "Agora vamos montar um orçamento de verdade."),
          },
          hints: [
            {
              text: t(
                "Use + next to Leisure or Savings. The dashed part of the bar shows what’s left.",
                "Toque em + ao lado de Lazer ou de Reserva. A parte tracejada da barra mostra quanto ainda falta.",
              ),
            },
            {
              text: t(
                "Try setting aside R$100 for leisure. Use + or − to adjust savings until the bar is full.",
                "Experimente separar R$ 100 para o lazer. Use + ou − para ajustar a reserva até preencher a barra.",
              ),
            },
          ],
        },
        prompt: t(
          "Split the remaining R$300 between leisure and savings.",
          "Dê um destino aos R$ 300 que sobram.",
        ),
        template: "sheet",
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

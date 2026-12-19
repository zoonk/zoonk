import { t } from "../../../_utils/localize";
import { option } from "../../content";
import { type SeedLesson } from "../../types";

export const ohmsLaw: SeedLesson = {
  description: t(
    "Control the current in a circuit by changing its resistance.",
    "Controle a corrente de um circuito mudando a resistência.",
  ),
  key: "ohms-law",
  minutes: 3,
  skills: ["ohms-law"],
  steps: [
    {
      content: {
        text: t(
          "Divide voltage in volts (V) by resistance in ohms (Ω) to find the **current** in amperes (A). With the same battery, doubling the resistance cuts the current in half.",
          "Divida a tensão em volts (V) pela resistência em ohms (Ω) para achar a **corrente** em amperes (A). Com a mesma bateria, dobrar a resistência reduz a corrente pela metade.",
        ),
        title: t("What limits the current?", "O que limita a corrente?"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          answer: 0.5,
          explanation: t(
            "At 12 Ω, the current is 6 V ÷ 12 Ω = 0.5 A. Reducing the resistance from 30 Ω lets more current flow through the lamp.",
            "Com 12 Ω, a corrente é 6 V ÷ 12 Ω = 0,5 A. Ao reduzir a resistência de 30 Ω para 12 Ω, passa mais corrente pela lâmpada.",
          ),
          inputs: [{ name: "R", value: 12 }],
          kind: "numeric",
          output: "current",
          question: t("What current flows through the lamp?", "Qual é a corrente na lâmpada?"),
          tolerance: { kind: "absolute", value: 0 },
          unit: "A",
        },
        data: { isExample: true },
        fields: {
          outputs: [
            { formula: "6 / R", id: "current", label: t("Current", "Corrente"), unit: "A" },
          ],
          variables: [
            {
              initial: 30,
              label: t("Total resistance", "Resistência total"),
              max: 30,
              min: 6,
              name: "R",
              step: 2,
              unit: "Ω",
            },
          ],
        },
        practice: {
          bridge: {
            text: t(
              "A 6 V battery powers a lamp. Change the circuit’s total resistance and watch the current. The more current flows through this lamp, the brighter it shines.",
              "Uma bateria de 6 V alimenta uma lâmpada. Mude a resistência total do circuito e observe a corrente. Quanto mais corrente passa por essa lâmpada, mais forte ela brilha.",
            ),
            title: t("Let’s adjust a lamp’s brightness.", "Vamos ajustar o brilho de uma lâmpada."),
          },
          hints: [
            {
              text: t(
                "Move the slider and watch the reading in amperes above the graph.",
                "Mova o controle e observe a leitura em amperes acima do gráfico.",
              ),
            },
            {
              text: t(
                "If the current is too low, reduce the resistance. If it’s too high, increase it.",
                "Se a corrente estiver baixa demais, reduza a resistência. Se passar do alvo, aumente a resistência.",
              ),
            },
          ],
        },
        prompt: t(
          "Adjust the resistance to get a current of 0.5 A.",
          "Ajuste a resistência até a corrente chegar a 0,5 A.",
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
            t("The current halves", "A corrente cai pela metade"),
            t(
              "The same voltage is divided by twice the resistance.",
              "A mesma tensão é dividida pelo dobro da resistência.",
            ),
            true,
          ),
          option(
            "b",
            t("The current doubles", "A corrente dobra"),
            t("More resistance reduces the current.", "Mais resistência reduz a corrente."),
          ),
        ],
        question: t(
          "With the same battery, what happens if you double the resistance?",
          "Com a mesma bateria, o que acontece se você dobrar a resistência?",
        ),
      },
      kind: "check",
    },
  ],
  title: t("Ohm’s law", "Lei de Ohm"),
};

import { t } from "../../../_utils/localize";
import { option } from "../../content";
import { type SeedLesson } from "../../types";

/** Its screens tell the walk through a park in words, so a learner can ask for them drawn. */
export const arrowsWithSizeLesson: SeedLesson = {
  canDo: t(
    "You'll write a move from one point to another as a vector, and tell two moves apart.",
    "Você vai escrever um deslocamento de um ponto a outro como um vetor e diferenciar dois deslocamentos.",
  ),
  description: t(
    "Why 5 m/s north isn't the same as 5 m/s east.",
    "Por que 5 m/s para o norte não é o mesmo que 5 m/s para o leste.",
  ),
  key: "arrows-with-size",
  minutes: 4,
  skills: ["vector-concept"],
  steps: [
    {
      content: {
        text: t(
          "You walk from the park gate **A** to the fountain **B**. The fountain is 4 steps east and 2 steps north of the gate.\n\nThat walk is a **vector**: it has a size and a direction. We write it as ⟨4, 2⟩: 4 across, then 2 up.",
          "Você caminha do portão do parque **A** até a fonte **B**. A fonte fica 4 passos a leste e 2 passos ao norte do portão.\n\nEssa caminhada é um **vetor**: tem tamanho e direção. Escrevemos ⟨4, 2⟩: 4 para o lado, depois 2 para cima.",
        ),
        title: t("From the gate to the fountain", "Do portão até a fonte"),
      },
      kind: "explanation",
      skill: "vector-concept",
    },
    {
      content: {
        text: t(
          "Walking 4 steps north and 2 steps east also covers the same distance from the gate. But it ends somewhere else: at the bench, not the fountain.\n\nSame size, different direction, different vector: ⟨2, 4⟩ is not ⟨4, 2⟩.",
          "Andar 4 passos ao norte e 2 a leste também cobre a mesma distância a partir do portão. Mas termina em outro lugar: no banco, não na fonte.\n\nMesmo tamanho, direção diferente, vetor diferente: ⟨2, 4⟩ não é ⟨4, 2⟩.",
        ),
        title: t("Same size, other direction", "Mesmo tamanho, outra direção"),
      },
      kind: "explanation",
      skill: "vector-concept",
    },
    {
      content: {
        basis: null,
        options: [
          option(
            "right",
            t("⟨3, 1⟩", "⟨3, 1⟩"),
            t(
              "3 steps east is the across part and 1 step north is the up part.",
              "3 passos a leste é a parte para o lado e 1 passo ao norte é a parte para cima.",
            ),
            true,
          ),
          option(
            "swapped",
            t("⟨1, 3⟩", "⟨1, 3⟩"),
            t(
              "That walks 1 east and 3 north: the across part comes first.",
              "Isso anda 1 a leste e 3 ao norte: a parte para o lado vem primeiro.",
            ),
          ),
          option(
            "size",
            t("⟨4⟩", "⟨4⟩"),
            t(
              "A vector keeps both parts, not only how far you walked in total.",
              "Um vetor guarda as duas partes, não só quanto você andou no total.",
            ),
          ),
        ],
        question: t(
          "From the gate, the café is 3 steps east and 1 step north. Which vector is the walk?",
          "Do portão, o café fica 3 passos a leste e 1 passo ao norte. Qual vetor é a caminhada?",
        ),
      },
      kind: "check",
      skill: "vector-concept",
    },
  ],
  title: t("Arrows with size and direction", "Setas com tamanho e direção"),
};

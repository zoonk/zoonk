import { t } from "../../../_utils/localize";
import { option } from "../../content";
import { type SeedLesson } from "../../types";

export const poem: SeedLesson = {
  description: t(
    "Find the words that shift the scene.",
    "Encontre as palavras que mudam o cenário.",
  ),
  key: "two-places",
  minutes: 2,
  skills: ["scene-shift"],
  steps: [
    {
      content: {
        text: t(
          "In “I miss the sea,” you know what someone misses. In “I miss the sea back home,” two more words tell you the speaker is away. Even a small word can move a scene.",
          "Em “Sinto falta do mar”, você sabe do que a pessoa sente falta. Em “Sinto falta do mar de casa”, duas palavras a mais sugerem que ela está longe. Até uma palavra curta pode mudar o cenário.",
        ),
        title: t("Where is the speaker?", "Onde está quem fala?"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          explanation: t(
            "The rain connects the window in front of the speaker to the roof they remember.",
            "A chuva liga a janela do presente ao telhado da lembrança.",
          ),
          kind: "interaction",
        },
        fields: {
          groups: [
            {
              id: "now",
              label: t("Present", "Presente"),
              rule: t("What happens by the window.", "O que acontece junto à janela."),
            },
            {
              id: "then",
              label: t("Memory", "Lembrança"),
              rule: t("What the speaker recalls.", "O que a pessoa recorda."),
            },
          ],
          items: [
            {
              groupId: "now",
              id: "glass",
              text: t("Here the rain taps on glass.", "Aqui a chuva toca no vidro."),
              why: t("“Here” is beside the speaker.", "“Aqui” é onde a pessoa está."),
            },
            {
              groupId: "now",
              id: "eyes",
              text: t("I close my eyes.", "Fecho os olhos."),
              why: t(
                "The speaker does it now, listening to the rain.",
                "A pessoa faz isso agora, ouvindo a chuva.",
              ),
            },
            {
              groupId: "then",
              id: "tin",
              text: t("There the rain drums on tin.", "Lá a chuva bate na lata."),
              why: t("“There” is somewhere else.", "“Lá” é outro lugar."),
            },
            {
              groupId: "then",
              id: "roof",
              text: t("I hear my old roof.", "Ouço meu antigo telhado."),
              why: t(
                "The sound takes us back to the old roof.",
                "O som traz de volta o telhado antigo.",
              ),
            },
          ],
        },
        practice: {
          bridge: {
            text: t(
              "The speaker closes their eyes and the rain sounds different. Find the lines where the scene moves.",
              "A pessoa fecha os olhos e o som da chuva muda. Encontre os versos em que o cenário muda.",
            ),
            title: t("Follow the sound of rain.", "Siga o som da chuva."),
          },
          hints: [
            { text: t("Ask where each sound comes from.", "Pergunte de onde vem cada som.") },
            {
              text: t(
                "Which words would change if the speaker switched places?",
                "Que palavras mudariam se a pessoa trocasse de lugar?",
              ),
            },
          ],
        },
        prompt: t("Where does each line happen?", "Onde acontece cada verso?"),
        template: "categorize",
      },
      kind: "activity",
      screen: "application",
    },
  ],
  title: t("Two places in a poem", "Dois lugares no poema"),
};

export const falseClaim: SeedLesson = {
  description: t(
    "Find what an answer adds to the text.",
    "Descubra o que uma alternativa acrescenta ao texto.",
  ),
  key: "one-word",
  minutes: 2,
  skills: ["claim-scope"],
  steps: [
    {
      content: {
        text: t(
          "A notice says that some buses run at night. An answer says all buses do. Even though most of the words match, the notice doesn’t support that bigger claim.",
          "Um aviso diz que alguns ônibus circulam à noite. Uma alternativa diz que todos circulam. Quase todas as palavras coincidem, mas o aviso não permite concluir isso sobre a frota inteira.",
        ),
        title: t("Test the whole claim", "Confira a frase inteira"),
      },
      kind: "explanation",
    },
    {
      content: {
        basis: null,
        context: t(
          "The library opens Tuesday through Saturday. On Saturdays there’s a reading circle for children.\n\nB) The library opens only on Saturdays.",
          "A biblioteca abre de terça a sábado. Aos sábados, há uma roda de leitura para crianças.\n\nB) A biblioteca abre apenas aos sábados.",
        ),
        options: [
          option(
            "a",
            t("only", "apenas"),
            t(
              "It rules out Tuesday through Friday, when the library is open too.",
              "Exclui os dias de terça a sexta, quando a biblioteca também abre.",
            ),
            true,
          ),
          option(
            "b",
            t("opens", "abre"),
            t(
              "The notice says the library opens too.",
              "O aviso também diz que a biblioteca abre.",
            ),
          ),
          option(
            "c",
            t("Saturdays", "sábados"),
            t("The library does open on Saturdays.", "A biblioteca abre mesmo aos sábados."),
          ),
        ],
        question: t("Which word makes answer B false?", "Que palavra torna a alternativa B falsa?"),
      },
      kind: "check",
      screen: "application",
    },
  ],
  title: t("One word too far", "Uma palavra a mais"),
};

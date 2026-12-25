import { t } from "../../../_utils/localize";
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
          excerpt: t(
            "Here the rain taps on glass.\nI close my eyes.\nThere the rain drums on tin.\nI hear my old roof.",
            "Aqui a chuva toca no vidro.\nFecho os olhos.\nLá a chuva bate na lata.\nOuço meu antigo telhado.",
          ),
          passages: [
            {
              id: "a",
              target: {
                reason: t("The speaker is by the glass.", "É onde a pessoa está, junto ao vidro."),
                side: t("Present", "Presente"),
              },
              text: t("Here", "Aqui"),
            },
            { id: "b", text: t("rain", "chuva") },
            { id: "c", text: t("taps", "toca") },
            { id: "d", text: t("glass", "vidro") },
            { id: "e", text: t("close", "Fecho") },
            { id: "f", text: t("eyes", "olhos") },
            {
              id: "g",
              target: {
                reason: t(
                  "The sound takes us back to the old roof.",
                  "O som traz de volta o telhado antigo.",
                ),
                side: t("Memory", "Lembrança"),
              },
              text: t("There", "Lá"),
            },
            { id: "h", occurrence: 2, text: t("rain", "chuva") },
            { id: "i", text: t("drums", "bate") },
            { id: "j", text: t("tin", "lata") },
            { id: "k", text: t("hear", "Ouço") },
            { id: "l", text: t("old", "antigo") },
            { id: "m", text: t("roof", "telhado") },
          ],
          title: t("At the window", "Na janela"),
        },
        practice: {
          bridge: {
            text: t(
              "The speaker closes their eyes and the rain sounds different. Find the two words that move the scene without naming a town or a street.",
              "A pessoa fecha os olhos e o som da chuva muda. Encontre as duas palavras que mudam o cenário sem citar uma cidade ou uma rua.",
            ),
            title: t("Follow the sound of rain.", "Siga o som da chuva."),
          },
          hints: [
            {
              text: t(
                "Tap an underlined word to mark it. Tap it again to undo.",
                "Toque numa palavra sublinhada para marcar. Toque de novo para desmarcar.",
              ),
            },
            {
              text: t(
                "Ask where each sound comes from. Which words would change if the speaker switched places?",
                "De onde vem cada som? Que palavras mudariam se a pessoa trocasse de lugar?",
              ),
            },
          ],
        },
        prompt: t(
          "Mark the two words that point to different places.",
          "Marque as duas palavras que indicam lugares diferentes.",
        ),
        template: "markText",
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
        check: {
          explanation: t(
            "Saturday is the day of the reading circle. The question asks about opening days, which start on Tuesday.",
            "Sábado é o dia da roda de leitura. A pergunta é sobre os dias de funcionamento, que começam na terça.",
          ),
          kind: "interaction",
        },
        fields: {
          excerpt: t(
            "The library opens Tuesday through Saturday. On Saturdays there’s a reading circle for children.\n\nB) The library opens only on Saturdays.",
            "A biblioteca abre de terça a sábado. Aos sábados, há uma roda de leitura para crianças.\n\nB) A biblioteca abre apenas aos sábados.",
          ),
          passages: [
            { id: "a", occurrence: 2, text: t("library", "biblioteca") },
            { id: "b", occurrence: 2, text: t("opens", "abre") },
            {
              id: "c",
              target: {
                reason: t(
                  "It rules out Tuesday through Friday, when the library is open too.",
                  "Exclui os dias de terça a sexta, quando a biblioteca também abre.",
                ),
              },
              text: t("only", "apenas"),
            },
            { id: "e", occurrence: 2, text: t("Saturdays", "sábados") },
          ],
        },
        practice: {
          bridge: {
            text: t(
              "A question asks when the library opens. Compare the answer with the notice and find the word that changes the schedule.",
              "Uma questão pergunta quando a biblioteca abre. Compare a resposta com o aviso e encontre a palavra que muda o horário de funcionamento.",
            ),
            title: t("Check answer B.", "Confira a alternativa B."),
          },
          hints: [
            {
              text: t(
                "Tap a word in B. Tap a different word to change your mark.",
                "Toque numa palavra da alternativa B. Para trocar, toque em outra.",
              ),
            },
            {
              text: t(
                "Read B again, leaving out one word at a time. When does it agree with the notice?",
                "Releia a alternativa sem uma palavra de cada vez. Quando ela passa a combinar com o aviso?",
              ),
            },
          ],
        },
        prompt: t(
          "Mark the word that makes answer B false.",
          "Marque a palavra que torna a alternativa B falsa.",
        ),
        template: "markText",
      },
      kind: "activity",
      screen: "application",
    },
  ],
  title: t("One word too far", "Uma palavra a mais"),
};

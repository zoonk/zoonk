import { t } from "../../../_utils/localize";
import { option } from "../../content";
import { type SeedLesson } from "../../types";

export const clearEmail: SeedLesson = {
  description: t(
    "Make a request easy to find and act on.",
    "Faça um pedido fácil de encontrar e atender.",
  ),
  key: "clear-email",
  minutes: 2,
  skills: ["write-request"],
  steps: [
    {
      content: {
        text: t(
          "A week from now, which words would you search for? Put the **document** and the **month** in the subject. Open with what you need the reader to do.",
          "Daqui a uma semana, que palavras você buscaria? Coloque o **documento** e o **mês** no assunto. Abra o e-mail com o que você precisa que a pessoa faça.",
        ),
        title: t("A subject you can search for", "Um assunto fácil de buscar"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          explanation: t(
            "The document and month distinguish this email from other requests. A direct question tells Bea how to help.",
            "O documento e o mês distinguem este e-mail de outros pedidos. Uma pergunta direta mostra à Bia como ajudar.",
          ),
          kind: "explore",
        },
        fields: {
          criteria: [
            {
              observed: t(
                "You ask Bea to send the report.",
                "Você pede que a Bia envie o relatório.",
              ),
              suggestion: t(
                "Ask Bea to send the report in the first sentence.",
                "Peça o envio do relatório já na primeira frase.",
              ),
            },
            {
              observed: t(
                "The subject names the sales report.",
                "O assunto identifica o relatório de vendas.",
              ),
              suggestion: t(
                "Name the sales report in the subject.",
                "Identifique o relatório de vendas no assunto.",
              ),
            },
            {
              observed: t("The subject singles out June.", "O assunto destaca o mês de junho."),
              suggestion: t(
                "Add June to the subject so Bea can find it later.",
                "Inclua junho no assunto para a Bia achar o e-mail depois.",
              ),
            },
          ],
          parts: [
            {
              id: "subject",
              label: t("Subject", "Assunto"),
              original: t("Numbers", "Números"),
              sample: t("June sales report", "Junho — relatório de vendas"),
            },
            {
              id: "opening",
              label: t("First sentence", "Primeira frase"),
              original: t(
                "I wanted to talk about last month.",
                "Queria falar sobre o mês passado.",
              ),
              sample: t(
                "Bea, could you send me the report by Friday?",
                "Bia, você pode me enviar o relatório até sexta?",
              ),
            },
          ],
          situation: t(
            "Bea has the sales report for June. You need a copy by Friday for the shareholder meeting.",
            "A Bia tem o relatório de vendas de junho. Você precisa de uma cópia até sexta para a reunião de acionistas.",
          ),
          stretch: t(
            "Try putting the deadline in the subject too.",
            "Experimente colocar o prazo também no assunto.",
          ),
        },
        practice: {
          bridge: {
            text: t(
              "Rewrite the subject and opening so Bea knows what to send. Then compare the two versions. Several wordings can work.",
              "Reescreva o assunto e a abertura para a Bia saber o que enviar. Depois compare as versões. Há várias formas de pedir.",
            ),
            title: t("Let’s make this email clearer.", "Vamos deixar o e-mail mais claro."),
          },
          hints: [
            {
              text: t(
                "Write your version below each original line.",
                "Escreva sua versão abaixo de cada trecho original.",
              ),
            },
            {
              text: t(
                "Which month sets this report apart? What do you want Bea to do?",
                "Que mês distingue esse relatório dos outros? O que a Bia precisa fazer?",
              ),
            },
          ],
        },
        prompt: t("Rewrite the two lines.", "Reescreva os dois trechos."),
        template: "shortWriting",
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
            t("March receipts", "Recibos de março"),
            t("The month distinguishes this batch.", "O mês distingue esse lote dos outros."),
            true,
          ),
          option(
            "b",
            t("All the receipts", "Todos os recibos"),
            t("This could refer to any month.", "Pode ser de qualquer mês."),
          ),
        ],
        question: t(
          "Which subject helps you find one month’s receipts?",
          "Que assunto ajuda a achar os recibos de um mês?",
        ),
      },
      kind: "check",
    },
  ],
  title: t("A clear email", "Um e-mail claro"),
};

export const teamNotice: SeedLesson = {
  description: t("Give a group one clear next step.", "Deixe um próximo passo claro para o grupo."),
  key: "team-notice",
  minutes: 2,
  skills: ["write-notice"],
  steps: [
    {
      content: {
        text: t(
          "When a meeting changes, lead with **what changed**. Then tell people what to do. Leave out details they can’t act on.",
          "Quando uma reunião muda, comece pelo que **mudou**. Depois diga o que fazer. Deixe de fora os detalhes que não ajudam o grupo a agir.",
        ),
        title: t("One message to remember", "Um recado para lembrar"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          explanation: t(
            "The new room tells people where to go. Mentioning the old room helps anyone still heading there.",
            "A nova sala indica para onde ir. Mencionar a sala antiga ajuda quem ainda está a caminho dela.",
          ),
          kind: "explore",
        },
        fields: {
          criteria: [
            {
              observed: t("You direct the group to room 4.", "Você orienta o grupo a ir à sala 4."),
              suggestion: t(
                "Tell the group which room to go to.",
                "Indique para qual sala o grupo deve ir.",
              ),
            },
            {
              observed: t(
                "You name the shareholder meeting.",
                "Você identifica a reunião de acionistas.",
              ),
              suggestion: t(
                "Name the meeting so listeners know who the notice is for.",
                "Diga qual é a reunião para ficar claro a quem se dirige o aviso.",
              ),
            },
            {
              observed: t(
                "You mention the move from room 2.",
                "Você menciona a mudança da sala 2.",
              ),
              suggestion: t(
                "Mention the old room for anyone already on their way.",
                "Mencione a sala anterior para quem já está a caminho.",
              ),
            },
          ],
          parts: [
            {
              id: "notice",
              label: t("Announcement", "Aviso"),
              sample: t(
                "The shareholder meeting has moved from room 2. Please head to room 4.",
                "A reunião de acionistas saiu da sala 2. Por favor, sigam para a sala 4.",
              ),
            },
          ],
          situation: t(
            "The shareholder meeting starts in five minutes. The projector in room 2 broke, so the meeting has moved to room 4. People are arriving in the lobby.",
            "Faltam cinco minutos para a reunião de acionistas. O projetor da sala 2 quebrou e a reunião passou para a sala 4. O pessoal está chegando ao saguão.",
          ),
          stretch: t(
            "Try starting with the destination so people hear it first.",
            "Experimente abrir com o destino para o grupo ouvir essa informação primeiro.",
          ),
        },
        practice: {
          bridge: {
            text: t(
              "You’ll speak to people in the lobby. Write a line they can follow after hearing it once. Different wordings can work.",
              "Você vai falar com quem está no saguão. Escreva um recado fácil de seguir ao ouvir uma vez. Há várias maneiras de avisar.",
            ),
            title: t("Let’s prepare a short notice.", "Vamos preparar um aviso curto."),
          },
          hints: [
            {
              text: t(
                "Type what you’d say to the group.",
                "Escreva no campo o que você diria ao grupo.",
              ),
            },
            {
              text: t(
                "Which detail helps someone heading for the old room?",
                "Que detalhe ajuda quem vai para a sala antiga?",
              ),
            },
          ],
        },
        prompt: t("Write the announcement.", "Escreva o aviso."),
        template: "shortWriting",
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
            t("The cause of the delay", "A causa do atraso"),
            t(
              "The reason doesn’t tell listeners when to return.",
              "O motivo não diz quando voltar.",
            ),
          ),
          option(
            "b",
            t("The new start time", "O novo horário"),
            t("People can plan when to come back.", "Assim dá para planejar a volta."),
            true,
          ),
        ],
        question: t(
          "A vote is delayed. What helps people return on time?",
          "Uma votação atrasou. O que ajuda o grupo a voltar na hora certa?",
        ),
      },
      kind: "check",
    },
  ],
  title: t("A short announcement", "Um aviso curto"),
};

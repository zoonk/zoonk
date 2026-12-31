import { t } from "../_utils/localize";
import { option } from "./content";
import { kanbanCovers } from "./covers/kanban-covers";
import { type SeedCourse, type SeedLesson } from "./types";

const firstBoard: SeedLesson = {
  description: t(
    "Show the status of each print job on a board.",
    "Mostre no quadro em que etapa está cada pedido.",
  ),
  key: "first-board",
  minutes: 3,
  skills: ["card-position"],
  steps: [
    {
      content: {
        text: t(
          "A **Kanban board** shows where each job stands. When printing starts, its card moves from **To do** to **Doing**. When the order is ready, the same card moves to **Done**.",
          "O **quadro Kanban** mostra em que etapa está cada pedido. Quando a impressão começa, o cartão passa de **A fazer** para **Fazendo**. Quando o pedido fica pronto, o mesmo cartão vai para **Feito**.",
        ),
        title: t("One card per job", "Um cartão por pedido"),
      },
      kind: "explanation",
    },
    {
      content: {
        text: t(
          "Take an order for 50 tickets. Before the first copy, it belongs in **To do**. With 30 printed, it’s in **Doing**. Only when all 50 are ready does it reach **Done**.",
          "Imagine um pedido de 50 ingressos. Antes da primeira cópia, o cartão fica em **A fazer**. Com 30 impressos, fica em **Fazendo**. Só vai para **Feito** quando os 50 estiverem prontos.",
        ),
        title: t("Which column?", "Qual coluna?"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          explanation: t(
            "The card tracks printing. It moves once when the first copy starts and again when the last copy is ready.",
            "O cartão acompanha a impressão. Ele muda de coluna quando a primeira cópia começa a sair e de novo quando a última fica pronta.",
          ),
          kind: "interaction",
        },
        fields: {
          groups: [
            {
              id: "waiting",
              label: t("To do", "A fazer"),
              rule: t("Printing hasn’t started.", "A impressão não começou."),
            },
            {
              id: "active",
              label: t("Doing", "Fazendo"),
              rule: t("Some copies are still missing.", "Ainda faltam cópias."),
            },
            {
              id: "done",
              label: t("Done", "Feito"),
              rule: t("Every copy is ready.", "Todas as cópias estão prontas."),
            },
          ],
          items: [
            {
              groupId: "active",
              id: "posters",
              text: t(
                "Posters: the last copy is coming out of the printer.",
                "Cartazes: a última cópia está saindo da impressora.",
              ),
              why: t(
                "The printer is still working on the last poster.",
                "A impressora ainda está imprimindo o último cartaz.",
              ),
            },
            {
              groupId: "done",
              id: "badges",
              text: t(
                "Badges: the customer picked up the whole order.",
                "Crachás: o cliente já retirou o pedido inteiro.",
              ),
              why: t(
                "Every badge was ready for pickup.",
                "Todos os crachás ficaram prontos para a retirada.",
              ),
            },
            {
              groupId: "waiting",
              id: "invitations",
              text: t(
                "Invitations: the design is approved, and printing starts tomorrow.",
                "Convites: o cliente aprovou a arte, e a impressão começa amanhã.",
              ),
              why: t(
                "The shop hasn’t printed the first invitation yet.",
                "A gráfica ainda não imprimiu o primeiro convite.",
              ),
            },
          ],
        },
        practice: {
          bridge: {
            text: t(
              "Show the next shift where each of three print jobs stands.",
              "O próximo turno precisa saber como está a impressão de três pedidos.",
            ),
            title: t("Your turn at the print shop", "Sua vez na gráfica"),
          },
          hints: [
            {
              text: t(
                "Read what happened to each order last.",
                "Leia o que aconteceu por último com cada pedido.",
              ),
            },
            {
              text: t(
                "Has the first copy started? Is the last one ready?",
                "A impressão da primeira cópia já começou? A última já ficou pronta?",
              ),
            },
          ],
        },
        prompt: t("Put each order in its column.", "Coloque cada pedido na sua coluna."),
        template: "categorize",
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
            t("Doing", "Fazendo"),
            t(
              "Printing has started and the order is still open.",
              "A impressão começou e o pedido ainda está em andamento.",
            ),
            true,
          ),
          option(
            "b",
            t("Done", "Feito"),
            t(
              "The whole order has to be ready first.",
              "O pedido inteiro precisa ficar pronto primeiro.",
            ),
          ),
        ],
        question: t(
          "The flyers are half printed. Where does their card go?",
          "Metade dos folhetos já saiu da impressora. Onde fica o cartão?",
        ),
      },
      kind: "check",
    },
  ],
  title: t("Your first board", "Seu primeiro quadro"),
};

const printShop: SeedLesson = {
  description: t(
    "See how a limit changes each order’s share of the day.",
    "Veja como um limite muda a parte do dia de cada pedido.",
  ),
  key: "print-shop",
  minutes: 3,
  skills: ["work-in-progress"],
  steps: [
    {
      content: {
        text: t(
          "A **work in progress limit** caps how many orders the team prints at once. With a limit of two, a third order waits until a spot opens.",
          "O **limite de trabalho em andamento** define quantos pedidos a equipe imprime ao mesmo tempo. Com limite de dois, o terceiro pedido espera até abrir uma vaga.",
        ),
        title: t("How many at once?", "Quantos de cada vez?"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          answer: 3,
          explanation: t(
            "With two orders at once, each gets half of the six-hour day. With all six, each would get just one hour, so none would be ready soon.",
            "Com dois pedidos ao mesmo tempo, cada um recebe metade do dia de seis horas. Com os seis, cada um receberia só uma hora, e nenhum ficaria pronto logo.",
          ),
          inputs: [{ name: "limit", value: 2 }],
          kind: "numeric",
          output: "hours",
          question: t("How many hours does each order get?", "Quantas horas cada pedido recebe?"),
          tolerance: { kind: "absolute", value: 0 },
          unit: "h",
        },
        fields: {
          outputs: [
            {
              formula: "6 / limit",
              id: "hours",
              label: t("Hours for each order", "Horas por pedido"),
              unit: "h",
            },
          ],
          variables: [
            {
              initial: 6,
              label: t("Orders at once", "Pedidos de uma vez"),
              max: 6,
              min: 1,
              name: "limit",
              step: 1,
            },
          ],
        },
        practice: {
          bridge: {
            text: t(
              "Six orders are waiting. The team works six hours a day and splits them evenly among the orders in progress.",
              "Há seis pedidos na fila. A equipe trabalha seis horas por dia e divide esse tempo por igual entre os pedidos em andamento.",
            ),
            title: t("Let’s run the print shop.", "Vamos organizar a gráfica."),
          },
          hints: [
            { text: t("Move the limit and watch the hours.", "Mude o limite e observe as horas.") },
            {
              text: t(
                "Fewer orders at once means a bigger share for each.",
                "Menos pedidos de uma vez, uma parte maior para cada um.",
              ),
            },
          ],
        },
        prompt: t("Give each order 3 hours a day.", "Dê 3 horas por dia a cada pedido."),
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
            t("Wait", "Esperar"),
            t(
              "Both spots are taken. A printer has to finish an order first.",
              "As duas vagas estão ocupadas. A equipe precisa terminar um pedido antes.",
            ),
            true,
          ),
          option(
            "b",
            t("Start the tickets", "Começar os ingressos"),
            t(
              "That would put three jobs in progress at once.",
              "Assim, ficariam três pedidos em andamento ao mesmo tempo.",
            ),
          ),
        ],
        question: t(
          "The limit is two. The team is printing posters and badges. A ticket order arrives. What should the team do with it?",
          "O limite é dois. A equipe está imprimindo cartazes e crachás. Chega um pedido de ingressos. O que a equipe deve fazer com ele?",
        ),
      },
      kind: "check",
    },
  ],
  title: t("The print shop", "A gráfica"),
};

const repairShop: SeedLesson = {
  description: t(
    "See what waits behind a long repair.",
    "Veja o que fica esperando atrás de um conserto demorado.",
  ),
  key: "repair-queue",
  minutes: 3,
  skills: ["repair-flow"],
  steps: [
    {
      content: {
        text: t(
          "A mechanic works on one bike at a time. While she rebuilds a wheel, a quick brake adjustment has to wait. Raising the **limit** lets her split the day between bikes.",
          "Uma mecânica cuida de uma bicicleta por vez. Enquanto ela monta uma roda, até um ajuste rápido de freio precisa esperar. Aumentar o **limite** permite dividir o dia entre as bicicletas.",
        ),
        title: t("When one job takes days", "Quando um serviço leva dias"),
      },
      kind: "explanation",
    },
    {
      content: {
        check: {
          explanation: t(
            "Working on the wheel alone gets it ready sooner. Sharing the day lets the quick repairs out first. The best limit depends on which repairs need to leave first.",
            "Com um serviço por vez, a roda fica pronta antes. Dividir o dia libera primeiro os consertos rápidos. O melhor limite depende de quais serviços precisam sair primeiro.",
          ),
          kind: "interaction",
        },
        fields: {
          groups: [
            {
              id: "one",
              label: t("Limit of one", "Limite de um"),
              rule: t(
                "The first repair gets the whole day.",
                "O primeiro conserto recebe o dia inteiro.",
              ),
            },
            {
              id: "three",
              label: t("Limit of three", "Limite de três"),
              rule: t("The day is split between bikes.", "O dia é dividido entre as bicicletas."),
            },
          ],
          items: [
            {
              groupId: "one",
              id: "wheel",
              text: t(
                "The wheel is ready as soon as it can be.",
                "A roda fica pronta o mais cedo possível.",
              ),
              why: t("Nothing else takes time from it.", "Nada mais tira tempo dela."),
            },
            {
              groupId: "one",
              id: "brakes",
              text: t("The brakes wait for the wheel.", "O freio espera a roda."),
              why: t(
                "The next job starts only when a spot opens.",
                "O próximo serviço só começa quando abre uma vaga.",
              ),
            },
            {
              groupId: "three",
              id: "chain",
              text: t(
                "The chain starts on the first morning.",
                "A corrente começa já na primeira manhã.",
              ),
              why: t(
                "It’s third in line, and there’s room for it.",
                "Ela é a terceira da fila, e há vaga para ela.",
              ),
            },
            {
              groupId: "three",
              id: "slow",
              text: t("The wheel takes extra days.", "A roda leva dias a mais."),
              why: t(
                "It shares the mechanic with other jobs.",
                "Ela divide a mecânica com outros serviços.",
              ),
            },
          ],
        },
        practice: {
          bridge: {
            text: t(
              "The line is wheel, brakes, chain. Each morning the mechanic takes the next jobs and divides her time equally.",
              "A fila é roda, freio e corrente. Toda manhã a mecânica pega os próximos serviços e divide o tempo por igual.",
            ),
            title: t("Let’s try both limits.", "Vamos testar os dois limites."),
          },
          hints: [
            {
              text: t(
                "Count how many bikes are on the stand.",
                "Conte quantas bicicletas estão na bancada.",
              ),
            },
            { text: t("Ask who is still in line.", "Pergunte quem ainda está na fila.") },
          ],
        },
        prompt: t("Which limit makes this happen?", "Com qual limite isso acontece?"),
        template: "categorize",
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
            t("The first repair", "O primeiro conserto"),
            t("It gets the whole day.", "Ele recebe o dia inteiro."),
          ),
          option(
            "b",
            t("A quick repair behind it", "Um conserto rápido na fila"),
            t(
              "It has to wait until the first job is done.",
              "Ele precisa esperar até o fim do primeiro serviço.",
            ),
            true,
          ),
        ],
        question: t(
          "A long repair is first. What can a limit of one delay?",
          "Um conserto demorado vem primeiro. O que o limite de um pode atrasar?",
        ),
      },
      kind: "check",
    },
  ],
  title: t("The repair queue", "A fila de consertos"),
};

export const kanbanCourse: SeedCourse = {
  category: "business",
  chapters: [
    {
      description: printShop.description,
      key: "flow",
      lessons: [firstBoard, printShop, repairShop],
      level: "beginner",
      objectives: [firstBoard.description, printShop.description, repairShop.description],
      title: t("Work in progress", "Trabalho em andamento"),
    },
  ],
  covers: kanbanCovers,
  description: t(
    "Track jobs as they move from a queue to delivery.",
    "Acompanhe tarefas da fila até a entrega.",
  ),
  format: "core",
  items: [],
  key: "kanban",
  languages: ["en", "pt"],
  skills: [
    {
      description: firstBoard.description,
      key: "card-position",
      level: "beginner",
      name: t("Place a card", "Posicionar um cartão"),
    },
    {
      description: printShop.description,
      key: "work-in-progress",
      level: "beginner",
      name: t("Read a Kanban board", "Ler um quadro Kanban"),
    },
    {
      description: repairShop.description,
      key: "repair-flow",
      level: "beginner",
      name: t("Compare work limits", "Comparar limites de trabalho"),
    },
  ],
  slug: t("kanban", "kanban-pt"),
  title: t("Kanban", "Kanban"),
};

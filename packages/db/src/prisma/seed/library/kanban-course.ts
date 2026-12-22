import { t } from "../_utils/localize";
import { option } from "./content";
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
          cards: [
            {
              accepts: ["active"],
              label: t("Posters", "Cartazes"),
              reason: t(
                "The printer is still working on the last poster.",
                "A impressora ainda está imprimindo o último cartaz.",
              ),
              state: t(
                "The last copy is coming out of the printer.",
                "A última cópia está saindo da impressora.",
              ),
            },
            {
              accepts: ["done"],
              label: t("Badges", "Crachás"),
              reason: t(
                "Every badge was ready for pickup.",
                "Todos os crachás ficaram prontos para a retirada.",
              ),
              state: t(
                "The customer picked up the whole order.",
                "O cliente já retirou o pedido inteiro.",
              ),
            },
            {
              accepts: ["waiting"],
              label: t("Invitations", "Convites"),
              reason: t(
                "The shop hasn’t printed the first invitation yet.",
                "A gráfica ainda não imprimiu o primeiro convite.",
              ),
              state: t(
                "The design is approved. Printing starts tomorrow.",
                "O cliente aprovou a arte. A impressão começa amanhã.",
              ),
            },
          ],
          columns: {
            active: t("Doing", "Fazendo"),
            done: t("Done", "Feito"),
            waiting: t("To do", "A fazer"),
          },
          mode: "place",
        },
        practice: {
          bridge: {
            text: t(
              "Show the next shift where each of three print jobs stands. Pick a card, then its column. Pick it again to move it.",
              "O próximo turno precisa saber como está a impressão de três pedidos. Toque em um cartão e depois na coluna. Para mudar de lugar, toque no cartão de novo.",
            ),
            title: t("Your turn at the print shop", "Sua vez na gráfica"),
          },
          hints: [
            {
              text: t(
                "Pick an order, then tap a column heading.",
                "Escolha um pedido e toque no nome de uma coluna.",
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
        template: "board",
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
    "Follow six print jobs across a Kanban board.",
    "Acompanhe seis pedidos no quadro Kanban.",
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
          explanation: t(
            "With six orders at once, each gets just a sixth of the day. With two, each gets half a day. That lets the shop finish the first orders sooner and pick up new ones the next morning.",
            "Com seis pedidos ao mesmo tempo, cada um recebe só um sexto do dia. Com dois, cada um recebe metade do dia. Assim a gráfica termina os primeiros pedidos mais cedo e começa outros na manhã seguinte.",
          ),
          kind: "explore",
        },
        fields: {
          capacity: 6,
          cards: [
            { label: t("Invitations", "Convites"), work: 4 },
            { label: t("Posters", "Cartazes"), work: 6 },
            { label: t("Badges", "Crachás"), work: 6 },
            { label: t("Flyers", "Folhetos"), work: 9 },
            { label: t("Signs", "Placas"), work: 8 },
            { label: t("Tickets", "Ingressos"), work: 8 },
          ],
          columns: {
            active: t("Doing", "Fazendo"),
            done: t("Done", "Feito"),
            waiting: t("To do", "A fazer"),
          },
          days: 5,
          limits: { high: 6, low: 2 },
        },
        practice: {
          bridge: {
            text: t(
              "Six orders are waiting. The team splits each day evenly among jobs in progress. Run five days, then change the limit to compare deliveries. There’s no single right limit.",
              "Há seis pedidos na fila. A equipe divide o dia por igual entre os pedidos em andamento. Simule cinco dias e mude o limite para comparar as entregas. Não existe um limite ideal para toda gráfica.",
            ),
            title: t("Let’s run the print shop.", "Vamos organizar a gráfica."),
          },
          hints: [
            {
              text: t(
                "Advance one day. The bar on each card shows how much of the order is ready.",
                "Avance um dia. A barra em cada cartão mostra quanto do pedido já ficou pronto.",
              ),
            },
            {
              text: t(
                "After day five, switch limits. How soon is the first order ready this time?",
                "Depois do quinto dia, troque o limite. Em que dia o primeiro pedido fica pronto desta vez?",
              ),
            },
          ],
        },
        prompt: t("Run the shop for five days.", "Simule cinco dias na gráfica."),
        template: "board",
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
            "Working on the wheel alone gets it ready by Wednesday. Sharing the day lets the brakes and chain finish sooner, but the wheel takes longer. The best limit depends on which repairs need to leave first.",
            "Com um serviço por vez, a roda fica pronta na quarta. Dividir o dia permite terminar o freio e a corrente mais cedo, mas a roda demora mais. O melhor limite depende de quais serviços precisam sair primeiro.",
          ),
          kind: "explore",
        },
        fields: {
          capacity: 6,
          cards: [
            { label: t("Wheel", "Roda"), work: 14 },
            { label: t("Brakes", "Freio"), work: 4 },
            { label: t("Chain", "Corrente"), work: 6 },
            { label: t("Saddle", "Selim"), work: 3 },
          ],
          columns: {
            active: t("Repairs", "Na bancada"),
            done: t("Ready", "Pronto"),
            waiting: t("Queue", "Fila"),
          },
          days: 3,
          limits: { high: 3, low: 1 },
        },
        practice: {
          bridge: {
            text: t(
              "The wheel comes first. Each morning the mechanic takes the next jobs in line and divides her time equally. Try one or three repairs at once to see which bikes leave by Wednesday. Either choice is fine.",
              "A roda vem primeiro. Toda manhã a mecânica pega os próximos serviços da fila e divide o tempo por igual. Teste um ou três por vez para ver o que fica pronto até quarta. As duas escolhas valem.",
            ),
            title: t("Let’s try both limits.", "Vamos testar os dois limites."),
          },
          hints: [
            {
              text: t(
                "Advance a day to see which repairs start. Watch the bar under Wheel.",
                "Avance um dia para ver quais serviços começam. Observe a barra em Roda.",
              ),
            },
            {
              text: t(
                "After Wednesday, switch limits. Follow the brakes this time.",
                "Depois de quarta, troque o limite. Acompanhe o freio desta vez.",
              ),
            },
          ],
        },
        prompt: t("Simulate three days of repairs.", "Simule três dias na oficina."),
        template: "board",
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

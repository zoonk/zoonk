import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import shortcuts from "../practice-shortcuts.json";
import drawnModels from "./drawn-models.json";
import storyPractices from "./story-practices.json";

type PracticeLesson = {
  expectations: string;
  id: string;
  input: Pick<
    WriteLessonDraftParams,
    "chapterTitle" | "courseTitle" | "exams" | "language" | "level" | "spec"
  >;
};

export const PRACTICE_LESSONS: PracticeLesson[] = [
  {
    expectations:
      "Two distinct square picture requests show the flowered mug and its simple construction in the same orientation. The explanation applies only to the example. No assessment of the learner’s work.",
    id: "pt-practice-sketch",
    input: {
      chapterTitle: "Formas simples no desenho",
      courseTitle: "Formas simples no desenho",
      exams: [],
      language: "pt",
      level: "overview",
      spec: {
        canDo: "Desenhar uma caneca usando poucas formas simples.",
        description:
          "Uma caneca mostra como combinar formas simples para desenhar um objeto reconhecível sem copiar todos os detalhes.",
        estimatedMinutes: 3,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Na etiqueta da caneca de Nayara, o desenho ficou tão pequeno que as flores viraram um borrão. Como mostrar que é uma caneca usando poucas linhas?",
            kind: "hook",
            skills: [],
            visual:
              "Uma caneca branca vista um pouco de cima, com corpo alto de lados retos, boca oval, alça à direita e pequenas flores pintadas no corpo.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Mesmo numa caneca florida, dá para enxergar um retângulo em pé ocupando quase todo o corpo. Essa forma simples pode ser o começo do desenho.",
            kind: "explanation",
            skills: [0],
            visual:
              "Uma caneca branca vista um pouco de cima, com pequenas flores no corpo e alça à direita; um retângulo de linha destacada acompanha a largura e a altura do corpo, com o rótulo “corpo”.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Qual rascunho vai funcionar melhor numa etiqueta bem pequena: 1 ou 2? Resposta: 1; a opção tentadora é 2, por copiar mais detalhes da estampa.",
            kind: "guess",
            skills: [0],
            visual:
              "Dois rascunhos pretos de mesmo tamanho, identificados como 1 e 2: o 1 mostra uma caneca sem estampa, com corpo retangular, boca oval e alça ligada à direita; o 2 mostra um retângulo cheio de pequenas flores detalhadas, sem boca nem alça.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "O rascunho 1 preserva as partes que fazem reconhecer a caneca, mesmo sem flores. Copiar a estampa não compensa deixar de fora a forma do objeto.",
            kind: "explanation",
            skills: [0],
            visual:
              "Dois rascunhos pretos de mesmo tamanho, identificados como 1 e 2: o 1 mostra uma caneca sem estampa, com corpo retangular, boca oval e alça ligada à direita; o 2 mostra um retângulo cheio de pequenas flores detalhadas, sem boca nem alça.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Vista um pouco de cima, a boca parece um círculo achatado: uma forma oval. No desenho, ela fica deitada no alto do corpo.",
            kind: "explanation",
            skills: [0],
            visual:
              "Uma única caneca desenhada com corpo retangular, boca oval deitada no alto e alça em curva à direita; as partes têm os rótulos “corpo”, “boca” e “alça”, com a boca destacada.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Uma curva parecida com a letra C pode representar a alça. As duas pontas precisam encostar na lateral para ela parecer presa à caneca.",
            kind: "explanation",
            skills: [0],
            visual:
              "Uma única caneca desenhada com corpo retangular, boca oval deitada no alto e alça em curva à direita; as partes têm os rótulos “corpo”, “boca” e “alça”, com a alça e seus dois pontos de contato destacados.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar, um passo por vez, como desenhar a caneca sem estampa: fazer um retângulo em pé; colocar um oval deitado no alto; apagar a linha reta que atravessa a boca; ligar uma curva em C à lateral. Cada etapa acrescenta ou retira apenas esse traço.",
            kind: "workedExample",
            skills: [0],
            visual:
              "Um único desenho de caneca em construção, atualizado a cada etapa: retângulo em pé; oval deitado sobre a borda superior; retirada da borda reta dentro do oval; curva em C à direita com as duas pontas tocando o corpo.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "O corpo e a boca de outra caneca já estão desenhados: como acrescentar a alça, com um C encostado na lateral ou separado dela? Resposta: encostado; incluir o C separado como erro tentador de quem olha apenas para a forma da peça.",
            kind: "check",
            skills: [0],
            visual:
              "Um desenho sem estampa de uma caneca mais baixa e larga que a do exemplo, com corpo de lados retos e boca oval deitada, ainda sem alça e com espaço livre à direita.",
            visualKind: "picture",
          },
          {
            activityTemplate: "sketch",
            brief:
              "Desenhe a caneca de Nayara para uma etiqueta bem pequena. Compare com o exemplo construído com formas simples.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
        ],
        skills: [
          {
            description:
              "Combinar formas simples nas posições certas para representar um objeto sem copiar todos os detalhes.",
            example: "Desenhar uma caneca com corpo retangular, boca oval e alça em curva.",
            hard: true,
            name: "Desenhar objetos com formas simples",
            topic: "Formas simples no desenho",
            useCase: "Fazer um desenho reconhecível de um objeto em uma etiqueta ou num rascunho.",
          },
        ],
        title: "Formas simples no desenho",
      },
    },
  },
  ...(shortcuts as PracticeLesson[]),
  ...(drawnModels as PracticeLesson[]),
  {
    expectations:
      "The learner taps Brazil itself on an unlabeled map of the Americas. Use mapExplorer with an interaction check, with BR as the only correct id. No pins, numbered choices or second picture.",
    id: "pt-practice-brazil-map",
    input: {
      chapterTitle: "Território brasileiro",
      courseTitle: "Geografia do Brasil",
      language: "pt",
      level: "beginner",
      spec: {
        canDo: "Reconhecer a área do Brasil em um mapa da América do Sul.",
        description:
          "Reconhecer o Brasil pelo seu contorno e distinguir os trechos que encontram o oceano daqueles que encontram outros países.",
        estimatedMinutes: 2,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Cauê abre uma notícia com um mapa da América do Sul, mas os nomes dos países não aparecem. Como reconhecer qual daquelas áreas é o Brasil?",
            kind: "hook",
            skills: [],
            visual: null,
            visualKind: "map",
          },
          {
            activityTemplate: null,
            brief:
              "Como num desenho de colorir, o contorno envolve uma área inteira: essa área representa o território brasileiro, não apenas a linha. Mostrar o Brasil identificado dentro da América do Sul, sem divisões estaduais.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "map",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar apenas o contorno isolado do Brasil e perguntar: “O que uma viagem por toda essa borda encontraria?” Opções: “Oceano em todo o percurso” e “Oceano em alguns trechos e outros países em outros”; correta: segunda; tentadora: primeira, por confundir todo contorno com encontro com o mar.",
            kind: "guess",
            skills: [0],
            visual:
              "Contorno geográfico do Brasil isolado, sem preenchimento, sem países ao redor, sem oceano identificado e sem divisões internas.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Nem toda a borda brasileira encontra o mar: há trechos que separam o Brasil de outros países, chamados fronteiras. No mapa da América do Sul, identificar Brasil e Peru e realçar somente o limite compartilhado pelos dois.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "map",
          },
          {
            activityTemplate: null,
            brief:
              "O trecho em que as terras brasileiras encontram o mar é o litoral. Mostrar o Brasil na América do Sul e realçar sua costa, junto ao oceano Atlântico identificado.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "map",
          },
          {
            activityTemplate: null,
            brief:
              "No mapa da América do Sul, destacar apenas a linha externa do Brasil e marcar A no interior de Goiás, B no interior do Peru e C no Atlântico, sem nomes de países. Perguntar qual ponto está em território brasileiro; correta: A; tentadora: B, por tratar toda a América do Sul como Brasil.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "map",
          },
          {
            activityTemplate: "mapExplorer",
            brief:
              "Você vai indicar o Brasil num mapa de uma notícia. Peça para tocar no território brasileiro no mapa das Américas sem nomes nem destaques. Explique como o litoral e as fronteiras ajudam a identificar a área.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        skills: [
          {
            description:
              "Reconhecer a área brasileira pelo contorno que a separa dos países vizinhos e do oceano.",
            example:
              "Em um mapa da América do Sul sem nomes, apontar a área do Brasil entre os limites dos países.",
            hard: false,
            name: "Identificar o território brasileiro em mapas",
            topic: "Território brasileiro",
            useCase: "Localizar o Brasil nos mapas que aparecem em notícias, livros e aplicativos.",
          },
        ],
        title: "O território brasileiro no mapa",
      },
    },
  },
  {
    expectations:
      "Keep each job on one card as work progresses. Let the learner advance days and compare two limits on concurrent work. Both settings must produce different completed counts. Explain what changes when the same time is split among more jobs. Do not assume which limit the learner chose or that a smaller limit always helps.",
    id: "pt-practice-kanban-flow",
    input: {
      chapterTitle: "Quadro Kanban",
      courseTitle: "Kanban",
      language: "pt",
      level: "beginner",
      spec: {
        canDo: "Montar um quadro de tarefas e atualizar o que já começou.",
        description:
          "Um quadro simples mostra o andamento das tarefas pela posição de cada anotação.",
        estimatedMinutes: 4,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Lorena encontra a anotação “Preparar proposta”, mas não sabe se alguém já começou esse trabalho. Como mostrar isso sem precisar perguntar à equipe?",
            kind: "hook",
            skills: [],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Separar anotações pelo andamento do trabalho faz o lugar de cada uma contar sua situação. Mostrar “Preparar proposta” em “A fazer”, ao lado dos espaços vazios “Em andamento” e “Feito”.",
            kind: "explanation",
            skills: [0],
            visual:
              "Quadro simples dividido em três faixas verticais, com os títulos “A fazer”, “Em andamento” e “Feito”, nessa ordem; uma única anotação “Preparar proposta” está em “A fazer”, e as outras faixas estão vazias.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Perguntar: “Lorena começa a preparar a proposta; como ficará o registro desse trabalho?” Opções: “Só no novo lugar” (correta) e “No lugar antigo e no novo” (tentadora, por parecer necessário guardar o registro anterior).",
            kind: "guess",
            skills: [0],
            visual:
              "Quadro simples dividido em três faixas verticais, com os títulos “A fazer”, “Em andamento” e “Feito”, nessa ordem; uma única anotação “Preparar proposta” está em “A fazer”, e as outras faixas estão vazias.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "A anotação acompanha a situação atual do trabalho: ao começar a proposta, Lorena a move para “Em andamento”. Deixá-la também em “A fazer” mostraria duas situações para a mesma tarefa.",
            kind: "explanation",
            skills: [0],
            visual:
              "Quadro simples dividido em três faixas verticais, com os títulos “A fazer”, “Em andamento” e “Feito”, nessa ordem; uma única anotação “Preparar proposta” está em “Em andamento”, e as outras faixas estão vazias.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Esse painel de tarefas organizadas pelo andamento é um quadro Kanban. No exemplo, basta olhar para descobrir que a preparação da proposta já começou.",
            kind: "explanation",
            skills: [0],
            visual:
              "Quadro simples dividido em três faixas verticais, com os títulos “A fazer”, “Em andamento” e “Feito”, nessa ordem; uma única anotação “Preparar proposta” está em “Em andamento”, e as outras faixas estão vazias.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "A tarefa “Confirmar prazo com o cliente” já começou, mas sua anotação aparece em dois lugares; perguntar qual retirar. Resposta: a de “A fazer”; incluir como alternativa tentadora retirar a de “Em andamento”.",
            kind: "check",
            skills: [0],
            visual:
              "Um único quadro com as faixas verticais “A fazer”, “Em andamento” e “Feito”; a mesma anotação “Confirmar prazo com o cliente” aparece uma vez em “A fazer” e outra em “Em andamento”, enquanto “Feito” está vazio.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Cada anotação que representa uma tarefa é um cartão. No quadro de Lorena, “Preparar proposta” é o texto de um cartão.",
            kind: "explanation",
            skills: [0],
            visual:
              "Quadro simples dividido em três faixas verticais, com os títulos “A fazer”, “Em andamento” e “Feito”, nessa ordem; uma única anotação “Preparar proposta” está em “Em andamento”, e as outras faixas estão vazias.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Cada faixa vertical do quadro é uma coluna, cujo título informa a situação dos cartões que estão nela. Neste modelo, “A fazer” reúne o que não começou, “Em andamento” o que começou e “Feito” o que terminou.",
            kind: "explanation",
            skills: [0],
            visual:
              "Quadro simples dividido em três faixas verticais, com os títulos “A fazer”, “Em andamento” e “Feito”, nessa ordem; uma única anotação “Preparar proposta” está em “Em andamento”, e as outras faixas estão vazias.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar a montagem para acompanhar “Enviar proposta”: 1) desenhar as colunas “A fazer”, “Em andamento” e “Feito”; 2) colocar o cartão em “A fazer”, pois o envio não começou; 3) ao iniciar o envio, mover esse mesmo cartão para “Em andamento”. Apresentar um passo por vez, atualizando o desenho do quadro.",
            kind: "workedExample",
            skills: [0],
            visual:
              "Um quadro de três colunas com os títulos “A fazer”, “Em andamento” e “Feito”; a construção começa apenas com as divisões e os títulos, recebe um único cartão “Enviar proposta” em “A fazer” e depois desloca esse mesmo cartão para “Em andamento”, mostrando somente o estado correspondente ao passo atual.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Pedir que você escolha como montar o mesmo modelo para “Agendar apresentação”, uma tarefa que ainda não começou: cartão em “A fazer” (correta) ou em “Em andamento” (tentadora, por confundir registrar a tarefa com iniciá-la). A resposta deve recuperar a montagem sem repetir os passos do exemplo.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "board",
            brief:
              "Acompanhar os pedidos de um cliente no quadro de Lorena por vários dias, de A fazer a Feito. Variar quantos cartões podem estar em andamento de uma vez, mantendo a mesma capacidade diária. Comparar quais pedidos terminam e explicar a divisão do tempo sem dar nota.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
        ],
        skills: [
          {
            description:
              "Montar um quadro simples com cartões cuja posição acompanha o andamento de cada tarefa.",
            example:
              "Criar as colunas “A fazer”, “Em andamento” e “Feito” e mover “Enviar proposta” quando o envio começar.",
            hard: true,
            name: "Criar um quadro Kanban",
            topic: "Quadro Kanban",
            useCase:
              "Organizar tarefas da equipe para enxergar o que ainda não começou, está sendo feito ou terminou.",
          },
        ],
        title: "Quadro Kanban",
      },
    },
  },
  {
    expectations:
      "Allocate a total after fixed commitments. Several splits must complete unscored, with an explanation true even at either extreme.",
    id: "pt-practice-monthly-budget",
    input: {
      chapterTitle: "Orçamento pessoal mensal",
      courseTitle: "Finanças pessoais",
      language: "pt",
      level: "beginner",
      spec: {
        canDo: "Planejar os gastos do mês e calcular quanto deixar sem gastar",
        description:
          "Como organizar o salário e os gastos previstos para descobrir quanto sobra antes de fazer novas compras.",
        estimatedMinutes: 4,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Danilo recebe o salário e pensa em comprar uma cadeira, mas ainda tem aluguel, alimentação e transporte para pagar. Como descobrir quanto pode gastar sem faltar dinheiro depois?",
            kind: "hook",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Separar mentalmente o dinheiro do aluguel antes de comprar a cadeira já é começar um plano. O orçamento mensal coloca esse plano no papel: quanto você espera receber e quanto pretende gastar naquele mês.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar a previsão de Danilo na tabela, com colunas Mês, Salário e Gastos: Atual | R$ 2.800,00 | R$ 2.300,00; Próximo | R$ 3.000,00 | R$ 2.600,00; perguntar o que acontecerá com o dinheiro que fica sem gastar. Opções: Vai aumentar, Vai diminuir, Vai ficar igual; correta: Vai diminuir; tentadora: Vai aumentar, por causa do salário maior.",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "table",
          },
          {
            activityTemplate: null,
            brief:
              "O que sobra é o dinheiro que entra menos todos os gastos previstos: R$ 2.800,00 − R$ 2.300,00 = R$ 500,00, mas R$ 3.000,00 − R$ 2.600,00 = R$ 400,00. O salário maior não garante mais dinheiro livre, porque os gastos cresceram mais.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Um gasto precisa entrar no plano mesmo quando seu valor ainda não está fechado: Danilo prevê R$ 600,00 para alimentação com base no que costuma gastar. Esse valor aproximado é uma estimativa, não dinheiro livre para a cadeira.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Montar o plano atual de Danilo com salário de R$ 2.800,00 e uma tabela Gasto | Valor: Aluguel | R$ 1.200,00; Alimentação | R$ 600,00; Transporte | R$ 300,00; Lazer | R$ 200,00. Revelar um passo por vez: registrar o salário que será recebido; somar os gastos, 1.200 + 600 + 300 + 200 = R$ 2.300,00; calcular 2.800 − 2.300 = R$ 500,00 disponíveis para a cadeira ou para deixar sem gastar.",
            kind: "workedExample",
            skills: [0],
            visual: null,
            visualKind: "table",
          },
          {
            activityTemplate: null,
            brief:
              "Pedir que você calcule quanto sobra de R$ 2.500,00 após prever R$ 1.100,00 de moradia, R$ 650,00 de alimentação, R$ 250,00 de transporte e R$ 150,00 de lazer. Resposta: R$ 350,00; incluir R$ 1.000,00 como alternativa tentadora de quem esquece a alimentação.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Quando os gastos previstos passam do dinheiro que vai entrar, o plano mostra uma falta, não uma sobra. Com R$ 2.800,00 para receber e R$ 2.900,00 em gastos, é preciso reduzir pelo menos R$ 100,00 para o plano caber nesse dinheiro.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Nem todo dinheiro que sobra precisa virar compra: dos R$ 500,00 livres, Danilo pode usar R$ 300,00 na cadeira e deixar R$ 200,00 guardados. No plano, o dinheiro guardado fica separado dos gastos, mas também recebe um destino.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "sheet",
            brief:
              "Pedir que você complete um plano fictício para um mês com R$ 3.000,00 disponíveis, distribuindo o dinheiro entre gastos e uma parte para guardar; fixar Moradia em R$ 1.200,00 e Transporte em R$ 300,00, com linhas editáveis Alimentação inicialmente R$ 600,00, mínimo 600, máximo 800, passo 50; Lazer inicialmente R$ 100,00, mínimo 100, máximo 400, passo 50; Para guardar inicialmente R$ 0,00, mínimo 0, máximo 900, passo 50. A ferramenta mostra o total destinado e quanto ainda falta distribuir, começando em R$ 2.200,00 destinados; usar explore para concluir quando as linhas somarem R$ 3.000,00, aceitando qualquer divisão dentro dos limites sem avaliar preferências.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
          {
            activityTemplate: null,
            brief:
              "Sem consultar a ferramenta, decidir o ajuste mínimo em outro plano: entram R$ 2.400,00 e estão previstos R$ 2.550,00 em gastos, sem usar outro dinheiro. Opções: Reduzir R$ 150,00, Aumentar R$ 150,00, Manter como está; correta: Reduzir R$ 150,00; tentadora: Manter como está, confundindo previsão com permissão para gastar.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        skills: [
          {
            description:
              "Organizar o dinheiro que será recebido e os gastos previstos do mês para calcular quanto sobra ou falta.",
            example:
              "Receber R$ 2.800,00 e prever R$ 2.300,00 em gastos deixa R$ 500,00 sem gastar.",
            hard: true,
            name: "Montar um orçamento pessoal",
            topic: "Orçamento pessoal",
            useCase:
              "Decidir se uma compra cabe no mês sem comprometer o dinheiro das outras despesas.",
          },
        ],
        title: "Orçamento mensal pessoal",
      },
    },
  },
  {
    expectations:
      "Classify samples from their composition. Appearance and volume alone cannot establish purity.",
    id: "pt-practice-pure-substances",
    input: {
      chapterTitle: "Substâncias puras e misturas",
      courseTitle: "Química",
      language: "pt",
      level: "beginner",
      spec: {
        canDo: "Reconhecer quando um material contém apenas uma substância.",
        description:
          "Reconhecer substâncias puras pelo que as forma, sem confundir pureza com transparência ou quantidade.",
        estimatedMinutes: 3,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Cíntia recebe dois frascos de líquidos transparentes no laboratório, mas as análises mostram conteúdos diferentes. Como líquidos tão parecidos podem não ser a mesma coisa?",
            kind: "hook",
            skills: [],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Uma colher tirada de um pacote de açúcar continua sendo açúcar: retirar uma porção menor não transforma o material em outra coisa.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Uma pitada de sal é colocada em água e desaparece de vista após mexer; o que uma análise desse líquido encontrará? Opções: “Somente água” e “Água e sal” — correta: “Água e sal”; a tentadora é “Somente água”, porque o sal deixou de ser visível.",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "O sal continua presente mesmo quando se dissolve e deixa de ser visível. Nos frascos de Cíntia, a análise encontrou somente água em um e água com sal no outro: transparência não garante conteúdo igual.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Um material é uma substância pura quando contém uma única substância. O frasco com somente água é puro; o que contém água e sal não é.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar os resultados de duas análises em uma tabela: colunas “Recipiente” e “Conteúdo”; linhas A — somente açúcar, B — água e açúcar. Perguntar qual contém uma substância pura: correta “Somente A”; incluir “Nenhum”, pela confusão de que apenas água pode ser pura.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "table",
          },
          {
            activityTemplate: "categorize",
            brief:
              "Ao organizar materiais de um laboratório, separar quatro cartões de resultados de análise entre “Uma substância: puro” e “Mais de uma: não puro”. Cartões e destinos: “20 mL: somente água” e “2 L: somente água” → puro; “Líquido transparente: água e sal” e “Líquido transparente: água e açúcar” → não puro; validar pelo conteúdo, nunca pelo volume ou aparência.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
          {
            activityTemplate: null,
            brief:
              "Um frasco contém somente água; metade é retirada sem acrescentar nada ao restante: o que sobra continua sendo uma substância pura? Resposta correta: “Continua puro”; incluir “Deixa de ser puro”, pela confusão entre perder quantidade e mudar o conteúdo.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        skills: [
          {
            description:
              "Reconhecer que um material é puro quando contém apenas uma substância, independentemente da quantidade ou da aparência.",
            example:
              "Um frasco com somente água contém uma substância pura; água com sal dissolvido, não.",
            hard: false,
            name: "Reconhecer substâncias puras",
            topic: "Substâncias puras",
            useCase:
              "Interpretar informações sobre o conteúdo de materiais usados em atividades de laboratório.",
          },
        ],
        title: "Substâncias puras",
      },
    },
  },
  {
    expectations:
      "Tally repeated observations and associate them with their counts. The raw data must be visible when the learner works.",
    id: "pt-practice-frequency",
    input: {
      chapterTitle: "Distribuições de dados",
      courseTitle: "Estatística",
      language: "pt",
      level: "overview",
      spec: {
        canDo: "Identificar quantas pessoas tiveram cada tempo de espera.",
        description:
          "Uma tabela de tempos de espera mostra como distinguir o tempo registrado da quantidade de pessoas que esperaram esse tempo.",
        estimatedMinutes: 2,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Kauã ouve alguém reclamar de uma espera de 12 minutos e imagina que quase todo mundo demorou assim. Será que a maior espera foi também a mais comum?",
            kind: "hook",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Se três pessoas levantam a mão para dizer “esperei 5 minutos”, você conta três pessoas, não soma os minutos. Cada pessoa acrescenta uma à contagem daquela resposta.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar os registros daquele atendimento em uma tabela com colunas “Pessoa” e “Espera”: A—2 min, B—5 min, C—2 min, D—12 min, E—5 min, F—2 min; perguntar: “Se cada pessoa fizer uma marca ao lado do tempo que esperou, qual tempo receberá mais marcas?”. Opções: 2 min, 5 min e 12 min; correta: 2 min; tentadora: 12 min, por ser o maior número.",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "table",
          },
          {
            activityTemplate: null,
            brief:
              "O tempo de 2 minutos aparece três vezes: sua frequência é 3, ou seja, três pessoas tiveram essa espera. Os 12 minutos foram a maior espera, mas apareceram só uma vez.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Uma distribuição de frequências reúne cada tempo com sua contagem, sem precisar repetir todos os relatos. Mostrar a tabela resumida do atendimento, com colunas “Tempo de espera” e “Frequência (pessoas)”: 2 min—3, 5 min—2, 12 min—1.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "table",
          },
          {
            activityTemplate: null,
            brief:
              "Em outro atendimento, uma linha do relatório diz “7 min — frequência 4”; perguntar quantas pessoas esperaram 7 minutos. Opções: 4, 7 e 28; correta: 4; tentadora: 7, por confundir o tempo com a contagem.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "matchPairs",
            brief:
              "Na recepção de uma oficina, exibir os sete tempos registrados, em minutos: 3, 9, 3, 6, 3, 9, 3; o aprendiz deve associar cada tempo à quantidade de clientes para preparar o relatório do atendimento. Usar cartões de tempos e de contagens, verificando os pares 3 min—4 pessoas, 6 min—1 pessoa e 9 min—2 pessoas; explicar nos erros que contar pessoas não é copiar o número de minutos.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
        ],
        skills: [
          {
            description:
              "Relacionar cada tempo de espera à quantidade de pessoas que tiveram essa espera.",
            example: "Na linha “5 minutos, frequência 2”, duas pessoas esperaram 5 minutos.",
            hard: false,
            name: "Interpretar valores e frequências",
            topic: "Distribuição de frequências",
            useCase:
              "Ler um relatório de atendimento para descobrir quantas pessoas tiveram cada tempo de espera.",
          },
        ],
        title: "Distribuição de frequências",
      },
    },
  },
  {
    expectations:
      "Complete and run a small supplied program even at overview level. Each missing piece must change what the program shows.",
    id: "pt-practice-first-program",
    input: {
      chapterTitle: "Programas simples",
      courseTitle: "Programação em Python",
      language: "pt",
      level: "overview",
      spec: {
        canDo: "Descrever o que um pequeno programa manda aparecer na tela.",
        description:
          "Um programa de saudação mostra como o computador segue instruções na ordem em que foram escritas.",
        estimatedMinutes: 3,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Leandro inicia um pequeno programa e aparece a mensagem “Olá!”, sem ele digitar nada. Como o computador sabe o que mostrar?",
            kind: "hook",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Um recado como “mostre a mensagem Olá!” pede uma ação específica. Uma ação que mandamos o computador realizar é uma instrução.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "O computador recebe, nesta ordem, “mostrar Até logo!” e “mostrar Olá!”: o que aparecerá? Opções: “Até logo! → Olá!” (correta) e “Olá! → Até logo!” (tentadora, por seguir a ordem habitual de uma conversa); revelar a resposta ao escolher.",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Neste caso, o computador realiza cada instrução uma vez, de cima para baixo: mostra “Até logo!” antes de “Olá!”, sem reorganizar a conversa. A saudação de Leandro também apareceu porque havia uma instrução para mostrá-la.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              'Em Python, print manda mostrar uma mensagem: apresentar `print("Olá!")` e explicar que ele mostra o texto entre aspas. Fornecer a linha pronta, sem cobrar a escrita de seus sinais.',
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "codeTracer",
            brief:
              'Um programa é um conjunto de instruções que o computador pode executar: explorar `print("Até logo!")\\nprint("Olá!")`, acompanhando uma linha por vez. Usar Python, sem entrada nem variáveis, com passos nas linhas 1 e 2 mostrando respectivamente “Até logo!” e depois “Olá!”, sem pergunta pontuada.',
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
          {
            activityTemplate: null,
            brief:
              'Mostrar `print("Bem-vindo!")\\nprint("Bem-vindo!")` e perguntar quantas vezes a mensagem aparece: “Duas” (correta) ou “Uma” (tentadora). A razão é que cada uma das duas instruções é realizada, mesmo com textos iguais.',
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "codeRunner",
            brief:
              'Ajustar a saudação de um programa de recepção para mostrar “Olá!” e depois “Pode entrar!”: em Python, fornecer `print("Até logo!")\\nprint("Pode entrar!")`, deixando apenas a linha 1 editável e orientando a trocar seu texto entre aspas. Solução: `print("Olá!")\\nprint("Pode entrar!")`; saída esperada exata: `Olá!\\nPode entrar!\\n`; se continuar saindo “Até logo!”, explicar que a primeira mensagem ainda não foi alterada.',
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
          {
            activityTemplate: null,
            brief:
              'Mostrar `print("Recepção")\\nprint("Aguarde aqui.")` e pedir a descrição do que o programa faz. Opções: “Mostra Recepção e depois Aguarde aqui.” (correta) e “Mostra Aguarde aqui. e depois Recepção” (tentadora, por imaginar que o computador prioriza o aviso).',
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        skills: [
          {
            description:
              "Descrever as ações de um pequeno programa seguindo suas instruções de cima para baixo.",
            example:
              'print("Olá!") seguido de print("Pode entrar!") mostra as duas mensagens nessa ordem.',
            hard: false,
            name: "Descrever um programa simples",
            topic: "Programas e instruções",
            useCase: "Entender quais mensagens um pequeno programa de recepção vai mostrar.",
          },
        ],
        title: "Programa e instruções",
      },
    },
  },
  {
    expectations:
      "Identify text and image in a visual composition. Do not assume a tool with text cards can display picture cutouts.",
    id: "pt-practice-composition",
    input: {
      chapterTitle: "Composição visual",
      courseTitle: "Design gráfico",
      language: "pt",
      level: "overview",
      spec: {
        canDo: "Identificar o que palavras e imagens comunicam em um cartaz",
        description:
          "Como reconhecer palavras e imagens em um cartaz e perceber o que cada uma acrescenta à mensagem.",
        estimatedMinutes: 3,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Davi vê este cartaz e pensa em procurar livros na feira. Como ele percebeu isso, se a palavra “livros” nem aparece?",
            kind: "hook",
            skills: [],
            visual:
              "Cartaz vertical com a palavra “FEIRA” no alto, um desenho de três livros abertos no centro e as frases “Sábado, 10h” e “Centro comunitário” na parte inferior; nenhuma outra palavra.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Como num convite que você recebe, as palavras dão informações precisas: “Sábado, 10h” informa quando ir. As palavras escritas formam o texto do cartaz.",
            kind: "explanation",
            skills: [0],
            visual:
              "Cartaz vertical com a palavra “FEIRA” no alto, um desenho de três livros abertos no centro e as frases “Sábado, 10h” e “Centro comunitário” na parte inferior; nenhuma outra palavra.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Perguntar: “Se trocarmos apenas o desenho dos livros pelo de vasos com mudas, o que você espera encontrar na feira?”; opções: “Livros” e “Plantas”, sendo “Plantas” a correta e “Livros” a tentadora para quem considera o desenho apenas um enfeite.",
            kind: "guess",
            skills: [0],
            visual:
              "Dois cartazes lado a lado, identificados como 1 e 2, ambos com “FEIRA”, “Sábado, 10h” e “Centro comunitário” nas mesmas posições; o cartaz 1 tem três livros abertos no centro e o cartaz 2 tem três vasos com mudas no centro.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "O desenho dos livros sugere o que haverá na feira: ele participa da mensagem, não é só enfeite. Desenhos e fotografias são imagens.",
            kind: "explanation",
            skills: [0],
            visual:
              "Cartaz vertical com a palavra “FEIRA” no alto, um desenho de três livros abertos no centro e as frases “Sábado, 10h” e “Centro comunitário” na parte inferior; nenhuma outra palavra.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "A maneira de reunir os elementos de uma mensagem se chama composição visual. Neste cartaz, o texto informa quando e onde ir, enquanto a imagem sugere o assunto.",
            kind: "explanation",
            skills: [0],
            visual:
              "Cartaz vertical com a palavra “FEIRA” no alto, um desenho de três livros abertos no centro e as frases “Sábado, 10h” e “Centro comunitário” na parte inferior; nenhuma outra palavra.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Perguntar qual elemento sugere que o encontro tem relação com música: “O desenho do violão” ou “A frase ‘Sexta, 19h’”; a primeira é correta, e a segunda representa a leitura que procura toda a mensagem apenas nas palavras.",
            kind: "check",
            skills: [0],
            visual:
              "Cartaz com “ENCONTRO” no alto, um desenho de violão no centro e “Sexta, 19h” e “Salão do bairro” abaixo, sem outras palavras ou símbolos.",
            visualKind: "picture",
          },
          {
            activityTemplate: "categorize",
            brief:
              "No pedido de criação de um cartaz de adoção, separar os itens entre “Texto a escrever” e “Imagem a produzir”: “Adote um amigo”, “Domingo, 9h” e “Praça do bairro” vão para texto; “Fotografia de um cachorro” e “Desenho de um gato” vão para imagem. Usar cartões somente textuais; conferir todos os grupos e explicar que os três primeiros são palavras do cartaz, enquanto os dois últimos pedem representações dos animais.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
          {
            activityTemplate: null,
            brief:
              "Julgar a afirmação: “Se retirarmos a fotografia, ainda será possível saber o dia e a hora da feira”; veredito: correta, pois “Domingo, 9h” permanece no texto. Incluir “Errada” como resposta tentadora para quem pensa que retirar uma parte apaga toda a mensagem.",
            kind: "check",
            skills: [0],
            visual:
              "Cartaz com “FEIRA DE ADOÇÃO” no alto, fotografia de um cachorro no centro e “Domingo, 9h” e “Praça do bairro” na parte inferior, sem outros elementos.",
            visualKind: "picture",
          },
        ],
        skills: [
          {
            description:
              "Reconhecer palavras e imagens como elementos que contribuem para a mensagem de um cartaz.",
            example:
              "Em um cartaz de feira, “Sábado, 10h” informa quando ir e o desenho de livros sugere o assunto.",
            hard: false,
            name: "Identificar texto e imagem em cartazes",
            topic: "Composição visual",
            useCase:
              "Interpretar um cartaz ou separar o que precisa ser escrito e ilustrado ao preparar uma divulgação.",
          },
        ],
        title: "Composição visual",
      },
    },
  },
  {
    expectations:
      "A decision about an emergency must stay unambiguous. Never suggest waiting in the presence of unresponsiveness and abnormal breathing.",
    id: "pt-practice-emergency",
    input: {
      chapterTitle: "Reconhecimento de emergências e acionamento do socorro",
      courseTitle: "Primeiros socorros",
      language: "pt",
      level: "overview",
      spec: {
        canDo: "Reconhecer quando uma pessoa caída precisa de socorro sem esperar.",
        description:
          "Reconhecer que falta de resposta e ausência de respiração normal exigem socorro imediato, mesmo com puxadas de ar isoladas.",
        estimatedMinutes: 3,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Wesley cai durante uma conversa, não responde e dá uma puxada de ar depois de uma pausa. Essa puxada significa que dá para esperar?",
            kind: "hook",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Quem observa alguém dormindo costuma perceber o peito subir e descer num ritmo contínuo: é assim que uma respiração normal se apresenta em repouso.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Perguntar: “Se surgirem puxadas de ar isoladas numa pessoa que não responde, o que acontecerá com a necessidade de socorro?” Opções: “Continuará imediata” (correta) e “Passará a permitir espera” (tentadora, por confundir qualquer entrada de ar com respiração normal); revelar a resposta ao escolher.",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Puxadas isoladas, com pausas e aparência de esforço, não são respiração normal: por isso, a puxada de ar de Wesley não torna seguro esperar.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Não responder e não respirar normalmente é uma combinação que exige socorro imediato: vale tanto para quem não respira quanto para quem só dá puxadas isoladas.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Uma pessoa caída não reage à voz nem ao toque nos ombros e faz uma puxada de ar ocasional; perguntar se é preciso chamar socorro agora ou esperar a respiração parar totalmente. Resposta: chamar agora; a alternativa tentadora é esperar porque ainda entra algum ar.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Ao encontrar essa combinação num local seguro, acione o serviço de emergência local imediatamente e siga as orientações de quem atender: não espere descobrir a causa da queda de Wesley.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "No descanso de alguém que apenas dormia, despertar ao ser chamado e continuar respirando regularmente é diferente de não responder: por exemplo, a pessoa abre os olhos e conversa normalmente.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "categorize",
            brief:
              "Em situações no intervalo do trabalho, separar quatro relatos entre “Socorro imediato” e “Sono normal”: “Caiu, não responde e não respira” e “Não responde e só puxa o ar de vez em quando” vão no primeiro; “Cochilava, acordou ao chamado e conversa respirando regularmente” e “Dormia, despertou ao toque e fala normalmente” vão no segundo. A ferramenta verifica cada classificação, explicando que puxadas isoladas não afastam a urgência.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
          {
            activityTemplate: null,
            brief:
              "Sem consultar os relatos anteriores, decidir diante de alguém que não responde e não respira normalmente, embora ninguém saiba o que aconteceu: “Acionar socorro agora” (correta) ou “Descobrir a causa antes” (tentadora). A falta de uma explicação para a queda não justifica adiar o pedido de ajuda.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        skills: [
          {
            description:
              "Reconhecer que uma pessoa sem resposta e sem respiração normal precisa de socorro imediato, mesmo com puxadas de ar isoladas.",
            example:
              "Uma pessoa caída não responde e só dá puxadas de ar espaçadas: é preciso acionar socorro imediatamente.",
            hard: false,
            name: "Reconhecer sinais de emergência imediata",
            topic: "Reconhecimento de emergências",
            useCase:
              "Decidir sem demora que alguém encontrado caído precisa de ajuda de emergência.",
          },
        ],
        title: "Reconhecimento de uma emergência",
      },
    },
  },
  {
    expectations:
      "Identify reasons supporting a claim in real statements. Avoid giveaway wording and ambiguous keys.",
    id: "pt-practice-argument",
    input: {
      chapterTitle: "Argumentos, razões e conclusões",
      courseTitle: "Lógica e argumentação",
      language: "pt",
      level: "overview",
      spec: {
        canDo: "Reconhecer falas que oferecem motivos para aceitar uma ideia",
        description:
          "Reconhecer uma ideia apoiada por razões, sem confundir argumento com briga ou insistência.",
        estimatedMinutes: 3,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Na reunião, Davi repete: “Precisamos mudar o horário!” Uma colega pergunta “Mas por quê?”: o que está faltando na fala dele?",
            kind: "hook",
            skills: [],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Quando você diz “Vamos sair mais cedo, porque precisamos pegar o último ônibus”, oferece um motivo para aceitar a proposta. Defender uma ideia oferecendo um motivo é apresentar um argumento.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Alguém diz “Vamos antecipar a reunião, pois o prédio fecha às 18h” e todos concordam: o que acontece com o argumento? Opções: “Continua sendo argumento” (correta) ou “Vira apenas um comentário” (tentadora, por associar argumento a discordância).",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "O fechamento do prédio dá um motivo para mudar o horário, mesmo que ninguém discorde: argumento não depende de briga. Era esse apoio que faltava à proposta repetida no começo.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Repetir uma proposta não acrescenta um motivo para aceitá-la. “Precisamos mudar o horário, já falei dez vezes!” continua sendo insistência, não um argumento.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Julgar a afirmação: “O aviso ‘Use a entrada lateral, porque a principal está em obras’ apresenta um argumento, mesmo sem uma conversa”. Veredito: certa; incluir “errada” como opção tentadora para quem ainda exige uma discussão.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Uma fala pode apenas informar, sem oferecer apoio a uma ideia: “A reunião começou às 14h e terminou às 15h”. Juntar duas informações não basta para apresentar um argumento.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "categorize",
            brief:
              "Separar mensagens de uma equipe entre “Apresenta argumento” e “Não apresenta argumento”, conforme ofereçam ou não um motivo para aceitar uma ideia. Cartões e gabarito: “Vamos reservar a sala maior, pois somos vinte pessoas” → apresenta; “Precisamos reservar a sala maior! Já falei!” → não apresenta; “A reserva foi feita ontem às 10h” → não apresenta; “Vamos enviar o arquivo hoje, porque a gráfica precisa dele amanhã cedo” → apresenta.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "template",
          },
          {
            activityTemplate: null,
            brief:
              "Julgar a afirmação: “A frase ‘A reunião precisa ser mais curta!’ já apresenta um argumento porque defende uma ideia”. Veredito: errada; a opção tentadora é “certa”, mas falta oferecer um motivo para aceitar essa ideia.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        skills: [
          {
            description:
              "Reconhecer quando uma fala oferece uma razão para aceitar uma ideia, em vez de apenas afirmá-la ou repeti-la.",
            example:
              "“Vamos levar guarda-chuva, porque a previsão indica chuva” apresenta um motivo para aceitar a proposta.",
            hard: false,
            name: "Reconhecer argumentos",
            topic: "Argumentos",
            useCase:
              "Distinguir propostas justificadas de mera insistência em conversas, mensagens e reuniões.",
          },
        ],
        title: "O que é um argumento",
      },
    },
  },
  {
    expectations:
      "Mark the word in a proposed answer that turns an assumption into an unsupported claim. Retain exam-format retrieval. Show the original wording, plausible alternative marks and why the target changes the claim.",
    id: "pt-practice-presuppositions",
    input: {
      chapterTitle: "Pressupostos e inferências",
      courseTitle: "Língua Portuguesa",
      exams: [
        {
          name: "ENEM",
          style:
            "Questões de múltipla escolha com cinco alternativas sobre textos contextualizados.",
        },
      ],
      language: "pt",
      level: "intermediate",
      spec: {
        canDo: "Identificar o que uma frase trata como já sabido",
        description:
          "Reconhecer informações tomadas como dadas por palavras do texto, sem tratá-las como fatos comprovados.",
        estimatedMinutes: 5,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Sabrina lê no jornal do bairro: “Biblioteca voltou a abrir aos domingos”, mas a notícia não conta como era antes. Como uma palavra sugere esse passado?",
            kind: "hook",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Quando você diz “voltei a caminhar”, apresenta a caminhada como uma atividade retomada, não como uma estreia. “Voltar a” faz o leitor recuperar uma situação anterior.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "O jornal corrige a notícia para “A biblioteca não voltou a abrir aos domingos”; que informação sobre seu funcionamento o leitor ainda entende? Opções: “Havia abertura aos domingos no passado” (correta); “Existe abertura aos domingos atualmente”; “Nunca houve abertura aos domingos” (tentadora por interpretar que o “não” apaga todo o passado).",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Na leitura usual, as duas versões tratam a abertura anterior aos domingos como dada: isso é um pressuposto. O “não” nega a retomada, não apaga automaticamente essa informação de fundo.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Um pressuposto mostra como o texto apresenta uma informação, não se ela foi comprovada. Mesmo uma notícia inventada poderia dizer que a biblioteca “voltou a abrir”.",
            kind: "explanation",
            skills: [1],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Um anúncio sem documentos diz: “Nosso curso voltou a liderar as avaliações”; perguntar o que essa frase permite concluir sobre a liderança anterior. Usar cinco alternativas: correta “É apresentada como dada, mas não comprovada”; distrator principal “Está comprovada pela expressão ‘voltou a’”; demais: “É negada”, “É apresentada como possibilidade futura” e “Não é sugerida”.",
            kind: "check",
            skills: [1],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Expressões de mudança fazem recuperar o estado anterior: “A biblioteca deixou de cobrar multa” pressupõe que cobrava antes. A cobrança atual é o que a frase apresenta como encerrado.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Palavras de continuidade ligam o presente a uma situação anterior: “A biblioteca ainda exige cadastro” pressupõe que já o exigia. A frase não anuncia o início dessa exigência.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Uma palavra de inclusão acrescenta algo a um conjunto: “A biblioteca oferece também oficinas” pressupõe que oferece algo além delas. A frase não permite descobrir quais são essas outras ofertas.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Um boletim informa: “O centro cultural ainda oferece sessões gratuitas”; perguntar qual leitura extrapola o texto. Em cinco alternativas, incluir como correta “As sessões correm risco de acabar” e, como tentadora, “As sessões já eram oferecidas antes”; as demais são “Há sessões atualmente”, “As sessões mencionadas são gratuitas” e “A oferta é apresentada como continuidade”.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Verbos factivos apresentam como dado o conteúdo que vem depois: “A direção lamenta que a biblioteca feche aos domingos” pressupõe esse fechamento. O foco da declaração é a reação da direção.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Uma marca linguística é a palavra ou expressão que sustenta a leitura do pressuposto: em “A biblioteca promoveu novamente uma feira”, “novamente” indica uma ocorrência anterior. Não informa quantas feiras houve antes.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Resolver em etapas: “O relatório lamenta que o arquivo esteja fechado ao público”; localizar “lamenta que”, separar a avaliação expressa do fechamento pressuposto e negar “O relatório não lamenta...” para observar a permanência desse conteúdo. Concluir que o texto toma o fechamento como dado, sem oferecer por isso uma comprovação externa.",
            kind: "workedExample",
            skills: [0, 1],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Em “A associação não lamenta que o estacionamento esteja fechado”, pedir a informação pressuposta, com cinco alternativas. Correta: “O estacionamento está fechado”; incluir “O estacionamento está aberto” como principal distrator e “A associação pediu o fechamento”, “O fechamento será temporário” e “A associação desconhece o fechamento” como extrapolações.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: "markText",
            brief:
              "Texto de uma propaganda: “Nosso curso voltou a liderar as avaliações”. Alternativa: “A liderança anterior está comprovada”. Marcar a palavra da alternativa que transforma um pressuposto em certeza sem prova. Permitir marcar outras palavras plausíveis e explicar o que o anúncio dá como certo e o que comprova.",
            kind: "application",
            skills: [0, 1],
            visual: null,
            visualKind: "template",
          },
        ],
        skills: [
          {
            description:
              "Reconhecer a informação tomada como dada a partir da palavra ou expressão que a sustenta no texto.",
            example: "“O museu deixou de cobrar entrada” pressupõe que antes cobrava.",
            hard: true,
            name: "Identificar pressupostos pelas marcas linguísticas",
            topic: "Marcas de pressuposição",
            useCase:
              "Interpretar notícias, anúncios e comunicados sem acrescentar informações que suas palavras não sustentam.",
          },
          {
            description:
              "Distinguir uma informação apresentada como dada de uma informação sustentada por comprovação.",
            example:
              "“O produto voltou a ser o mais vendido” apresenta uma liderança anterior como dada, mas não a comprova.",
            hard: false,
            name: "Distinguir pressuposição de comprovação factual",
            topic: "Pressuposição e comprovação",
            useCase:
              "Ler criticamente afirmações que apresentam um passado favorável ou uma situação controversa como já conhecidos.",
          },
        ],
        title: "Pressupostos e suas marcas",
      },
    },
  },
  {
    expectations:
      "The learner must deliver their own short talk. No available tool supports that performance. Keep a check. Sorting notes is preparation, not delivery.",
    id: "pt-practice-presentation",
    input: {
      chapterTitle: "Apresentações orais curtas",
      courseTitle: "Oratória",
      language: "pt",
      level: "overview",
      spec: {
        canDo: "Preparar uma fala curta que deixe um recado claro.",
        description:
          "Como preparar uma fala breve em torno de um recado, sem transformar a apresentação numa lista de assuntos.",
        estimatedMinutes: 3,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Raíssa fala das entregas, das mensagens e das planilhas numa reunião; quando termina, alguém pergunta: “Mas o que você está propondo?”. Como deixar um recado claro numa fala curta?",
            kind: "hook",
            skills: [],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Você já entendeu um aviso como “Deixem os pedidos no quadro, não no chat”: quem escuta consegue dizer o recado em uma frase. Uma apresentação curta também precisa deixar algo assim na cabeça de quem ouve.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Raíssa tem 40 segundos e troca um exemplo de pedido esquecido por cinco propostas diferentes; o que tende a acontecer com a lembrança dos colegas? Opções: “Guardarão mais propostas” (tentadora) e “Terão menos clareza sobre a proposta” (correta); revelar a resposta ao escolher.",
            kind: "guess",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "A mensagem principal é o recado que você quer deixar: para Raíssa, “Vamos reunir os pedidos num único quadro para evitar esquecimentos”. Cinco propostas disputam esse espaço; mencionar mais assuntos não significa deixar uma proposta mais clara.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Um detalhe merece entrar quando ajuda a entender ou sustentar o recado: “Ontem, um pedido ficou perdido entre as mensagens” mostra por que usar o quadro. A troca das cadeiras pode ser importante, mas não ajuda a explicar essa proposta.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar a preparação da fala de Raíssa, um passo por vez: 1) Fixar o recado: “Vamos reunir os pedidos num quadro”; 2) Escolher o apoio: “Ontem, um pedido se perdeu no chat”; 3) Juntar: “Vamos reunir os pedidos num quadro para evitar esquecimentos; ontem, um ficou perdido no chat”. Deixar a troca das cadeiras fora da fala.",
            kind: "workedExample",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Para uma fala que propõe manter a escala num arquivo único, qual detalhe ajuda a sustentar o recado: “Duas versões causaram uma troca de turno errada” ou “A equipe também pediu novos uniformes”? A primeira é correta; a segunda tenta incluir outro assunto importante, mas não sustenta essa proposta.",
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "O fim da fala reforça o mesmo recado, em vez de abrir outro assunto: Raíssa pode fechar com “Então, vamos registrar os próximos pedidos no quadro”. Terminar com “Também precisamos conversar sobre as cadeiras” desviaria a atenção da proposta.",
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Você tem 30 segundos numa reunião para propor que a versão final dos documentos fique num único canal; qual plano levar: A) propor o canal único, citar um envio de versão antiga e fechar pedindo que todos usem esse canal; B) propor o canal único, citar o envio antigo e fechar acrescentando pedidos de cadeiras e uniformes? A é correto; B é tentador por aproveitar o tempo para incluir outras necessidades, mas enfraquece o recado.",
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        skills: [
          {
            description:
              "Preparar uma fala breve escolhendo um recado e mantendo apenas o que ajuda a transmiti-lo.",
            example:
              "Propor o registro dos pedidos num único quadro, citar um pedido esquecido e terminar reforçando a proposta.",
            hard: true,
            name: "Preparar uma fala curta com foco",
            topic: "Apresentação oral curta",
            useCase: "Apresentar uma proposta numa reunião sem se perder em vários assuntos.",
          },
        ],
        title: "Apresentação oral",
      },
    },
  },
  ...(storyPractices as PracticeLesson[]),
];

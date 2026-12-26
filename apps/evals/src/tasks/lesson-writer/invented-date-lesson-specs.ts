import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { screen } from "./plan-screen";

/** Plans as production stored them on 26 Dec 2026, when their lessons came out with years already past. */
export const INVENTED_DATE_SPECS = {
  "pt-gastos-irregulares": {
    canDo: "Antecipar despesas que chegam só em alguns meses",
    description:
      "Reconhecer despesas que não chegam todo mês e prever seu valor aproximado antes da cobrança.",
    estimatedMinutes: 4,
    screens: [
      screen({
        brief:
          "Otávio chega a janeiro com as contas do mês planejadas, mas a compra de material escolar aperta o dinheiro de novo. Como essa despesa poderia ter entrado no plano antes?",
        kind: "hook",
        skills: [],
      }),
      screen({
        brief:
          "Assim como você lembra de um aniversário antes de receber o convite, pode lembrar de uma compra antes de chegar a cobrança: a volta às aulas costuma trazer uma nova lista de material.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "A próxima lista escolar ainda não saiu; o que Otávio pode fazer com essa compra no planejamento: «Deixar de fora até saber o preço» ou «Incluir um valor aproximado»? A segunda é correta; a primeira atrai quem confunde prever com saber o valor exato.",
        kind: "guess",
        skills: [0],
      }),
      screen({
        brief:
          "Uma despesa pode ser previsível sem aparecer todo mês: o material que Otávio compra a cada início de ano é um gasto irregular que já pode entrar no plano.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Sem o preço novo, um valor anterior serve de ponto de partida, não de garantia: Otávio pode usar os R$ 460 da última compra como referência e atualizar quando receber a lista.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Uma assinatura é renovada a cada setembro, mas o próximo preço ainda não foi divulgado; decidir entre «Prever setembro com um valor aproximado» e «Esperar a cobrança para incluir». A primeira é correta; a segunda repete a confusão entre incerteza do preço e impossibilidade de prever.",
        kind: "check",
        skills: [0],
      }),
      screen({
        brief:
          "O histórico de pagamentos ajuda a procurar o próximo gasto: recibos de uma revisão feita a cada julho indicam uma despesa para verificar antes do próximo julho.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Uma conta paga todo mês continua no planejamento mensal habitual: a mensalidade escolar não vira gasto irregular só porque custa caro.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Uma despesa inesperada não é igual a uma cobrança que costuma voltar: trocar uma mochila destruída num acidente sem aviso não era previsível como comprar material na volta às aulas.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        activityTemplate: "categorize",
        brief:
          "Mostrar o registro: «Material escolar: comprado no início de cada ano; mensalidade escolar: paga em todos os meses; conserto da mochila: causado ontem por um acidente sem aviso»; classificar os três cartões de despesas em «Prever fora da rotina mensal» ou «Não entra nessa lista». Conferir material no primeiro grupo e os outros no segundo, explicando mensalidade e imprevisto separadamente; no contraste de validação, mudar apenas a compra de material para todos os meses exige movê-la ao segundo grupo.",
        kind: "application",
        skills: [0],
        visualKind: "template",
      }),
      screen({
        brief:
          "Se quiser, consulte recibos ou o histórico de pagamentos dos últimos meses, agora ou depois, e procure uma despesa que possa voltar fora da rotina mensal. Compare o mês em que ela apareceu com a época em que você espera pagá-la novamente.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Você consulta o histórico e encontra uma renovação prevista para novembro, ainda sem cobrança; decidir entre «Incluir novembro com um valor de referência» e «Incluir só quando chegar o boleto». A primeira é correta; a segunda ignora uma despesa que já pode ser antecipada.",
        kind: "check",
        skills: [0],
      }),
    ],
    skills: [
      {
        description:
          "Reconhecer despesas que podem ser antecipadas mesmo quando não acontecem todos os meses.",
        example:
          "Usar a compra de material escolar do último janeiro como referência para prever a próxima.",
        hard: false,
        name: "Prever gastos irregulares",
        topic: "Gastos irregulares",
        useCase:
          "Incluir compras e renovações periódicas no planejamento antes de receber a cobrança.",
      },
    ],
    title: "Gastos irregulares no orçamento",
  },
  "pt-metas-financeiras": {
    canDo: "Definir para que juntar dinheiro, até quando e o que vem primeiro",
    description:
      "Transformar desejos em objetivos com valor, prioridade e prazo para orientar as escolhas com dinheiro.",
    estimatedMinutes: 4,
    screens: [
      screen({
        brief:
          "Wesley está guardando dinheiro para um curso e um celular novo, mas cada oferta muda seus planos. Como decidir para onde esse dinheiro deve ir primeiro?",
        kind: "hook",
        skills: [],
      }),
      screen({
        brief:
          "É mais fácil escolher uma compra quando você sabe o que foi buscar: com dinheiro, também ajuda definir um destino. Esse destino é uma meta financeira, como juntar R$ 900,00 para um curso.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "O celular atual funciona; a oferta termina amanhã, enquanto a inscrição no curso necessário para Wesley buscar outra função termina em quatro meses: qual objetivo deve vir primeiro? Opções: celular; curso — correta: curso; tentadora: celular, porque a oferta acaba antes.",
        kind: "guess",
        skills: [0],
      }),
      screen({
        brief:
          "Prioridade é o que vem primeiro pela importância de conseguir ou pela consequência de adiar: para Wesley, o curso abre uma oportunidade de trabalho. A oferta terminar antes não torna a troca de um celular que funciona mais importante.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Uma data transforma “algum dia” em um compromisso: Wesley quer ter os R$ 900,00 até 30/11/2026, quando termina a inscrição. Essa data é o prazo da meta.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Na anotação “Minha primeira meta é juntar R$ 650,00 para uma bicicleta”, o que ainda falta para saber quando o dinheiro precisa estar disponível? Opções: uma data, correta; uma marca de bicicleta, tentadora.",
        kind: "check",
        skills: [0],
      }),
      screen({
        brief:
          "Mostrar a definição da meta de Wesley em três passos curtos: escolher o curso de R$ 900,00; fixar 30/11/2026; colocá-lo antes da troca do celular. Exibir o resultado: “Primeiro, juntar R$ 900,00 para o curso até 30/11/2026”.",
        kind: "workedExample",
        skills: [0],
      }),
      screen({
        brief:
          "Você precisa de um computador de R$ 1.800,00 para começar um trabalho em 01/12/2026 e também quer uma caixa de som, sem data necessária: escolher a melhor anotação. Correta: “Primeiro, juntar R$ 1.800,00 para o computador até 01/12/2026”; tentadora: “Comprar primeiro o que aparecer em promoção”.",
        kind: "check",
        skills: [0],
      }),
      screen({
        brief:
          "Nayara tem a máquina de costura parada: precisa juntar R$ 800,00 para consertá-la até 30/09/2026 e voltar a trabalhar; também quer R$ 400,00 para um passeio em 15/08/2026. Escolher o plano: A, conserto com valor e data primeiro, correto; B, passeio primeiro; C, conserto sem data — verificar a escolha e explicar que, se o conserto já estivesse pago, B seria adequado.",
        kind: "application",
        skills: [0],
      }),
      screen({
        brief:
          "Você anotou “Juntar R$ 1.100,00 para uma cadeira de trabalho até 31/10/2026” e tem outras metas: qual decisão ainda falta? Opções: definir o que vem primeiro, correta; escolher onde comprar a cadeira, tentadora.",
        kind: "check",
        skills: [0],
      }),
    ],
    skills: [
      {
        description:
          "Transformar um desejo ou uma necessidade em um objetivo com valor, prazo e prioridade.",
        example: "Colocar em primeiro lugar juntar R$ 900,00 para um curso até 30/11/2026.",
        hard: true,
        name: "Definir metas financeiras",
        topic: "Metas financeiras",
        useCase:
          "Decidir para que juntar dinheiro quando vários desejos ou necessidades disputam sua atenção.",
      },
    ],
    title: "Metas financeiras",
  },
} satisfies Record<string, LessonSpec>;

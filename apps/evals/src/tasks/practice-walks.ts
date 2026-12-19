import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import fixtures from "./practice-walks.json";

type Walk = {
  expectations: string;
  id: string;
  input: Pick<
    LessonSpecParams,
    | "chapterTitle"
    | "courseTitle"
    | "country"
    | "language"
    | "lessonCanDo"
    | "lessonDescription"
    | "lessonTitle"
    | "level"
    | "skills"
  >;
  lesson: CheckLessonQualityParams["lesson"];
  plannerTemplates?: string[];
  question: "work" | "grading";
  spec: LessonSpec;
  templates: string[];
};

export const PRACTICE_WALKS = fixtures as Walk[];

type PracticePlan = Pick<
  Walk,
  "expectations" | "id" | "input" | "spec" | "templates" | "plannerTemplates"
>;

function planForTools(walk: Walk): PracticePlan {
  if (walk.id !== "pt-walk-narrative") {
    return walk;
  }

  const screens = walk.spec.screens.map((screen) =>
    screen.kind === "application"
      ? {
          ...screen,
          activityTemplate: "markText",
          brief:
            "Em “A visita saiu; ele deixou a porta aberta, como se ainda esperasse uma palavra”, localizar o trecho que apresenta uma hipótese sobre o que ele sente. Contrastar essa hipótese com as ações observáveis e dar o motivo no resultado.",
        }
      : screen,
  );

  return {
    ...walk,
    expectations:
      "Mark the words in one scene that suggest an unspoken feeling. Give a precise task with a defensible span, plausible alternatives and an explanation of the effect.",
    spec: { ...walk.spec, screens },
    templates: ["markText"],
  };
}

export const PRACTICE_PLANS: PracticePlan[] = [
  ...PRACTICE_WALKS.map((walk) => planForTools(walk)),
  {
    expectations:
      "Mark exactly which facts establish what happens to a purchase. The explanation must connect each fact to the destination without making a categorical claim about legal protection.",
    id: "pt-walk-purchase",
    input: {
      chapterTitle: "Relações de consumo",
      country: "BR",
      courseTitle: "Direito do consumidor",
      language: "pt",
      lessonCanDo: "Distinguir uma compra para uso próprio de uma compra para fornecimento",
      lessonDescription:
        "O destino do produto ou serviço permite distinguir o consumo próprio do uso na produção ou na revenda.",
      lessonTitle: "Consumidor como destinatário final",
      level: "beginner",
      skills: ["Identificar o destinatário final"],
    },
    spec: {
      canDo: "Distinguir uma compra para uso próprio de uma compra para fornecimento",
      description:
        "O destino do produto ou serviço permite distinguir o consumo próprio do uso na produção ou na revenda.",
      estimatedMinutes: 3,
      screens: [
        {
          activityTemplate: null,
          brief:
            "Iara usa toda a farinha que compra para preparar bolos vendidos por encomenda. Usar o produto pessoalmente faz dela consumidora nessa compra?",
          kind: "hook",
          skills: [],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Quando você compra farinha para preparar o café da família, ela atende a uma necessidade da sua casa. Seu caminho no mercado termina nesse uso.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Iara transforma a farinha em bolos para vender, sem revender nenhum pacote de farinha: considerando apenas o destino da compra, ela será consumidora? Opções: “Será, pois ela mesma usa a farinha” e “Não será, pois a farinha integra a produção”; correta: segunda; tentadora: primeira.",
          kind: "guess",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "A farinha de Iara continua no mercado como parte dos bolos vendidos: pelo destino da compra, ela participa da produção. O produto não precisa ser revendido intacto para isso acontecer.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "O art. 2º do CDC exige que quem adquire ou utiliza o produto seja seu destinatário final: o uso encerra seu caminho no mercado, em vez de alimentar a produção ou a revenda. A farinha do bolo da família exemplifica esse destino.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Mostrar uma comerciante que compra perfumes para o estoque da loja e analisar em três passos: destino previsto → venda aos clientes; caminho no mercado → continua na revenda; conclusão → ela não é destinatária final nessa compra, pelo critério estudado. O pagamento pela comerciante não muda o destino dos perfumes.",
          kind: "workedExample",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Uma florista compra vasos que ficarão com preço marcado nas prateleiras: ela é destinatária final dessa compra pelo critério estudado? Resposta: não, porque os vasos seguem para revenda; incluir como alternativa tentadora “Sim, porque foi ela quem comprou”.",
          kind: "check",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "O art. 2º do CDC também abrange serviços usados como destinatário final. Quem contrata um corte de cabelo para si atende à própria necessidade, sem inserir esse serviço em algo oferecido ao mercado.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: "markText",
          brief:
            "Uma confeiteira compra chocolate, transforma tudo em recheio dos doces das encomendas e diz ser destinatária final porque não vende barras. Marcar os trechos que mostram o destino do chocolate na produção para venda. Dar outros detalhes plausíveis sobre a compra. Explicar por que o que conta é o destino e não a forma do produto.",
          kind: "application",
          skills: [0],
          visual: null,
          visualKind: "template",
        },
      ],
      skills: [
        {
          description:
            "Identificar se o produto ou serviço atende ao uso final ou continua na atividade de produção ou revenda.",
          example:
            "Farinha usada no bolo da família tem destino final; farinha usada em bolos para venda integra a produção.",
          hard: true,
          name: "Identificar o destinatário final",
          topic: "Destinatário final",
          useCase: "Analisar o destino de uma compra antes de enquadrá-la como consumo próprio.",
        },
      ],
      title: "Consumidor como destinatário final",
    },
    templates: ["markText"],
  },
];

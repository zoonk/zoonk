import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { LESSON_SPECS } from "../lesson-writer/lesson-specs";
import { VISUAL_LESSON_SPECS } from "../lesson-writer/visual-lesson-specs";
import { openOnScene } from "./scene-first";

type BaseLesson = {
  chapterTitle: string;
  courseTitle: string;
  language: string;
  lesson: WrittenLesson;
  level: "overview" | "beginner" | "intermediate" | "advanced";
  spec: LessonSpec;
  shortAnswers?: boolean;
};

const RECORDED = {
  doorways: {
    chapterTitle: "Reading buildings",
    courseTitle: "Art history",
    language: "en",
    lesson: {
      screens: [
        {
          image: null,
          kind: "hookText",
          text: "Pointed arches, ribbed vaults and flying buttresses helped Gothic churches grow taller and admit more light. A doorway's shape can suggest its style, even when a later building imitates it. What can a doorway's shape tell you?",
          visual: null,
        },
        {
          exampleLineIdea: null,
          explore: null,
          image: null,
          kind: "explanation",
          text: "A round arch in thick walls with small openings points to **Romanesque**. A pointed arch on thin columns, reaching upward, points to **Gothic**. Twisting columns, sweeping curves and rich decoration point to **Baroque**. Start with the arch’s shape, then check the details around it.",
          title: "Look at the arch first",
          visual: null,
        },
        {
          basis: null,
          context: null,
          image: null,
          kind: "check",
          options: [
            {
              isCorrect: false,
              picture: {
                alt: "A rounded stone arch sits deep within thick walls beside small openings.",
                prompt:
                  "One church doorway alone on a plain background: a clearly semicircular stone arch deeply set in thick, solid masonry, with small openings nearby. No text or labels.",
              },
              reason:
                "You can see a round arch and thick stonework. The age of the stone may make it tempting, but a Gothic arch comes to a point.",
              text: "Romanesque doorway",
            },
            {
              isCorrect: true,
              picture: {
                alt: "A tall stone arch meets at a point above slender columns.",
                prompt:
                  "One church doorway alone on a plain background: a tall, clearly pointed stone arch supported by slender columns, with little decoration. No text or labels.",
              },
              reason:
                "You can see the pointed arch rising above thin columns. Those shapes are the strongest clues here.",
              text: "Gothic doorway",
            },
            {
              isCorrect: false,
              picture: {
                alt: "Twisting columns frame an entrance covered with curved, elaborate carvings.",
                prompt:
                  "One church doorway alone on a plain background: twisting columns frame the entrance, with sweeping curves and abundant carved decoration above it; no pointed arch. No text or labels.",
              },
              reason:
                "You might pick the most decorated doorway, but rich decoration and twisting columns point to Baroque, not Gothic.",
              text: "Baroque doorway",
            },
          ],
          question: "Which doorway is Gothic?",
          standsAlone: true,
          visual: null,
        },
        {
          basis: null,
          context:
            "Ana visits a church in Lisbon. Its doorway has a round arch set in thick walls.",
          image: null,
          kind: "check",
          options: [
            {
              isCorrect: true,
              picture: null,
              reason:
                "You used both visible clues. A round arch set in thick walls fits a Romanesque doorway.",
              text: "Romanesque: the round arch and thick walls fit.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "You may connect Gothic with old churches, but age alone does not identify the doorway. Look for a pointed arch and thin columns instead.",
              text: "Gothic: the church is old.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "You may notice that a round arch curves, but Baroque doorways stand out for sweeping decorative curves, often with twisting columns.",
              text: "Baroque: the arch is curved.",
            },
          ],
          question: "Which style does the doorway most likely show, and why?",
          standsAlone: true,
          visual: null,
        },
      ],
      summary: {
        ideas: [
          {
            label: "Arch shape first",
            text: "Start with the arch’s shape, then check the details around a church doorway.",
          },
          {
            label: "Romanesque or Gothic",
            text: "Romanesque doorways have round arches, thick walls and small openings; Gothic doorways have pointed arches and thin columns.",
          },
          {
            label: "Baroque doorways",
            text: "Baroque doorways often have twisting columns, sweeping curves and rich decoration.",
          },
        ],
        shape: "hub",
      },
    },
    level: "beginner",
    spec: VISUAL_LESSON_SPECS["en-church-doorways-beginner"],
  },
  eletron: {
    chapterTitle: "O átomo por dentro",
    courseTitle: "Física quântica",
    language: "pt",
    lesson: {
      screens: [
        {
          image: {
            alt: "Uma seta aponta para o núcleo, cercado pela região onde o elétron pode ser encontrado.",
            prompt:
              "Ilustração didática simples: núcleo no centro, região difusa ao redor indicando onde o elétron pode ser encontrado e seta apontando para o núcleo com o rótulo «atração». Sem desenhar uma órbita.",
          },
          kind: "hookGuess",
          options: [
            { isCorrect: false, text: "Porque gira rápido como um planeta." },
            { isCorrect: true, text: "Porque concentrá-lo tanto exige energia." },
            { isCorrect: false, text: "Porque o núcleo o empurra para longe." },
          ],
          question:
            "O núcleo atrai o elétron. Sem valer ponto: por que ele não termina espremido no núcleo?",
          reveal:
            "O núcleo atrai o elétron, mas espremê-lo num espaço minúsculo exige energia. A atração não decide tudo sozinha.",
          visual: null,
        },
        {
          exampleLineIdea: "a imagem de um elétron desenhado como bolinha em uma aula ou vídeo",
          explore: null,
          image: {
            alt: "Uma órbita de bolinha aparece riscada ao lado de uma região difusa chamada nuvem eletrônica.",
            prompt:
              "Comparação lado a lado: à esquerda, bolinha em órbita desenhada como trilha ao redor de um núcleo, com um X sobre a trilha; à direita, região difusa ao redor do núcleo com o rótulo «nuvem eletrônica».",
          },
          kind: "explanation",
          text: "Imagine procurar o elétron ao redor do núcleo. Em vez de uma bolinha seguindo uma trilha, você encontra uma região onde ele pode aparecer. Essa região se chama **nuvem eletrônica**. Ela não é uma trilha nem uma nuvem de matéria comum.",
          title: "Não é uma órbita",
          visual: null,
        },
        {
          exampleLineIdea: null,
          explore: null,
          image: {
            alt: "A nuvem espalhada é comparada a uma nuvem comprimida, cuja compressão exige energia.",
            prompt:
              "Duas versões do mesmo átomo: à esquerda, nuvem eletrônica espalhada ao redor do núcleo; à direita, nuvem muito comprimida junto ao núcleo, com seta e rótulo «comprimir exige energia». Sem mola.",
          },
          kind: "explanation",
          text: "O núcleo atrai o elétron para perto. Mas concentrar sua nuvem num espaço minúsculo exige mais energia. Pense em tentar confinar algo que resiste a ficar espremido: apertar tem um custo. Isso é só uma comparação; não existe uma mola dentro do átomo.",
          title: "Apertar exige energia",
          visual: null,
        },
        {
          basis: null,
          context: "O núcleo atrai o elétron para perto.",
          image: null,
          kind: "check",
          options: [
            {
              isCorrect: false,
              picture: null,
              reason:
                "Essa imagem parece explicar por que ele não cai, mas trata o elétron como uma bolinha em órbita. Ela não descreve sua nuvem.",
              text: "Porque ele gira rápido como um planeta.",
            },
            {
              isCorrect: true,
              picture: null,
              reason:
                "Você precisa considerar tanto a atração pelo núcleo quanto a energia necessária para confinar o elétron.",
              text: "Porque concentrar sua nuvem demais exige energia.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "Pode parecer que a atração precisa parar, mas ela continua. O custo de concentrar o elétron é que impede essa explicação simples.",
              text: "Porque o núcleo deixa de atraí-lo quando chega perto.",
            },
          ],
          question: "Por que essa atração não basta para deixá-lo espremido no núcleo?",
          standsAlone: true,
          visual: null,
        },
        {
          exampleLineIdea: "os átomos que formam a tela de um celular",
          explore: null,
          image: {
            alt: "Uma nuvem ocupa uma região ao redor do núcleo, em vez de se concentrar num ponto central.",
            prompt:
              "Núcleo cercado por uma nuvem eletrônica de tamanho definido. Ao lado, um ponto minúsculo sobre o núcleo marcado «concentração excessiva», em contraste com a nuvem ao redor.",
          },
          kind: "explanation",
          text: "O arranjo mais estável leva em conta duas coisas: o núcleo atrai o elétron, e confiná-lo demais custa energia. Por isso, mesmo no estado de menor energia, a nuvem ocupa uma região ao redor do núcleo. O elétron não fica espremido num ponto.",
          title: "O arranjo mais estável",
          visual: null,
        },
        {
          basis: null,
          context: "Alguém diz: «O elétron não cai porque o núcleo o empurra para longe».",
          image: null,
          kind: "check",
          options: [
            {
              isCorrect: true,
              picture: null,
              reason:
                "Você corrige o sentido da atração e considera o custo de confinar o elétron.",
              text: "O núcleo atrai o elétron, mas concentrá-lo demais exige energia.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "Você acerta que há atração, mas volta à imagem de uma bolinha em órbita. O elétron ocupa uma nuvem, não uma trilha.",
              text: "O núcleo atrai o elétron, que escapa por girar como um planeta.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "A frase erra ao dizer que o núcleo empurra. Isso não significa que não exista atração.",
              text: "O núcleo não atrai nem empurra o elétron.",
            },
          ],
          question: "Qual é o erro nessa frase?",
          standsAlone: true,
          visual: null,
        },
        {
          acceptedAnswers: [],
          basis: null,
          context:
            "Um celular é feito de átomos que não desabam sobre seus núcleos. Uma pessoa imagina os elétrons como bolinhas prestes a cair.",
          keyPoints: [
            "O núcleo atrai o elétron.",
            "O elétron ocupa uma nuvem, não uma órbita de bolinha.",
            "Concentrar o elétron num espaço minúsculo exige energia.",
            "No arranjo mais estável, a nuvem ocupa uma região ao redor do núcleo.",
          ],
          kind: "typedAnswer",
          question:
            "Como você explicaria a essa pessoa por que os elétrons não ficam espremidos nos núcleos?",
          sampleAnswer:
            "O núcleo atrai o elétron, mas ele não é uma bolinha em órbita: ocupa uma nuvem. Espremer essa nuvem no núcleo exige energia. Por isso, no arranjo mais estável, ela ocupa uma região ao redor dele.",
          visual: null,
        },
      ],
      summary: {
        ideas: [
          {
            label: "Nuvem eletrônica",
            text: "O elétron não é uma bolinha seguindo uma órbita: ele pode ser encontrado numa região chamada nuvem eletrônica.",
          },
          {
            label: "Atração do núcleo",
            text: "O núcleo atrai o elétron, mas concentrá-lo num espaço minúsculo exige energia.",
          },
          {
            label: "Menor energia",
            text: "Mesmo no estado de menor energia, a nuvem ocupa uma região ao redor do núcleo, em vez de ficar espremida nele.",
          },
        ],
        shape: "hub",
      },
    },
    level: "overview",
    shortAnswers: true,
    spec: LESSON_SPECS["pt-eletron-nucleo-overview"],
  },
  regra: {
    chapterTitle: "Razão e proporção",
    courseTitle: "Matemática",
    language: "pt",
    lesson: {
      screens: [
        {
          image: null,
          kind: "hookGuess",
          options: [
            { isCorrect: false, text: "Aumenta" },
            { isCorrect: false, text: "Diminui" },
            { isCorrect: false, text: "Fica igual" },
            { isCorrect: true, text: "Depende de quanto cada coisa mudou" },
          ],
          question:
            "Uma gráfica recebe um pedido maior e contrata mais gente. O prazo aumenta ou diminui? Dê seu palpite.",
          reveal:
            "Depende. Um pedido maior exige mais tempo, mas mais gente pode reduzir o tempo. Você precisa comparar as duas mudanças.",
          visual: null,
        },
        {
          basis: null,
          context:
            "Na gráfica, todos trabalham no mesmo ritmo. Compare cada mudança separadamente.",
          image: null,
          kind: "check",
          options: [
            {
              isCorrect: true,
              picture: null,
              reason:
                "Com o pedido fixo, o dobro de gente divide o tempo pela metade. Com a equipe fixa, o dobro de trabalho exige o dobro de tempo.",
              text: "Cai pela metade; depois dobra.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "É tentador pensar que qualquer aumento aumenta o prazo. Mas uma equipe maior termina o mesmo pedido mais rápido.",
              text: "Dobra nos dois casos.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "Uma equipe maior reduz o prazo, mas um pedido maior aumenta o tempo quando você mantém a equipe.",
              text: "Cai pela metade nos dois casos.",
            },
            {
              isCorrect: false,
              picture: null,
              reason:
                "Você trocou os efeitos: mais gente acelera o trabalho, enquanto mais trabalho leva mais tempo.",
              text: "Dobra; depois cai pela metade.",
            },
          ],
          question:
            "O que acontece com o prazo ao dobrar a equipe para o mesmo pedido? E ao dobrar o pedido com a mesma equipe?",
          standsAlone: true,
          visual: null,
        },
        {
          exampleLineIdea:
            "O prazo de um pedido quando muda só a equipe ou só a quantidade encomendada.",
          explore: null,
          image: {
            alt: "Com a mesma roupa, mais secadoras levam menos tempo; com as mesmas secadoras, mais roupa leva mais tempo.",
            prompt:
              "Duas cenas de uma lavanderia. Mesma roupa: 2 secadoras levam mais tempo que 4. Mesmas secadoras: 1 cesto de roupa leva menos tempo que 2. Rótulos: 'roupa fixa', 'secadoras fixas', 'menos tempo', 'mais tempo'.",
          },
          kind: "explanation",
          text: "Olhe a lavanderia. Para a mesma roupa, mais secadoras significam menos tempo: é uma relação **inversa**. Com as mesmas secadoras, mais roupa significa mais tempo: é uma relação **direta**. Diga sempre o que fica fixo.",
          title: "O que fica fixo?",
          visual: null,
        },
        {
          exampleLineIdea:
            "O tempo para concluir um serviço quando muda apenas o tamanho da equipe.",
          explore: null,
          image: null,
          kind: "explanation",
          text: "Para o mesmo muro, uma equipe de 4 pessoas leva 6 dias. Se ela dobra para 8 pessoas, o prazo cai pela metade. Calcular um valor mudando só uma grandeza, com a obra fixa, é uma **regra de três simples**. Aqui, equipe e tempo têm relação inversa.",
          title: "Uma mudança por vez",
          visual: null,
        },
        {
          image: null,
          kind: "workedExample",
          problem:
            "Quatro trabalhadores terminam um muro em 6 dias. No mesmo ritmo, quantos dias 8 trabalhadores levam para terminar o mesmo muro?",
          result: "Oito trabalhadores terminam o muro em 3 dias.",
          steps: [
            { math: null, text: "Mantenha a obra fixa: é o mesmo muro." },
            {
              math: String.raw`\frac{4}{8}`,
              text: "Com mais trabalhadores, o tempo diminui. Use a razão inversa entre as equipes.",
            },
            {
              math: String.raw`6\times\frac{4}{8}=3`,
              text: "Multiplique o prazo inicial por essa razão.",
            },
          ],
          title: "Mais gente, menos dias",
          visual: null,
        },
        {
          basis: null,
          context:
            "{impressoras} impressoras fazem {etiquetas} etiquetas em {horas} horas, no mesmo ritmo.",
          correctReason:
            "Com {impressoras} impressoras fixas, o tempo cresce na mesma razão que a produção: de {etiquetas} para {meta} etiquetas. O prazo total é {result} horas.",
          image: null,
          kind: "mathCheck",
          math: {
            answer: 5,
            commonMistakes: [
              {
                expression: "horas*etiquetas/meta",
                misconception: "Razão invertida",
                reason:
                  "Você inverteu a razão das etiquetas. Com as impressoras fixas, produzir mais etiquetas leva mais tempo, não menos.",
              },
              {
                expression: "(meta-etiquetas)/(etiquetas/horas)",
                misconception: "Só o tempo extra",
                reason:
                  "Você calculou apenas o tempo das etiquetas adicionais e esqueceu o tempo gasto com a quantidade inicial.",
              },
            ],
            solution: "horas*meta/etiquetas",
            steps: [
              {
                expression: null,
                text: "As {impressoras} impressoras continuam trabalhando. Só a quantidade de etiquetas muda.",
              },
              {
                expression: "horas*meta/etiquetas",
                text: "Como mais etiquetas exigem mais tempo, multiplique {horas} pela razão entre {meta} e {etiquetas}.",
              },
              { expression: "horas*meta/etiquetas", text: "O novo prazo é {result} horas." },
            ],
            tolerance: { kind: "absolute", value: 0 },
            unit: "horas",
            variables: [
              { max: 5, min: 2, name: "impressoras", step: 1, unit: null, value: 2 },
              { max: 160, min: 40, name: "etiquetas", step: 40, unit: "etiquetas", value: 80 },
              { max: 5, min: 1, name: "horas", step: 1, unit: "horas", value: 2 },
              { max: 400, min: 200, name: "meta", step: 40, unit: "etiquetas", value: 200 },
            ],
          },
          question:
            "Mantendo as mesmas impressoras, quanto tempo elas levam para fazer {meta} etiquetas?",
        },
        {
          exampleLineIdea:
            "O prazo de uma encomenda quando mudam o tamanho do pedido e o número de máquinas.",
          explore: null,
          image: null,
          kind: "explanation",
          text: "Agora imagine um pedido maior feito por mais impressoras. Mais etiquetas aumentam o tempo; mais impressoras o reduzem. Isso é uma **regra de três composta**: parta do tempo inicial, multiplique pela razão entre as quantidades de etiquetas e pela razão inversa entre os números de impressoras.",
          title: "Duas mudanças juntas",
          visual: null,
        },
        {
          image: null,
          kind: "workedExample",
          problem:
            "Três impressoras fazem 240 etiquetas em 4 horas. No mesmo ritmo, quanto tempo 5 impressoras levam para fazer 600 etiquetas?",
          result: "Cinco impressoras fazem as 600 etiquetas em 6 horas.",
          steps: [
            { math: String.raw`4\text{ horas}`, text: "Comece pelo prazo conhecido." },
            {
              math: String.raw`\frac{600}{240}`,
              text: "A quantidade de etiquetas aumenta. Multiplique pela razão entre o pedido novo e o antigo.",
            },
            {
              math: String.raw`\frac{3}{5}`,
              text: "O número de impressoras também aumenta. Para o tempo, use a razão inversa.",
            },
            {
              math: String.raw`4\times\frac{600}{240}\times\frac{3}{5}=6`,
              text: "Junte os dois efeitos.",
            },
          ],
          title: "Pedido maior, mais impressoras",
          visual: null,
        },
        {
          basis: null,
          context:
            "{maquinasAntigas} máquinas fazem {pecasAntigas} peças em {horas} horas, no mesmo ritmo.",
          correctReason:
            "Você multiplica o tempo pela razão entre {pecasNovas} e {pecasAntigas} peças e pela razão inversa entre {maquinasNovas} e {maquinasAntigas} máquinas. O resultado é {result} horas.",
          image: null,
          kind: "mathCheck",
          math: {
            answer: 4,
            commonMistakes: [
              {
                expression: "horas*(pecasNovas/pecasAntigas)*(maquinasNovas/maquinasAntigas)",
                misconception: "Máquinas como relação direta",
                reason:
                  "Você tratou mais máquinas como se elas aumentassem o prazo. Para a mesma quantidade de peças, mais máquinas reduzem o tempo.",
              },
              {
                expression: "horas*(pecasAntigas/pecasNovas)*(maquinasAntigas/maquinasNovas)",
                misconception: "Razão das peças invertida",
                reason:
                  "Você tratou mais peças como se elas reduzissem o prazo. Mantendo as máquinas fixas, mais peças exigem mais tempo.",
              },
            ],
            solution: "horas*(pecasNovas/pecasAntigas)*(maquinasAntigas/maquinasNovas)",
            steps: [
              { expression: null, text: "Parta de {horas} horas para {pecasAntigas} peças." },
              {
                expression: "horas*(pecasNovas/pecasAntigas)",
                text: "Ajuste pela quantidade de peças, que altera o tempo no mesmo sentido.",
              },
              {
                expression: "horas*(pecasNovas/pecasAntigas)*(maquinasAntigas/maquinasNovas)",
                text: "Ajuste pelo número de máquinas, que altera o tempo no sentido contrário.",
              },
              {
                expression: "horas*(pecasNovas/pecasAntigas)*(maquinasAntigas/maquinasNovas)",
                text: "O prazo calculado é {result} horas.",
              },
            ],
            tolerance: { kind: "absolute", value: 0 },
            unit: "horas",
            variables: [
              { max: 4, min: 2, name: "maquinasAntigas", step: 1, unit: "máquinas", value: 2 },
              { max: 200, min: 80, name: "pecasAntigas", step: 40, unit: "peças", value: 120 },
              { max: 6, min: 2, name: "horas", step: 1, unit: "horas", value: 3 },
              { max: 8, min: 4, name: "maquinasNovas", step: 1, unit: "máquinas", value: 4 },
              { max: 480, min: 240, name: "pecasNovas", step: 40, unit: "peças", value: 320 },
            ],
          },
          question: "Quanto tempo {maquinasNovas} máquinas levam para fazer {pecasNovas} peças?",
        },
        {
          basis: null,
          context:
            "Na padaria do bairro, {fornosAntigos} fornos iguais assam {paesAntigos} pães em {horas} horas, no mesmo ritmo.",
          correctReason:
            "Na padaria, mais pães aumentam o tempo na mesma razão, enquanto mais fornos o reduzem na razão inversa. O novo prazo é {result} horas.",
          image: null,
          kind: "mathCheck",
          math: {
            answer: 5,
            commonMistakes: [
              {
                expression: "horas*(paesNovos/paesAntigos)",
                misconception: "Esquecer os fornos",
                reason:
                  "Você ajustou o prazo pelo pedido maior, mas não considerou que mais fornos assam os pães mais rápido.",
              },
              {
                expression: "horas*(paesNovos/paesAntigos)*(fornosNovos/fornosAntigos)",
                misconception: "Razão dos fornos invertida",
                reason:
                  "Você tratou mais fornos como se aumentassem o tempo. Com a quantidade de pães fixa, mais fornos reduzem o prazo.",
              },
            ],
            solution: "horas*(paesNovos/paesAntigos)*(fornosAntigos/fornosNovos)",
            steps: [
              {
                expression: "horas*(paesNovos/paesAntigos)",
                text: "Mais pães aumentam o tempo. Ajuste o prazo pela razão entre as quantidades.",
              },
              {
                expression: "horas*(paesNovos/paesAntigos)*(fornosAntigos/fornosNovos)",
                text: "Mais fornos reduzem o tempo. Ajuste pela razão inversa entre os fornos.",
              },
              {
                expression: "horas*(paesNovos/paesAntigos)*(fornosAntigos/fornosNovos)",
                text: "O prazo para a nova fornada é {result} horas.",
              },
            ],
            tolerance: { kind: "absolute", value: 0 },
            unit: "horas",
            variables: [
              { max: 4, min: 2, name: "fornosAntigos", step: 1, unit: "fornos", value: 2 },
              { max: 200, min: 80, name: "paesAntigos", step: 40, unit: "pães", value: 120 },
              { max: 6, min: 2, name: "horas", step: 1, unit: "horas", value: 3 },
              { max: 6, min: 3, name: "fornosNovos", step: 1, unit: "fornos", value: 3 },
              { max: 480, min: 240, name: "paesNovos", step: 20, unit: "pães", value: 300 },
            ],
          },
          question: "Quanto tempo {fornosNovos} fornos levam para assar {paesNovos} pães?",
        },
      ],
      summary: {
        ideas: [
          {
            label: "Trabalho ou capacidade fixa",
            text: "Com o trabalho fixo, mais trabalhadores ou máquinas reduzem o tempo; com a capacidade fixa, mais trabalho aumenta o tempo.",
          },
          {
            label: "Regra de três simples",
            text: "Na regra de três simples, você ajusta o prazo pela razão da única grandeza que mudou.",
          },
          {
            label: "Regra de três composta",
            text: "Na regra de três composta, você ajusta o prazo por cada mudança: razão direta para a quantidade de trabalho e razão inversa para a capacidade de produção.",
          },
        ],
        shape: "hub",
      },
    },
    level: "intermediate",
    spec: LESSON_SPECS["pt-regra-de-tres-intermediate"],
  },
  temperature: {
    chapterTitle: "Negative numbers",
    courseTitle: "Everyday math",
    language: "en",
    lesson: {
      screens: [
        {
          image: null,
          kind: "hookGuess",
          options: [
            { isCorrect: true, text: "2 °C" },
            { isCorrect: false, text: "8 °C" },
            { isCorrect: false, text: "−8 °C" },
          ],
          question: "It's −3 °C at dawn and it warms up 5 degrees. What does the thermometer show?",
          reveal: "It shows 2 °C.",
          visual: null,
        },
        {
          exampleLineIdea: "A cold morning where the learner lives.",
          explore: null,
          image: {
            alt: "A thermometer with an arrow going up past zero.",
            prompt: "A thermometer from −5 °C to 5 °C with an arrow going up past zero.",
          },
          kind: "explanation",
          text: "A rise always moves **up** the thermometer. From −3 °C, going up 3 degrees takes you to zero.",
          title: "Up is up, even below zero",
          visual: null,
        },
        {
          image: null,
          kind: "workedExample",
          problem: "It's −3 °C and the temperature rises 5 degrees. What's the new temperature?",
          result: "It's 2 °C: two degrees above zero.",
          steps: [
            { math: "-3 + 3 = 0", text: "First climb to zero: that takes 3 degrees." },
            { math: "0 + 2 = 2", text: "Two degrees of the rise are left, so keep going up." },
          ],
          title: "From −3 °C, up 5 degrees",
          visual: null,
        },
        {
          basis: { quote: "A rise always moves **up** the thermometer.", screen: 2 },
          context: null,
          correctReason: "You start at {start} °C and move {rise} degrees up.",
          image: null,
          kind: "mathCheck",
          math: {
            answer: 3,
            commonMistakes: [
              {
                expression: "rise - start",
                misconception: "Subtracts the negative start",
                reason: "You took the start away instead of adding the rise to it.",
              },
              {
                expression: "start - rise",
                misconception: "Moves down instead of up",
                reason: "A rise moves up the thermometer, not down.",
              },
            ],
            solution: "start + rise",
            steps: [
              {
                expression: "start + rise",
                text: "Move {rise} degrees up from {start} °C: {result} °C.",
              },
            ],
            tolerance: { kind: "absolute", value: 0 },
            unit: "°C",
            variables: [
              { max: -1, min: -10, name: "start", step: 1, unit: "°C", value: -4 },
              { max: 15, min: 2, name: "rise", step: 1, unit: "°C", value: 7 },
            ],
          },
          question:
            "At 6 am it was {start} °C. By noon it warmed up {rise} degrees. What's the temperature now?",
        },
        {
          exampleLineIdea: null,
          explore: null,
          image: null,
          kind: "explanation",
          text: "Zero is just a mark on the way up. Count the degrees to zero, then the degrees after it.",
          title: "Zero is a stop, not a wall",
          visual: null,
        },
        {
          content:
            '{"check": {"answer": 5, "explanation": "−3 + 8 = 5, so it\'s 5 °C at noon.", "kind": "numeric", "question": "What\'s the temperature at noon?", "tolerance": {"kind": "absolute", "value": 0.01}, "unit": "°C"}, "fields": {"label": "Temperature", "max": 7, "min": -5, "moves": [{"by": 3}, {"by": 5}], "start": -3, "step": 1, "unit": "°C"}, "prompt": "At 7 am it\'s −3 °C. By noon it\'s 8 degrees warmer. Move the dot."}',
          kind: "activity",
          template: "numberLine",
        },
        {
          acceptedAnswers: [],
          basis: { quote: "From −3 °C, going up 3 degrees takes you to zero.", screen: 2 },
          context: null,
          keyPoints: ["Going up 3 degrees reaches zero", "The last 2 degrees go above zero"],
          kind: "typedAnswer",
          question: "Explain in your own words why −3 °C plus 5 degrees is 2 °C.",
          sampleAnswer: "Three degrees get you to zero, and the other two take you to 2 °C.",
          visual: null,
        },
        {
          basis: null,
          context:
            "It's −6 °C on a winter morning in Chicago, and the forecast says it will warm up 9 degrees.",
          image: null,
          kind: "check",
          options: [
            {
              isCorrect: true,
              picture: null,
              reason: "Six degrees reach zero and three more go above it.",
              text: "3 °C",
            },
            {
              isCorrect: false,
              picture: null,
              reason: "That's what you get by moving down 9 degrees instead of up.",
              text: "−15 °C",
            },
            {
              isCorrect: false,
              picture: null,
              reason: "You added the numbers without their signs: the start is below zero.",
              text: "15 °C",
            },
          ],
          question: "What will the thermometer show?",
          standsAlone: true,
          visual: null,
        },
      ],
      summary: {
        ideas: [
          { label: "Rising below zero", text: "A rise moves up the thermometer, even below zero." },
          { label: "Count up to zero", text: "Count up to zero first, then the degrees above it." },
        ],
        shape: "hub",
      },
    },
    level: "beginner",
    shortAnswers: true,
    spec: {
      canDo: "Work out a temperature after it rises across zero",
      description: "Add a rise to a temperature below zero, the way thermometers do.",
      estimatedMinutes: 4,
      screens: [
        {
          activityTemplate: null,
          brief: "Guess the temperature after a 5 degree rise from −3 °C.",
          kind: "hook",
          skills: [],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "A rise moves up the thermometer, even below zero: from −3 °C, 3 degrees reach zero.",
          kind: "explanation",
          skills: [0],
          visual: "A thermometer from −5 °C to 5 °C with an arrow going up.",
          visualKind: "picture",
        },
        {
          activityTemplate: null,
          brief: "From −3 °C, rise 5 degrees: climb to zero, then keep going.",
          kind: "workedExample",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief: "Calculate a rise from −4 °C; tempting wrong answer: subtracting.",
          kind: "check",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief: "Zero is just a mark on the way up: count to zero, then past it.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: "numberLine",
          brief: "Move the dot from −3 °C by two rises and read the noon temperature.",
          kind: "activity",
          skills: [0],
          visual: null,
          visualKind: "template",
        },
        {
          activityTemplate: null,
          brief: "Explain in your own words why −3 + 5 is 2.",
          kind: "check",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief: "A winter morning in Chicago warming up 9 degrees from −6 °C.",
          kind: "application",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
      ],
      skills: [
        {
          description: "A rise adds to the temperature, even when it starts below zero.",
          example: "−3 °C plus a 5 degree rise is 2 °C.",
          hard: true,
          name: "Add a rise to a temperature below zero",
          topic: "Temperature changes",
          useCase: "Reading a weather forecast.",
        },
      ],
      title: "Temperature changes across zero",
    },
  },
} satisfies Record<string, BaseLesson>;

/**
 * Recorded before every lesson opened on a scene, so each opens on one now: its guess moves right
 * after the first explanation, and a check asked before teaching moves after it.
 */
export const BASE_LESSONS = {
  doorways: RECORDED.doorways,
  eletron: openOnScene(RECORDED.eletron, {
    order: [1, 0, 2, 3, 4, 5, 6],
    plan: {
      brief:
        "Bianca vê num vídeo o átomo desenhado como um sistema solar, com elétrons girando em trilhas, e um comentário diz que o desenho está errado. Termine na pergunta aberta: onde está o erro?",
      order: [1, 0, 2, 3, 4, 5, 6],
      picture:
        "Bianca, adulta, assiste no celular a um vídeo com o desenho clássico de um átomo: núcleo no centro e elétrons em trilhas, como planetas.",
    },
    scene: {
      image: {
        alt: "Bianca olha no celular o desenho de um átomo com elétrons em trilhas ao redor do núcleo.",
        prompt:
          "Bianca, adulta, assiste no celular a um vídeo com o desenho clássico de um átomo: núcleo no centro e elétrons em trilhas, como planetas.",
      },
      kind: "hookText",
      text: "Bianca vê num vídeo o átomo desenhado como um sistema solar, com elétrons girando em trilhas. Um comentário diz que esse desenho está errado. Onde está o erro?",
      visual: null,
    },
  }),
  regra: openOnScene(RECORDED.regra, {
    order: [2, 0, 3, 1, 4, 5, 6, 7, 8, 9],
    plan: {
      brief:
        "Na gráfica do bairro, um pedido de etiquetas dobra de tamanho no mesmo dia em que dois funcionários novos começam, e o dono promete ao cliente o prazo de sempre. Termine na pergunta aberta: ele pode prometer isso?",
      changes: {
        1: {
          brief:
            "Compare dois casos numa lavanderia: para a mesma roupa, mais secadoras significam menos tempo, uma relação inversa; com as mesmas secadoras, mais roupa significa mais tempo, uma relação direta. Destaque que é preciso dizer o que permanece fixo.",
          visual:
            "Duas cenas de uma lavanderia: roupa fixa com números diferentes de secadoras; secadoras fixas com cestos de roupa diferentes.",
        },
        2: {
          brief:
            "Peça que o aluno escolha o que acontece com o prazo da gráfica em dois casos: dobrar a equipe para fazer o mesmo pedido; dobrar o pedido com a mesma equipe. Inclua a opção tentadora de que o prazo dobra nos dois casos.",
        },
      },
      order: [1, 0, 3, 2, 4, 5, 6, 7, 8, 9],
      picture: "Uma gráfica de bairro com pilhas de etiquetas e quatro funcionários nas máquinas.",
    },
    scene: {
      image: {
        alt: "Uma gráfica de bairro com pilhas de etiquetas e quatro funcionários nas máquinas.",
        prompt: "Uma gráfica de bairro com pilhas de etiquetas e quatro funcionários nas máquinas.",
      },
      kind: "hookText",
      text: "Na gráfica do bairro, um pedido de etiquetas dobra de tamanho no mesmo dia em que dois funcionários novos começam. O dono promete ao cliente o prazo de sempre. Ele pode prometer isso?",
      visual: null,
    },
  }),
  temperature: openOnScene(RECORDED.temperature, {
    order: [1, 0, 2, 3, 4, 5, 6, 7],
    plan: {
      brief:
        "At dawn the thermometer outside Maya's window reads −3 °C, and the forecast says 5 degrees warmer by noon, so she leaves her coat at home. End on the open question: was that a good call?",
      order: [1, 0, 2, 3, 4, 5, 6, 7],
      picture: "A frosty window at dawn with an outdoor thermometer reading −3 °C.",
    },
    scene: {
      image: {
        alt: "A frosty window at dawn with an outdoor thermometer reading −3 °C.",
        prompt: "A frosty window at dawn with an outdoor thermometer reading −3 °C.",
      },
      kind: "hookText",
      text: "At dawn the thermometer outside Maya's window reads −3 °C. The forecast says 5 degrees warmer by noon, so she leaves her coat at home. Was that a good call?",
      visual: null,
    },
  }),
} satisfies Record<string, BaseLesson>;

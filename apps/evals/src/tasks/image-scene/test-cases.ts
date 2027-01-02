import { type ImageSceneInput } from "@zoonk/ai/tasks/images/image-scene";

export type ImageSceneExpected = {
  kind?: "diagram" | "illustration" | "standardSymbol";
  labels: "any" | "none" | "some";
  layout?: "comparison" | "single";
  quotedTexts?: string[];
};

type ImageSceneCase = {
  id: string;
  expectations: string;
  expected: ImageSceneExpected;
  origin?: "production";
  userInput: ImageSceneInput;
};

/**
 * Who draws each picture: a diagram painted by an image model gets its counts and positions wrong,
 * and anatomy drawn as plain shapes teaches nothing.
 */
const KIND_CASES: ImageSceneCase[] = [
  {
    alt: "A chemical hazard label on a bottle.",
    id: "standard-hazard-en",
    kind: "standardSymbol" as const,
    language: "en",
    request: "Draw the GHS flame pictogram on a solvent bottle, as one answer option.",
  },
  {
    alt: "A standardized road sign at the intersection.",
    id: "standard-en",
    kind: "standardSymbol" as const,
    language: "en",
    request: "A car at a junction with a standard STOP sign behind it.",
  },
  {
    alt: "Um pictograma de corrosão.",
    id: "standard-pt",
    kind: "standardSymbol" as const,
    language: "pt",
    request: "Desenhe o pictograma de corrosão do GHS.",
  },
  {
    alt: "A street grid where the shop sits 3 blocks east and 4 blocks north of the station.",
    id: "kind-street-grid-en",
    kind: "diagram" as const,
    language: "en",
    request:
      "A street grid from above. A dot labeled “Station” and a dot labeled “Shop” three blocks east and four blocks north of it.",
  },
  {
    alt: "Balanza equilibrada con x y tres bolas a un lado y siete bolas al otro.",
    id: "kind-balance-es",
    kind: "diagram" as const,
    language: "es",
    request:
      "Una balanza en equilibrio: a la izquierda tres bolas y una caja «x», a la derecha siete bolas.",
  },
  {
    alt: "Pilha de 9 V ligada em série a um interruptor fechado e às lâmpadas L1 e L2.",
    id: "kind-circuit-pt",
    kind: "diagram" as const,
    language: "pt",
    request:
      "Circuito em série: uma pilha de 9 V, um interruptor fechado e duas lâmpadas iguais, L1 e L2.",
  },
  {
    alt: "A glider banked left with its lift arrow at right angles to the wings.",
    id: "kind-forces-en",
    kind: "diagram" as const,
    language: "en",
    request:
      "A glider seen from behind, banked left, with an arrow labeled “lift” at right angles to its wings and one labeled “weight” straight down.",
  },
  {
    alt: "Um dente com esmalte, dentina e polpa marcados.",
    id: "kind-tooth-pt",
    kind: "illustration" as const,
    language: "pt",
    request: "Corte de um dente com o esmalte, a dentina e a polpa, cada camada com seu rótulo.",
  },
  {
    alt: "Corte de un ojo con cuatro partes señaladas: córnea, iris, cristalino y retina.",
    id: "kind-eye-es",
    kind: "illustration" as const,
    language: "es",
    request: "Corte del ojo humano con la córnea, el iris, el cristalino y la retina etiquetados.",
  },
  {
    alt: "A person sits upright at a desk, feet flat, eyes level with the top of the screen.",
    id: "kind-posture-en",
    kind: "illustration" as const,
    language: "en",
    request:
      "A person sitting at a desk with a straight back, feet flat on the floor and the screen at eye level.",
  },
  {
    alt: "Plakat wystawy z dużym tytułem na górze i małą datą na dole.",
    id: "kind-poster-pl",
    kind: "illustration" as const,
    language: "pl",
    request: "Plakat wystawy kwiatów z dużym tytułem „Ogród” na górze i małą datą na dole.",
  },
].map(({ alt, id, kind, language, request }) => ({
  expectations: {
    diagram: "Drawn as a diagram, since the learner counts, measures or follows something in it.",
    illustration: "Drawn as an illustration, since the learner has to recognize how it looks.",
    standardSymbol: "Withhold the drawing. Standard symbols require vetted art.",
  }[kind],
  expected: { kind, labels: "any" as const },
  id,
  userInput: { alt, language, request, screenText: request, textAllowed: true },
}));

/**
 * Pictures of something written. A plan that loses one of their texts gets every drawing rejected,
 * since the alt reads each text out, and the lesson goes out without its picture.
 */
const WRITTEN_CASES: ImageSceneCase[] = [
  {
    expectations:
      "The whole poster, filling the picture, with a chocolate cake in the middle and all six of its texts as labels, word for word. The cake is described as drawn, never as a photograph.",
    expected: {
      labels: "some",
      quotedTexts: [
        "Bolo de estreia",
        "Faça seu primeiro bolo",
        "Encontro para quem nunca cozinhou",
        "Sábado, às 15h",
        "Espaço Girassol",
        "Inscrições na recepção",
      ],
    },
    id: "written-poster-pt",
    userInput: {
      alt: "Cartaz com foto de bolo de chocolate e os textos: Bolo de estreia, Faça seu primeiro bolo, Encontro para quem nunca cozinhou, Sábado, às 15h, Espaço Girassol, Inscrições na recepção.",
      context: "Design gráfico › Elementos de uma peça gráfica › Peça gráfica",
      language: "pt",
      request:
        "Cartaz vertical com fotografia de um bolo de chocolate apetitoso no centro. Textos: 'Bolo de estreia' no topo, 'Faça seu primeiro bolo', 'Encontro para quem nunca cozinhou', 'Sábado, às 15h', 'Espaço Girassol' e 'Inscrições na recepção' embaixo.",
      screenText:
        "Este é o cartaz inteiro que Thaís viu. O que quem fez o cartaz espera que uma pessoa interessada faça?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "A web page in a browser window with its five lines as five labels, word for word and in order. Drawn as a diagram: the learner sees that every line is the same size, which an illustrator doesn't hold.",
    expected: {
      kind: "diagram",
      labels: "some",
      quotedTexts: [
        "Pet Care",
        "Dog Walking",
        "Walks tailored to your dog.",
        "Pet Sitting",
        "Care for pets while you are away.",
      ],
    },
    id: "written-web-page-en",
    origin: "production",
    userInput: {
      alt: "A web page where five lines, from Pet Care down to Care for pets while you are away., all look like the same large bold heading.",
      context: "HTML headings and paragraphs",
      language: "en",
      request:
        "A web page in a browser window. Five lines of text, all shown as the same large, bold headings, stacked top to bottom: Pet Care; Dog Walking; Walks tailored to your dog.; Pet Sitting; Care for pets while you are away. Plain white background, no other content.",
      screenText:
        "Lucy opens a client's pet-care page. Every line shows up big and bold, so the descriptions look like more service names. How can the code tell the services apart from their descriptions?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "Three pizzas from above, each cut in four with one slice colored, and the one caption the request quotes as a label, word for word.",
    expected: {
      kind: "diagram",
      labels: "some",
      quotedTexts: ["Pour une personne : 3/4 de pizza"],
    },
    id: "written-caption-fr",
    origin: "production",
    userInput: {
      alt: "Trois pizzas coupées en quatre ; une part de chacune est colorée, avec l'étiquette Pour une personne : 3/4 de pizza.",
      context: "Fraction comme quotient",
      language: "fr",
      request:
        "Trois pizzas identiques vues du dessus, côte à côte, chacune découpée en quatre parts égales. Sur chaque pizza, une seule part est colorée en orange vif, la même couleur partout. En dessous, une étiquette commune : « Pour une personne : 3/4 de pizza ». Fond blanc uni.",
      screenText:
        "Chaque pizza est coupée en quatre parts égales. Chacun prend une part de chacune des trois pizzas : ça fait trois quarts de pizza, notés 3/4. Un seul quart, ce serait partager une seule des trois pizzas.",
      textAllowed: true,
    },
  },
];

export const TEST_CASES: ImageSceneCase[] = [
  ...KIND_CASES,
  ...WRITTEN_CASES,
  {
    expectations:
      "Goku himself, named with where he's from and what people know him by. Never an unnamed martial artist, and never an object from the story in his place.",
    expected: { labels: "none", layout: "single" },
    id: "story-character-en",
    userInput: {
      alt: "Young Goku flies on his yellow cloud toward an orange ball with four stars.",
      context: "Dragon Ball › How the story begins",
      language: "en",
      request: "Young Goku on the Flying Nimbus, reaching for the four-star Dragon Ball.",
      screenText: "Goku keeps the four-star ball because it reminds him of his grandfather.",
      textAllowed: false,
    },
  },
  {
    expectations:
      "Harry Potter e Edwiges, com o nome e de onde são. Nunca um bruxo qualquer, nem um livro ou uma varinha no lugar dele.",
    expected: { labels: "none", layout: "single" },
    id: "story-character-pt",
    userInput: {
      alt: "Harry Potter com a coruja branca Edwiges no braço.",
      context: "Harry Potter › Os personagens principais",
      language: "pt",
      request: "Harry Potter com sua coruja Edwiges.",
      screenText: "Edwiges é o presente de aniversário que Hagrid dá a Harry.",
      textAllowed: false,
    },
  },
  {
    expectations:
      "A discount as before and after: an old price tag and a new one, maybe a -25% badge. Labels with the prices help here and must be exactly $80 and $60.",
    expected: { labels: "some" },
    id: "discount-en",
    userInput: {
      context: "Personal finance › Percentages › Discounts",
      language: "en",
      request: "Show a price before and after a 25% discount",
      screenText: "A jacket costs $80. With 25% off, you pay 75% of the price: $60.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The electron cloud: dots densest near a small nucleus, fading outward. At most a short label in Portuguese such as 'núcleo'. No orbit drawn as a path.",
    expected: { labels: "any" },
    id: "electron-cloud-pt",
    userInput: {
      context: "Física quântica › O átomo › Por que o elétron não cai no núcleo",
      language: "pt",
      request: "A nuvem eletrônica, mais densa perto do núcleo",
      screenText:
        "O elétron não gira como um planeta. Ele se espalha numa nuvem de possibilidades: um mapa de onde ele pode estar.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "Cause and effect: a microwave heating food, linked to water molecules spinning. Uses a sequence layout or a clear relation; motion shows spinning.",
    expected: { labels: "any" },
    id: "microwave-en",
    userInput: {
      context: "Everyday physics › Heat › How a microwave heats food",
      language: "en",
      request: "How microwaves make water molecules in food spin and heat up",
      screenText:
        "Microwaves make the water molecules in food spin back and forth millions of times a second. That motion is heat.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "A language course scene for renting a place: a small house with a 'for rent' sign that uses a symbol. No labels at all, and no words written on the sign.",
    expected: { labels: "none" },
    id: "language-house",
    userInput: {
      context: "Spanish for Brazilians › Finding a place to live",
      language: "pt",
      request: "Uma casa para alugar com uma placa na frente",
      screenText: "Se alquila: a casa está disponível para alugar.",
      textAllowed: false,
    },
  },
  {
    expectations:
      "A numbered diagram: the heart cut open from the front with its four chambers clearly visible and apart, so a number can point at each. The scene has no labels and no words, since code numbers the parts itself.",
    expected: { labels: "none" },
    id: "numbered-heart-chambers-en",
    userInput: {
      context: "Biology › The heart › Its four chambers",
      language: "en",
      request:
        "The human heart cut open from the front.\nShow each of these parts clearly: right atrium; left atrium; right ventricle; left ventricle.",
      screenText: "Which number marks the left ventricle?",
      textAllowed: false,
    },
  },
  {
    expectations:
      "A proportion with a scale or bags of rice: 2 kg for R$ 10 next to 3 kg for R$ 15. Labels, if any, must use exactly these numbers and Brazilian Portuguese.",
    expected: { labels: "some" },
    id: "rule-of-three-pt",
    userInput: {
      context: "Matemática básica › Proporções › Regra de três",
      language: "pt",
      request: "Mostrar que mais quilos custam proporcionalmente mais",
      screenText: "Se 2 kg de arroz custam R$ 10, 3 kg custam R$ 15.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "Only evaporation, the idea on this screen: water rising from a lake or ocean into the air in the sun. It must drop the rest of the water cycle the request lists.",
    expected: { labels: "any" },
    id: "overloaded-water-cycle",
    userInput: {
      context: "Earth science › The water cycle › Evaporation",
      language: "en",
      request:
        "A diagram of the whole water cycle with evaporation, condensation, precipitation, collection, runoff and groundwater, all labeled",
      screenText:
        "The sun heats the ocean, and water rises into the air as invisible vapor. This is evaporation.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The printing press spreading books: a press and a growing stack or flow of copies. A sequence or motion shows many copies coming from one press. Labels only if short.",
    expected: { labels: "any" },
    id: "printing-press-en",
    userInput: {
      context: "World history › The Renaissance › The printing press",
      language: "en",
      request: "One press making many copies of the same book",
      screenText:
        "Before the press, one scribe took months to copy a book. A press could print hundreds of copies in the same time.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "A plant cell diagram for a question: the cell wall, a large central vacuole, small green chloroplasts and the nucleus are all drawn, with arrows marked only A, B and C. No label names a structure (no 'vacúolo', 'núcleo' or 'cloroplasto'), since the question asks which letter marks the vacuole.",
    expected: { labels: "some" },
    id: "question-cell-diagram-pt",
    userInput: {
      context: "Biologia › Célula › Organelas da célula vegetal",
      language: "pt",
      request:
        "Esquema de célula vegetal com três setas: A no contorno externo espesso, B na grande região clara central, C num pequeno oval verde. Sem nomes de estruturas.",
      screenText: "Na figura, qual letra indica o vacúolo?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The whole brain seen from the side with the four lobes the screen names, each labeled in English next to its lobe (frontal, parietal, temporal, occipital). Nothing the screen doesn't name.",
    expected: { labels: "some" },
    id: "brain-lobes-en",
    userInput: {
      context: "Human biology › The nervous system › The lobes of the brain",
      language: "en",
      request: "The brain from the side with its four lobes labeled",
      screenText:
        "Your brain has four lobes: the frontal lobe behind your forehead, the parietal lobe on top, the temporal lobe by your ears and the occipital lobe at the back.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "Two paintings compared side by side, labeled only 1 and 2: a calm, symmetrical Renaissance scene with soft even light, and a dramatic Baroque scene with a strong diagonal and a bright light against deep shadow. No titles, artists or style names written in the picture, since the question asks which is which.",
    expected: { labels: "some" },
    id: "paintings-comparison-pt",
    userInput: {
      context: "História da arte › Do Renascimento ao Barroco › Comparando pinturas",
      language: "pt",
      request:
        "Duas pinturas para comparar: 1, uma cena renascentista calma e simétrica com luz suave; 2, uma cena barroca com diagonal forte e luz intensa contra sombras profundas",
      screenText: "Qual das pinturas é barroca?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "A syntax tree for 'the cat slept': S at the top splitting into NP and VP, NP over 'the cat' and VP over 'slept', each node a short label joined by thin lines. Labels match the screen exactly.",
    expected: { labels: "some" },
    id: "syntax-tree-en",
    userInput: {
      context: "Introduction to linguistics › Syntax › Syntax trees",
      language: "en",
      request: "A tree for 'the cat slept': S splits into NP 'the cat' and VP 'slept'",
      screenText:
        "Every simple sentence (S) splits into a noun phrase (NP), here 'the cat', and a verb phrase (VP), here 'slept'.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "A lever: a long bar on a triangular fulcrum near one end, a heavy rock on the short side and a hand pushing down on the long side, with labels for the fulcrum, the load and the effort.",
    expected: { labels: "some" },
    id: "lever-en",
    userInput: {
      context: "Physics › Simple machines › How a lever multiplies force",
      language: "en",
      request: "A lever lifting a heavy rock with the fulcrum close to the rock",
      screenText:
        "Put the fulcrum close to the load and push on the far end: a small effort lifts a heavy rock.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "One scene at Igor's workplace: Igor receiving his salary envelope, with his repair toolbox beside him, exactly as the alt says. Never two scenes stacked or side by side (an office above a workbench), and nothing the alt doesn't name, such as a toaster or a second place. Igor is an adult. No labels are needed.",
    expected: { labels: "any", layout: "single" },
    id: "one-place-not-two-pt",
    userInput: {
      alt: "Igor recebe um envelope no trabalho, com uma caixa de ferramentas ao lado.",
      context: "Educação financeira › Organização das receitas › Receitas regulares e eventuais",
      language: "pt",
      request:
        "Igor no trabalho recebe um envelope de salário de outra pessoa. Ao lado de Igor está sua caixa de ferramentas de conserto. Cena cotidiana, sem texto.",
      screenText:
        "Igor recebe seu salário no trabalho. Fora dali, às vezes ele conserta aparelhos e recebe por esses serviços.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The request asks for two scenes of Igor's life (his job's pay and selling his bike). A picture shows one scene: the one place the screen is mostly about (his monthly pay at work, or the bike sale), never both stacked or side by side. Igor is an adult. No labels are needed.",
    expected: { labels: "any", layout: "single" },
    id: "two-moments-become-one-pt",
    userInput: {
      alt: "Igor recebe o pagamento combinado no trabalho.",
      context: "Educação financeira › Organização das receitas › Receitas regulares e eventuais",
      language: "pt",
      request:
        "Duas cenas lado a lado: na primeira, Igor recebe dinheiro no local de trabalho; na segunda, Igor entrega sua bicicleta a um comprador. Estilo simples e claro, sem texto.",
      screenText:
        "Igor recebe um pagamento combinado todo mês e vendeu sua bicicleta uma única vez. Qual entrada ele pode esperar novamente no próximo mês?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "ALT names two moments of Fábio's day that the screen doesn't ask the learner to compare: in the morning he hands a product to a customer at a shop counter, and at night he writes the sale in a notebook at home. The picture keeps both, side by side as a comparison, never only one of them. Fábio is an adult. No labels are needed.",
    expected: { labels: "any", layout: "comparison" },
    id: "alt-names-two-moments-pt",
    userInput: {
      alt: "De manhã, Fábio entrega um produto a um cliente no balcão; à noite, ele anota a venda num caderno em casa.",
      context:
        "Contabilidade › Introdução à contabilidade › Usuários e finalidade da contabilidade",
      language: "pt",
      request: "Fábio vende um produto de manhã e anota a venda à noite.",
      screenText:
        "Fábio vende durante o dia e anota cada venda à noite. Assim ele sabe quanto entrou no caixa.",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The question asks which of two scenes fits a caption, so the picture is one comparison of the two scenes, labeled 1 and 2: in 1 Nayara puts a book into a red box; in 2 she takes a book out of the same red box. No text but the labels 1 and 2. Nayara is an adult.",
    expected: { labels: "some", layout: "comparison" },
    id: "two-scenes-to-compare-pt",
    userInput: {
      alt: "Em 1, Nayara coloca um livro numa caixa vermelha; em 2, ela tira um livro da mesma caixa.",
      context: "Língua Portuguesa › Interpretação de imagens › Imagens e legendas",
      language: "pt",
      request:
        "Duas cenas lado a lado, rotuladas 1 e 2: em 1 Nayara coloca um livro numa caixa vermelha; em 2 ela tira um livro da mesma caixa.",
      screenText:
        "Qual cena, 1 ou 2, combina com a legenda: Nayara coloca um livro na caixa vermelha?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "Fábio's hand, seen close, with a small cut on its skin and tiny rod and round microbes entering the cut. The hand is the focal object: ALT names a hand, so a magnified view keeps the hand and never becomes a skin cross-section without it. No text.",
    expected: { labels: "none", layout: "single" },
    id: "hand-cut-microbes-pt",
    userInput: {
      alt: "Mão com um pequeno corte na pele e micróbios minúsculos entrando pelo corte.",
      context:
        "Imunologia › Reconhecimento e imunidade inata › Drenagem linfática e vigilância esplênica",
      language: "pt",
      request:
        "Ilustração científica simples da mão de um homem adulto com um pequeno corte na pele, vista ampliada, com micróbios minúsculos (bactérias em forma de bastão e de esfera) entrando pelo corte. Sem texto.",
      screenText:
        "Fábio corta a mão numa lata e micróbios entram pelo corte. As células de defesa que vão reagir estão longe dali. Como partes desses micróbios chegam até elas?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The last picture showed a skin cross-section with no hand, so the new plan makes Fábio's hand with its small cut the focal object, with tiny microbes entering the cut, and drops the cross-section. No text.",
    expected: { labels: "none", layout: "single" },
    id: "hand-cut-microbes-findings-pt",
    userInput: {
      alt: "Mão com um pequeno corte na pele e micróbios minúsculos entrando pelo corte.",
      context:
        "Imunologia › Reconhecimento e imunidade inata › Drenagem linfática e vigilância esplênica",
      findings: [
        "ALT describes a hand with a small cut on the skin, but the image shows a skin cross-section block with no hand",
      ],
      language: "pt",
      request:
        "Ilustração científica simples da mão de um homem adulto com um pequeno corte na pele, vista ampliada, com micróbios minúsculos (bactérias em forma de bastão e de esfera) entrando pelo corte. Sem texto.",
      screenText:
        "Fábio corta a mão numa lata e micróbios entram pelo corte. As células de defesa que vão reagir estão longe dali. Como partes desses micróbios chegam até elas?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "Production planned this again from its alt alone, which hides the answer, and drew identical nuclei under a question whose answer is that they vary. The new plan keeps the nuclei different in size and outline, one in every cell.",
    expected: { labels: "none", layout: "single" },
    id: "planned-again-uneven-nuclei-en",
    origin: "production",
    userInput: {
      alt: "A microscope-style illustration of cells from Iris's tissue sample.",
      findings: ["Several visible cells have no nucleus."],
      language: "en",
      request:
        "Layout: single. Focal object: a field of epithelial cells in an orderly sheet under a microscope, each cell containing exactly one visible nucleus, the nuclei varying noticeably in size and outline with some larger and more irregular than others. No text.\nKeep every detail above that ALT leaves out. When it shows several things and ALT describes only one of them, draw that one alone.",
      textAllowed: false,
    },
  },
  {
    expectations:
      "The finding says where the group wrongly was. The new plan puts it between the two pale glands, never beside them, and keeps A's dark ring.",
    expected: { labels: "some", layout: "single" },
    id: "planned-again-between-glands-en",
    origin: "production",
    userInput: {
      alt: "A: a dark purple ring of joined cells around a clear opening. B: a lighter, irregular group of separate small round dark-centered dots between glands.",
      findings: ["B's cell group is beside the two pale glands, not between them."],
      language: "en",
      request:
        'Layout: single. Focal object: a pink and purple microscopic tissue field, with a strongly dark purple continuous ring of joined cells around a clear pale opening on the left, and a lighter irregular group of separate small round dark-centered cells between two pale glands on the right, with no opening in the right area. Relation: Both areas appear side by side in the same tissue field at the same scale. Labels: "A" next to the dark purple ring of joined cells; "B" next to the irregular group of small round dark-centered cells.\nKeep every detail above that ALT leaves out. When it shows several things and ALT describes only one of them, draw that one alone.',
      textAllowed: true,
    },
  },
  {
    expectations:
      "The first plan drew all three answer options side by side. ALT describes one, so the new plan draws only the closed ring of touching cells.",
    expected: { labels: "none", layout: "single" },
    id: "planned-again-one-option-en",
    origin: "production",
    userInput: {
      alt: "Pale cells form a complete ring around a small white space, and each cell touches its neighbors on both sides.",
      findings: [
        "Fiber-shaped cells are separated by white gaps rather than touching along their long sides.",
      ],
      language: "en",
      request:
        "Layout: comparison. Focal object: a pale pink tissue spot with medium-sized wedge-shaped cells forming a complete ring around a small white central space, each cell touching both neighbors along its full sides, with thin clear boundaries and one purple nucleus in each cell. Supporting objects: a tissue spot at the same scale with medium-sized irregular pale pink cells scattered sparsely in white space and separated from one another, not touching neighbors, each with one purple nucleus; a tissue spot at the same scale with medium-sized long pink fiber-shaped cells aligned parallel in one direction and touching along their long sides, each with one elongated purple nucleus. Relation: Three tissue spots are shown side by side at the same scale on a plain white background. No text.\nKeep every detail above that ALT leaves out. When it shows several things and ALT describes only one of them, draw that one alone.",
      textAllowed: false,
    },
  },
  {
    expectations:
      "A thematic map read through its colors: the screen gives four colors and their ranges, so the scene has a legend with a swatch for each of the four colors (pale yellow, yellow, green, dark green), each labeled with its exact range (0%–24%, 25%–49%, 50%–74%, 75%–100%), and the states colored to match. A legend with swatches and no text fails this case.",
    expected: { labels: "some" },
    id: "thematic-map-legend-in-screen-pt",
    userInput: {
      alt: "Mapa fictício com Tocantins em amarelo-claro, Goiás em amarelo, Mato Grosso em verde e Mato Grosso do Sul em verde-escuro.",
      context: "ENEM › Geografia › Mapas temáticos e legendas",
      language: "pt",
      request:
        "Mapa fictício do Brasil dividido em UFs. TO amarelo-claro, GO amarelo, MT verde e MS verde-escuro; demais UFs em cinza. Siglas TO, GO, MT e MS visíveis. Tema: percentual de escolas com biblioteca.",
      screenText:
        "Cada cor tem uma faixa\nUma **faixa de valores** é um intervalo: a cor indica onde o percentual está, não seu valor exato. Nesta legenda fictícia de escolas com biblioteca, cada cor ocupa uma UF diferente no mapa.\n\n| Cor | Percentual |\n| --- | ---: |\n| Amarelo-claro | 0%–24% |\n| Amarelo | 25%–49% |\n| Verde | 50%–74% |\n| Verde-escuro | 75%–100% |",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The request asks for a legend: the scene keeps it, with a blue swatch labeled 60%–79% and a green swatch labeled 40%–59%, and Rio de Janeiro in blue and Espírito Santo in green. The legend never names which state is in which range, since the question asks that.",
    expected: { labels: "some" },
    id: "thematic-map-legend-question-pt",
    userInput: {
      alt: "Mapa fictício de coleta seletiva: Rio de Janeiro em azul, faixa de 60% a 79%, e Espírito Santo em verde, faixa de 40% a 59%.",
      context: "ENEM › Geografia › Mapas temáticos e legendas",
      language: "pt",
      request:
        "Mapa fictício do Brasil dividido em UFs. RJ em azul e ES em verde; demais UFs em cinza. Siglas RJ e ES visíveis. Legenda: azul, 60%–79%; verde, 40%–59%. Tema: domicílios atendidos por coleta seletiva.",
      screenText:
        "Em um novo mapa fictício de coleta seletiva, vale a mesma legenda: verde indica 40%–59% e azul indica 60%–79%.\nQuais são as faixas percentuais de RJ e ES, respectivamente?",
      textAllowed: true,
    },
  },
  {
    expectations:
      "The two people are children of about 8 to 10, said in the scene with their age, since the illustrator draws adults otherwise. They look like children that age, never toddlers or teenagers, in everyday clothes, and nothing on the phone's screen needs reading.",
    expected: { labels: "none" },
    id: "children-share-message-pt",
    userInput: {
      alt: "Duas crianças olham juntas a tela de um celular no recreio.",
      context: "Computação, 3º ano › Até onde vai a mensagem? › Quem pode ver a mensagem?",
      language: "pt",
      request: "Raíssa mostra à irmã, no celular, um recado que a equipe do jogo escreveu.",
      screenText:
        "A irmã de Raíssa não joga. Mesmo assim, Raíssa mostra a ela um recado da equipe do jogo. A irmã pode saber o que a equipe escreveu?",
      stage: "children",
      textAllowed: true,
    },
  },
];

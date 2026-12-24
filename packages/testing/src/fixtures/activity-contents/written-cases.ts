export const plants = {
  check: {
    explanation: "Dry soil asks for water. The calendar and the leaves only make you guess.",
    kind: "interaction",
  },
  fields: {
    example: {
      clue: "Soil",
      facts: [
        { label: "Soil", value: "Dry" },
        { label: "Last watered", value: "Yesterday" },
      ],
    },
    groups: [
      { id: "water", label: "Water it" },
      { id: "wait", label: "Wait" },
    ],
    items: [
      {
        clue: "Soil",
        facts: [
          { label: "Soil", value: "Damp" },
          { label: "Last watered", value: "9 days ago" },
        ],
        groupId: "wait",
        id: "fern",
        misses: [{ groupId: "water", text: "Nine days sounds long. Look at the soil again." }],
        name: "Fern",
        text: "The fern stands in a cool corner.",
        why: "The soil is still damp, so the roots have water.",
      },
      {
        clue: "Soil",
        facts: [
          { label: "Soil", value: "Dry" },
          { label: "Last watered", value: "2 days ago" },
        ],
        groupId: "water",
        id: "basil",
        misses: [{ groupId: "wait", text: "Two days sounds short. Look at the soil again." }],
        name: "Basil",
        text: "The basil sits in a hot window.",
        why: "The soil is dry, so the roots have nothing to drink.",
      },
      {
        clue: "Soil",
        facts: [
          { label: "Soil", value: "Dry" },
          { label: "Last watered", value: "6 days ago" },
        ],
        groupId: "water",
        id: "ivy",
        misses: [{ groupId: "wait", text: "Its leaves can look fine for days. Look at the soil." }],
        name: "Ivy",
        text: "The ivy still has bright leaves.",
        why: "The soil is dry. The leaves only show it later.",
      },
      {
        clue: "Soil",
        facts: [
          { label: "Soil", value: "Damp" },
          { label: "Last watered", value: "6 days ago" },
        ],
        groupId: "wait",
        id: "lily",
        misses: [
          { groupId: "water", text: "A bent leaf can mean too much water. Look at the soil." },
        ],
        name: "Lily",
        text: "One leaf of the lily is bent.",
        why: "The soil is damp, and more water could rot the roots.",
      },
    ],
  },
  opening:
    "You look after a friend's plants for two weeks. This mint has dry soil, so you water it today.",
  prompt: "Water it today?",
  template: "categorize",
};

export const luggage = {
  check: { explanation: "O que conta é o peso de cada mala, uma por vez.", kind: "interaction" },
  data: { isExample: true },
  fields: {
    example: {
      amounts: {
        bars: [{ label: "Mala da Lia", value: 7 }],
        limit: { label: "Limite", side: "over", value: 10 },
        unit: "kg",
      },
    },
    groups: [
      { id: "goes", label: "Embarca" },
      { id: "stays", label: "Não embarca" },
    ],
    items: [
      {
        amounts: {
          bars: [{ label: "Mala do Caio", value: 12 }],
          limit: { label: "Limite", side: "over", value: 10 },
          unit: "kg",
        },
        groupId: "stays",
        id: "caio",
        misses: [{ groupId: "goes", text: "Compare a barra com a linha do limite." }],
        name: "Caio",
        text: "Caio levou botas e casacos.",
        why: "A mala passou 2 kg do limite.",
      },
      {
        amounts: {
          bars: [{ label: "Mala da Nina", value: 9 }],
          limit: { label: "Limite", side: "over", value: 10 },
          unit: "kg",
        },
        groupId: "goes",
        id: "nina",
        misses: [{ groupId: "stays", text: "Ela está cheia, mas veja se a barra passa da linha." }],
        name: "Nina",
        text: "A mala da Nina mal fechou.",
        why: "Ela pesa 9 kg e ainda cabe 1 kg.",
      },
      {
        amounts: {
          bars: [
            { label: "Mala do Theo", value: 6 },
            { label: "Mala da Bia", value: 11 },
          ],
          limit: { label: "Limite", side: "over", value: 10 },
          unit: "kg",
        },
        groupId: "stays",
        id: "bia",
        misses: [{ groupId: "goes", text: "Cada mala é pesada sozinha. Olhe as duas barras." }],
        name: "Theo e Bia",
        text: "Theo e Bia querem embarcar as duas malas.",
        why: "A da Bia passou do limite, e o peso de uma não compensa o da outra.",
      },
    ],
  },
  opening:
    "Você trabalha no portão de embarque. A mala da Lia pesa 7 kg e o limite é 10 kg, então ela embarca.",
  prompt: "Ela embarca?",
  template: "categorize",
};

export const note = {
  check: { explanation: "Una nota solo dice lo que está escrito en ella.", kind: "interaction" },
  fields: {
    example: { clue: "la sopa está en la olla azul" },
    excerpt:
      "Hola, Sam: la sopa está en la olla azul. Caliéntala cinco minutos. No le des nada al perro, que lleva cebolla. Vuelvo a las ocho.",
    excerptTitle: "La nota",
    groups: [
      { id: "yes", label: "Lo dice" },
      { id: "no", label: "No lo dice" },
    ],
    items: [
      {
        clue: "Caliéntala cinco minutos",
        groupId: "yes",
        id: "heat",
        misses: [{ groupId: "no", text: "Busca la frase que habla de minutos." }],
        name: "Calentarla",
        text: "Hay que calentar la sopa.",
        why: "La nota pide calentarla cinco minutos.",
      },
      {
        groupId: "no",
        id: "bread",
        misses: [{ groupId: "yes", text: "Es normal comerla con pan, pero busca esa palabra." }],
        name: "Con pan",
        text: "La sopa se come con pan.",
        why: "La nota no habla de pan.",
      },
      {
        clue: "No le des nada al perro",
        groupId: "yes",
        id: "dog",
        misses: [{ groupId: "no", text: "Mira qué dice la nota sobre el perro." }],
        name: "El perro",
        text: "El perro no puede probar la sopa.",
        why: "Lleva cebolla, y la nota pide no darle nada.",
      },
    ],
  },
  opening:
    "Sam llega a casa y encuentra una nota. La nota dice dónde está la sopa: en la olla azul.",
  prompt: "¿La nota lo dice?",
  template: "categorize",
};

export const polite = {
  check: { explanation: "« Vous » et « pourriez » gardent la distance.", kind: "interaction" },
  fields: {
    example: { clue: "vous", quote: { text: "Pouvez-vous fermer la porte ?" } },
    groups: [
      { id: "friend", label: "À un ami" },
      { id: "stranger", label: "À un inconnu" },
    ],
    items: [
      {
        clue: "Tu",
        groupId: "friend",
        id: "salt",
        misses: [{ groupId: "stranger", text: "Regarde le premier mot de la phrase." }],
        name: "Le sel",
        quote: { text: "Tu me passes le sel ?" },
        text: "Quelqu’un demande le sel.",
        why: "« Tu » se dit à une personne proche.",
      },
      {
        clue: "Pourriez-vous",
        groupId: "stranger",
        id: "station",
        misses: [{ groupId: "friend", text: "Cherche le mot qui garde la distance." }],
        name: "La gare",
        quote: { text: "Pourriez-vous m’indiquer la gare ?" },
        text: "Quelqu’un cherche la gare.",
        why: "« Pourriez-vous » est poli et garde la distance.",
      },
      {
        clue: "t’",
        groupId: "friend",
        id: "wait",
        misses: [{ groupId: "stranger", text: "Regarde qui est attendu : toi ou vous ?" }],
        name: "L’attente",
        quote: { text: "Je t’attends devant le café." },
        text: "Quelqu’un attend dehors.",
        why: "« T’ » vient de « te », qui va avec « tu ».",
      },
    ],
  },
  opening: "Dans le train, Inès parle à une dame qu’elle ne connaît pas. Elle lui dit « vous ».",
  prompt: "À qui parle-t-on ?",
  template: "categorize",
};

export const letter = {
  check: { explanation: "He never says he is sad. The small things do.", kind: "interaction" },
  fields: {
    excerpt:
      "The house is quiet now. I still set two plates at dinner. The garden did well this year. Your blue coat hangs by the door.",
    passages: [
      {
        id: "quiet",
        miss: "That's how the house sounds. It says nothing about her.",
        text: "The house is quiet now.",
      },
      {
        id: "plates",
        target: {
          ask: "Where does he act as if she still ate there?",
          reason: "He sets a plate for someone who isn't there.",
        },
        text: "I still set two plates at dinner.",
      },
      {
        id: "garden",
        miss: "The garden is news. It could go in a letter to anyone.",
        text: "The garden did well this year.",
      },
      {
        id: "coat",
        target: {
          ask: "Which thing of hers did he keep in sight?",
          reason: "Her coat is still by the door, ready for her.",
        },
        text: "Your blue coat hangs by the door.",
      },
    ],
    title: "A letter to a daughter",
  },
  opening: "A father writes to his daughter, who moved away. He never says he misses her.",
  prompt: "Find where he shows it",
  template: "markText",
};

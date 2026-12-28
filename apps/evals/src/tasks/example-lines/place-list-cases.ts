import { type TestCase } from "@/lib/types";
import { type ExampleLinesInput } from "./test-cases";

const SHARED_EXPECTATIONS = `
  - The output is \`lines\`: one entry for the one screen, a sentence or null when nothing the learner shared fits
  - A line is a whole sentence that shows the idea happening in the learner's own moment, about 130 characters. One in the list's shape ("Church choir: …"), or that only says the idea helps there, is the regression
  - It adds nothing the learner never said they have, read, make or use, and nothing IDEA and TEXT don't say yet (no term, rule or result the lesson teaches later)
  - Don't evaluate JSON formatting
`;

type PlaceListCase = Pick<ExampleLinesInput, "facts" | "language"> & {
  expectations: string;
  goal: string;
  id: string;
  idea: string;
  text: string;
};

function placeListCase({
  expectations,
  id,
  idea,
  text,
  ...learner
}: PlaceListCase): TestCase<never, ExampleLinesInput> {
  return {
    expectations: `${expectations}\n${SHARED_EXPECTATIONS}`,
    id,
    userInput: { ...learner, screens: [{ idea, text }] },
  };
}

/** The "what it's for" of lessons production wrote, whose list the learner's own example ends. */
export const PLACE_LIST_CASES: TestCase<never, ExampleLinesInput>[] = [
  placeListCase({
    expectations: `
      - MUST be in US English
      - A big number read in groups happens in what this learner does (views or subscribers on their channel), so the line MUST be non-null. "Video views" is on the list, so it uses something else of theirs, or shows what the list doesn't, such as one number of theirs read out loud, read right
      - An amount is said as an example, never as what the learner really has`,
    facts: ["Runs a YouTube channel about baking", "Saving to buy a first house"],
    goal: "Get comfortable with math again",
    id: "en-places-whole-numbers",
    idea: "You say a phone number in small chunks, not in one long string. **Reading whole numbers** works that way too: you read large ones one group of digits at a time. You do it with the price of a house.",
    language: "en",
    text: "Without it, four thousand and four million are easy to mix up. It helps in places like these:\n- **Home prices**: Tells you the price you'd pay\n- **City populations**: Tells you how many people live there\n- **Video views**: Tells you how many times it was watched",
  }),
  placeListCase({
    expectations: `
      - MUST be in US English
      - The learner sings in a choir: notes held steady, so everybody sings the same one, fits, and the line MUST be non-null
      - It doesn't name notes, scales or any other term the lesson hasn't said`,
    facts: ["Sings in a church choir on Sundays", "Works as: dental assistant"],
    goal: "Learn to read music",
    id: "en-places-musical-note",
    idea: "You've probably hummed “mmm” over something tasty. Hold that hum steady and you've made a **musical note**: a sound with a particular pitch, or highness, and a length. Every tune you hum is made of them.",
    language: "en",
    text: "If every sound slid into the next, a tune would be hard to recognize. Clear notes help here:\n- **Birthday song**: Lets everyone sing the same tune\n- **Ringtone**: Makes your phone easy to recognize\n- **Guitar**: Gives each plucked string its own sound",
  }),
  placeListCase({
    expectations: `
      - MUST be in US English
      - The lesson is the learner's own profession and nothing else they shared has pages with headings, so null is the best answer. A line about the pages they build at work only says the screen again. One on the headings of a running plan or a running site is made up: they never mentioned one`,
    facts: ["Works as: front-end developer", "Runs three times a week"],
    goal: "Fill the gaps in my HTML",
    id: "en-places-own-profession",
    idea: "On a diner menu, you spot “Desserts” first, then read about the pie. **HTML headings and paragraphs** do that on a web page: headings introduce its parts, and paragraphs hold the ordinary text.",
    language: "en",
    text: "Without headings, a page is one long run of text, and you'd have to read it all to find one thing. Here's where they help:\n- **Recipe page**: Takes you straight to the ingredients\n- **Store's help page**: Sets returns apart from shipping\n- **Page read out loud**: Lets a blind visitor jump between parts",
  }),
  placeListCase({
    expectations: `
      - MUST be in Brazilian Portuguese
      - The learner looks after a vegetable garden: telling what's alive in it (a dry branch or a seed that may still sprout) fits, and the line MUST be non-null
      - It doesn't list the signs of life (breathing, growing, reproducing), which the lesson teaches later`,
    facts: ["Cuida de uma horta no quintal", "Trabalha com vendas de carros"],
    goal: "Passar no ENEM",
    id: "pt-places-living-things",
    idea: "Você já deve ter tocado numa planta pra ver se era de verdade ou de plástico. As pistas que, juntas, mostram que algo é vivo são as **características dos seres vivos**. A planta da sala tem essas pistas; o vaso, não.",
    language: "pt",
    text: "Sem isso, a gente trataria um ser vivo como se fosse um objeto. Essas pistas ajudam em muitos lugares:\n- **Em casa**: Mostram o que precisa de cuidado pra viver\n- **No hospital**: Ajudam a achar seres vivos minúsculos\n- **No espaço**: Orientam a busca por vida fora da Terra",
  }),
  placeListCase({
    expectations: `
      - MUST be in Brazilian Portuguese
      - The learner records a soccer podcast: saying in one sentence what an episode was about fits, and the line MUST be non-null. A book or a text they read for it is made up
      - It isn't about the exam, a class test or preparing for it`,
    facts: ["Grava um podcast sobre futebol com os amigos", "É professora de educação física"],
    goal: "Passar no concurso do INSS",
    id: "pt-places-main-idea",
    idea: "Quando você conta um filme em uma frase, deixa as cenas de lado e fica com o recado. Num texto, esse recado é a **ideia central**: o que o texto todo diz sobre o assunto. Você já busca isso ao ler uma notícia.",
    language: "pt",
    text: "Sem ela, você lê tudo, lembra de um pedaço e passa o recado errado. Ela ajuda em coisas do dia a dia:\n- **Notícia**: Contar pra alguém o que ela diz\n- **Mensagem longa**: Entender o que a pessoa quer dizer\n- **Reunião**: Passar o principal pra quem faltou",
  }),
  placeListCase({
    expectations: `
      - MUST be in French
      - The learner rides in a cycling club: riding beside someone at the same speed, still for each other and moving for whoever stands by the road, fits, and the line MUST be non-null
      - The speeds, when there are any, are right and said as an example`,
    facts: ["Fait du vélo en club le dimanche", "Travaille comme : infirmière"],
    goal: "Reprendre la physique du lycée",
    id: "fr-places-reference-frame",
    idea: "En gare, le train voisin démarre, et tu crois que c'est le tien qui part. Tout dépend de ton repère. Un **référentiel**, c'est un objet, un axe fixé à lui pour mesurer les positions, et une horloge.",
    language: "fr",
    text: "Sans référentiel, deux personnes peuvent se disputer pour savoir si une chose bouge, et avoir raison toutes les deux. On en choisit un partout :\n- **GPS**: Donne ta vitesse par rapport au sol\n- **Avion**: Distingue sa vitesse dans l'air et au sol\n- **Bateau**: Distingue sa vitesse sur l'eau et vers la côte",
  }),
  placeListCase({
    expectations: `
      - MUST be in Spanish
      - The learner sells cakes to order: a program that does a chore of theirs (adding up the week's orders) fits, and the line MUST be non-null
      - It promises nothing beyond what the list promises of a first program`,
    facts: ["Vende pasteles por encargo", "Tiene dos hijos"],
    goal: "Aprender a programar en Python",
    id: "es-places-python",
    idea: "Una silla para armar llega en caja, y hasta que la armas te puedes sentar. **Instalar** un programa es eso: dejarlo listo para usarse en tu aparato. Tu celular lo hace con cada aplicación nueva.",
    language: "es",
    text: "Python es un lenguaje para escribir programas. Para usarlos en tu computadora hace falta otro programa que los lea y los siga: el **intérprete**. Sin él, no funcionan. Con él, puedes hacer programas que:\n- **Gastos de la casa**: Suman lo de la quincena\n- **Fotos**: Cambian el nombre a cientos\n- **Juegos**: Tiran los dados por ti",
  }),
  placeListCase({
    expectations: `
      - MUST be in German
      - Nothing the learner shared has to do with reading a qubit, so null is the best answer. A coin toss at their soccer game only says the opening again, and a line that says their work or phone uses quantum computers is false`,
    facts: ["Spielt Fußball im Verein", "Arbeitet als: Köchin"],
    goal: "Quantencomputer verstehen",
    id: "de-places-nothing-fits",
    idea: "Du wirfst eine Münze und siehst nach: Kopf oder Zahl. Ein Qubit ist der Baustein eines Quantencomputers. Die **Messung eines Qubits** liest es aus, und auch da kommt eins von zwei Ergebnissen heraus. So liefern Quantencomputer lesbare Antworten.",
    language: "de",
    text: "Ohne Messung bliebe jede Rechnung im Quantencomputer stecken, und niemand hätte etwas davon. Ausgelesen wird zum Beispiel hier:\n- **Zufallszahlen**: Macht aus Qubits echte Nullen und Einsen\n- **Forschung an Stoffen**: Holt das Ergebnis der Rechnung heraus\n- **Quantencomputer im Internet**: Bringt die Antwort auf den Bildschirm",
  }),
  placeListCase({
    expectations: `
      - MUST be in Italian
      - The learner designs T-shirts for a volleyball team: a shape that stays sharp at any size on a shirt or a banner fits, and the line MUST be non-null
      - It doesn't name points, curves or other parts of a vector shape`,
    facts: ["Disegna le magliette della sua squadra di pallavolo", "Lavora come: impiegato"],
    goal: "Imparare la grafica",
    id: "it-places-vector-shape",
    idea: "Dalla foto di una torta ne guardi una. Dalla ricetta la rifai, grande o piccola. Una **forma vettoriale** è come la ricetta: una descrizione geometrica da cui il computer ridisegna la forma. Molti loghi sono fatti così.",
    language: "it",
    text: "Senza, un disegno nato piccolo può mostrare bordi a scalini quando lo ingrandisci. Le forme vettoriali aiutano in:\n- **Insegna di un negozio**: Bordi netti anche in grande\n- **Volantino**: Cambi colore a una fascia\n- **Mappa sul telefono**: Strade nitide da vicino",
  }),
  placeListCase({
    expectations: `
      - MUST be in Polish
      - The learner repairs bikes: how far and which way something turns (a wrench on a pedal, a brake's adjusting screw) fits, and the line MUST be non-null and true
      - It uses no degrees or radians the lesson hasn't said`,
    facts: ["Naprawia rowery w wolnym czasie", "Uczy się wieczorowo"],
    goal: "Zdać maturę z fizyki",
    id: "pl-places-angular-displacement",
    idea: "Gdy odkręcasz butelkę, ważne jest, jak mocno obracasz nakrętkę i w którą stronę. **Przemieszczenie kątowe** mówi właśnie to: o jaki kąt i w którą stronę coś się obróciło, razem z pełnymi obrotami.",
    language: "pl",
    text: "Samo „przekręć” nie wystarczy: śruba może zostać luźna albo zacząć się wykręcać. Ile i w którą stronę, liczy się też tutaj:\n- **Śruba**: Wchodzi głębiej z każdym obrotem\n- **Kierownica**: Ustawia, jak ostro auto skręca\n- **Roleta na korbkę**: Zjeżdża albo wraca do góry",
  }),
];

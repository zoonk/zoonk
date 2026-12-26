import { ClassPlan, type ClassPlanWords } from "../documents/class-plan";
import { type Sample, TURKEY_SCHOOL, US_SCHOOL } from "./schools";

const ENGLISH: ClassPlanWords = {
  ahead: "Done early",
  ask: "Ask",
  before: "Before class",
  behind: "Behind",
  board: "Board",
  bring: "Bring",
  careful: "Careful",
  check: "Quick check",
  mistakes: "Likely mistakes",
  theySay: "They say",
  trouble: "If it goes wrong",
  watch: "Look for",
};

const TURKISH: ClassPlanWords = {
  ahead: "Erken bitiren",
  ask: "Sor",
  before: "Dersten önce",
  behind: "Geride kalan",
  board: "Tahta",
  bring: "Yanında getir",
  careful: "Dikkat",
  check: "Hızlı kontrol",
  mistakes: "Olası hatalar",
  theySay: "Derler ki",
  trouble: "Ters giderse",
  watch: "Bak",
};

export const planInEnglish: Sample = {
  items: [
    {
      content: (
        <ClassPlan
          bring={[
            { name: "For the class", things: ["Chalk"] },
            { name: "For each pair × 13", things: ["4 blue and 6 yellow counters", "1 worksheet"] },
          ]}
          check={[
            {
              board: "Ana: 2 syrup, 6 water\nLeo: 3 syrup, 8 water",
              figure: null,
              options: [
                { isCorrect: false, shows: "Looks at the water only.", text: "Ana's" },
                { isCorrect: true, shows: "Makes the syrup equal.", text: "Leo's" },
              ],
              parts: [1],
              question: "Whose drink is sweeter?",
            },
            {
              board: null,
              figure: {
                headers: ["Cups of rice", "Cups of water"],
                kind: "table",
                rows: [
                  ["2", "5"],
                  ["4", "10"],
                  ["6", "?"],
                ],
              },
              options: [
                { isCorrect: false, shows: "Adds 1.", text: "11" },
                { isCorrect: true, shows: "Three times the first row.", text: "15" },
              ],
              parts: [1],
              question: "What number is missing?",
            },
          ]}
          details={["Grade 6 math", "Tables of equal ratios"]}
          groups="13 pairs"
          icons={[]}
          id="plan"
          lang="en"
          paper="letter"
          plan={{
            activity: {
              answer: "Multiply both numbers by the same number.",
              groupSize: 2,
              groups: "One lays out the counters, the other writes the table.",
              prepare: "Count out 4 blue and 6 yellow counters for each pair.",
              question: "What do you do to a row to get another row with the same green?",
              safety: null,
              steps: [
                "Lay out one mix: 2 blue and 3 yellow. Write it in the first row.",
                "Guess first: how many of each color make twice as much of the same green?",
                "Lay out a second mix next to the first, count both colors and write the second row.",
              ],
              title: "Mix it by hand",
              trouble: "Counters run out. Put two pairs together and let one of them write.",
            },
            ahead: "A mix has 10 blue and 15 yellow. How much yellow goes with 7 blue? 10.5.",
            behind: "Fill in the blue column before class, so only the yellow one is left.",
            goal: "Fill in a table of equal ratios and tell whether two mixes match.",
            mistakes: [
              {
                ask: "Make groups of 2 blue and 3 yellow with it. What is missing?",
                noticed: "The second group has only 2 yellow.",
                seen: "“4 blue and 5 yellow is the same, because you add 2 to both.”",
              },
            ],
          }}
          school={US_SCHOOL}
          steps={[
            {
              board:
                "Mix 1: 2 blue, 3 yellow\nMix 2: 4 blue, 5 yellow\nA: same green   B: different",
              change: null,
              do: "Draw the two mixes. Everyone shows A or B at your signal. Count both out loud.",
              length: "5 min",
              minutes: 5,
              say: "Same green, or not?",
              time: "9:00",
              title: "Which green is this?",
              watch: "Many choose A: adding 2 to both looks fair.",
            },
            {
              board: "Blue | Yellow\n2 | 3\n__ | __",
              change: null,
              do: "Pair students up and hand out the counters. Lead the activity, one step at a time.",
              length: "20 min",
              minutes: 20,
              say: null,
              time: "9:05",
              title: "Mix it by hand",
              watch: "Rows of counters in groups of 2 and 3.",
            },
            {
              board: null,
              change: "Pairs that finish do the lesson on one tablet.",
              do: "Hand out one worksheet for each pair and walk around.",
              length: "15 min",
              minutes: 15,
              say: null,
              time: "9:25",
              title: "Paint that matches",
              watch: "A 9 where the 10 goes means they added.",
            },
            {
              board: null,
              change: null,
              do: "Read the questions, one at a time. Then vote on the first two mixes again.",
              length: "10 min",
              minutes: 10,
              say: "So: the same green, or not?",
              time: "9:40",
              title: "Quick check",
              watch: "They point at 4 and 6, not 5.",
            },
          ]}
          title="6A, Thursday at 9:00"
          words={ENGLISH}
        />
      ),
      id: "plan",
    },
  ],
  lang: "en",
  name: "1-plan-us",
  title: "6A, Thursday at 9:00",
};

export const planInTurkish: Sample = {
  items: [
    {
      content: (
        <ClassPlan
          bring={[
            { name: "Sınıf için", things: ["Tebeşir"] },
            { name: "Her çift için × 17", things: ["2 kâğıt şerit"] },
          ]}
          check={[]}
          details={["6. sınıf matematik", "Denk kesirler"]}
          groups="17 çift"
          icons={[]}
          id="plan"
          lang="tr"
          paper="a4"
          plan={{
            activity: {
              answer: "Katlar değişir, boyalı kısım değişmez.",
              groupSize: 2,
              groups: "Biri katlar, öbürü boyar.",
              prepare: null,
              question: "Boyalı kısım ne zaman aynı kalır?",
              safety: null,
              steps: [
                "Biri şeridi 2'ye, öbürü 4'e katlasın.",
                "Yarısını boyayın ve karşılaştırın.",
              ],
              title: "Kâğıt şeritleri katla",
              trouble: "Şerit yırtılırsa yenisini ver.",
            },
            ahead: "8'e katla.",
            behind: "İlk katı sen yap.",
            goal: "Denk kesirleri tanımak.",
            mistakes: [
              {
                ask: "Hangisi daha uzun?",
                noticed: "1/2 daha uzun.",
                seen: "“1/4, 1/2'den büyük.”",
              },
            ],
          }}
          school={TURKEY_SCHOOL}
          steps={[
            {
              board: "1/2   2/4",
              change: null,
              do: "Tahtaya iki eşit şerit çiz. Birinin 1/2, diğerinin 2/4 kadarını boya.",
              length: "5 dk",
              minutes: 5,
              say: "Hangisi daha büyük?",
              time: "8.30",
              title: "Hangisi daha büyük?",
              watch: "Eller havada.",
            },
            {
              board: null,
              change: null,
              do: "İkişerli çalışsınlar: biri şeridi 2'ye, öbürü 4'e katlasın.",
              length: "35 dk",
              minutes: 35,
              say: null,
              time: "8.35",
              title: "Kâğıt şeritleri katla",
              watch: "Kat yerleri üst üste.",
            },
          ]}
          title="6-A, perşembe 8.30"
          words={TURKISH}
        />
      ),
      id: "plan",
    },
  ],
  lang: "tr",
  name: "1-plan-turkey",
  title: "6-A, perşembe 8.30",
};

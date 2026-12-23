import { ClassPlan } from "../documents/class-plan";
import { type Sample, TURKEY_SCHOOL, US_SCHOOL } from "./schools";
import { speakFractions } from "./spoken-math";

export const planInEnglish: Sample = {
  items: [
    {
      content: (
        <ClassPlan
          bring={{ items: ["Blue and yellow counters", "13 worksheets", "Cards"], title: "Bring" }}
          details={["Grade 6 math", "Tables of equal ratios"]}
          id="plan"
          lang="en"
          paper="letter"
          school={US_SCHOOL}
          speakMath={speakFractions(({ bottom, top }) => `${top} over ${bottom}`)}
          steps={[
            {
              length: "5 min",
              minutes: 5,
              text: "Draw two mixes on the board: 2 blue with 3 yellow, and 4 blue with 5 yellow. Everyone holds up a card.",
              time: "9:00",
              title: "Which green is this?",
            },
            {
              length: "15 min",
              minutes: 15,
              text: "In pairs, build three mixes that make the same green as 2 blue and 3 yellow. Ask each pair: “How do you know it's the same green?”",
              time: "9:05",
              title: "Mix it by hand",
            },
            {
              length: "20 min",
              minutes: 20,
              text: String.raw`Each pair fills in the table on the worksheet. If they add the same number to both colors, go back to the counters and compare $\frac{2}{3}$ with $\frac{4}{5}$.`,
              time: "9:20",
              title: "Paint that matches",
            },
            {
              length: "10 min",
              minutes: 10,
              text: "Five questions, alone. Collect the sheets at the door.",
              time: "9:40",
              title: "Quick check",
            },
          ]}
          title="6A, Thursday at 9:00"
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
          bring={{ items: ["34 kâğıt şerit", "Tebeşir", "Cevap kartları"], title: "Yanında getir" }}
          details={["6. sınıf matematik", "Denk kesirler"]}
          id="plan"
          lang="tr"
          paper="a4"
          school={TURKEY_SCHOOL}
          speakMath={speakFractions(({ bottom, top }) => `${top} bölü ${bottom}`)}
          steps={[
            {
              length: "5 dk",
              minutes: 5,
              text: String.raw`Tahtaya iki eşit şerit çiz. Birinin $\frac{1}{2}$ kadarını, diğerinin $\frac{2}{4}$ kadarını boya.`,
              time: "8.30",
              title: "Hangisi daha büyük?",
            },
            {
              length: "20 dk",
              minutes: 20,
              text: "İkişerli çalışsınlar: biri şeridi 2'ye, öbürü 4'e katlasın. Sonra karşılaştırsınlar.",
              time: "8.35",
              title: "Kâğıt şeritleri katla",
            },
            {
              length: "15 dk",
              minutes: 15,
              text: String.raw`$\frac{1}{3}$, $\frac{2}{6}$, $\frac{3}{4}$ ve $\frac{6}{8}$ yaz. Sınıf eşleri bulsun.`,
              time: "8.55",
              title: "Aynı dilim, başka ad",
            },
          ]}
          title="6-A, perşembe 8.30"
        />
      ),
      id: "plan",
    },
  ],
  lang: "tr",
  name: "1-plan-turkey",
  title: "6-A, perşembe 8.30",
};

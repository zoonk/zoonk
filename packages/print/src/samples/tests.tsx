import { AnswerSheet } from "../documents/answer-sheet";
import { TestPaper } from "../documents/test-paper";
import { type PrintItem } from "../server/print-set";
import { JAPAN_SCHOOL, type Sample, US_SCHOOL } from "./schools";
import { drawSheet } from "./sheet-shapes";
import { speakFractions } from "./spoken-math";

function testInJapanese(student: string): PrintItem {
  const { drawing, words } = drawSheet("a4");

  return {
    content: (
      <>
        <TestPaper
          details={["5年2組", "算数"]}
          howTo="答えは解答用紙に書いてください。"
          id={`test-${student}`}
          lang="ja"
          paper="a4"
          questions={[
            {
              choices: [
                String.raw`$\frac{2}{6}$`,
                String.raw`$\frac{3}{4}$`,
                String.raw`$\frac{4}{10}$`,
                String.raw`$\frac{1}{2}$`,
              ],
              text: String.raw`$\frac{6}{8}$ と同じ大きさの分数はどれですか。`,
            },
            {
              choices: ["12", "15", "18", "20"],
              text: "お米 2 カップに水 3 カップを使います。お米が 12 カップのとき、水は何カップですか。",
            },
            { choices: ["24", "26", "28", "30"], text: "80 の 30% はいくつですか。" },
            { choices: ["2.5 cm", "25 cm", "250 cm", "2500 cm"], text: "2.5 m は何 cm ですか。" },
          ]}
          school={JAPAN_SCHOOL}
          speakMath={speakFractions(({ bottom, top }) => `${bottom}分の${top}`)}
          student={student}
          title="割合のテスト"
          writeName="名前"
        />
        <AnswerSheet
          alt="解答らん。問題ごとに A から D までの丸があります。"
          details={["割合のテスト", "5年2組"]}
          drawing={drawing}
          id={`sheet-${student}`}
          lang="ja"
          paper="a4"
          school={JAPAN_SCHOOL}
          student={student}
          words={words}
        />
      </>
    ),
    id: student,
  };
}

export const test: Sample = {
  items: ["青海 ひなた", "髙橋 蓮", "𠮷野 結衣"].map((student) => testInJapanese(student)),
  lang: "ja",
  name: "3-test-japan",
  sides: 2,
  title: "割合のテスト",
};

const LETTER = drawSheet("letter");

export const answerSheetLetter: Sample = {
  items: [
    {
      content: (
        <AnswerSheet
          alt="Answer bubbles, A to D for each question."
          details={["Ratios test", "6A"]}
          drawing={LETTER.drawing}
          id="sheet"
          lang="en"
          paper="letter"
          school={US_SCHOOL}
          student="Ava Brookhollow"
          words={LETTER.words}
        />
      ),
      id: "sheet",
    },
  ],
  lang: "en",
  name: "3-answer-sheet-us",
  title: "Ratios test, answer sheet",
};

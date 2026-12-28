import { CutCards } from "../documents/cut-cards";
import { KOREA_SCHOOL, type Sample } from "./schools";

const NAMES_IN_KOREAN = [
  "김하늘",
  "이서윤",
  "박도윤",
  "최지우",
  "정하준",
  "강수아",
  "조은우",
  "윤지안",
];

export const cards: Sample = {
  items: [
    {
      content: (
        <CutCards
          cards={Array.from({ length: 26 }, (_, index) => ({
            address: "schools.zoonk.com/student",
            name: NAMES_IN_KOREAN[index % NAMES_IN_KOREAN.length] ?? "",
            scans: `https://example.com/k/${index}`,
            steps: [
              { label: "우리 반 코드", value: "FPW-BNW" },
              { label: "내 번호", value: String(index + 1) },
              { label: "카드 코드", value: `K${index % 10}M-${10 + index}P` },
            ],
          }))}
          id="cards"
          lang="ko"
          paper="a4"
          school={{ ...KOREA_SCHOOL, color: "#1a6b4f", initials: "은" }}
          title="5학년 2반 로그인 카드"
        />
      ),
      id: "cards",
    },
  ],
  lang: "ko",
  name: "5-cards-korea",
  title: "5학년 2반 로그인 카드",
};

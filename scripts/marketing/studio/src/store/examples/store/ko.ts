import { type StoreSample } from "../../store-examples";

export const ko: StoreSample = {
  algebra: {
    goal: "대수학 기초 배우기",
    lessons: ["변수란 무엇일까요?", "x의 값 구하기", "정답 확인하기"],
    title: "대수학 기초",
  },
  chart: {
    day: "요일",
    days: ["금", "토", "일"],
    question: "토요일에서 일요일 사이에 표 판매량이 몇 퍼센트 늘었나요?",
    reason: "늘어난 100장을 토요일 판매량 400장으로 나누면 25%예요.",
    subject: "증가율",
    topic: "주말 판매량",
    value: "판매한 표 수",
  },
  earth: {
    goal: "지구 내부 알아보기",
    labels: ["지각", "맨틀", "핵", "대기"],
    prompt: "지구의 각 층에 이름을 붙여 보세요.",
    title: "지구 내부",
  },
  language: {
    goal: "영어로 말하기",
    lessons: ["택시 부르기", "길 안내하기", "요금 물어보기"],
    title: "이동할 때 쓰는 영어",
  },
  music: {
    explanation: "미를 미♭으로 내렸어요. 도와 솔은 그대로예요.",
    prompt: "한 음을 바꿔 C 메이저를 C 마이너로 만드세요.",
    title: "메이저와 마이너",
  },
  sql: {
    explanation: "WHERE는 50달러가 넘는 주문만 남겨요.",
    prompt: "50달러가 넘는 주문은 무엇인가요?",
  },
  turns: [
    {
      answer: "선 하나는 공유 전자쌍 하나예요. **두 쌍이 이중 결합을 만들어요.**",
      question: "왜 선이 두 개예요?",
    },
    {
      answer: "네 개예요. **각 산소 원자와 두 개씩** 결합해요.",
      question: "탄소는 결합을 몇 개 만들어요?",
    },
  ],
};

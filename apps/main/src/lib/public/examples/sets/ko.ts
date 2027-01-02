import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "토플 고득점 받기";

export const ko: ExampleSet = {
  career: { goal: "데이터 분석가 되기", topics: ["SQL JOIN", "데이터 분석을 위한 파이썬"] },
  currency: "krw",
  exam: {
    goal: "수능 준비하기",
    label: "수능",
    lessons: {
      next: "적분",
      title: "미분",
      titles: ["미분계수의 뜻", "다항함수의 도함수", "접선의 방정식"],
    },
    more: ["9급 공무원 시험에 합격하기", WRITING_GOAL],
  },
  exams: "수능, 공무원 시험, 자격증, 토익, 학교 시험",
  goals: {
    anything: "양자역학 이해하기",
    business: "첫 고객 10명 만들기",
    language: "런던 생활을 위해 영어로 대화하기",
    school: "선형대수 기말고사 통과하기",
  },
  move: "london",
  topic: {
    chapters: [
      "고전 물리학으로는 왜 부족했을까",
      "빛은 파동일까, 입자일까",
      "보어의 원자 모형",
      "불확정성 원리",
      "양자 얽힘",
    ],
    name: "처음부터 배우는 양자역학",
  },
  writing: {
    goal: WRITING_GOAL,
    lessons: {
      next: "Speaking",
      title: "Writing",
      titles: ["문제를 정확히 읽기", "생각 정리하기", "점수를 올리는 연결어"],
    },
  },
};

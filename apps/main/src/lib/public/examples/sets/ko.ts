import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "토플 고득점 받기";

export const ko: ExampleSet = {
  career: {
    goal: "데이터 분석가 되기",
    name: "데이터 분석가 되기",
    skipped: "SQL 기초",
    topics: [
      { lessons: 6, title: "SQL JOIN" },
      { lessons: 8, title: "집계와 GROUP BY" },
      { lessons: 20, title: "데이터 분석을 위한 파이썬" },
      { lessons: 10, title: "Power BI 대시보드" },
      { lessons: 6, title: "포트폴리오와 기술 면접" },
    ],
  },
  exam: {
    goal: "수능 준비하기",
    headline: "수능 준비",
    label: "수능",
    lessons: {
      next: "적분",
      title: "미분",
      titles: ["미분계수의 뜻", "다항함수의 도함수", "접선의 방정식"],
    },
    more: ["9급 공무원 시험에 합격하기", WRITING_GOAL],
    topics: [
      "미분",
      "적분",
      "현대시",
      "수열",
      "근현대사",
      "지수와 로그",
      "빈칸 추론",
      "삼각함수",
      "확률과 통계",
      "문법",
      "독서",
      "듣기",
      "화법과 작문",
      "함수의 극한",
    ],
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
    laterChapters: 7,
    name: "처음부터 배우는 양자역학",
    subjects: "양자역학, 미술사, 주식 시장이 움직이는 원리",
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

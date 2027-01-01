import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "英検2級に合格する";

export const ja: ExampleSet = {
  career: { goal: "データアナリストになる", topics: ["SQLのJOIN", "データ分析のためのPython"] },
  currency: "jpy",
  exam: {
    goal: "共通テストに備える",
    label: "共通テスト",
    lessons: {
      next: "図形と計量",
      title: "2次関数",
      titles: ["グラフと頂点", "最大値と最小値", "2次不等式の解き方"],
    },
    more: [WRITING_GOAL, "TOEICで800点を取る"],
  },
  exams: "共通テスト、大学の個別試験、資格試験、TOEIC、学校の定期テスト",
  goals: {
    anything: "量子力学を理解する",
    business: "最初の10人のお客さんを見つける",
    language: "ロンドンで暮らすために英語を話す",
    school: "線形代数の期末試験に合格する",
  },
  move: "london",
  topic: {
    chapters: [
      "古典物理学では説明できなかったこと",
      "光は波か、粒子か",
      "ボーアの原子模型",
      "不確定性原理",
      "量子もつれ",
    ],
    name: "ゼロから学ぶ量子力学",
  },
  writing: {
    goal: WRITING_GOAL,
    lessons: {
      next: "二次試験の面接",
      title: "ライティング",
      titles: ["問題文の読み方", "意見と理由の組み立て", "使えるつなぎの言葉"],
    },
  },
};

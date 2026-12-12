import { type ExampleSet } from "../example-set";

export const ja: ExampleSet = {
  career: {
    goal: "データアナリストになる",
    name: "データアナリストになる",
    skipped: "SQLの基礎",
    topics: [
      { lessons: 6, title: "SQLのJOIN" },
      { lessons: 8, title: "集計とGROUP BY" },
      { lessons: 20, title: "データ分析のためのPython" },
      { lessons: 10, title: "Power BIでダッシュボード作成" },
      { lessons: 6, title: "ポートフォリオと技術面接" },
    ],
  },
  exam: {
    goal: "共通テストに備える",
    headline: "共通テスト対策",
    lessons: {
      next: "図形と計量",
      title: "2次関数",
      titles: ["グラフと頂点", "最大値と最小値", "2次不等式の解き方"],
    },
    mock: {
      firm: ["図形と計量", "データの分析"],
      minutes: 70,
      mistakes: 3,
      name: "数学Ⅰ・A",
      review: ["2次関数", "場合の数と確率"],
      scores: [{ label: "数学Ⅰ・A", range: "62–70点" }],
    },
    topics: [
      "2次関数",
      "図形と計量",
      "古文の助動詞",
      "データの分析",
      "化学平衡",
      "場合の数と確率",
      "リーディング",
      "漢文の句法",
      "整数の性質",
      "評論文",
      "リスニング",
      "三角比",
      "図形の性質",
      "現代文",
    ],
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
    laterChapters: 7,
    name: "ゼロから学ぶ量子力学",
    subjects: "量子力学、美術史、株式市場のしくみ",
  },
};

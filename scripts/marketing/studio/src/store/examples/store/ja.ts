import { type StoreSample } from "../../store-examples";

export const ja: StoreSample = {
  algebra: {
    goal: "代数の基礎を学びたい",
    lessons: ["変数とは？", "x の値を求めよう", "答えを確かめよう"],
    title: "代数の基礎",
  },
  chart: {
    day: "曜日",
    days: ["金曜", "土曜", "日曜"],
    question: "土曜日から日曜日にかけて、利用者数は何％増えましたか？",
    reason: "増えた60人を土曜日の240人で割ると、25％です。",
    subject: "データの分析",
    topic: "週末の図書館",
    value: "図書館の利用者数",
  },
  earth: {
    goal: "地球の内部を知りたい",
    labels: ["地殻", "マントル", "核", "大気"],
    prompt: "地球の層の名前を選ぼう。",
    title: "地球の内部",
  },
  language: {
    goal: "英語を話したい",
    lessons: ["タクシーを呼ぶ", "道順を伝える", "料金を尋ねる"],
    title: "移動に使う英語",
  },
  music: {
    explanation: "ミを半音下げてミ♭に。ドとソはそのままです。",
    prompt: "1音変えてCマイナーにしよう。",
    title: "メジャーとマイナー",
  },
  sql: {
    explanation: "WHERE で50ドルを超える注文だけを残します。",
    prompt: "50ドルを超える注文はどれですか？",
  },
  turns: [
    {
      answer: "線は共有している電子対を表すよ。**2本の線は二重結合だよ。**",
      question: "線が2本あるのはなぜ？",
    },
    {
      answer: "全部で4つ。**左右の酸素と2つずつ**結びついているよ。",
      question: "炭素の結合は全部でいくつ？",
    },
  ],
};

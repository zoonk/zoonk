import Testing

@testable import ZoonkCore

/// Each count is what core's `countWords` gives the same text: a phone that finds more sends a text
/// the server refuses as too short.
@Test(arguments: [
  ("I'm at the well-known café — twice.", 6),
  ("家のWi-Fiが遅い。", 5),
  (
    "日本の働き方は近年大きく変化している。在宅勤務の普及によって通勤時間が短縮された一方で、仕事と私生活の境界が曖昧になったという指摘もある。私は、企業が明確な規則を設けるべきだと考える。なぜなら、長時間労働は生産性を下げるだけでなく、従業員の健康にも悪影響を及ぼすからである。",
    75
  ),
  ("上个星期六我参加了朋友的生日聚会。我送给她一个自己做的蛋糕，她非常高兴。明年我想教她做菜，因为她说她对中国菜很感兴趣。", 33),
])
func wordsAreCountedAsTheServerCountsThem(text: String, words: Int) {
  #expect(WordCount.count(text) == words)
}

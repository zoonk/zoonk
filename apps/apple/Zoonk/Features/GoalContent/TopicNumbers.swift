import Foundation

/// Main's `topic-number`: a notice's item number or code before a topic's words.
struct NumberedTopic: Equatable {
  /// 0 for an item, 1 for its sub-item ("1.1", "H18"), and so on.
  let depth: Int
  let number: String?
  let text: String

  init(_ name: String) {
    // "1", "1.1", "5.7.": a notice's item number, never a year opening a topic ("2026 in numbers").
    // JavaScript's `\s`, which main's patterns use, also matches U+FEFF.
    let itemNumber =
      /^[\s\u{FEFF}]*(?<number>\d{1,3}(?:\.\d{1,3})*)\.?[\s\u{FEFF}]+(?<text>[^\s\u{FEFF}].*)$/
      .asciiOnlyDigits().dotMatchesNewlines()
    // A sub-item's code some notices write instead of a number: ENEM's "H18 - Identify…".
    let itemCode =
      /^[\s\u{FEFF}]*(?<number>[A-Z]{1,3}\d{1,3})[\s\u{FEFF}]*[\-–—:][\s\u{FEFF}]+(?<text>[^\s\u{FEFF}].*)$/
      .asciiOnlyDigits().dotMatchesNewlines()

    if let match = name.wholeMatch(of: itemNumber) {
      depth = match.number.split(separator: ".").count - 1
      number = String(match.number)
      text = String(match.text)
    } else if let match = name.wholeMatch(of: itemCode) {
      depth = 1
      number = String(match.number)
      text = String(match.text)
    } else {
      depth = 0
      number = nil
      text = name
    }
  }
}

/// A top-level item with the sub-items the notice lists under it.
struct TopicGroup<Topic> {
  struct Child {
    let topic: Topic
    /// From 1, counted from the list's top level.
    let depth: Int
    let number: String?
    let text: String
  }

  let topic: Topic
  let number: String?
  let text: String
  let children: [Child]

  var items: [Topic] { [topic] + children.map(\.topic) }
}

/// Main's `groupTopics`: each top-level item with the sub-items under it. A list that starts below
/// the top takes its own top level.
func groupTopics<Topic>(_ topics: [Topic], name: (Topic) -> String) -> [TopicGroup<Topic>] {
  let split = topics.map { (NumberedTopic(name($0)), $0) }

  guard let top = split.map(\.0.depth).min() else {
    return []
  }

  let heads = split.indices.filter { $0 == 0 || split[$0].0.depth <= top }

  return heads.enumerated().map { position, start in
    let (head, topic) = split[start]
    let end = position + 1 < heads.count ? heads[position + 1] : split.count

    return TopicGroup(
      topic: topic, number: head.number, text: head.text,
      children: split[(start + 1)..<end].map { item, child in
        TopicGroup.Child(
          topic: child, depth: item.depth - top, number: item.number, text: item.text)
      })
  }
}

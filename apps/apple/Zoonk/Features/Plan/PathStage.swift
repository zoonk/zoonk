import Foundation

/// Core's `PathStage`: one numbered stage of the plan, how far it is and what ends it.
struct PathStage: Decodable, Hashable, Sendable {
  /// Nil when nothing ends it, such as a stage a test found known.
  let end: PathStageEnd?
  /// Studied or known.
  let lessonsDone: Int
  let lessonsTotal: Int
  /// Its place in the plan, from 1.
  let number: Int

  static func name(_ number: Int) -> String {
    String(
      localized: "Stage \(number)", table: "Plan", locale: .appLanguage,
      comment: "Names one of the numbered parts of a learning plan, each about ten lessons long")
  }

  var name: String { Self.name(number) }

  /// The one sentence VoiceOver hears for its name, its count and its bar.
  var spoken: String {
    String(
      localized: "Stage \(number), \(lessonsDone) of \(lessonsTotal) lessons", table: "Plan",
      locale: .appLanguage,
      comment:
        "Read aloud for one of the numbered parts of a learning plan, each about ten lessons long: its number and how many of its lessons are done."
    )
  }

  /// How many lessons are left before what ends it, named only while it's still to come.
  var lessonsToEnd: String {
    let count = max(lessonsTotal - lessonsDone, 0)

    switch end?.state == .todo ? end?.kind : nil {
    case .trickster:
      return String(
        localized: "\(count) lessons to the Trickster", table: "Session", locale: .appLanguage,
        comment:
          "After a finished lesson: how many lessons are left before the quiz duel against the Trickster that ends this part of the plan."
      )
    case .call:
      return String(
        localized: "\(count) lessons to the call", table: "Session", locale: .appLanguage,
        comment:
          "After a finished lesson: how many lessons are left before the voice call that ends this part of the plan."
      )
    case .practice, nil:
      return String(
        localized: "\(count) lessons left", table: "Session", locale: .appLanguage,
        comment: "After a finished lesson: how many lessons are left in this part of the plan.")
    }
  }
}

/// Core's `PathStageEnd`: what ends a stage, as it stands.
struct PathStageEnd: Decodable, Hashable, Sendable {
  enum Kind: String, Decodable, Sendable {
    case call
    case practice
    case trickster
  }

  enum State: String, Decodable, Sendable {
    case done
    /// Passed over, or a fight that was lost: still free to take.
    case skipped
    case todo
  }

  let kind: Kind
  /// Nil before the plan is saved: it has no page yet.
  let planItemId: String?
  let state: State
  var stopKey: String?
}

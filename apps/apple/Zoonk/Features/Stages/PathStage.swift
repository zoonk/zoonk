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
      comment: "Names one of the numbered parts of a learning plan")
  }

  var name: String { Self.name(number) }

  /// The one sentence VoiceOver hears for its name, its count and its bar.
  var spoken: String {
    String(
      localized: "Stage \(number), \(lessonsDone) of \(lessonsTotal) lessons", table: "Plan",
      locale: .appLanguage,
      comment:
        "Read aloud for one of the numbered parts of a learning plan: its number and how many of its lessons are done."
    )
  }

}

/// Core's `PathStageEnd`: what ends a stage, as it stands.
struct PathStageEnd: OmittableAPIContent, Hashable, Sendable {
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

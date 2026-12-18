import Foundation

/// Core's chapter case (`library/steps/contract/chapter-case-content.ts`): a team conversation
/// decided over 2 to 4 beats, played by the situation reducer and scored move by move. It arrives as
/// a `simulation` step whose `screen.kind` is `case`.
public struct ChapterCase: Codable, Hashable, Sendable {
  public enum Variant: String, Codable, Hashable, Sendable {
    case work, whatIf
  }

  public struct Meter: Codable, Hashable, Sendable, Identifiable {
    public enum GoodWhen: String, Codable, Hashable, Sendable {
      case high, low
    }

    public let goodWhen: GoodWhen
    public let id: String
    public let label: String
    public let start: Int
  }

  public struct Message: Codable, Hashable, Sendable {
    /// A team slot id, or the learner's own role.
    public let from: String
    public let text: String
  }

  public struct Panel: Codable, Hashable, Sendable {
    public struct Metric: Codable, Hashable, Sendable {
      public let label: String
      public let note: String?
      public let value: String
    }

    public let metrics: [Metric]
    public let note: String?
    public let title: String?
  }

  public struct Move: Codable, Hashable, Sendable, Identifiable {
    public enum Quality: String, Codable, Hashable, Sendable {
      case strong, fair, weak
    }

    public struct Note: Codable, Hashable, Sendable {
      public enum Kind: String, Codable, Hashable, Sendable {
        case good, improve
      }

      public let example: String?
      public let kind: Kind
      public let skill: String
      public let text: String
    }

    public struct TimeJump: Codable, Hashable, Sendable {
      public let label: String
      public let panel: Panel?
    }

    public let id: String
    public let label: String
    public let notes: [Note]
    public let ops: [SituationOperation]
    public let quality: Quality
    public let replies: [Message]
    public let timeJump: TimeJump?
  }

  public struct Beat: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let messages: [Message]
    public let moves: [Move]
    public let prompt: String
    public let visual: LessonVisual?
  }

  public struct Outcome: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let text: String
  }

  public struct TeamSlot: Codable, Hashable, Sendable, Identifiable {
    public let ai: Bool
    public let expertise: String
    public let id: String
    public let role: String
  }

  public struct Skill: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let practice: String
  }

  public let beats: [Beat]
  public let deadline: String?
  public let meters: [Meter]
  public let mission: String
  public let outcomes: [Outcome]
  public let panels: [Panel]
  public let setting: String
  public let skills: [Skill]
  public let team: [TeamSlot]
  public let title: String
  public let variant: Variant
}

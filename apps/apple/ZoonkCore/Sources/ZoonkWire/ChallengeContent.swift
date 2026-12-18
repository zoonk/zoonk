import Foundation

public struct ChallengeContent: Codable, Hashable, Sendable {
  public struct Message: Codable, Hashable, Sendable {
    public let from: String
    public let text: String
  }

  public struct Panel: Codable, Hashable, Sendable {
    public struct Metric: Codable, Hashable, Sendable {
      public let label: String
      public let value: String
      public let note: String?
    }

    public let title: String?
    public let note: String?
    public let metrics: [Metric]
  }

  public struct Choice: Codable, Hashable, Sendable, Identifiable {
    public enum Quality: String, Codable, Hashable, Sendable {
      case strong, fair, weak
    }

    public struct Note: Codable, Hashable, Sendable {
      public let text: String
      public let example: String?
    }

    public struct TimeJump: Codable, Hashable, Sendable {
      public let label: String
      public let panel: Panel?
    }

    public let id: String
    public let text: String
    public let next: String
    public let quality: Quality
    public let replies: [Message]
    public let note: Note
    public let timeJump: TimeJump?
  }

  public struct Node: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let prompt: String
    public let messages: [Message]
    public let visual: LessonVisual?
    public let choices: [Choice]
  }

  public struct Ending: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let outcome: String
  }

  public struct TeamSlot: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let role: String
    public let expertise: String
    public let ai: Bool
  }

  public let title: String
  public let setting: String
  public let mission: String
  public let team: [TeamSlot]
  public let panels: [Panel]
  public let startNodeId: String
  public let nodes: [Node]
  public let endings: [Ending]
}

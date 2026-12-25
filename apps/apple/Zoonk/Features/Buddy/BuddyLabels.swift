import SwiftUI

/// In the order learners meet them.
let buddyKinds: [BuddyKind] = [.zu, .noodle, .beep, .otto]

extension BuddyKind {
  static let zuName = LocalizedStringResource(
    "Zu", table: "Settings", comment: "Name of the alien study buddy")

  var name: String {
    switch self {
    case .unrecognized: ""
    case .zu:
      String(localized: Self.zuName)
    case .noodle:
      String(
        localized: "Noodle", table: "Settings",
        comment: "Playful name of the brain-with-legs study buddy; each language has its own")
    case .beep:
      String(localized: "Beep", table: "Settings", comment: "Name of the robot study buddy")
    case .otto:
      String(localized: "Otto", table: "Settings", comment: "Name of the octopus study buddy")
    }
  }
}

extension BuddyStatus {
  var choice: BuddyChoice {
    BuddyChoice(kind: buddy.kind, name: buddy.name, glasses: buddy.glasses)
  }
}

extension BuddyChoice {
  /// Each language has its own playful buddy names, kept in the style guides' glossaries.
  var displayName: String {
    buddyName(kind: kind, name: name)
  }
}

extension BuddyGlasses {
  var name: Text { pair?.name ?? Text(verbatim: "") }

  private var pair: GlassesPair? { self == .unrecognized ? nil : GlassesPair(self) }
}

extension GlassesPair {
  var name: Text {
    switch self {
    case .round: Text("Round", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .star: Text("Star", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .aviator: Text("Aviator", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .catEye: Text("Cat-eye", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .retro: Text("Retro", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .monocle: Text("Monocle", tableName: "Buddy", comment: "A monocle the buddy can wear")
    case .diamond: Text("Diamond", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .heart: Text("Heart", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .shutter:
      Text(
        "Shutter", tableName: "Buddy",
        comment: "Glasses with horizontal slats across the lenses (shutter shades)")
    case .halfMoon:
      Text(
        "Half-moon", tableName: "Buddy", comment: "Reading glasses with low half-circle lenses")
    case .goggles: Text("Goggles", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .hexagon: Text("Hexagon", tableName: "Buddy", comment: "A pair of the buddy's glasses")
    case .flipUp:
      Text(
        "Flip-up", tableName: "Buddy",
        comment: "Glasses with tinted lenses that flip up above the clear ones")
    }
  }

  /// How the learner earns the pair, naming their buddy where the rule involves it.
  func howToEarn(buddy: String) -> Text {
    switch self {
    case .round:
      Text("Comes with your buddy", tableName: "Buddy", comment: "How the round glasses are earned")
    case .star:
      Text(
        "Beat your first stage", tableName: "Buddy",
        comment:
          "How the learner earns a pair of glasses. Beating a stage is a game's word: the plan is a path of numbered stages."
      )
    case .aviator:
      Text(
        "Beat 5 stages", tableName: "Buddy",
        comment:
          "How the learner earns a pair of glasses. Beating a stage is a game's word: the plan is a path of numbered stages."
      )
    case .catEye:
      Text(
        "Study on 7 different days", tableName: "Buddy",
        comment: "How the cat-eye glasses are earned")
    case .retro:
      Text("Finish 50 reviews", tableName: "Buddy", comment: "How the retro glasses are earned")
    case .monocle:
      Text(
        "Beat your plan’s last stage", tableName: "Buddy",
        comment:
          "How the learner earns a pair of glasses. Beating a stage is a game's word: the plan is a path of numbered stages."
      )
    case .diamond:
      Text(
        "Ask \(buddy) your first question", tableName: "Buddy",
        comment: "How the diamond glasses are earned; the argument is the buddy's name")
    case .heart:
      Text(
        "Finish your first call", tableName: "Buddy", comment: "How the heart glasses are earned")
    case .shutter:
      Text(
        "Finish your first pronunciation practice", tableName: "Buddy",
        comment: "How the shutter glasses are earned")
    case .halfMoon:
      Text(
        "Finish your first writing task", tableName: "Buddy",
        comment: "How the half-moon glasses are earned")
    case .goggles:
      Text(
        "Finish your first mock exam", tableName: "Buddy", comment: "How the goggles are earned")
    case .hexagon:
      Text(
        "Save your first mind map", tableName: "Buddy",
        comment: "How the hexagon glasses are earned")
    case .flipUp:
      Text(
        "Get a past mistake right on a later day", tableName: "Buddy",
        comment: "How the flip-up glasses are earned")
    }
  }
}

func buddyName(kind: BuddyKind, name: String?) -> String {
  if let name, !name.isEmpty {
    return name
  }

  return kind.name
}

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

  var tagline: Text {
    switch self {
    case .unrecognized: Text(verbatim: "")
    case .zu: Text("Curious alien", tableName: "Buddy", comment: "What the Zu buddy is")
    case .noodle: Text("Brain with legs", tableName: "Buddy", comment: "What the Noodle buddy is")
    case .beep: Text("Tidy robot", tableName: "Buddy", comment: "What the Beep buddy is")
    case .otto: Text("Know-it-all octopus", tableName: "Buddy", comment: "What the Otto buddy is")
    }
  }
}

extension BuddyStatus.StagePayload {
  var name: Text {
    switch self {
    case .unrecognized: Text(verbatim: "")
    case .baby: Text("Baby", tableName: "Buddy", comment: "The buddy's first stage")
    case .young: Text("Young", tableName: "Buddy", comment: "The buddy's second stage")
    case .adult: Text("Adult", tableName: "Buddy", comment: "The buddy's grown stage")
    }
  }
}

extension Components.Schemas.GlassesProgress.GlassesPayload {
  var name: Text { pair?.name ?? Text(verbatim: "") }
  var howToEarn: Text { pair?.howToEarn ?? Text(verbatim: "") }

  private var pair: GlassesPair? { GlassesPair(rawValue: rawValue) }

  var worn: BuddyGlasses {
    BuddyGlasses(rawValue: rawValue) ?? .round
  }
}

extension BuddyStatus {
  var choice: BuddyChoice {
    BuddyChoice(kind: buddy.kind, name: buddy.name, glasses: buddy.glasses)
  }

  var growthLine: Text {
    guard let next = nextStage, let belt = ProgressBelt(rawValue: next.belt) else {
      return Text("Fully grown", tableName: "Buddy", comment: "The buddy reached its last stage")
    }

    return Text(
      "Grows when you reach \(String(localized: belt.localizedTitle))", tableName: "Buddy",
      comment: "When the buddy grows next; the argument is a belt, such as \"Orange belt\"")
  }

  /// Nothing to say once the learner studied today.
  func energyLine(name: String) -> Text? {
    if energy.state == .napping {
      return Text(
        "\(name) is napping. Study to wake it up.", tableName: "Buddy",
        comment: "The buddy naps; the argument is its name")
    }

    return energy.studiedToday
      ? nil
      : Text(
        "Study today to keep Energy up.", tableName: "Buddy",
        comment: "The buddy's Energy drops without studying today")
  }

  var earnedGlasses: Int {
    glasses.filter(\.earned).count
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
  var worn: Text { pair?.worn ?? Text(verbatim: "") }
  var howToEarn: Text { pair?.howToEarn ?? Text(verbatim: "") }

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

  /// What the buddy wears, as a row's line says it ("Round glasses", "A monocle").
  var worn: Text {
    switch self {
    case .round:
      Text("Round glasses", tableName: "Settings", comment: "What the buddy wears: round glasses")
    case .star:
      Text("Star glasses", tableName: "Settings", comment: "What the buddy wears: star glasses")
    case .aviator:
      Text("Aviator glasses", tableName: "Settings", comment: "What the buddy wears: aviators")
    case .catEye:
      Text("Cat-eye glasses", tableName: "Settings", comment: "What the buddy wears: cat-eye")
    case .retro:
      Text("Retro glasses", tableName: "Settings", comment: "What the buddy wears: retro glasses")
    case .monocle:
      Text("A monocle", tableName: "Settings", comment: "What the buddy wears: a monocle")
    case .diamond:
      Text(
        "Diamond glasses", tableName: "Settings", comment: "What the buddy wears: diamond glasses")
    case .heart:
      Text("Heart glasses", tableName: "Settings", comment: "What the buddy wears: heart glasses")
    case .shutter:
      Text(
        "Shutter glasses", tableName: "Settings", comment: "What the buddy wears: shutter shades")
    case .halfMoon:
      Text(
        "Half-moon glasses", tableName: "Settings",
        comment: "What the buddy wears: half-moon reading glasses")
    case .goggles:
      Text("Goggles", tableName: "Settings", comment: "What the buddy wears: goggles")
    case .hexagon:
      Text(
        "Hexagon glasses", tableName: "Settings", comment: "What the buddy wears: hexagon glasses")
    case .flipUp:
      Text(
        "Flip-up glasses", tableName: "Settings", comment: "What the buddy wears: flip-up glasses")
    }
  }

  var howToEarn: Text {
    switch self {
    case .round:
      Text("Comes with your buddy", tableName: "Buddy", comment: "How the round glasses are earned")
    case .star:
      Text(
        "Win your first challenge", tableName: "Buddy", comment: "How the star glasses are earned")
    case .aviator:
      Text(
        "Finish your first weekly Trickster fight", tableName: "Buddy",
        comment: "How the aviator glasses are earned")
    case .catEye:
      Text(
        "Finish every mission on 7 different days", tableName: "Buddy",
        comment: "How the cat-eye glasses are earned")
    case .retro:
      Text("Finish 50 reviews", tableName: "Buddy", comment: "How the retro glasses are earned")
    case .monocle:
      Text(
        "Win your plan's last challenge", tableName: "Buddy", comment: "How the monocle is earned")
    case .diamond:
      Text(
        "Ask your buddy your first question", tableName: "Buddy",
        comment: "How the diamond glasses are earned")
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

extension BuddyStage {
  var name: Text {
    switch self {
    case .baby: Text("Baby", tableName: "Settings", comment: "The buddy's first growth stage")
    case .young: Text("Young", tableName: "Settings", comment: "The buddy's second growth stage")
    case .adult: Text("Adult", tableName: "Settings", comment: "The buddy's last growth stage")
    }
  }
}

func buddyName(kind: BuddyKind, name: String?) -> String {
  if let name, !name.isEmpty {
    return name
  }

  return kind.name
}

import SwiftUI

enum CollectionCopy {
  static let title = LocalizedStringResource(
    "Collection", table: "Buddy",
    comment:
      "The page with the buddy's glasses and the Challenge wins trophy, and the button and menu item that open it"
  )

  static let challengeWins = LocalizedStringResource(
    "Challenge wins", table: "Buddy",
    comment:
      "The trophy for beating the Trickster: how many challenges the learner has won, under its medal and count."
  )
}

extension MedalTier {
  /// The rim a count of wins reached, as main's `getTrophy`; none before the first win.
  init?(wins: Int) {
    guard let tier = Self.allCases.last(where: { wins >= $0.reachedAt }) else {
      return nil
    }

    self = tier
  }

  init(_ tier: ChallengeWinsTrophy.TierPayload) {
    self = Self(rawValue: tier.rawValue) ?? .bronze
  }

  /// The wins that reach this rim.
  var reachedAt: Int {
    switch self {
    case .bronze: 1
    case .silver: 5
    case .gold: 25
    }
  }
}

extension CollectionPair {
  var pair: GlassesPair? {
    BuddyGlasses(rawValue: glasses.rawValue).flatMap { $0 == .unrecognized ? nil : GlassesPair($0) }
  }
}

extension GlassesPair {
  var glasses: BuddyGlasses {
    BuddyGlasses(rawValue: rawValue) ?? .round
  }

  /// What the learner does to earn it, as the button that starts it: the feature's own verb.
  func action(buddy: String, opens: CollectionOpens) -> Text {
    // A language's stages have no fight: its lessons earn the pairs a fight earns elsewhere.
    if case .CollectionOpensToday = opens, self != .catEye {
      return Text(
        "Continue your lessons", tableName: "Buddy",
        comment:
          "A button on the learner's collection that opens Today, where their next lesson is.")
    }

    return switch self {
    case .star:
      Text("Start the challenge", tableName: "Buddy", comment: "Opens the plan's next challenge")
    case .aviator:
      Text(
        "Beat the Trickster", tableName: "Buddy",
        comment: "[label] Collection button that opens the weekly Trickster duel.")
    case .catEye:
      Text("Do today’s missions", tableName: "Buddy", comment: "Opens Today, with its missions")
    case .retro:
      Text(
        "Review", tableName: "Buddy",
        comment: "[action] Opens today's review, where the learner reviews what they studied.")
    case .monocle:
      Text(
        "Start the last challenge", tableName: "Buddy",
        comment: "Opens the plan's last and biggest challenge")
    case .diamond:
      Text(
        "Ask \(buddy) a question", tableName: "Buddy",
        comment: "Opens the buddy's conversation; the argument is its name")
    case .heart:
      Text("Start a call", tableName: "Buddy", comment: "Opens a unit's call")
    case .shutter:
      Text(
        "Practice pronunciation", tableName: "Buddy", comment: "Opens pronunciation practice")
    case .halfMoon:
      Text("Practice writing", tableName: "Buddy", comment: "A mission to practice an essay.")
    case .goggles:
      Text("Take a mock exam", tableName: "Buddy", comment: "Opens the mock chooser")
    case .hexagon:
      Text("Open mind maps", tableName: "Buddy", comment: "Opens the mind maps page")
    case .flipUp:
      Text("Practice mistakes", tableName: "Buddy", comment: "Opens mistake practice")
    case .round:
      Text("Continue", tableName: "Buddy", comment: "Opens what the learner does next")
    }
  }

  /// A counted pair's progress under its meter: the count alone, since the line under the title
  /// says what it counts.
  func count(current: Int, target: Int) -> Text {
    Text(
      "\(current) of \(target)", tableName: "Buddy",
      comment: "Progress toward a pair of glasses, under its meter")
  }
}

extension ChallengeWin {
  /// The fight's title, else its kind, else a challenge.
  var name: Text {
    if let title {
      return Text(title)
    }

    switch kind {
    case .weeklyTrickster:
      return Text(
        "The Trickster", tableName: "Buddy", comment: "A challenge win's row: the weekly fight")
    case .finalBoss:
      return Text(
        "Last challenge", tableName: "Buddy",
        comment: "The plan's last and biggest challenge, a fight with the Trickster.")
    case .boss, .unrecognized, nil:
      return Text("Challenge", tableName: "Buddy", comment: "A challenge win's row: a challenge")
    }
  }
}

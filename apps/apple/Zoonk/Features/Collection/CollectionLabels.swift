import SwiftUI

enum CollectionCopy {
  static let title = LocalizedStringResource(
    "Collection", table: "Buddy",
    comment:
      "The page with the buddy's glasses and the Fights won trophy, and the button and menu item that open it"
  )

  static let challengeWins = LocalizedStringResource(
    "Fights won", table: "Buddy",
    comment:
      "The trophy for beating the Trickster: how many of those fights the learner has won, under its medal and count."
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
    case .star, .aviator, .monocle:
      Text(
        "Beat the Trickster", tableName: "Buddy",
        comment: "[label] Collection button that opens the Trickster's next fight.")
    case .catEye:
      Text("Do today’s missions", tableName: "Buddy", comment: "Opens Today, with its missions")
    case .retro:
      Text(
        "Review", tableName: "Buddy",
        comment: "[action] Opens today's review, where the learner reviews what they studied.")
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

    return kind == .finalBoss
      ? Text(
        "Last stage", tableName: "Buddy",
        comment:
          "A win on the learner's list of fights won against the Trickster: the one that ended the plan's last numbered stage."
      )
      : Text("The Trickster", tableName: "Buddy", comment: "A win's row: a fight beaten")
  }
}

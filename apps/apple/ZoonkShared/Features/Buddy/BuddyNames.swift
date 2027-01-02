import Foundation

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

func buddyName(kind: BuddyKind, name: String?) -> String {
  if let name, !name.isEmpty {
    return name
  }

  return kind.name
}

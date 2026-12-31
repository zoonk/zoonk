import Foundation

/// Push a learner asked for on this device. The system's token can take minutes on a bad network, so
/// the request waits here, across launches, until the server has it.
struct PushRequest: Codable, Equatable {
  /// "HH:MM", when a time was asked for too.
  var time: String?
  /// False when push only moves to this device, on or off as it was.
  var turnsOn = true
}

@MainActor
struct PushRequests {
  let session: SessionStore
  let defaults: UserDefaults

  private static let tokenKey = "studyReminderPushToken"

  /// The token this installation last gave Zoonk, kept across launches and learners.
  var savedToken: String? {
    get { defaults.string(forKey: Self.tokenKey) }
    nonmutating set { defaults.set(newValue, forKey: Self.tokenKey) }
  }

  /// The signed-in learner's.
  var current: PushRequest? {
    get {
      session.account.flatMap { defaults.data(forKey: Self.key($0.user.id)) }
        .flatMap { try? JSONDecoder().decode(PushRequest.self, from: $0) }
    }
    nonmutating set {
      guard let learner = session.account?.user.id else { return }
      defaults.set(newValue.flatMap { try? JSONEncoder().encode($0) }, forKey: Self.key(learner))
    }
  }

  /// A guest's request goes on as the account's they became.
  func move(from guest: String, to account: String) {
    guard let request = defaults.data(forKey: Self.key(guest)) else { return }
    defaults.set(request, forKey: Self.key(account))
    defaults.removeObject(forKey: Self.key(guest))
  }

  /// The reminder with what's still on its way to the server, so every screen shows what was asked.
  func shown(_ reminder: StudyReminder, on device: String) -> StudyReminder {
    guard let request = current else { return reminder }
    var next = reminder
    next.phone = StudyReminder.Phone(label: device, token: savedToken ?? "")
    next.pushOn = request.turnsOn || reminder.pushOn
    next.time = request.time ?? reminder.time
    return next
  }

  private static func key(_ learner: String) -> String { "studyReminder.push.\(learner)" }
}

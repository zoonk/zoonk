import Foundation
import Observation
import UIKit

/// Why push didn't change.
enum PushSetup: Equatable, Sendable {
  /// The learner said no to notifications, now or before.
  case denied
  case failed
}

@MainActor
@Observable
final class StudyRemindersStore {
  let reminder: Resource<StudyReminder>
  /// Whether the account's address gets the newsletter; empty for a guest or an unverified address.
  let newsletter: Resource<Bool>

  @ObservationIgnored private let api: any StudyRemindersAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let push: any PushAccess
  @ObservationIgnored private let requests: PushRequests
  @ObservationIgnored private let saves: QueuedSaves<StudyReminder>
  @ObservationIgnored private let newsletterSaves: QueuedSaves<Bool>
  @ObservationIgnored private(set) var finishing: Task<Void, Never>?

  init(
    api: any StudyRemindersAPIClient, cache: AppCache, push: any PushAccess,
    defaults: UserDefaults = .standard
  ) {
    self.api = api
    self.cache = cache
    self.push = push
    let requests = PushRequests(session: cache.session, defaults: defaults)
    self.requests = requests
    cache.session.guestSignedIn = { requests.move(from: $0, to: $1) }

    // The zone and default time follow the active goal, and studying ends the quiet state.
    let reminder: Resource<StudyReminder> = cache.resource(
      audience: .signedIn, domains: [.studyReminder, .goals, .learningProfile, .userProgress]
    ) { session in
      guard let session else {
        return nil
      }

      return requests.shown(
        try await api.getReminder(token: session.bearerToken), on: UIDevice.current.name)
    }
    self.reminder = reminder
    saves = QueuedSaves(reminder, cache: cache)

    let newsletter: Resource<Bool> = cache.resource(audience: .signedIn, domains: [.newsletter]) {
      session in
      guard let session else {
        return nil
      }

      return try await api.getNewsletter(token: session.bearerToken)
    }
    self.newsletter = newsletter
    newsletterSaves = QueuedSaves(newsletter, cache: cache)
  }

  func notificationsDenied() async -> Bool {
    await push.isDenied()
  }

  func isThisPhone(_ reminder: StudyReminder) -> Bool {
    reminder.phone.map { $0.token.isEmpty || $0.token == requests.savedToken } ?? false
  }

  func claimOffer() async {
    _ = await cache.mutate(invalidating: [.studyReminder]) { [api] identity in
      try await api.claimOffer(token: identity.bearerToken)
    }
  }

  /// Asks for permission, then keeps what was asked and answers at once: `finishPush` gives it to the
  /// server. False when notifications are off. Like every change here, it goes on when the screen
  /// that asked goes away first.
  func turnOnPush(at time: String? = nil) async -> Bool {
    await Task { await self.ask(PushRequest(time: time)) }.value
  }

  /// Push goes to this phone from now on, on or off as it was. False when notifications are off.
  func useThisPhone() async -> Bool {
    await Task { await self.ask(PushRequest(turnsOn: false)) }.value
  }

  /// The permission prompt can stay up for long: another learner signed in meanwhile gets nothing.
  private func ask(_ request: PushRequest) async -> Bool {
    let learner = cache.session.account?.user.id

    guard await push.requestAuthorization() else {
      return false
    }

    if cache.session.account?.user.id == learner {
      requests.current = request
      finishPush()
    }

    return true
  }

  /// Gives the server what was asked for on this phone, once the system has its token. What doesn't
  /// get there stays for the next time the app opens or comes back.
  func finishPush() {
    guard requests.current != nil else {
      return
    }

    reminder.update(shown)

    guard finishing == nil else {
      return
    }

    // Many learners leave the app right after the lesson that asks.
    let time = BackgroundTime("Turn on reminder")
    finishing = Task {
      await sendRequests()
      finishing = nil
      time.end()
    }
  }

  private func shown(_ reminder: StudyReminder) -> StudyReminder {
    requests.shown(reminder, on: UIDevice.current.name)
  }

  /// Settings' changes, saved in the order made. False when it didn't save.
  @discardableResult
  func change(_ change: StudyReminderChange) async -> Bool {
    if change.pushOn == false {
      requests.current = nil
    } else if let time = change.time {
      requests.current?.time = time
    }

    if case .failed = await save(change) {
      return false
    }

    return true
  }

  private func save(_ change: StudyReminderChange) async -> MutationResult<StudyReminder>? {
    await saves.save(change.applied, invalidating: [.studyReminder]) { [api] in
      try await api.updateReminder(token: $0.bearerToken, change)
    } confirm: { [shown] _, saved in
      shown(saved)
    }
  }

  /// Shows the switch at once and takes it back when it didn't save. False when it didn't save.
  func setNewsletter(_ on: Bool) async -> Bool {
    let turnedOn = { (_: Bool) in on }

    let result = await newsletterSaves.save(turnedOn, invalidating: [.newsletter]) { [api] in
      try await api.setNewsletter(token: $0.bearerToken, subscribed: on)
    } confirm: { _, saved in
      saved
    }

    if case .failed = result {
      return false
    }

    return true
  }

  /// At launch: push keeps reaching this phone when the system gave it a new token. The saved token
  /// moves on only once the learner whose phone it is gets the new one; another learner signed in
  /// here leaves it for them.
  func refreshPhoneToken() async {
    let owner = cache.session.authenticatedSession

    guard let saved = requests.savedToken, await push.isAuthorized(),
      let current = await push.deviceToken(),
      current != saved, cache.session.authenticatedSession == owner
    else {
      return
    }

    let result = await cache.mutate(invalidating: [.studyReminder]) { [api] identity in
      guard try await api.getReminder(token: identity.bearerToken).phone?.token == saved else {
        return false
      }

      _ = try await api.selectPhone(token: identity.bearerToken, pushToken: current)
      return true
    }

    if case .done(true) = result {
      requests.savedToken = current
    }
  }

  /// Turning push on for no phone yet, or for this one, asks for permission first; for another
  /// device it's that device's consent alone. Nil when nothing went wrong.
  func setPush(_ on: Bool, in reminder: StudyReminder) async -> PushSetup? {
    guard on, reminder.phone == nil || isThisPhone(reminder) else {
      return await change(StudyReminderChange(pushOn: on)) ? nil : .failed
    }

    return await turnOnPush() ? nil : .denied
  }

  /// The token can take minutes, so what to send is read after it, and again after each write: by
  /// then the learner may have signed up, signed out, or turned push off.
  private func sendRequests() async {
    // A phone that can't show reminders never takes them from one that can.
    guard let token = await push.deviceToken(), await push.isAuthorized() else {
      return
    }

    while let request = requests.current {
      guard await send(request, token: token) else {
        return
      }
    }
  }

  /// False when it has to wait for another try.
  private func send(_ request: PushRequest, token: String) async -> Bool {
    let owner = cache.session.authenticatedSession
    let selected = await cache.mutate(invalidating: [.studyReminder]) { [api] identity in
      try await api.selectPhone(token: identity.bearerToken, pushToken: token)
    }

    guard case .done(let moved) = selected else {
      return cache.session.authenticatedSession != owner
    }

    requests.savedToken = token

    guard requests.current == request else {
      return true
    }

    guard request.turnsOn else {
      requests.current = nil
      reminder.update { _ in moved }
      return true
    }

    guard case .done = await save(StudyReminderChange(time: request.time, pushOn: true)) else {
      return cache.session.authenticatedSession != owner
    }

    if requests.current == request {
      requests.current = nil
    }

    return true
  }
}

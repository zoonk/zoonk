import StoreKit
import SwiftUI

/// Each window keeps its own pending request. The device shares the history across windows.
@MainActor
@Observable
final class RatingRequests {
  private(set) var isDue = false
  @ObservationIgnored private let defaults: UserDefaults
  @ObservationIgnored private let now: () -> Date

  private static let key = "zoonk:rating-ask"

  init(defaults: UserDefaults = .standard, now: @escaping () -> Date = Date.init) {
    self.defaults = defaults
    self.now = now
  }

  func lessonFinished() {
    let date = now()
    var ask = read()

    if ask.lessonFinished(
      on: LessonTodayChoices.day(of: date, in: .current), at: date, version: Self.version)
    {
      isDue = true
    }

    write(ask)
  }

  fileprivate func ask(using requestReview: RequestReviewAction) {
    guard isDue else { return }
    isDue = false

    var ask = read()
    guard ask.askedVersion != Self.version else { return }

    requestReview()

    ask.asked(at: now(), version: Self.version)
    write(ask)
  }

  private static var version: String {
    Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
  }

  private func read() -> RatingAsk {
    defaults.data(forKey: Self.key).flatMap { try? JSONDecoder().decode(RatingAsk.self, from: $0) }
      ?? RatingAsk()
  }

  private func write(_ ask: RatingAsk) {
    defaults.set(try? JSONEncoder().encode(ask), forKey: Self.key)
  }
}

extension View {
  /// The window asks for a rating once the lesson that made it due has closed and the learner is
  /// back on a page with nothing over it, never over a task, a sheet or a celebration.
  func asksForRating() -> some View {
    modifier(RatingAsker())
  }
}

private struct RatingAsker: ViewModifier {
  @Environment(AppRouter.self) private var router
  @Environment(\.requestReview) private var requestReview
  @Environment(\.scenePhase) private var scenePhase

  private var isSettled: Bool {
    router.ratings.isDue && router.tasks.isEmpty && !router.hasSheet && scenePhase == .active
  }

  func body(content: Content) -> some View {
    content.task(id: isSettled) {
      guard isSettled else { return }

      // The task's cover finishes closing and the page settles before the system's sheet.
      try? await Task.sleep(for: .seconds(1))
      guard !Task.isCancelled, isSettled else { return }

      router.ratings.ask(using: requestReview)
    }
  }
}

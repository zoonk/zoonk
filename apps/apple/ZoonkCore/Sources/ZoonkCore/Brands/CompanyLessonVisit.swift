import Foundation

/// Tells a company how far one visit to its lesson got. Nothing goes out before the first press, each
/// thing goes out once, and nothing on screen waits for it or hears that it failed.
@MainActor
public final class CompanyLessonVisit {
  public struct Moment: Equatable, Sendable {
    public var finished = false
    public var opened = false
    /// The screens they got to since the last one sent.
    public var reached: [String] = []
    public var wentOn = false

    public init() {}
  }

  public private(set) var isOpened = false
  private var isFinished = false
  private var hasGoneOn = false
  private var seen: Set<String> = []
  private var waiting: [String] = []
  private var pausing: Task<Void, Never>?
  private let pause: Duration
  private let send: (Moment) -> Void

  /// `pause` is how long someone stays on a screen before the ones they passed go out together.
  public init(pause: Duration = .seconds(4), send: @escaping (Moment) -> Void) {
    self.pause = pause
    self.send = send
  }

  func open() {
    guard !isOpened else { return }
    isOpened = true
    tell { $0.opened = true }
  }

  func reach(_ stepID: String) {
    guard seen.insert(stepID).inserted else { return }
    waiting.append(stepID)
    guard isOpened else { return }

    pausing?.cancel()
    pausing = Task { [weak self, pause] in
      guard (try? await Task.sleep(for: pause)) != nil else { return }
      self?.leave()
    }
  }

  func finish() {
    guard !isFinished else { return }
    isFinished = true
    tell { $0.finished = true }
  }

  func goOn() {
    guard !hasGoneOn else { return }
    hasGoneOn = true
    tell { $0.wentOn = true }
  }

  func leave() {
    if isOpened, !waiting.isEmpty { tell { _ in } }
  }

  private func tell(_ change: (inout Moment) -> Void) {
    pausing?.cancel()
    var moment = Moment()
    change(&moment)
    moment.reached = waiting
    waiting = []
    send(moment)
  }
}

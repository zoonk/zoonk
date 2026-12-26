import Foundation
import Observation
import ZoonkCore

/// What somebody writes in one talk. The words stay until the school has them.
@MainActor
@Observable
public final class TalkWriting {
  public static let mostWords = 2000

  public var words = ""
  private let change = OneChange()

  public init() {}

  public var isSending: Bool { change.running != nil }
  public var problem: ChangeProblem? { change.problem }
  public var canSend: Bool { !trimmed.isEmpty }

  public func send<Value: Sendable>(
    _ write:
      @escaping @MainActor (_ words: String, _ key: UUID) async -> MutationResult<
        SchoolAnswer<Value>
      >,
    then next: @escaping @MainActor (Value) -> Void = { _ in }
  ) {
    let said = trimmed
    guard !said.isEmpty else { return }

    change.run("write", said) { key in
      let result = await write(said, key)
      // They may have gone on writing meanwhile.
      if case .done(.done) = result, self.trimmed == said { self.words = "" }
      return result
    } then: {
      next($0)
    }
  }

  public func leave() {
    change.leave()
  }

  private var trimmed: String { words.trimmingCharacters(in: .whitespacesAndNewlines) }
}

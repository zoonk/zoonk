import Foundation
import Observation

public enum FeedbackFormState: Equatable, Sendable {
  case idle
  case submitting
  case sent
  case failed(FeedbackFailure)
}

@MainActor
@Observable
public final class FeedbackFormStore: Identifiable {
  public var email: String
  public var message = ""
  /// Nil where the form doesn't ask what the message is, which only Help does.
  public var topic: FeedbackTopic?
  public private(set) var state = FeedbackFormState.idle

  /// The account's email, empty for a visitor or a guest, who types one to be answered at.
  public let defaultEmail: String
  private let api: any FeedbackAPIClient
  private let context: FeedbackContext?
  private let token: String?

  public init(
    api: any FeedbackAPIClient,
    context: FeedbackContext? = nil,
    defaultEmail: String? = nil,
    token: String? = nil,
    asksTopic: Bool = false,
    initialMessage: String = ""
  ) {
    topic = asksTopic ? .question : nil
    self.api = api
    self.context = context
    self.token = token
    self.defaultEmail = defaultEmail?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    email = self.defaultEmail
    message = initialMessage
  }

  public var isSaveReport: Bool {
    context?.reportType == .saveFailure
  }

  public var attachesScreen: Bool {
    context?.contentID != nil
  }

  public var canSubmit: Bool {
    guard state != .submitting else {
      return false
    }

    let emailParts = normalizedEmail.split(separator: "@", omittingEmptySubsequences: false)
    let isEmailValid =
      emailParts.count == 2
      && !emailParts[0].isEmpty
      && emailParts[1].contains(".")

    return (isEmailValid || (isSaveReport && normalizedEmail.isEmpty)) && !normalizedMessage.isEmpty
  }

  public func submit() async {
    guard canSubmit else {
      return
    }

    state = .submitting

    do {
      try await api.submit(
        FeedbackSubmission(
          context: context,
          email: normalizedEmail.isEmpty ? nil : normalizedEmail,
          message: normalizedMessage, topic: topic),
        token: token)
      state = .sent
    } catch is CancellationError {
      state = .idle
    } catch let failure as FeedbackFailure {
      state = .failed(failure)
    } catch {
      state = .failed(.unavailable)
    }
  }

  public func clearFailure() {
    guard case .failed = state else {
      return
    }

    state = .idle
  }

  private var normalizedEmail: String {
    email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
  }

  private var normalizedMessage: String {
    message.trimmingCharacters(in: .whitespacesAndNewlines)
  }
}

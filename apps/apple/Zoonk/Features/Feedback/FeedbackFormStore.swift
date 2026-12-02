import Foundation
import Observation

enum FeedbackFormState: Equatable, Sendable {
  case idle
  case submitting
  case sent
  case failed(FeedbackFailure)
}

@MainActor
@Observable
final class FeedbackFormStore {
  var email: String
  var message = ""
  /// Nil where the form doesn't ask what the message is, which only Help does.
  var topic: FeedbackTopic?
  private(set) var state = FeedbackFormState.idle

  /// The account's email, empty for a visitor or a guest, who types one to be answered at.
  let defaultEmail: String
  private let api: any FeedbackAPIClient
  private let context: FeedbackContext?
  private let token: String?

  init(
    api: any FeedbackAPIClient,
    context: FeedbackContext? = nil,
    defaultEmail: String? = nil,
    token: String? = nil,
    asksTopic: Bool = false
  ) {
    topic = asksTopic ? .question : nil
    self.api = api
    self.context = context
    self.token = token
    self.defaultEmail = defaultEmail?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    email = self.defaultEmail
    if isSaveReport {
      message = String(
        localized: "I couldn't save my answers.", table: "Feedback",
        comment: "Editable starting message when reporting repeated answer save failures")
    }
  }

  var isSaveReport: Bool {
    context?.reportType == .saveFailure
  }

  var attachesScreen: Bool {
    context?.contentID != nil
  }

  var canSubmit: Bool {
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

  func submit() async {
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

  func clearFailure() {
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

import SwiftUI

/// Says what failed under what the learner tapped. VoiceOver reads it out when it shows, as main's
/// `role="alert"` does, since focus stays on the control that failed. It's reported as `reports`
/// when it shows; nil for what the learner gave that the line explains, such as a code that isn't
/// right, where nothing failed.
struct FailureLine: View {
  private let message: AttributedString
  private let systemImage: String?
  private let reports: ShownFailure?

  /// Localized as Markdown, so an email address in it stays a link.
  init(
    message: LocalizedStringResource, systemImage: String? = nil,
    reports: ShownFailure? = .line
  ) {
    self.init(
      message: AttributedString(localized: message), systemImage: systemImage, reports: reports)
  }

  /// For words already localized, such as a server's message.
  init(message: String, systemImage: String? = nil, reports: ShownFailure? = .line) {
    self.init(message: AttributedString(message), systemImage: systemImage, reports: reports)
  }

  init(message: AttributedString, systemImage: String? = nil, reports: ShownFailure? = .line) {
    self.message = message
    self.systemImage = systemImage
    self.reports = reports
  }

  var body: some View {
    line
      .foregroundStyle(.destructiveText)
      .announcesAlert(String(message.characters))
      .reportsShownFailure(reports)
  }

  @ViewBuilder
  private var line: some View {
    if let systemImage {
      Label {
        Text(message)
      } icon: {
        Image(systemName: systemImage)
      }
    } else {
      Text(message)
    }
  }
}

extension LocalizedStringResource {
  static var didntSave: LocalizedStringResource {
    LocalizedStringResource(
      "That didn’t save. Try again.", table: "DesignSystem", comment: "A change couldn't be saved")
  }
}

extension View {
  /// VoiceOver reads `message` out as this view appears and whenever `message` changes, wherever
  /// focus is, as main's `role="alert"` does. A nil message says nothing.
  func announcesAlert(_ message: String?) -> some View {
    onChange(of: message, initial: true) {
      if let message {
        AccessibilityNotification.Announcement(message).post()
      }
    }
  }
}

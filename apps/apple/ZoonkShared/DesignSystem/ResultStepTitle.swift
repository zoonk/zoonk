import SwiftUI

extension EnvironmentValues {
  /// Set by a result's steps, so a step's title takes VoiceOver as its step opens.
  @Entry var resultStepHeading: AccessibilityFocusState<String?>.Binding?
  @Entry var resultStepID: String?
}

extension View {
  /// A result step's title: a heading, where VoiceOver starts as the step opens.
  func resultStepTitle() -> some View {
    modifier(ResultStepTitle())
  }
}

private struct ResultStepTitle: ViewModifier {
  @Environment(\.resultStepHeading) private var heading
  @Environment(\.resultStepID) private var id

  func body(content: Content) -> some View {
    if let heading, let id {
      content
        .accessibilityAddTraits(.isHeader)
        .accessibilityFocused(heading, equals: id)
    } else {
      content.accessibilityAddTraits(.isHeader)
    }
  }
}

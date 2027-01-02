import SwiftUI

/// How an app says that help ran out: what stopped, when more comes back and its way on.
struct HelpLimitWords: Sendable {
  let notice:
    @MainActor @Sendable (
      _ limit: HelpLimit, _ kind: HelpLimit.Kind?, _ actionSize: ControlSize
    ) -> AnyView
  /// The same as one sentence, for VoiceOver.
  let said: @MainActor @Sendable (_ limit: HelpLimit, _ kind: HelpLimit.Kind?) -> String
  /// Once a short break is over.
  let isBack: LocalizedStringResource
}

extension EnvironmentValues {
  /// An app whose lessons can refuse help sets it.
  @Entry var helpLimitWords: HelpLimitWords?
}

struct HelpLimitNotice: View {
  @Environment(\.helpLimitWords) private var words

  let limit: HelpLimit
  var kind: HelpLimit.Kind?
  /// `.large` where its way on takes a large action's place, such as Run.
  var actionSize = ControlSize.small

  var body: some View {
    words?.notice(limit, kind, actionSize)
  }
}

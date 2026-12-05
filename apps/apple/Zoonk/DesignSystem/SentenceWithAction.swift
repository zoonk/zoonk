import SwiftUI

/// Main's sentence that ends with a link button (`SENTENCE_WITH_ACTION_CLASS`): the action closes
/// the sentence, underlined in the ink, instead of taking a line of its own.
struct SentenceWithAction: View {
  @Environment(\.legibilityWeight) private var legibilityWeight

  private let sentence: AttributedString
  private let action: String
  private let separator: String
  private let strong: Font.Weight
  private let isBusy: Bool
  private let perform: () -> Void

  /// `separator` goes between the sentence and its action, such as main's " · "; strong runs in
  /// the sentence take `strong`. While `isBusy`, the action is muted and a tap does nothing.
  init(
    _ sentence: AttributedString, action: String, separator: String = " ",
    strong: Font.Weight = .bold, isBusy: Bool = false, perform: @escaping () -> Void
  ) {
    self.sentence = sentence
    self.action = action
    self.separator = separator
    self.strong = strong
    self.isBusy = isBusy
    self.perform = perform
  }

  var body: some View {
    let text = sentence + AttributedString(separator) + link

    Text(text, strong: strong, legibility: legibilityWeight)
      .tint(Color(.foreground))
      .environment(
        \.openURL,
        OpenURLAction { _ in
          run()
          return .handled
        }
      )
      .accessibilityAction(named: Text(action), run)
  }

  private var link: AttributedString {
    var link = AttributedString(action)
    link.link = URL(string: "zoonk-sentence:action")
    link.foregroundColor = isBusy ? Color(.mutedForeground) : Color(.foreground)
    link.underlineStyle = .single
    return link
  }

  private func run() {
    guard !isBusy else {
      return
    }

    perform()
  }
}

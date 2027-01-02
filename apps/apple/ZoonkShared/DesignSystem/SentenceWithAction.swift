import SwiftUI

/// Main's sentence that ends with a link button (`SENTENCE_WITH_ACTION_CLASS`): the action closes
/// the sentence, underlined in the ink, instead of taking a line of its own. Where main's link opens
/// the sentence ("Create a free account to keep it."), the action leads.
struct SentenceWithAction: View {
  @Environment(\.legibilityWeight) private var legibilityWeight

  private let sentence: AttributedString
  private let action: String
  private let separator: String
  private let strong: Font.Weight
  private let isBusy: Bool
  private let leads: Bool
  private let perform: () -> Void
  private let asButton: Bool

  /// `separator` goes between the sentence and its action, such as main's " · "; strong runs in
  /// the sentence take `strong`. While `isBusy`, the action is muted and a tap does nothing. With
  /// `leads`, the action opens the sentence and `separator` follows it.
  init(
    _ sentence: AttributedString, action: String, separator: String = " ",
    strong: Font.Weight = .bold, isBusy: Bool = false, leads: Bool = false,
    asButton: Bool = false, perform: @escaping () -> Void
  ) {
    self.sentence = sentence
    self.action = action
    self.separator = separator
    self.strong = strong
    self.isBusy = isBusy
    self.leads = leads
    self.perform = perform
    self.asButton = asButton
  }

  var body: some View {
    let text =
      leads
      ? link + AttributedString(separator) + sentence
      : sentence + AttributedString(separator) + link

    let label = Text(text, strong: strong, legibility: legibilityWeight)
    if asButton {
      Button(action: run) {
        label.multilineTextAlignment(.leading)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(action))
      .accessibilityValue(Text(sentence))
    } else {
      label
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
  }

  private var link: AttributedString {
    var link = AttributedString(action)
    if !asButton { link.link = URL(string: "zoonk-sentence:action") }
    link.foregroundColor = isBusy ? Color(.mutedForeground) : Color(.foreground)
    link.underlineStyle = .softLink
    return link
  }

  private func run() {
    guard !isBusy else {
      return
    }

    perform()
  }
}

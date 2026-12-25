import SwiftUI

/// The question over what answers it: what's pressed is the answer.
struct GuideAnswer: View {
  let play: GuidePlay
  let isNudged: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let ask = play.turn.ask { QuestionTitle(text: ask) }

      switch play.turn.move {
      case .pick(let pick):
        choices(pick)
      case .build(let build):
        pieces(build)
      case .type(let typed):
        GuideField(play: play, typed: typed)
      case .look, .set, .tap, .tool:
        EmptyView()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func choices(_ pick: GuideMove.Pick) -> some View {
    GuideChoices(texts: pick.options.map(\.text)) {
      ForEach(Array(pick.options.enumerated()), id: \.element.id) { index, option in
        choice(option.id, option.text, isCode: pick.isCode, at: index)
      }
    }
  }

  private func pieces(_ build: GuideMove.Build) -> some View {
    let placed = play.progress.placed

    return FlowLayout(spacing: 8, fillsRows: true) {
      ForEach(Array(build.pieces.enumerated()), id: \.element.id) { index, piece in
        choice(piece.id, piece.text, isCode: true, at: index)
          // What's placed leaves its room, so the others stay under the finger.
          .opacity(placed.contains(piece.id) ? 0 : 1)
          .accessibilityHidden(placed.contains(piece.id))
      }
    }
  }

  private func choice(_ id: String, _ text: String, isCode: Bool, at index: Int) -> some View {
    let progress = play.progress
    let look: GuideChoiceStyle.Look =
      if progress.struck.contains(id) {
        .struck
      } else if play.isWaiting, !progress.placed.contains(id) {
        .open
      } else {
        play.done.presses.last == id ? .right : .idle
      }

    return Button {
      play.press(id)
    } label: {
      HStack(spacing: 8) {
        if look == .right {
          Image(systemName: "checkmark").foregroundStyle(.success).accessibilityHidden(true)
        }
        if look == .struck, isSign(text) {
          Image(systemName: "xmark").imageScale(.small).accessibilityHidden(true)
        }
        if isCode {
          Text(verbatim: text)
            .typeStyle(.button.weight(.semibold).monospaced())
            .accessibilityLabel(Text(verbatim: SpokenCode.snippet(text)))
        } else {
          LessonRichText(text).typeStyle(.snugReading.weight(.semibold))
        }
      }
    }
    .buttonStyle(GuideChoiceStyle(look: look, strikes: !isSign(text)))
    .modifier(PickKey(index: look == .open ? index : nil))
    .disabled(look != .open)
    .accessibilityValue(verdict(look))
    .nudged(isNudged && look == .open)
  }

  /// A line through an answer this short hides it, so a cross before it says it's out.
  private func isSign(_ text: String) -> Bool {
    LessonRichText.spoken(text).count <= 3
  }

  private func verdict(_ look: GuideChoiceStyle.Look) -> Text {
    switch look {
    case .right:
      Text(
        "Correct", tableName: "Player",
        comment: "[word-status] VoiceOver: a checked word in its right place")
    case .struck: Text("Incorrect", tableName: "Player")
    case .idle, .open: Text(verbatim: "")
    }
  }
}

/// Short answers share a line; longer ones take one each, since side by side they'd break into
/// columns of single words.
private struct GuideChoices<Content: View>: View {
  @Environment(\.stacksContent) private var isStacked

  let texts: [String]
  @ViewBuilder let content: Content

  private var sharesLine: Bool {
    let longest = texts.map(\.utf16.count).max() ?? 0
    return longest <= 6 || (texts.count == 2 && longest <= 16)
  }

  var body: some View {
    let layout: AnyLayout =
      switch (sharesLine, isStacked) {
      case (true, false): AnyLayout(HStackLayout(spacing: 8))
      // Large words take as many lines as they need, so the drawing keeps its room.
      case (true, true): AnyLayout(FlowLayout(spacing: 8, fillsRows: true))
      case (false, _): AnyLayout(VStackLayout(spacing: 8))
      }

    layout { content }
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// An answer stays solid while it can be pressed. Pressed, it takes its verdict and the rest step
/// back.
struct GuideChoiceStyle: ButtonStyle {
  enum Look {
    case idle, open, right, struck
  }

  let look: Look
  let strikes: Bool
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)

    configuration.label
      .strikethrough(look == .struck && strikes)
      .multilineTextAlignment(.center)
      .foregroundStyle(ink)
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .frame(minWidth: 52, maxWidth: .infinity, minHeight: 52, maxHeight: .infinity)
      .background(fill(isPressed: configuration.isPressed), in: shape)
      .overlay {
        if look != .open { shape.strokeBorder(line, lineWidth: look == .right ? 1.5 : 1) }
      }
      .opacity(look == .idle ? 0.5 : 1)
      .opacity(configuration.isPressed && reduceMotion ? 0.8 : 1)
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
      .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
      .contentShape(shape)
  }

  private var ink: Color {
    switch look {
    case .open: Color(.primaryForeground)
    case .struck: .destructiveText
    case .idle, .right: Color(.foreground)
    }
  }

  private var line: Color {
    switch look {
    case .right: .success
    case .struck: Color.destructive.opacity(0.5)
    case .idle, .open: .input
    }
  }

  private func fill(isPressed: Bool) -> Color {
    switch look {
    case .open: Color(.primary).opacity(isPressed ? 0.8 : 1)
    case .right: Color.success.opacity(0.09)
    case .idle, .struck: .clear
    }
  }
}

private struct GuideField: View {
  let play: GuidePlay
  let typed: GuideMove.Typed

  var body: some View {
    AccessibilityStack(alignment: .bottom, spacing: 8, stackedSpacing: 8) {
      NumericAnswerBox(
        text: Binding(get: { text }, set: { play.type($0) }), unit: typed.unit,
        unitLeads: typed.unit.map { ActivityNumberFormat.unitLeads($0) } ?? false,
        isRight: play.isWaiting ? nil : true, isLocked: !play.isWaiting,
        label: Text(verbatim: LessonRichText.spoken(typed.label)), onSubmit: send)

      Button(action: send) {
        Text(
          "Send", tableName: "Player",
          comment: "Button beside a short field in a lesson's practice: sends what was typed.")
      }
      .buttonStyle(.mainAction)
      .controlSize(.extraLarge)
      .buttonSizing(.fitted)
      .environment(\.mainActionFillsRow, false)
      .environment(\.mainActionMinWidth, nil)
      .disabled(!play.isWaiting)
    }
  }

  /// What the learner typed, or the right number where they typed something else or nothing, as
  /// after "Show me" or in a finished practice opened again.
  private var text: String {
    guard play.progress.isDone, let sent = play.done.presses.last.flatMap(Double.init),
      sent != parseLocalizedNumber(play.typing, locale: .appLanguage)
    else { return play.typing }
    return GuidePlay.exactly(sent, unit: nil)
  }

  /// The learner's own notation goes in, and the number it reads is what's pressed.
  private func send() {
    guard let number = parseLocalizedNumber(play.typing, locale: .appLanguage) else { return }
    play.press(PressedNumber.write(number))
  }
}

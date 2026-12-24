import SwiftUI

enum VerdictTone: Equatable, Sendable {
  case right
  case neutral
  case almost
  case wrong

  var words: Color {
    switch self {
    case .right: .successText
    case .neutral: .mutedForeground
    case .almost: .warningText
    case .wrong: .destructiveText
    }
  }

  var ink: Color {
    switch self {
    case .right: .success
    case .neutral: .mutedForeground
    case .almost: .warning
    case .wrong: .destructive
    }
  }

  var tint: Color {
    switch self {
    case .right: Color.success.opacity(0.15)
    case .neutral: .muted
    case .almost: Color.warning.opacity(0.18)
    case .wrong: Color.destructive.opacity(0.12)
    }
  }

  var line: Color {
    self == .neutral ? Color.mutedForeground.opacity(0.6) : ink
  }

  var symbol: String {
    switch self {
    case .right: "checkmark"
    case .neutral: "circle.fill"
    case .almost: "minus"
    case .wrong: "xmark"
    }
  }
}

/// What the answer did to the notebook: a miss is saved, a right answer fixes it, and one on the day
/// of the miss waits for another day.
enum VerdictSave: Equatable, Sendable {
  case fixed
  case later
  case saved
}

extension EnvironmentValues {
  @Entry var verdictTone = VerdictTone.neutral
  @Entry var verdictBarIsShort = false
  @Entry fileprivate var verdictBarHasExplain = false
}

private struct VerdictExplainKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
  }
}

struct VerdictBar<Content: View>: View {
  let tone: VerdictTone
  @ViewBuilder let content: Content

  @State private var hasExplain = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onPreferenceChange(VerdictExplainKey.self) { hasExplain = $0 }
    .environment(\.verdictBarHasExplain, hasExplain)
    .environment(\.verdictTone, tone)
    .accessibilityElement(children: .contain)
  }
}

/// The verdict's word, and what ends its line. At an accessibility text size what ends it moves
/// under the word instead of squeezing it, and the bar grows. Beside an action the word stays
/// whole, and an action too wide for what's left takes the next line, at its end.
struct VerdictBarHeader<End: View, Action: View>: View {
  let word: Text
  var focus: AccessibilityFocusState<Bool>.Binding?
  @ViewBuilder var end: End
  @ViewBuilder var action: Action

  @Environment(\.verdictTone) private var tone
  @Environment(\.stacksContent) private var isStacked

  init(
    _ word: Text, focus: AccessibilityFocusState<Bool>.Binding? = nil,
    @ViewBuilder end: () -> End = { EmptyView() },
    @ViewBuilder action: () -> Action = { EmptyView() }
  ) {
    self.word = word
    self.focus = focus
    self.end = end()
    self.action = action()
  }

  var body: some View {
    VerdictLineLayout(stacksEnd: isStacked) {
      VerdictBarMark(tone: tone)
      verdictWord
      HStack(spacing: 6) { end }.modifier(VerdictEndStyle())
      ZStack { action }.modifier(VerdictEndStyle())
    }
  }

  @ViewBuilder private var verdictWord: some View {
    let styled =
      word
      .typeStyle(.verdictWord)
      .foregroundStyle(tone.words)
      .accessibilityAddTraits(.isHeader)

    if let focus {
      styled.accessibilityFocused(focus)
    } else {
      styled
    }
  }
}

private struct VerdictEndStyle: ViewModifier {
  func body(content: Content) -> some View {
    content
      .typeStyle(.meta.weight(.medium))
      .foregroundStyle(.mutedForeground)
  }
}

/// The header's mark, word, end and action, in that order. The word takes what the end leaves;
/// the action sits at the line's end while the whole word fits beside it, and otherwise on a line
/// of its own, at its end. With `stacksEnd` the end takes its own line under the word.
private struct VerdictLineLayout: Layout {
  let stacksEnd: Bool
  private let spacing: CGFloat = 8

  private struct Plan {
    var frames: [CGRect]
    var size: CGSize
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    plan(width: proposal.width, subviews).size
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    for (subview, frame) in zip(subviews, plan(width: bounds.width, subviews).frames) {
      subview.place(
        at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
        anchor: .topLeading, proposal: ProposedViewSize(frame.size))
    }
  }

  private func plan(width proposed: CGFloat?, _ subviews: Subviews) -> Plan {
    guard subviews.count == 4 else { return Plan(frames: [], size: .zero) }
    let (markView, wordView, endView, actionView) = (
      subviews[0], subviews[1], subviews[2], subviews[3]
    )

    let mark = markView.sizeThatFits(.unspecified)
    let endIdeal = endView.sizeThatFits(.unspecified)
    let actionIdeal = actionView.sizeThatFits(.unspecified)
    let wordIdeal = wordView.sizeThatFits(.unspecified)
    let hasEnd = endIdeal.width > 0
    let hasAction = actionIdeal.width > 0
    let endInLine = hasEnd && !stacksEnd

    let width =
      proposed
      ?? mark.width + spacing + wordIdeal.width + (hasEnd ? spacing + endIdeal.width : 0)
      + (hasAction ? spacing + actionIdeal.width : 0)
    let room = max(0, width - mark.width - spacing)
    let end = endView.sizeThatFits(
      ProposedViewSize(width: min(endIdeal.width, endInLine ? room : width), height: nil))
    let endRoom = endInLine ? spacing + end.width : 0
    let actionRoom = hasAction ? spacing + actionIdeal.width : 0
    let wordRoom = max(0, room - endRoom)
    let besideWord = wordIdeal.width + actionRoom <= wordRoom
    let word = wordView.sizeThatFits(
      ProposedViewSize(width: besideWord ? wordRoom - actionRoom : wordRoom, height: nil))
    let action =
      besideWord
      ? actionIdeal : actionView.sizeThatFits(ProposedViewSize(width: width, height: nil))

    let lineHeight = max(
      mark.height, word.height, endInLine ? end.height : 0, besideWord ? action.height : 0)
    let lineEnd = width - (besideWord ? actionRoom : 0)
    var bottom = lineHeight

    func centered(_ size: CGSize, x: CGFloat) -> CGRect {
      CGRect(origin: CGPoint(x: x, y: (lineHeight - size.height) / 2), size: size)
    }

    var endFrame = centered(end, x: lineEnd - end.width)
    if hasEnd, !endInLine {
      endFrame = CGRect(origin: CGPoint(x: 0, y: bottom + spacing), size: end)
      bottom = endFrame.maxY
    }

    var actionFrame = centered(action, x: width - action.width)
    if hasAction, !besideWord {
      actionFrame = CGRect(
        origin: CGPoint(x: width - action.width, y: bottom + spacing), size: action)
      bottom = actionFrame.maxY
    }

    return Plan(
      frames: [
        centered(mark, x: 0), centered(word, x: mark.width + spacing), endFrame, actionFrame,
      ],
      size: CGSize(width: width, height: bottom))
  }
}

/// "I said it right" at the end of a wrong spoken verdict's line: a quiet text button that disputes
/// the verdict, pressed like any button though its words stay small. While the dispute is out a
/// spinner covers it and it ignores taps.
struct VerdictBarDispute: View {
  /// Its label, which the note after a failed tap names too.
  static let label = LocalizedStringResource(
    "I said it right", table: "DesignSystem",
    comment:
      "Under a verdict that the learner's spoken answer was wrong: tapped when they believe they said it correctly, so it doesn't count against them."
  )

  let isBusy: Bool
  let action: () -> Void

  var body: some View {
    BusyButton(isBusy: isBusy, action: action) {
      Text(Self.label)
        .softLink()
        .multilineTextAlignment(.trailing)
        .fixedSize(horizontal: false, vertical: true)
        .contentShape(MinimumHitArea())
    }
    .buttonStyle(VerdictBarDisputeStyle())
  }
}

private struct VerdictBarDisputeStyle: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .opacity(configuration.isPressed ? 0.6 : 1)
      .animation(reduceMotion ? nil : .easeOut(duration: 0.15), value: configuration.isPressed)
      .layoutAction("ghost")
  }
}

struct VerdictBarMark: View {
  let tone: VerdictTone

  @ScaledMetric(relativeTo: .subheadline) private var size = 20.0

  var body: some View {
    Circle()
      .fill(tone.ink)
      .frame(width: size, height: size)
      .overlay {
        Image(systemName: tone.symbol)
          .font(.system(size: size * (tone == .neutral ? 0.3 : 0.55), weight: .heavy))
          .foregroundStyle(Color(.background))
      }
      .accessibilityHidden(true)
  }
}

struct VerdictBarCount: View {
  let right: Int
  let total: Int
  var spokenPrefix: LocalizedStringResource?
  @Environment(\.colorScheme) private var colorScheme

  static func label(_ count: VerdictCount) -> LocalizedStringResource {
    LocalizedStringResource("\(count.right) of \(count.total)", table: "DesignSystem")
  }

  var body: some View {
    let count = Self.label((right, total))

    Text(count)
      .typeStyle(.data)
      .foregroundStyle(colorScheme == .dark ? Color(.foreground) : .mutedForeground)
      .fixedSize()
      .accessibilityLabel(
        [spokenPrefix, count].compactMap { $0.map { String(localized: $0) } }
          .joined(separator: " "))
  }
}

struct VerdictBarStreak: View {
  let count: Int

  var body: some View {
    Label {
      Text(count, format: .number)
        .typeStyle(.data)
    } icon: {
      Image(systemName: "bolt")
    }
    .labelStyle(.titleAndIcon)
    .fixedSize()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text("\(count) right in a row", tableName: "DesignSystem"))
  }
}

struct VerdictBarSave: View {
  let save: VerdictSave

  var body: some View {
    ViewThatFits(in: .horizontal) {
      Label {
        word
      } icon: {
        glyph
      }
      glyph
    }
    .labelStyle(.titleAndIcon)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(name)
  }

  private var glyph: some View {
    switch save {
    case .fixed: Image(systemName: "checkmark")
    case .later: Image(systemName: "calendar")
    case .saved: Image(systemName: "square.and.pencil")
    }
  }

  private var word: Text {
    switch save {
    case .fixed:
      Text(
        "Fixed", tableName: "DesignSystem",
        comment:
          "[mistake-status] One word at a verdict's end: this mistake is fixed."
      )
    case .later:
      Text("Tomorrow", tableName: "DesignSystem")
    case .saved:
      Text(
        "Saved", tableName: "DesignSystem",
        comment:
          "[item-status] One word at a verdict's end: this miss was saved to the Mistakes notebook.\n[item-status] An answer the learner saved, without showing it."
      )
    }
  }

  private var name: Text {
    switch save {
    case .fixed:
      Text("\(1) mistakes fixed", tableName: "Session")
    case .later:
      Text(
        "This question comes back another day to make sure.", tableName: "DesignSystem",
        comment:
          "After a right answer to a question the learner missed earlier the same day. A mistake is fixed only by a right answer on a later day."
      )
    case .saved:
      Text(
        "Saved to your mistakes", tableName: "DesignSystem",
        comment:
          "“your mistakes” is the learner's Mistakes notebook, in lowercase as in the English.")
    }
  }
}

struct VerdictBarAnswer: View {
  let text: AttributedString
  let spoken: String
  var missing = false

  private var isDiff: Bool {
    text.runs.contains { $0.strikethroughStyle != nil || $0.backgroundColor != nil }
  }

  var body: some View {
    Group {
      if text.runs.contains(where: { $0.backgroundColor != nil }) {
        AnswerDiffText(text: text)
      } else {
        RichInlineText(RichInline(text: text, spoken: spoken))
      }
    }
    .typeStyle(.verdictAnswer)
    .foregroundStyle(Color(.foreground))
    .lineLimit(isDiff ? nil : 3)
    .fixedSize(horizontal: false, vertical: true)
    .wholeWords(of: text, in: .verdictAnswer)
    .padding(.top, 12)
    .accessibilityLabel(
      Text(
        verbatim: ([Self.spoken(spoken, missing: missing)]
          + (missing ? [] : Self.spokenChanges(text)))
          .joined(separator: ". ")))
  }

  /// Each part the learner wrote that the sentence strikes, and what replaces it, which the spoken
  /// right answer leaves out.
  static func spokenChanges(_ text: AttributedString) -> [String] {
    text.runs.compactMap { run in
      let words = String(text[run.range].characters).trimmingCharacters(in: .whitespaces)
      guard !words.isEmpty else { return nil }
      if run.strikethroughStyle != nil {
        return "\(String(localized: "Your answer", table: "Player")): \(words)"
      }
      if run.backgroundColor != nil {
        return "\(String(localized: "Correct answer", table: "Player")): \(words)"
      }
      return nil
    }
  }

  nonisolated static func spoken(_ answer: String, missing: Bool = false) -> String {
    missing
      ? String(localized: "Missing: \(answer)", table: "DesignSystem")
      : String(localized: "Right answer: \(answer)", table: "DesignSystem")
  }
}

struct VerdictBarReason<Content: View>: View {
  var keepsAnswer = false
  @ViewBuilder let content: Content

  @Environment(\.verdictBarIsShort) private var isShort
  @Environment(\.verdictBarHasExplain) private var hasExplain

  var body: some View {
    if keepsAnswer || !(isShort && hasExplain) {
      content
        .typeStyle(.reading)
        .foregroundStyle(Color(.foreground))
        .lineLimit(nil)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, 8)
    }
  }
}

struct VerdictExplainRow: View {
  let action: () -> Void

  var body: some View {
    let title = Text(
      "Explain", tableName: "DesignSystem",
      comment:
        "A row under a checked answer that opens the full explanation of that answer.\nTitle of the panel that explains a checked answer in full."
    )

    VStack(spacing: 0) {
      Rectangle()
        .fill(Color(.foreground).opacity(0.1))
        .frame(height: 1)

      Button(action: action) {
        HStack {
          title
            .layoutPart(.label, text: title)
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)
          DisclosureChevron()
        }
        .frame(minHeight: 44)
        .layoutRow(.listGroup)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
    }
    .padding(.top, 12)
    .preference(key: VerdictExplainKey.self, value: true)
  }
}

struct AnswerDiffText: View {
  let text: AttributedString

  var body: some View {
    var sentence = text
    let marks = InlineMarks(
      underlining: text.runs.map { run in
        (String(text[run.range].characters), run.backgroundColor != nil)
      })
    sentence.backgroundColor = nil
    return Text(sentence)
      .textRenderer(
        ChangedChipsRenderer(changed: marks.underlines, tint: Color.success.opacity(0.15))
      )
  }
}

extension VerdictDiff {
  static func text(_ parts: [Part]) -> AttributedString {
    spaced(parts).reduce(into: AttributedString()) { line, part in
      var piece = AttributedString(part.text)

      switch part.kind {
      case .same:
        break
      case .wrong:
        piece.foregroundColor = .destructiveText
        piece.strikethroughStyle = .single
      case .right:
        piece.foregroundColor = .successText
        piece.backgroundColor = Color.success.opacity(0.15)
      }

      line += piece
    }
  }
}

struct VerdictExplainSheet<Content: View, Bar: View>: View {
  let close: () -> Void
  @ViewBuilder let content: Content
  @ViewBuilder let bar: Bar

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 24) {
          content
        }
        .taskColumn(alignment: .leading)
        .padding(.vertical, 8)
      }
      .navigationTitle(Text(VerdictExplain.title))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose(close)
      .bottomBar { bar }
    }
    .presentationDetents([.large])
    .zoonkSheet()
  }
}

enum VerdictExplain {
  static var title: LocalizedStringResource {
    LocalizedStringResource(
      "verdictExplainTitle", defaultValue: "Explain", table: "DesignSystem",
      comment:
        "A row under a checked answer that opens the full explanation of that answer.\nTitle of the panel that explains a checked answer in full."
    )
  }
}

struct VerdictExplainPane<Content: View>: View {
  let close: () -> Void
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 8) {
        Button(action: close) {
          Label {
            Text("Back", tableName: "DesignSystem")
          } icon: {
            Image(systemName: "chevron.left")
          }
        }
        .buttonStyle(.ghost.onEdge(.leading))
        .keyboardShortcut(.cancelAction)

        Spacer(minLength: 8)

        Text(VerdictExplain.title)
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(.mutedForeground)
          .lineLimit(1)
          .accessibilityHidden(true)
      }
      .taskColumn(alignment: .leading)
      .padding(.vertical, 8)

      ScrollView {
        VStack(alignment: .leading, spacing: 24) {
          content
        }
        .taskColumn(alignment: .leading)
        .padding(.vertical, 8)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(VerdictExplain.title))
  }
}

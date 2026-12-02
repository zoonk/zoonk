import SwiftUI

/// Main's `VerdictTone`: what a checked answer was, and the bottom bar's tint while it shows.
enum VerdictTone: Equatable, Sendable {
  case right
  case neutral
  case almost
  case wrong

  /// The verdict's word, in its tone's text color.
  var words: Color {
    switch self {
    case .right: .successText
    case .neutral: .mutedForeground
    case .almost: .warningText
    case .wrong: .destructiveText
    }
  }

  /// The verdict's mark and the band's top line.
  var ink: Color {
    switch self {
    case .right: .success
    case .neutral: .mutedForeground
    case .almost: .warning
    case .wrong: .destructive
    }
  }

  /// Main's tint: the tone mixed into the page, so what scrolls under the bar never shows through.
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

  /// The glyph inside the verdict's mark, and before an older panel's verdict.
  var symbol: String {
    switch self {
    case .right: "checkmark"
    case .neutral: "circle.fill"
    case .almost: "minus"
    case .wrong: "xmark"
    }
  }
}

/// What an answer did to the notebook.
enum VerdictSave: Equatable, Sendable {
  case fixed
  case saved
}

extension EnvironmentValues {
  @Entry var verdictTone = VerdictTone.neutral
  /// Main's `height < 36em`: a screen short for its text (a phone on its side, the largest text
  /// sizes) leaves the reason to Explain when the bar has its row.
  @Entry var verdictBarIsShort = false
  /// The verdict has its Explain row (`VerdictExplainRow`).
  @Entry fileprivate var verdictBarHasExplain = false
}

private struct VerdictExplainKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
  }
}

/// Main's `VerdictBar`: a check's verdict, for `bottomBar`'s band with the same tone. What the
/// learner reads to learn is its strongest line, the right answer on a miss, then one reason; the
/// verdict's word is a small label over them, since the bar's tint and rise already say the check
/// is done.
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

/// The verdict's line: its mark, the word, and what ends it (a count, a streak, the notebook's
/// mark).
struct VerdictBarHeader<End: View>: View {
  let word: Text
  @ViewBuilder var end: End

  @Environment(\.verdictTone) private var tone

  init(_ word: Text, @ViewBuilder end: () -> End = { EmptyView() }) {
    self.word = word
    self.end = end()
  }

  var body: some View {
    HStack(alignment: .center, spacing: 8) {
      VerdictBarMark(tone: tone)

      word
        .typeStyle(.verdictWord)
        .foregroundStyle(tone.words)
        .accessibilityAddTraits(.isHeader)
        .frame(maxWidth: .infinity, alignment: .leading)

      HStack(spacing: 6) {
        end
      }
      .typeStyle(.meta.weight(.medium))
      .foregroundStyle(.mutedForeground)
    }
  }
}

/// The tone's mark, main's 20pt disc with its glyph in the page's color. The bar's only mark.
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

/// A count at the line's end ("2 of 3"), in the data face.
struct VerdictBarCount: View {
  let right: Int
  let total: Int

  var body: some View {
    Text(
      "\(right) of \(total)", tableName: "DesignSystem",
      comment: "At a verdict's end: how many parts of a missed answer were right, as in 2 of 3"
    )
    .typeStyle(.data)
    .fixedSize()
  }
}

/// Right answers in a row, as a bolt and its number.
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

/// What the miss did to the notebook, as its mark and one word. Beside a long verdict the word gives
/// way and the glyph stays.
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
    Image(systemName: save == .fixed ? "checkmark" : "square.and.pencil")
  }

  private var word: Text {
    save == .fixed
      ? Text(
        "Fixed", tableName: "DesignSystem",
        comment: "One word at a verdict's end: this mistake is fixed and leaves the notebook.")
      : Text(
        "Saved", tableName: "DesignSystem",
        comment: "One word at a verdict's end: this miss was saved to the Mistakes notebook.")
  }

  private var name: Text {
    save == .fixed
      ? Text("Mistake fixed. It leaves your notebook.", tableName: "DesignSystem")
      : Text(
        "Saved to your mistakes", tableName: "DesignSystem",
        comment:
          "“your mistakes” is the learner's Mistakes notebook, in lowercase as in the English.")
  }
}

/// The bar's heaviest line, three lines at most and never shortened on a short screen, in plain
/// text: the right answer, or with `missing` the point a part-right answer left out. It takes no
/// mark of its own: the verdict's mark is the bar's only one. A sentence the learner wrote, built or
/// said shows where it went wrong (`VerdictDiff`), whole.
struct VerdictBarAnswer: View {
  let text: AttributedString
  /// What VoiceOver reads for the line, after "Right answer:" or "Missing:".
  let spoken: String
  var missing = false

  @Environment(\.legibilityWeight) private var legibility

  private var isDiff: Bool {
    text.runs.contains { $0.strikethroughStyle != nil || $0.backgroundColor != nil }
  }

  var body: some View {
    Text(text)
      .typeStyle(.verdictAnswer)
      .foregroundStyle(Color(.foreground))
      .lineLimit(isDiff ? nil : 3)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.top, 12)
      .accessibilityLabel(
        missing
          ? Text("Missing: \(spoken)", tableName: "DesignSystem")
          : Text("Right answer: \(spoken)", tableName: "DesignSystem"))
  }
}

/// One short reason in ink at reading size; everything longer is Explain's. A short screen leaves
/// it to Explain when the bar has its row.
struct VerdictBarReason<Content: View>: View {
  @ViewBuilder let content: Content

  @Environment(\.verdictBarIsShort) private var isShort
  @Environment(\.verdictBarHasExplain) private var hasExplain

  var body: some View {
    if !(isShort && hasExplain) {
      content
        .typeStyle(.reading)
        .foregroundStyle(Color(.foreground))
        .lineLimit(4)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, 8)
    }
  }
}

/// The verdict's one row, under a hairline, which opens everything the bar leaves out.
struct VerdictExplainRow: View {
  let action: () -> Void

  var body: some View {
    VStack(spacing: 0) {
      Rectangle()
        .fill(Color(.foreground).opacity(0.1))
        .frame(height: 1)

      Button(action: action) {
        HStack {
          Text(
            "Explain", tableName: "DesignSystem",
            comment: "A row under a checked answer that opens the full explanation of that answer."
          )
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .frame(maxWidth: .infinity, alignment: .leading)
          DisclosureChevron()
        }
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
    }
    .padding(.top, 12)
    .preference(key: VerdictExplainKey.self, value: true)
  }
}

/// A sentence the learner wrote, built or said, with their slip in it: what they wrote that isn't
/// right, struck in the miss tone, then what belongs there in the right tone.
enum VerdictDiff {
  struct Part: Equatable, Sendable {
    enum Kind: Equatable, Sendable {
      case same
      case wrong
      case right
    }

    let kind: Kind
    let text: String
  }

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

  /// The right sentence as VoiceOver reads it: the learner's slip said as what replaced it.
  static func spoken(_ parts: [Part]) -> String {
    spaced(parts.filter { $0.kind != .wrong }).map(\.text).joined()
  }

  /// A struck part and its fix side by side read as two words.
  private static func spaced(_ parts: [Part]) -> [Part] {
    parts.indices.flatMap { index -> [Part] in
      let part = parts[index]
      let next = index + 1 < parts.count ? parts[index + 1] : nil

      guard let next, part.kind != .same, next.kind != .same else { return [part] }
      return [part, Part(kind: .same, text: " ")]
    }
  }
}

/// Main's `VerdictExplainPanel`: everything a verdict leaves out of the bar, opened from its
/// Explain row. One column has it as a sheet at full height, with the task's own row of buttons as
/// its foot, so every control keeps its place; a spread has it on the trailing page
/// (`VerdictExplainPane`), where the bar itself stays in view.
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
      comment: "Title of the panel that explains a checked answer in full.")
  }
}

/// Explain on a spread's trailing page, under a way back to the task.
struct VerdictExplainPane<Content: View>: View {
  let close: () -> Void
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 8) {
        Button(action: close) {
          Label {
            Text("Back", tableName: "DesignSystem", comment: "Closes Explain beside the task")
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

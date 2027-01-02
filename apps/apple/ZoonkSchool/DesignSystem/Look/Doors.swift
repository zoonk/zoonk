import SwiftUI

/// Cards in a grid: two in a row on a phone, up to seven where there's room, and one when the words are
/// very large. Each keeps the width it has in a full row, so one alone never grows over it.
struct Doors<Content: View>: View {
  @ViewBuilder let content: Content

  @Environment(\.horizontalSizeClass) private var sizeClass
  @ScaledMetric(relativeTo: .subheadline) private var least = 144.0

  var body: some View {
    EvenGrid(across: 16, gap: sizeClass == .regular ? 16 : 8, least: least, columns: 1...7) {
      content
    }
    // One alone would be as wide as its row to VoiceOver and Voice Control, whose press lands beside it.
    .accessibilityElement(children: .contain)
  }
}

extension Doors {
  /// Two across in the middle, under a question that stands in the middle too.
  func centered() -> some View { frame(maxWidth: 400) }
}

/// One page to open, or one answer to a question, by its picture and its name.
struct Door: View {
  /// Black is something to do, and amber somebody who needs whoever is reading.
  struct Count {
    let value: Int
    var tone = CountMark.Tone.todo
    /// What they are, for VoiceOver.
    let label: String
  }

  /// How much of it somebody did, drawn while it's begun and not done.
  struct Progress {
    let share: Double
    /// What it is, for VoiceOver.
    let label: String
  }

  /// A few things to do one after another, each a dot.
  struct Steps {
    let done: Int
    let of: Int
  }

  let title: String
  let art: Art
  /// One small thing under its name.
  var line: String?
  /// What the line says stands in somebody's way.
  var warnsInLine = false
  var count: Count?
  /// Opens after a second step.
  var isLocked = false
  /// One of the answers somebody chose, where a question takes several.
  var isPicked = false
  var isDone = false
  /// Nobody wrote it yet: a line drawing.
  var isWritten = true
  var isBusy = false
  /// Its page is the web's, in the browser.
  var isOnWeb = false
  var progress: Progress?
  var steps: Steps?
  /// Nil can't be opened.
  let open: (() -> Void)?

  @Environment(\.horizontalSizeClass) private var sizeClass

  init(
    _ title: String, art: Art, line: String? = nil, warnsInLine: Bool = false,
    count: Count? = nil, isLocked: Bool = false, isPicked: Bool = false, isDone: Bool = false,
    isWritten: Bool = true, isBusy: Bool = false,
    isOnWeb: Bool = false, progress: Progress? = nil, steps: Steps? = nil,
    open: (() -> Void)?
  ) {
    self.title = title
    self.art = art
    self.line = line
    self.warnsInLine = warnsInLine
    self.count = count
    self.isLocked = isLocked
    self.isPicked = isPicked
    self.isDone = isDone
    self.isWritten = isWritten
    self.isBusy = isBusy
    self.isOnWeb = isOnWeb
    self.progress = progress
    self.steps = steps
    self.open = open
  }

  init(
    _ title: String, kind: PictureKind, line: String? = nil, warnsInLine: Bool = false,
    count: Count? = nil,
    isLocked: Bool = false, isPicked: Bool = false, isBusy: Bool = false,
    isOnWeb: Bool = false, open: (() -> Void)?
  ) {
    self.init(
      title, art: .kind(kind), line: line, warnsInLine: warnsInLine, count: count,
      isLocked: isLocked, isPicked: isPicked,
      isBusy: isBusy, isOnWeb: isOnWeb, open: open)
  }

  var body: some View {
    if let open {
      Button(action: open) { card }
        .buttonStyle(.press)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: words))
        .accessibilityAddTraits(
          isPicked ? [.isButton, .isSelected] : isOnWeb ? .isLink : .isButton
        )
        .accessibilityAction(.default, open)
    } else {
      card
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: words))
    }
  }

  private var card: some View {
    PictureCard(
      name: title, isQuiet: isDone, isSmall: sizeClass != .regular,
      ground: isPicked ? Color.success.opacity(0.15) : Color.muted.opacity(0.7)
    ) { side in
      // Together they're wider than another card's picture, so each can be read.
      ArtView(art: art, side: side, isWritten: isWritten, faceShares: [0.88, 0.68, 0.54])
        .frame(width: side)
    } corner: {
      corner
    } foot: {
      if let line {
        Text(verbatim: line)
          .typeStyle(.meta)
          .foregroundStyle(warnsInLine ? Color.warningText : .mutedForeground)
          .multilineTextAlignment(.center)
      }
    }
  }

  private var begun: Progress? { progress.flatMap { $0.share > 0 ? $0 : nil } }

  @ViewBuilder private var corner: some View {
    if isBusy {
      ProgressView().controlSize(.small)
    } else if isLocked {
      Image(systemName: "lock").typeStyle(.rowTitle).foregroundStyle(.mutedForeground)
    } else if isPicked || isDone {
      DoneMark().typeStyle(.rowTitle)
    } else if let steps {
      PathDots(done: steps.done, of: steps.of)
    } else if let begun {
      ShareRing(share: begun.share, size: 20)
    } else if let count, count.value > 0 {
      CountMark(count: count.value, tone: count.tone)
    } else if isOnWeb {
      OutsideMark().typeStyle(.smallButton).foregroundStyle(.faint)
    }
  }

  private var words: String {
    let mark: String? =
      if isLocked {
        String(
          localized: "Locked", table: "Look",
          comment: "Said by a screen reader after the name of a page that asks for a code first.")
      } else if isDone {
        String(
          localized: "Done", table: "Look",
          comment: "[completion-status] Said after the name of what's finished.")
      } else {
        steps.map { PathDots.words(done: $0.done, of: $0.of) } ?? begun?.label
          ?? count.flatMap { $0.value > 0 ? $0.label : nil }
      }
    return [title, line, mark].compactMap(\.self).joined(separator: ", ")
  }
}

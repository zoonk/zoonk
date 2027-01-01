import SwiftUI

/// Cards in a grid: two in a row on a phone, up to seven where there's room, and one when the words are
/// very large. Each keeps the width it has in a full row, so one alone never grows over it.
struct Doors<Content: View>: View {
  @ViewBuilder let content: Content

  @Environment(\.horizontalSizeClass) private var sizeClass
  @ScaledMetric(relativeTo: .subheadline) private var least = 144.0

  var body: some View {
    DoorGrid(gap: sizeClass == .regular ? 16 : 8, least: least) { content }
  }
}

/// A row of cards is as tall as its tallest, which a lazy grid's isn't.
private struct DoorGrid: Layout {
  let gap: CGFloat
  let least: CGFloat

  private static let across: CGFloat = 16

  private func columns(_ width: CGFloat) -> Int {
    let fit = Int((width + Self.across) / (least + Self.across))
    return min(7, max(1, fit))
  }

  private func heights(_ width: CGFloat, _ subviews: Subviews) -> (cell: CGFloat, rows: [CGFloat]) {
    let count = columns(width)
    let cell = (width - Self.across * CGFloat(count - 1)) / CGFloat(count)
    let heights = subviews.map {
      $0.sizeThatFits(ProposedViewSize(width: cell, height: nil)).height
    }
    return (
      cell,
      stride(from: 0, to: heights.count, by: count).map {
        heights[$0..<min($0 + count, heights.count)].max() ?? 0
      }
    )
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    let rows = heights(width, subviews).rows
    return CGSize(
      width: width, height: rows.reduce(0, +) + gap * CGFloat(max(0, rows.count - 1)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let count = columns(bounds.width)
    let (cell, rows) = heights(bounds.width, subviews)
    var top = bounds.minY

    for (row, height) in rows.enumerated() {
      for index in (row * count)..<min((row + 1) * count, subviews.count) {
        subviews[index].place(
          at: CGPoint(x: bounds.minX + CGFloat(index % count) * (cell + Self.across), y: top),
          proposal: ProposedViewSize(width: cell, height: height))
      }
      top += height + gap
    }
  }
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

  let title: String
  let art: Art
  /// One small thing under its name.
  var line: String?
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
  /// Nil can't be opened.
  let open: (() -> Void)?

  @Environment(\.horizontalSizeClass) private var sizeClass

  init(
    _ title: String, art: Art, line: String? = nil, count: Count? = nil, isLocked: Bool = false,
    isPicked: Bool = false, isDone: Bool = false, isWritten: Bool = true, isBusy: Bool = false,
    isOnWeb: Bool = false, progress: Progress? = nil, open: (() -> Void)?
  ) {
    self.title = title
    self.art = art
    self.line = line
    self.count = count
    self.isLocked = isLocked
    self.isPicked = isPicked
    self.isDone = isDone
    self.isWritten = isWritten
    self.isBusy = isBusy
    self.isOnWeb = isOnWeb
    self.progress = progress
    self.open = open
  }

  init(
    _ title: String, kind: PictureKind, line: String? = nil, count: Count? = nil,
    isLocked: Bool = false, isPicked: Bool = false, isBusy: Bool = false,
    isOnWeb: Bool = false, open: (() -> Void)?
  ) {
    self.init(
      title, art: .kind(kind), line: line, count: count, isLocked: isLocked, isPicked: isPicked,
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
      ArtView(art: art, side: side, isWritten: isWritten)
    } corner: {
      corner
    } foot: {
      if let line {
        Text(verbatim: line)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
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
    } else if let begun {
      ShareRing(share: begun.share, size: 20)
    } else if let count, count.value > 0 {
      CountMark(count: count.value, tone: count.tone)
    } else if isOnWeb {
      Image(systemName: "arrow.up.right").typeStyle(.smallButton).foregroundStyle(.faint)
    }
  }

  private var words: String {
    let mark: String? =
      if isLocked {
        String(
          localized: "Locked", table: "Look",
          comment: "Said by a screen reader after the name of a page that asks for a code first.")
      } else if isDone {
        String(localized: "Done", table: "Look", comment: "Said after the name of what's finished.")
      } else {
        begun?.label ?? count.flatMap { $0.value > 0 ? $0.label : nil }
      }
    return [title, line, mark].compactMap(\.self).joined(separator: ", ")
  }
}

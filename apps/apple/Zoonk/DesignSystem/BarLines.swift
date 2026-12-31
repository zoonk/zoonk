import SwiftUI

/// Compact bars give the main action the row with the bar's icons. Secondary labels take their
/// own lines above it when there are icons or more than two actions, but for a short one that asks
/// to stay beside it (`barBesideMain()`). Two labeled buttons can share the row while they fit. Wide bars wrap at the end, with the way back at the start.
/// Compact sheet footers without a way back put the primary action on top. A quiet action alone on
/// the first line (`quietAction()`) keeps its box to press but draws no edge, so its blank over and
/// under its words is all the room it needs: it rises by `quietLift`, the room over the lines, and
/// the line under it follows with no gap, its words close and even between the two.
struct BarLines<Content: View>: View {
  var spacing: CGFloat
  var isWide = false
  var isFooter = false
  var quietLift: CGFloat = 0
  @ViewBuilder let content: Content

  @Environment(\.displayScale) private var displayScale
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.barKeepsOnlyMain) private var showsOnlyMain

  var body: some View {
    if showsOnlyMain {
      Group(subviews: content) { subviews in
        let values = subviews.map(\.containerValues)
        let main =
          values.lastIndex(where: \.isBarMain)
          ?? values.lastIndex { !$0.isBarWayBack && !$0.isBarReplay && !$0.isBarAsk }
        if let main {
          subviews[main].frame(maxWidth: .infinity)
        }
      }
    } else {
      lines
    }
  }

  private var lines: some View {
    BarLinesLayout(
      spacing: spacing, isWide: isWide, stacks: isStacked, isFooter: isFooter,
      quietLift: quietLift, scale: displayScale
    ) {
      content
    }
    .layoutStacks(isStacked)
  }
}

struct BarLinesLayout: Layout {
  struct Slot: Equatable {
    var oneLine: CGFloat
    var isMain = false
    var isGlyph = false
    var isWayBack = false
    var ownLine = false
    var staysBeside = false
  }

  var spacing: CGFloat
  var isWide = false
  var stacks = false
  var isFooter = false
  var quietLift: CGFloat = 0
  var scale: CGFloat = 1

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width =
      proposal.width
      ?? Self.oneLineWidth(
        subviews.map { $0.sizeThatFits(.unspecified).width }, gap: spacing, scale: scale)
    let lines = lines(subviews, width: width)
    let heights = lineHeights(lines, subviews)
    let tucked = isQuietFirst(lines, subviews)
    return CGSize(
      width: width,
      height: heights.reduce(0, +) + spacing * CGFloat(max(heights.count - 1, 0))
        - (tucked ? quietLift + spacing : 0))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let lines = lines(subviews, width: bounds.width)
    let heights = lineHeights(lines, subviews)
    let tucked = isQuietFirst(lines, subviews)
    var y = bounds.minY - (tucked ? quietLift : 0)

    for (lineIndex, (placed, height)) in zip(lines, heights).enumerated() {
      var line = placed

      // On a wide bar the way back keeps the bar's start, away from the actions at its end.
      if isWide, line.count > 1, let back = line.first,
        subviews[back.0].containerValues.isBarWayBack
      {
        place(
          subviews[back.0], x: Self.onGrid(bounds.minX, scale: scale), y: y + height / 2, back.1)
        line.removeFirst()
      }

      let used = line.reduce(0) { $0 + $1.1 } + spacing * CGFloat(line.count - 1)
      var x = Self.onGrid(isWide ? bounds.maxX - used : bounds.minX, scale: scale)

      for (index, width) in line {
        if subviews[index][BarAskKey.self] {
          x = Self.onGrid(bounds.maxX - width, scale: scale)
        }
        place(subviews[index], x: x, y: y + height / 2, width)
        x += width + spacing
      }

      y += height + (tucked && lineIndex == 0 ? 0 : spacing)
    }
  }

  private func isQuietFirst(_ lines: [[(Int, CGFloat)]], _ subviews: Subviews) -> Bool {
    guard lines.count > 1, let first = lines.first, first.count == 1 else { return false }
    return subviews[first[0].0].containerValues.isBarQuiet
  }

  private func place(_ subview: LayoutSubview, x: CGFloat, y: CGFloat, _ width: CGFloat) {
    subview.place(
      at: CGPoint(x: x, y: y), anchor: .leading,
      proposal: ProposedViewSize(width: width, height: nil))
  }

  private func lines(_ subviews: Subviews, width: CGFloat) -> [[(Int, CGFloat)]] {
    let main =
      subviews.firstIndex { $0[BarMainActionKey.self] }
      ?? subviews.lastIndex { !isGlyph($0) }

    let slots = subviews.indices.map { index in
      let subview = subviews[index]
      return Slot(
        oneLine: subview.sizeThatFits(.unspecified).width,
        isMain: index == main, isGlyph: index != main && isGlyph(subview),
        isWayBack: subview.containerValues.isBarWayBack,
        ownLine: subview.containerValues.isBarQuiet || subview.containerValues.isBarOwnLine,
        staysBeside: subview.containerValues.isBarBesideMain
      )
    }

    return Self.lines(
      slots, width: width, gap: spacing, isWide: isWide, stacks: stacks, isFooter: isFooter,
      scale: scale)
  }

  private func isGlyph(_ subview: LayoutSubview) -> Bool {
    let values = subview.containerValues
    return values.isBarWayBack || values.isBarReplay || subview[BarAskKey.self]
  }

  private func lineHeights(_ lines: [[(Int, CGFloat)]], _ subviews: Subviews) -> [CGFloat] {
    lines.map { line in
      line.map { subviews[$0.0].sizeThatFits(ProposedViewSize(width: $0.1, height: nil)).height }
        .max() ?? 0
    }
  }

  /// What a row asks for inside another bar's line: every button at the width `lines` gives it, and
  /// the gaps between them.
  static func oneLineWidth(_ widths: [CGFloat], gap: CGFloat, scale: CGFloat = 1) -> CGFloat {
    widths.reduce(0) { $0 + onGrid($1, scale: scale, rule: .up) }
      + gap * CGFloat(max(widths.count - 1, 0))
  }

  /// Each line's buttons, as their indexes in `slots` and widths. Every width is whole pixels:
  /// drawing rounds each edge to the nearest pixel, and a label that loses a fraction of a point of
  /// its one-line width to that wraps.
  /// A quiet action on a narrow bar sends every action but the main one to its own full line above
  /// it, as onboarding's quiet Skip does over Continue (main's `OnboardingActions`).
  static func lines(
    _ slots: [Slot], width: CGFloat, gap: CGFloat, isWide: Bool = false, stacks: Bool = false,
    isFooter: Bool = false, scale: CGFloat = 1
  ) -> [[(Int, CGFloat)]] {
    let width = (width * scale).rounded(.down) / scale
    var slots = slots.map { slot in
      var slot = slot
      slot.oneLine = min((slot.oneLine * scale).rounded(.up) / scale, width)
      return slot
    }

    func after(_ index: Int) -> CGFloat {
      slots[(index + 1)...].prefix { $0.isGlyph }.reduce(0) { $0 + $1.oneLine + gap }
    }

    let glyphs = slots.filter(\.isGlyph)
    let keepsIcons = !isWide && !glyphs.isEmpty
    let hasWayBack = slots.contains(where: \.isWayBack)
    let stacksFooter = isFooter && !isWide && !hasWayBack
    let stacksEach = (stacks || stacksFooter) && !keepsIcons && !hasWayBack
    let splits =
      !isWide && (slots.count > 2 || keepsIcons || slots.contains(where: \.ownLine))

    let above =
      splits
      ? slots.indices.filter { !slots[$0].isMain && !slots[$0].isGlyph && !slots[$0].staysBeside }
      : []

    if keepsIcons, let main = slots.firstIndex(where: \.isMain) {
      let iconsWidth = glyphs.reduce(-gap) { $0 + $1.oneLine + gap }
      let available = width - iconsWidth - gap
      if stacks, glyphs.count > 1, iconsWidth <= width, available < slots[main].oneLine {
        let icons = slots.indices.filter { slots[$0].isGlyph }.map { ($0, slots[$0].oneLine) }
        return above.map { [($0, width)] } + [icons, [(main, width)]]
      }
      if available >= 44 {
        slots[main].oneLine = min(slots[main].oneLine, available)
      }
    }

    var lines = above.map { [$0] }
    var row: [[Int]] = []

    for index in slots.indices where !above.contains(index) {
      let slot = slots[index]
      let needed = slot.oneLine + (slot.isMain ? after(index) : 0)
      if let line = row.last,
        !stacksEach || slot.isGlyph,
        line.reduce(0, { $0 + slots[$1].oneLine + gap }) + needed <= width
      {
        row[row.count - 1].append(index)
      } else {
        row.append([index])
      }
    }

    lines += row

    if stacksFooter, let mainLine = lines.firstIndex(where: { $0.contains { slots[$0].isMain } }) {
      lines.insert(lines.remove(at: mainLine), at: 0)
    }

    return lines.map { line in
      let left = width - line.reduce(0) { $0 + slots[$1].oneLine } - gap * CGFloat(line.count - 1)
      let main = line.first { slots[$0].isMain }
      let growing = CGFloat(line.filter { !slots[$0].isGlyph }.count)

      return line.map { index in
        let slot = slots[index]
        let extra: CGFloat =
          if isWide || slot.isGlyph { 0 } else if let main { index == main ? left : 0 } else {
            onGrid(left / growing, scale: scale, rule: .down)
          }
        return (index, slot.oneLine + extra)
      }
    }
  }

  private static func onGrid(
    _ value: CGFloat, scale: CGFloat, rule: FloatingPointRoundingRule = .toNearestOrAwayFromZero
  ) -> CGFloat {
    (value * scale).rounded(rule) / scale
  }
}

private struct BarMainActionKey: LayoutValueKey {
  static let defaultValue = false
}

extension View {
  /// The bar's main action, for a bar where glyphs such as the buddy's ask follow it (`BarLines`).
  func barMainAction() -> some View {
    layoutValue(key: BarMainActionKey.self, value: true)
      .containerValue(\.isBarMain, true)
  }
}

extension View {
  /// A second action of a word or two, which shares the main one's row while they fit.
  func barBesideMain() -> some View {
    containerValue(\.isBarBesideMain, true)
  }
}

private struct BarAskKey: LayoutValueKey {
  static let defaultValue = false
}

extension View {
  /// The buddy's ask, the bar's last item: never its main action, and alone at the bar's end.
  func barAsk() -> some View {
    layoutValue(key: BarAskKey.self, value: true)
      .containerValue(\.isBarAsk, true)
  }
}

extension EnvironmentValues {
  /// Over the keyboard at an accessibility text size, a bar's stacked lines and its note would
  /// leave the field being typed in no room: the bar keeps only its main action until the keyboard
  /// goes, which a scroll does.
  var barKeepsOnlyMain: Bool { isKeyboardShown && stacksContent && !isInSheet }
}

extension ContainerValues {
  /// A bar's way back one screen (`StepBackButton`), which sends the bar's labeled answers to the line
  /// above (`BarLines`).
  @Entry var isBarWayBack = false

  /// A replay icon keeps its size in the same row as the main action.
  @Entry var isBarReplay = false

  @Entry var isBarMain = false
  @Entry var isBarAsk = false
  @Entry var isBarOwnLine = false
  @Entry var isBarBesideMain = false

  /// A quiet action (`quietAction()`), which draws no edge.
  @Entry var isBarQuiet = false
}

import SwiftUI

struct ChartsCanvas<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .contain)
  }
}

struct ChartsReadout: View {
  let text: String
  var style: Color = .primary
  var type: TypeStyle = .readout.weight(.medium)

  var body: some View {
    // Main's `ActivityReadout`: medium, where a page's readouts are semibold.
    Text(verbatim: text)
      .typeStyle(type)
      .foregroundStyle(style)
      .contentTransition(.numericText())
  }
}

/// A board's sum, as "3 + 4 = 7": each "+ part" and the "= total" wrap whole, and the total holds
/// its number's room from the start, so the line breaks the same before and after a check.
struct ChartsSum: View {
  struct Part {
    let text: String
    var style: Color = .primary
  }

  let parts: [Part]
  let total: String
  var totalStyle: Color = .primary
  /// The question asks for the total, so it's a "?" until the check.
  let hidesTotal: Bool
  var type: TypeStyle = .readout.weight(.medium)

  @ScaledMetric(relativeTo: .title2) private var space = 6.0

  var body: some View {
    FlowLayout(spacing: space, alignment: .firstTextBaseline, rowSpacing: 0) {
      ForEach(parts.indices, id: \.self) { index in
        HStack(alignment: .firstTextBaseline, spacing: space) {
          if index > 0 {
            ChartsReadout(text: "+", type: type)
          }
          ChartsReadout(text: parts[index].text, style: parts[index].style, type: type)
        }
      }

      HStack(alignment: .firstTextBaseline, spacing: space) {
        ChartsReadout(text: "=", type: type)
        ChartsAskedTotal(total: total, style: totalStyle, hides: hidesTotal, type: type)
      }
    }
  }
}

/// Main's asked total: the number's room, with "?" drawn in it until the check, so the number lands
/// without moving the line it ends.
struct ChartsAskedTotal: View {
  let total: String
  var style: Color = .primary
  let hides: Bool
  var type: TypeStyle = .readout.weight(.medium)

  var body: some View {
    ZStack(alignment: .leading) {
      ChartsReadout(text: total, style: style, type: type)
        .opacity(hides ? 0 : 1)
      ChartsReadout(text: "?", style: style, type: type)
        .opacity(hides ? 1 : 0)
    }
  }
}

struct ChartsChoiceStyle: ButtonStyle {
  enum State {
    case plain, selected, right, wrong
  }

  var state: State = .plain

  func makeBody(configuration: Configuration) -> some View {
    // Main's checked tile leads with its verdict's mark, so color is never the only cue.
    HStack(spacing: 6) {
      if let symbol {
        Image(systemName: symbol)
          .fontWeight(.semibold)
          .accessibilityHidden(true)
      }
      configuration.label
        .fixedSize(horizontal: false, vertical: true)
    }
    .typeStyle(.body.weight(state == .plain ? .regular : .medium).monospacedDigit())
    .foregroundStyle(foreground)
    .multilineTextAlignment(.center)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, minHeight: 44)
    .padding(.horizontal, 12)
    .answerSurface(tone, isPressed: configuration.isPressed)
    .gridChoicePick(state == .selected)
  }

  private var symbol: String? {
    switch state {
    case .right: "checkmark"
    case .wrong: "xmark"
    default: nil
    }
  }

  private var foreground: Color {
    switch state {
    case .right: .successText
    case .wrong: .destructiveText
    default: Color(.foreground)
    }
  }

  private var tone: AnswerTone {
    switch state {
    case .plain: .idle
    case .selected: .picked
    case .right: .right
    case .wrong: .wrong
    }
  }
}

extension View {
  /// VoiceOver adjusts it by swiping up and down; with a hardware keyboard it takes focus and moves
  /// with the arrows (a step) and Page Up/Down (ten).
  func chartsAdjustable(
    label: Text,
    value: String,
    isEnabled: Bool = true,
    drag: ((CGPoint) -> Void)? = nil,
    move: @escaping (_ steps: Int) -> Void
  ) -> some View {
    modifier(
      ChartsAdjustable(label: label, value: value, isEnabled: isEnabled, drag: drag, move: move))
  }
}

private struct ChartsAdjustable: ViewModifier {
  let label: Text
  let value: String
  let isEnabled: Bool
  let drag: ((CGPoint) -> Void)?
  let move: (Int) -> Void

  @FocusState private var isFocused: Bool

  func body(content: Content) -> some View {
    content
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(label)
      .accessibilityValue(Text(verbatim: value))
      .accessibilityAdjustableAction { direction in
        guard isEnabled else { return }
        switch direction {
        case .increment: move(1)
        case .decrement: move(-1)
        @unknown default: break
        }
      }
      .focusable(isEnabled, interactions: .edit)
      .focused($isFocused)
      .gesture(
        DragGesture(minimumDistance: 0, coordinateSpace: .named(ChartsPlot.space))
          .onChanged { value in
            if !isFocused { isFocused = true }
            drag?(value.location)
          }, isEnabled: isEnabled && drag != nil
      )
      .simultaneousGesture(
        DragGesture(minimumDistance: 0).onChanged { _ in
          if !isFocused { isFocused = true }
        }, isEnabled: isEnabled && drag == nil
      )
      .onKeyPress(keys: [.leftArrow, .rightArrow, .upArrow, .downArrow, .pageUp, .pageDown]) {
        press in
        guard isEnabled else { return .ignored }
        switch press.key {
        case .leftArrow, .downArrow: move(-1)
        case .rightArrow, .upArrow: move(1)
        case .pageDown: move(-10)
        default: move(10)
        }
        return .handled
      }
  }
}

enum ChartsPlot {
  static let space = "chartsPlot"
  static let maxTextSize = DynamicTypeSize.xxxLarge
  /// Main's room over a plot's top line, for a label drawn above a point near it.
  static let topRoom: CGFloat = 28
  /// How far iOS's slider thumb reaches past its center at either end of the track: a slider
  /// under a plot starts and ends this far outside it, so the thumb's center travels the plot.
  static let thumbOverhang: CGFloat = 19

  /// Main's formula chart's plot height: its least in a practice, where the task's controls and
  /// verdict share the screen; elsewhere it grows with the width, as `fitPlotHeight` does.
  static func height(width: CGFloat, compact: Bool) -> CGFloat {
    let (full, least, axes) = (168.0, 120.0, 52.0)
    let height = compact ? least : min(max((full * width / 448).rounded(), least), full)
    return height - axes
  }
}

/// Main's `ActivityPlotDot`: a filled dot ringed in the background, so it stands clear of the lines
/// it sits on.
struct ChartsDot: View {
  let fill: Color
  var ring = Color(.background)
  var radius: CGFloat = 6

  var body: some View {
    Circle()
      .fill(fill)
      .overlay { Circle().stroke(ring, lineWidth: 2.5) }
      .frame(width: radius * 2, height: radius * 2)
  }
}

/// A dot inside a 44-point target, so a finger can grab it without covering the mark and a swipe
/// elsewhere still scrolls the lesson.
struct ChartsHandle: View {
  static let radius = 10.0
  var isEnabled = true

  var body: some View {
    Circle()
      .fill(.primary)
      .overlay { Circle().strokeBorder(.background, lineWidth: 2) }
      .frame(width: Self.radius * 2, height: Self.radius * 2)
      .frame(width: 44, height: 44)
      // The halo says a finger can move it.
      .background(.primary.opacity(isEnabled ? 0.1 : 0), in: .circle)
      .contentShape(.circle)
      .opacity(isEnabled ? 1 : 0.6)
  }
}

/// Main's `ActivitySlider`: its name and reading over the system slider, filled in ink. It moves a
/// step at a time without the step marks iOS would draw, and once checked it keeps its colors, as
/// main's does, so the answer stays readable. Under a chart, its thumb's center travels the plot.
struct ChartsSlider<Scale: View>: View {
  let label: String
  let reading: String
  let value: Double
  let range: ClosedRange<Double>
  let step: Double
  let spokenValue: Text
  var isLocked = false
  /// The plot's start, from the canvas's leading edge, when the slider moves a chart's x.
  var plotStart: CGFloat?
  let onChange: (Double) -> Void
  @ViewBuilder var scale: Scale

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      AccessibilityStack(alignment: .firstTextBaseline, spacing: 12, stackedSpacing: 2) {
        Text(verbatim: label).typeStyle(.body.weight(.medium))
          .frame(maxWidth: .infinity, alignment: .leading)
        Text(verbatim: reading)
          .typeStyle(.body.weight(.semibold).monospacedDigit())
      }
      .accessibilityHidden(true)

      Slider(
        value: Binding(get: { value }, set: { move(to: $0) }), in: range
      ) {
        Text(verbatim: label)
      }
      .tint(Color(.primary))
      .padding(.leading, plotStart.map { max($0 - ChartsPlot.thumbOverhang, 0) } ?? 0)
      .allowsHitTesting(!isLocked)
      .accessibilityValue(spokenValue)
      .accessibilityAdjustableAction { direction in
        switch direction {
        case .increment: move(to: value + step)
        case .decrement: move(to: value - step)
        @unknown default: break
        }
      }

      scale
    }
  }

  private func move(to next: Double) {
    guard !isLocked else { return }
    let snapped = ChartsMath.snap(
      next, min: range.lowerBound, max: range.upperBound, step: step)
    if snapped != value { onChange(snapped) }
  }
}

/// A slider's ends, under its track, so every track in a card starts and ends on the same edges.
struct ChartsSliderScale: View {
  let min: String
  let max: String

  var body: some View {
    HStack {
      Text(verbatim: min)
      Spacer()
      Text(verbatim: max)
    }
    .typeStyle(.meta.monospacedDigit())
    .foregroundStyle(.mutedForeground)
    .accessibilityHidden(true)
  }
}

struct ChartsCaption: View {
  let text: String

  init(_ text: String) {
    self.text = text
  }

  var body: some View {
    Text(verbatim: text)
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
  }
}

extension View {
  /// A parent showing the chart again can override accessibilityHidden. The summary and the
  /// adjustable handles outside the plot already describe its marks.
  func chartsMarksHidden() -> some View {
    accessibilityRepresentation { EmptyView() }
  }
}

extension View {
  /// A plot places its labels by value in a frame that doesn't grow, so they stop growing at the
  /// largest standard size, where they still fit beside each other. The words and readouts around
  /// the plot keep growing.
  func chartsPlotText() -> some View {
    dynamicTypeSize(...ChartsPlot.maxTextSize)
  }
}

extension View {
  /// Outlines a chart label in the background color, as main does, so a line crossing it never
  /// cuts through its letters.
  func chartsLabelHalo() -> some View {
    textRenderer(ChartsLabelHalo())
  }
}

extension GraphicsContext {
  /// Draws a label on a Canvas with the halo `chartsLabelHalo()` gives text views.
  func drawChartsLabel(_ text: Text, at point: CGPoint) {
    drawChartsLabel(resolve(text), at: point)
  }

  func drawChartsLabel(_ label: ResolvedText, at point: CGPoint) {
    ChartsLabelHalo.draw(in: self) { $0.draw(label, at: point) }
  }
}

private struct ChartsLabelHalo: TextRenderer {
  private static let width: CGFloat = 2

  var displayPadding: EdgeInsets {
    EdgeInsets(top: Self.width, leading: Self.width, bottom: Self.width, trailing: Self.width)
  }

  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    Self.draw(in: context) { context in
      for line in layout {
        context.draw(line)
      }
    }
  }

  /// GraphicsContext can't stroke text, so the halo is the label drawn in the background color at
  /// twelve points around it, under the label itself.
  static func draw(in context: GraphicsContext, _ label: (inout GraphicsContext) -> Void) {
    for step in 0..<12 {
      let angle = Double(step) * .pi / 6
      var halo = context
      halo.addFilter(
        .shadow(
          color: Color(.background), radius: 0, x: cos(angle) * width,
          y: sin(angle) * width, options: .shadowOnly))
      label(&halo)
    }

    var text = context
    label(&text)
  }
}

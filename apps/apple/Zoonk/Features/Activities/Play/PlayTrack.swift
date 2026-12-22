import SwiftUI

/// What's played and what comes next, in order. It waits under the learner's hands, or runs under
/// a line that marks now when the part keeps time.
struct PlayTrack<Strip: View>: View {
  let moment: PlayMoment
  let layout: PlayStripLayout
  let width: Double
  /// Counts in over written music, whose clef sits where the count would run.
  var countsOver = false
  @ViewBuilder let strip: (_ offset: Double) -> Strip

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Group {
      if let timeline = moment.timeline {
        TimelineView(.animation) { _ in
          running(timeline, at: CACurrentMediaTime())
        }
      } else {
        PlayTrackPlace(
          offset: layout.resting(step: moment.step, in: width), content: strip
        )
        .animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: moment.step)
        .opacity(moment.stage == .paused ? 0.5 : 1)
      }
    }
    .frame(width: width, alignment: .leading)
    .frame(maxHeight: .infinity)
    .clipped()
    .environment(\.layoutDirection, .leftToRight)
    .accessibilityHidden(true)
    // The next part starts in its own place instead of sliding there.
    .id(moment.partIndex)
  }

  private func running(_ timeline: PlayTimeline, at now: Double) -> some View {
    let beat = timeline.beat(at: now, beats: layout.beats)
    let shown = reduceMotion ? beat.rounded(.down) : beat
    let line = PlayStripLayout.line(in: width)
    let offset = line - layout.place(of: shown, from: timeline.from)
    let pulse = 1 - (beat - beat.rounded(.down))

    return ZStack(alignment: .topLeading) {
      Capsule()
        .fill(Color(.foreground))
        .frame(width: 4 * (reduceMotion ? 1 : 1 + 0.6 * pulse))
        .frame(width: 8)
        .offset(x: line - 4)

      strip(offset)

      ForEach(timeline.clicks, id: \.self) { click in
        let x = layout.place(of: timeline.beat(at: click, beats: layout.beats), from: timeline.from)
        Circle()
          .fill(Color(.foreground))
          .frame(width: 16, height: 16)
          .frame(maxHeight: .infinity, alignment: countsOver ? .top : .center)
          .offset(x: x + offset - 8, y: countsOver ? 4 : 0)
      }
    }
  }
}

/// A tablet stands further away than a phone, so its strip is larger.
private enum PlayTrackSize {
  static let wide = 640.0
  static let larger = 1.4
}

/// Moves with its offset, so a strip that's drawn follows it as smoothly as one made of views.
private struct PlayTrackPlace<Content: View>: View, @MainActor Animatable {
  var offset: Double
  let content: (Double) -> Content

  var animatableData: Double {
    get { offset }
    set { offset = newValue }
  }

  var body: some View {
    // Only the strip's place moves: a step changes how it looks at once.
    content(offset)
      .transaction { $0.animation = nil }
  }
}

/// How a step's mark reads over written music: a check for each note heard, an open ring for each
/// one that wasn't, a dot for now.
extension GraphicsContext {
  func playMark(_ state: PlayStepState, at x: Double) {
    switch state {
    case .played(.heard):
      var check = Path()
      check.move(to: CGPoint(x: x - 7, y: 10))
      check.addLine(to: CGPoint(x: x - 2.5, y: 14.5))
      check.addLine(to: CGPoint(x: x + 7, y: 5))
      stroke(
        check, with: .color(.successText),
        style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
    case .now:
      fill(
        Path(ellipseIn: CGRect(x: x - 7, y: 4, width: 14, height: 14)),
        with: .color(Color(.foreground)))
    case .played(.missed), .played(.helped):
      stroke(
        Path(ellipseIn: CGRect(x: x - 7, y: 4, width: 14, height: 14)),
        with: .color(.mutedForeground.opacity(0.6)),
        style: StrokeStyle(lineWidth: 2, dash: [4, 3]))
    case .played, .ahead, .hidden:
      break
    }
  }
}

/// The coming steps by name, each as wide as it lasts.
struct BlockTrack: View {
  let moment: PlayMoment
  let width: Double

  @ScaledMetric(relativeTo: .title3) private var textScale = 1.0

  var body: some View {
    let isWide = width >= PlayTrackSize.wide
    let scale = textScale * (isWide ? PlayTrackSize.larger : 1)
    let steps = moment.steps
    let beats = steps.beats
    let shortest = steps.map(\.beats).min() ?? 1
    // The shortest step still fits its name, and a short part fills the row.
    let unit = max(
      60 * scale / shortest, min(128 * scale / shortest, width / max(beats.last ?? 1, 1)))
    let layout = PlayStripLayout(beats: beats, xs: beats.map { $0 * unit })
    let chips = PlacedChip.all(of: moment, on: layout)

    PlayTrack(moment: moment, layout: layout, width: width) { offset in
      StepChips(chips: chips)
        .typeStyle(isWide ? .pageTitle : .section)
        .padding(.vertical, 12)
        .offset(x: offset)
    }
    .frame(height: 80 * scale)
  }
}

/// A chip with all it draws, never an index: the next part can have fewer steps, and SwiftUI may
/// still update a view of the last one.
private struct PlacedChip: Identifiable, Equatable {
  let id: Int
  let name: String
  let state: PlayStepState
  let x: Double
  let width: Double
  let midi: Int?

  @MainActor
  static func all(of moment: PlayMoment, on layout: PlayStripLayout) -> [PlacedChip] {
    zip(moment.steps, moment.states).enumerated().compactMap { index, item in
      let (step, state) = item
      guard !step.isRest, state != .hidden else { return nil }
      return PlacedChip(
        id: index, name: step.name, state: state, x: layout.xs[index],
        width: layout.xs[index + 1] - layout.xs[index], midi: step.midis().first)
    }
  }
}

private struct StepChips: View {
  let chips: [PlacedChip]

  var body: some View {
    ZStack(alignment: .leading) {
      ForEach(chips) { chip in
        StepChip(name: chip.name, state: chip.state)
          .frame(width: chip.width - 6)
          .offset(x: chip.x + 3)
      }
    }
    .frame(width: 0, alignment: .leading)
  }
}

/// One line per string, the thinnest on top, and on it the fret to press: how guitar music is
/// written.
struct TabTrack: View {
  private static let markRoom = 24.0
  private static let inset = 20.0

  let moment: PlayMoment
  let strings: Int
  let width: Double

  @Environment(\.legibilityWeight) private var legibility
  @ScaledMetric(relativeTo: .title3) private var textScale = 1.0

  var body: some View {
    let part = moment.part
    let steps = part.sequence
    let beats = steps.beats
    let scale = min(textScale, 1.5) * (width >= PlayTrackSize.wide ? PlayTrackSize.larger : 1)
    let row = 24 * scale
    let unit = 44 * scale / min(1, steps.map(\.beats).min() ?? 1)
    let layout = PlayStripLayout(beats: beats, xs: beats.map { $0 * unit })
    let states = moment.states
    let first = Self.markRoom + 14 * scale
    let y = { (string: Int) in first + Double(strings - 1 - string) * row }
    let start = part.pickup.map { Double(part.beatsPerBar) - $0 } ?? 0
    let bars = beats.indices.filter {
      beats[$0] > 0
        && (beats[$0] + start).truncatingRemainder(dividingBy: Double(part.beatsPerBar)) == 0
    }

    PlayTrack(moment: moment, layout: layout, width: width, countsOver: true) { offset in
      Canvas { context, size in
        let faint = GraphicsContext.Shading.color(Color(.foreground).opacity(0.2))

        for string in 0..<strings {
          context.fill(
            Path(CGRect(x: 0, y: y(string) - 0.5, width: size.width, height: 1)), with: faint)
        }

        context.translateBy(x: offset, y: 0)

        for bar in bars {
          context.fill(
            Path(
              CGRect(
                x: layout.xs[bar], y: y(strings - 1), width: 1, height: Double(strings - 1) * row)),
            with: faint)
        }

        for (index, step) in steps.enumerated() where states[index] != .hidden {
          let x = layout.xs[index] + Self.inset
          guard x + offset > -40, x + offset < size.width + 40 else { continue }
          context.playMark(states[index], at: x)

          if case .frets(let presses) = step.position {
            for (string, press) in presses.enumerated() {
              if let press {
                draw(
                  press.fret, states[index], at: CGPoint(x: x, y: y(string)), scale: scale,
                  in: &context)
              }
            }
          }
        }
      }
    }
    .frame(height: y(0) + 14 * scale)
  }

  private func draw(
    _ fret: Int, _ state: PlayStepState, at point: CGPoint, scale: Double,
    in context: inout GraphicsContext
  ) {
    let isNow = state == .now
    let color: Color =
      switch state {
      case .now: Color(.background)
      case .played(.heard): .successText
      case .played: .mutedForeground
      case .ahead, .hidden: Color(.foreground)
      }
    let text = context.resolve(
      Text(verbatim: String(fret))
        .font(TypeStyle.drawn(18 * scale, .semibold, legibility: legibility))
        .foregroundStyle(color))
    let side = 24 * scale
    let across = max(side, text.measure(in: CGSize(width: 100, height: 100)).width + 8)
    context.fill(
      Path(
        roundedRect: CGRect(
          x: point.x - across / 2, y: point.y - side / 2, width: across, height: side),
        cornerRadius: side / 2),
      with: .color(isNow ? Color(.foreground) : .boxBackground))
    context.draw(text, at: point)
  }
}

/// The part as written music on one line, in any clef.
struct StaffTrack: View {
  private static let markRoom = 24.0

  let moment: PlayMoment
  let width: Double

  @State private var written = WrittenPart()

  var body: some View {
    let part = moment.part
    let space = width < PlayTrackSize.wide ? 11.6 : 16.0
    let drawing = written.drawing(of: part, space: space)
    let beats = part.sequence.beats
    let layout = PlayStripLayout(
      beats: beats, xs: (drawing.centers + [drawing.end]).map(Double.init))
    let states = moment.states
    // The staff with a ledger line or two on each side.
    let above = Self.markRoom + space * 3.5

    PlayTrack(moment: moment, layout: layout, width: width, countsOver: true) { offset in
      Canvas { context, size in
        context.translateBy(x: offset, y: 0)
        let shown = CGRect(
          x: -offset - 60, y: -1000, width: size.width + 120, height: 2000)

        for (index, state) in states.enumerated() where layout.xs.indices.contains(index) {
          context.playMark(state, at: layout.xs[index])
        }

        context.translateBy(x: 0, y: above)

        for item in drawing.items {
          let state = item.element.flatMap { written.step[$0] }.map { states[$0] }
          let color = Self.ink(state)

          switch item.mark {
          case .fill(let path) where path.boundingRect.intersects(shown):
            context.fill(path, with: .color(color))
          case .stroke(let path, let width) where path.boundingRect.intersects(shown):
            context.stroke(path, with: .color(color), lineWidth: width)
          default:
            break
          }
        }
      }
    }
    .frame(height: above + space * 7.5)
  }

  private static func ink(_ state: PlayStepState?) -> Color {
    switch state {
    case .played(.heard): .successText
    case .played(.rest), .now, .ahead, nil: Color(.foreground)
    case .played, .hidden: .mutedForeground.opacity(0.6)
    }
  }
}

/// The engraved line, kept while the part is on the screen.
@MainActor
private final class WrittenPart {
  private(set) var step: [NotationElementID: Int] = [:]
  private var kept: (part: PlayScore.Part, space: Double, drawing: NotationDrawing)?

  func drawing(of part: PlayScore.Part, space: Double) -> NotationDrawing {
    if let kept, kept.part == part, kept.space == space { return kept.drawing }

    let tune = ABCTune(notation: Self.repeated(part.abc ?? "", times: part.times))
    let drawing = NotationDrawing(line: tune, barWidth: space * 16, space: space)
    let elements = tune.bars.enumerated().flatMap { bar, content in
      content.elements.indices.map { NotationElementID(bar: bar, index: $0) }
    }
    step = Dictionary(uniqueKeysWithValues: zip(elements, 0...))
    kept = (part, space, drawing)
    return drawing
  }

  /// The part as many times as it's played, on one line.
  private static func repeated(_ abc: String, times: Int) -> String {
    var lines = abc.split(separator: "\n").map(String.init)
    guard let body = lines.popLast() else { return abc }
    let music = body.hasSuffix(" |]") ? String(body.dropLast(3)) : body
    let bars = Array(repeating: music, count: times).joined(separator: " | ")
    return (lines + ["\(bars) |]"]).joined(separator: "\n")
  }
}

/// The notes to sing as steps up and down, and the learner's own voice as a dot that meets them.
struct SungTrack: View {
  private static let shortest = 96.0
  /// Room above the highest note and under the lowest, to see how far off a voice is.
  private static let room = 3

  let moment: PlayMoment
  /// The learner's steady pitch now.
  let pitch: () -> Double?
  let size: CGSize

  @ScaledMetric(relativeTo: .title3) private var textScale = 1.0

  var body: some View {
    let isWide = size.width >= PlayTrackSize.wide
    let scale = textScale * (isWide ? PlayTrackSize.larger : 1)
    let steps = moment.steps
    let beats = steps.beats
    let unit = Self.shortest * scale / min(1, steps.map(\.beats).min() ?? 1)
    let layout = PlayStripLayout(beats: beats, xs: beats.map { $0 * unit })
    let midis = steps.flatMap { $0.midis() }
    let lowest = midis.min() ?? 0
    let span = Double(max(12, (midis.max() ?? 0) - lowest + Self.room * 2))
    let highest = Double(lowest - Self.room) + span
    let height = { (midi: Double) in
      min(max((highest - midi) / span, 0), 1) * size.height
    }
    let chips = PlacedChip.all(of: moment, on: layout)

    ZStack(alignment: .topLeading) {
      PlayTrack(moment: moment, layout: layout, width: size.width) { offset in
        ZStack(alignment: .topLeading) {
          ForEach(chips) { chip in
            StepChip(name: chip.name, state: chip.state)
              .typeStyle(isWide ? .pageTitle : .stepHeading.weight(.semibold))
              .frame(width: chip.width - 4, height: 40 * scale)
              .offset(x: chip.x + 2, y: height(Double(chip.midi ?? lowest)) - 20 * scale)
          }
        }
        .frame(width: 0, height: size.height, alignment: .topLeading)
        .offset(x: offset)
      }

      if moment.stage == .playing, !moment.isAlong, !moment.isSounding {
        let target = steps.indices.contains(moment.step) ? steps[moment.step].midis().first : nil
        let x =
          moment.timeline == nil
          ? layout.resting(step: moment.step, in: size.width) + layout.xs[moment.step]
            + Self.shortest * scale / 2
          : PlayStripLayout.line(in: size.width)

        TimelineView(.animation) { _ in
          if let sung = pitch() {
            let own = sung - Double(moment.transpose)
            // Any octave counts, so a low voice meets the same line as a high one.
            let near = own - 12 * ((own - Double(target ?? lowest)) / 12).rounded()
            Circle()
              .fill(Color(.foreground))
              .stroke(.boxBackground, lineWidth: 4)
              .frame(width: 24, height: 24)
              .position(x: x, y: height(near))
          }
        }
        .accessibilityHidden(true)
      }
    }
    .frame(width: size.width, height: size.height)
  }
}

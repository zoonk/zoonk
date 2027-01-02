import SwiftUI

extension ActivityRenderer {
  static let timeline = ActivityRenderer(
    template: "timeline", continuesAfterCheck: true,
    grade: TimelineFields.grade,
    explain: { (checked: ActivityChecked, fields: TimelineFields) in
      checked.isCorrect ? nil : AnyView(TimelineGaps(fields: fields))
    },
    // A question about the events waits until each is on the line.
    question: { fields, _, work in
      (work.value(TimelineCanvas.placedKey) ?? 0) < fields.events.count ? .filling : .ready
    },
    canvas: { context, fields in
      TimelineCanvas(fields: fields, context: context)
    }
  )
}

/// Events to place on a line, one at a time. One close enough goes to its real date and stays there;
/// another says which way to move.
private struct TimelineCanvas: View {
  static let placedKey = "placed"

  let fields: TimelineFields
  let context: ActivityCanvasContext

  @ActivityState(TimelineCanvas.placedKey) private var placed = 0
  @ActivityState("guess") private var guess: Int? = nil
  @State private var way: TimelineFields.Way?
  @State private var tries = 0

  private var done: Int {
    switch context.phase {
    case .answering: min(placed, fields.events.count)
    case .checked, .explore: fields.events.count
    }
  }

  private var active: TimelineFields.Event? {
    done < fields.events.count ? fields.events[done] : nil
  }

  private var middle: Int {
    TimelineScale.snapYear(
      Double(TimelineScale.index(fields.start) + TimelineScale.index(fields.end)) / 2,
      start: fields.start, end: fields.end)
  }

  private var items: [TimelineTrack.Item] {
    let isExploring = context.phase == .explore
    let anchors = fields.anchors.map {
      TimelineTrack.Item(id: "anchor-\($0.year)-\($0.label)", label: $0.label, year: $0.year)
    }
    let events = fields.events.prefix(done).map {
      TimelineTrack.Item(
        id: $0.id, label: $0.label, year: $0.year, state: isExploring ? .known : .right)
    }
    let waiting = active.map {
      TimelineTrack.Item(
        id: $0.id, label: $0.label, year: guess ?? middle, state: .moving(isWrong: way != nil))
    }
    return anchors + events + [waiting].compactMap(\.self)
  }

  private var said: ToolInBar.Said? {
    guard active != nil, let way else { return nil }
    var said = ToolInBar.Said(
      word: way == .later
        ? String(
          localized: "It happened later", table: "Activities",
          comment: "The learner placed an event too early on a timeline.")
        : String(
          localized: "It happened earlier", table: "Activities",
          comment: "The learner placed an event too late on a timeline."),
      line: nil)
    said.attempt = tries
    return said
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      TimelineTrack(
        fields: fields, items: items, showsHand: placed == 0 && guess == nil && way == nil
      ) { year in
        guess = year
        way = nil
      }
      // Around the track, so the room it gives its years grows no more than they do.
      .chartsPlotText()

      if context.phase == .explore {
        TimelineGaps(fields: fields)
      }
    }
    .practiceProgress(done, failed: tries > 0)
    .toolAction(
      active == nil
        ? nil
        : .init(
          title: LocalizedStringResource(
            "Put it here", table: "Activities",
            comment: "Drops an event where the learner moved it on a timeline."))
    ) { place() }
    .toolSaid(said)
  }

  private func place() {
    guard let active else { return }

    if let next = fields.way(from: guess ?? middle, to: active) {
      way = next
      tries += 1
      return
    }

    let isLast = done + 1 == fields.events.count
    announcePolitely(
      "\(LessonRichText.spoken(active.label)): \(fields.formatYear(active.year))")
    placed = done + 1
    guess = nil
    way = nil

    if isLast, case .interaction = context.check {
      context.complete(
        .timeline(fields.events.map { TimelineScale.Placement(id: $0.id, year: $0.year) }))
    }
  }
}

/// A line of years from its start down to its end, with what's known on it and the event the
/// learner moves.
private struct TimelineTrack: View {
  struct Item: Identifiable {
    enum State: Equatable {
      case known, right
      case moving(isWrong: Bool)
    }

    let id: String
    let label: String
    let year: Int
    var state = State.known

    var isMoving: Bool {
      if case .moving = state { true } else { false }
    }
  }

  let fields: TimelineFields
  let items: [Item]
  let showsHand: Bool
  let move: (Int) -> Void

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @ScaledMetric(relativeTo: .caption) private var labelsWidth = 68.0
  @State private var cardHeight: CGFloat = 52
  @State private var heldFrom: Int?

  private static let radius: CGFloat = 6
  private static let leastHeight: CGFloat = 320

  private var axisX: CGFloat { labelsWidth + 8 }
  private var cardLeft: CGFloat { axisX + 20 }
  private var gap: CGFloat { cardHeight + 12 }
  private var height: CGFloat {
    max(Self.leastHeight, gap * CGFloat(fields.anchors.count + fields.events.count + 1))
  }

  private var span: Double { Double(max(TimelineScale.yearsBetween(fields.start, fields.end), 1)) }

  private func y(_ year: Int) -> CGFloat {
    let share = Double(TimelineScale.yearsBetween(fields.start, year)) / span
    return gap / 2 + (height - gap) * share
  }

  var body: some View {
    let cards = TimelineScale.spread(
      items.map { y($0.year) }, gap: gap, top: gap / 2, bottom: height - gap / 2)

    ZStack(alignment: .topLeading) {
      drawing(cards: cards)
        .accessibilityHidden(true)

      GeometryReader { box in
        let width = box.size.width - cardLeft

        ForEach(Array(items.enumerated()), id: \.element.id) { index, item in
          card(item)
            .frame(width: width)
            .position(x: cardLeft + width / 2, y: cards[index])
            .zIndex(item.isMoving ? 1 : 0)
        }

        if showsHand, let index = items.firstIndex(where: \.isMoving) {
          ToolHand(through: [CGPoint(x: 0, y: -36), CGPoint(x: 0, y: 36)])
            .offset(x: box.size.width - 40, y: cards[index])
            .zIndex(2)
        }
      }
    }
    .frame(height: height)
    .animation(
      reduceMotion || heldFrom != nil ? nil : .snappy(duration: 0.3), value: items.map(\.year)
    )
    .background { widestCard }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "A timeline from \(fields.formatYear(fields.start)) to \(fields.formatYear(fields.end)).",
        tableName: "Activities", comment: "VoiceOver: the first and last year of a timeline"))
  }

  /// Every card has the room of the tallest, so a line of them never moves under a finger.
  private var widestCard: some View {
    ZStack {
      ForEach(fields.anchors.map(\.label) + fields.events.map(\.label), id: \.self) { label in
        cardWords(label: label, year: fields.start, state: .right)
      }
    }
    .padding(.leading, cardLeft)
    .fixedSize(horizontal: false, vertical: true)
    .hidden()
    .onGeometryChange(for: CGFloat.self, of: \.size.height) { cardHeight = $0 }
    .accessibilityHidden(true)
  }

  private func drawing(cards: [Double]) -> some View {
    ZStack(alignment: .topLeading) {
      ForEach(TimelineScale.ticks(start: fields.start, end: fields.end), id: \.self) { tick in
        Text(fields.formatYear(tick))
          .typeStyle(.meta.monospacedDigit())
          .foregroundStyle(.mutedForeground)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .frame(width: labelsWidth, alignment: .leading)
          .position(x: labelsWidth / 2, y: y(tick))
      }

      Canvas { context, _ in
        func line(_ from: CGPoint, _ to: CGPoint) -> Path {
          Path {
            $0.move(to: from)
            $0.addLine(to: to)
          }
        }
        context.stroke(
          line(CGPoint(x: axisX, y: y(fields.start)), CGPoint(x: axisX, y: y(fields.end))),
          with: .color(.vizGrid), lineWidth: 2)

        let known = items.filter { !$0.isMoving }.map(\.year).sorted()
        for (index, pair) in zip(known, known.dropFirst()).enumerated() {
          context.stroke(
            line(CGPoint(x: axisX, y: y(pair.0)), CGPoint(x: axisX, y: y(pair.1))),
            with: .color(index.isMultiple(of: 2) ? .vizHighlight : .vizSecondary),
            style: StrokeStyle(lineWidth: 4, lineCap: .round))
        }

        for (index, item) in items.enumerated() {
          let dot = y(item.year)
          context.stroke(
            line(
              CGPoint(x: axisX + Self.radius, y: dot), CGPoint(x: cardLeft, y: cards[index])),
            with: .color(item.isMoving ? .vizAccent : .vizGrid),
            style: StrokeStyle(lineWidth: 1.5, dash: item.isMoving ? [4, 3] : []))
          let circle = Path(
            ellipseIn: CGRect(
              x: axisX - Self.radius, y: dot - Self.radius, width: Self.radius * 2,
              height: Self.radius * 2))
          context.fill(circle, with: .color(item.isMoving ? .vizAccent : Color(.foreground)))
          context.stroke(circle, with: .color(Color(.background)), lineWidth: 2)
        }
      }
    }
  }

  @ViewBuilder
  private func card(_ item: Item) -> some View {
    let words = cardWords(label: item.label, year: item.year, state: item.state)

    if item.isMoving {
      words
        .contentShape(.rect)
        // Before the page's own scroll, which a finger on the card isn't asking for.
        .highPriorityGesture(drag(item))
        .chartsAdjustable(
          label: Text(verbatim: LessonRichText.spoken(item.label)),
          value: fields.formatYear(item.year)
        ) { steps in
          // Down the line is later, as an arrow down or a swipe up says.
          let step = TimelineScale.yearStep(start: fields.start, end: fields.end)
          move(clamped(TimelineScale.index(item.year) + steps * step))
        }
    } else {
      words
        .accessibilityElement(children: .combine)
        .accessibilityValue(
          item.state == .right
            ? Text(
              "Correct", tableName: "Player",
              comment: "[word-status] VoiceOver: a checked word in its right place")
            : Text(verbatim: ""))
    }
  }

  private func drag(_ item: Item) -> some Gesture {
    DragGesture(minimumDistance: 0, coordinateSpace: .global)
      .onChanged { value in
        let from = heldFrom ?? item.year
        heldFrom = from
        let change = value.translation.height / (height - gap)
        let step = TimelineScale.yearStep(start: fields.start, end: fields.end)
        let steps = (change * span / Double(step)).rounded()
        let next = clamped(TimelineScale.index(from) + Int(steps) * step)
        if next != item.year { move(next) }
      }
      .onEnded { _ in heldFrom = nil }
  }

  private func clamped(_ index: Int) -> Int {
    TimelineScale.year(
      min(max(index, TimelineScale.index(fields.start)), TimelineScale.index(fields.end)))
  }

  private func cardWords(label: String, year: Int, state: Item.State) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
    let isMoving = if case .moving = state { true } else { false }
    let line: Color? =
      switch state {
      case .known: nil
      case .right: .success
      case .moving(let isWrong): isWrong ? .destructive : .vizAccent
      }

    return HStack(spacing: 8) {
      VStack(alignment: .leading, spacing: 0) {
        Text(fields.formatYear(year))
          .typeStyle(.meta.weight(.semibold).monospacedDigit())
          .foregroundStyle(isMoving ? Color.vizAccentText : Color(.foreground))
        LessonRichText(label)
          .typeStyle(.body.weight(state == .known ? .regular : .medium))
          .fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      switch state {
      case .known: EmptyView()
      case .right:
        Image(systemName: "checkmark").foregroundStyle(.successText).accessibilityHidden(true)
      case .moving:
        Image(systemName: "line.3.horizontal").foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      }
    }
    .typeStyle(.body)
    .padding(.horizontal, 12)
    .padding(.vertical, 6)
    .frame(minHeight: 44)
    .background(
      (line == .success || line == .destructive ? line : nil)?.opacity(0.1) ?? .clear, in: shape
    )
    .background(.boxBackground, in: shape)
    .overlay {
      shape.strokeBorder(line ?? Color(.border), lineWidth: line == nil ? 1 : 2)
    }
  }
}

extension TimelineFields {
  func formatYear(_ year: Int) -> String {
    let (era, value) = TimelineScale.era(of: year, start: start)
    let number = value.formatted(.number.grouping(.never).locale(.appLanguage))

    switch era {
    case .bce:
      return String(
        localized: "\(number) BCE", table: "Activities")
    case .ce:
      return String(
        localized: "\(number) CE", table: "Activities")
    case .none:
      return number
    }
  }
}

/// The time between the real dates, under a timeline that's explored and in Explain.
private struct TimelineGaps: View {
  let fields: TimelineFields

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.locale) private var locale

  private var datedPairs: [(earlier: (String, Int), later: (String, Int))] {
    let dated =
      (fields.anchors.map { ($0.label, $0.year) } + fields.events.map { ($0.label, $0.year) })
      .sorted { $0.1 < $1.1 }

    return zip(dated, dated.dropFirst()).map { (earlier: $0, later: $1) }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      ForEach(Array(datedPairs.enumerated()), id: \.offset) { index, pair in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Circle()
            .fill(index.isMultiple(of: 2) ? Color.vizHighlight : Color.vizSecondary)
            .frame(width: 8, height: 8)
            .accessibilityHidden(true)

          let line = gap(from: pair.earlier, to: pair.later)
          RichInlineText(line)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: line.said))
        }
        .typeStyle(.body)
      }
    }
  }

  private func gap(from earlier: (String, Int), to later: (String, Int)) -> RichInline {
    let years = TimelineScale.yearsBetween(earlier.1, later.1)
    var distance = AttributedString(gapText(years))
    distance.font = TypeStyle.body.weight(.semibold).runFont(
      dynamicTypeSize, legibility: legibilityWeight)
    return RichInline(
      localized: LocalizedStringResource(
        "\(placeholder: .object) from \(placeholder: .object) (\(placeholder: .object)) to \(placeholder: .object) (\(placeholder: .object))",
        table: "Activities", locale: locale, comment: "The time between two dates of a timeline"),
      inserting: [
        RichInline(text: distance), LessonRichText.typeset(earlier.0),
        RichInline(text: AttributedString(fields.formatYear(earlier.1))),
        LessonRichText.typeset(later.0),
        RichInline(text: AttributedString(fields.formatYear(later.1))),
      ])
  }

  private func gapText(_ years: Int) -> String {
    let rounded = TimelineScale.roundedGap(years)

    return rounded == years
      ? String(
        localized: "\(years) years", table: "Activities",
        locale: .appLanguage, comment: "A number of years between two dates")
      : String(
        localized: "about \(rounded) years", table: "Activities",
        locale: .appLanguage, comment: "A rounded number of years between two dates")
  }
}

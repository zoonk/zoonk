import SwiftUI

extension ActivityRenderer {
  static let timeline = ActivityRenderer(
    template: "timeline",
    grade: TimelineFields.grade,
    explain: { (_: ActivityChecked, fields: TimelineFields) in
      AnyView(TimelineGaps(fields: fields))
    },
    canvas: { context, fields in
      TimelineCanvas(fields: fields, context: context)
    }
  )
}

private struct TimelineCanvas: View {
  let fields: TimelineFields
  let context: ActivityCanvasContext

  @ActivityState private var placements: [TimelineScale.Placement]
  @ActivityState("isRevealed") private var isRevealed = false

  init(fields: TimelineFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    _placements = ActivityState(
      wrappedValue: context.answer?.timelinePlacements ?? [], "placements")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var isExploring: Bool { context.phase == .explore }
  private var showsTruth: Bool { isRevealed || isChecked || isExploring }

  var body: some View {
    let unplaced = fields.events.filter { event in !placements.contains { $0.id == event.id } }

    VStack(alignment: .leading, spacing: 16) {
      ChartsCanvas {
        Group {
          if isExploring {
            TimelineTrack(fields: fields)
          } else {
            TimelineAxis(fields: fields, marks: marks, formatYear: formatYear)
          }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(axisDescription)
      }

      if !isExploring {
        VStack(spacing: 8) {
          ForEach(track) {
            item in
            eventRow(item)
          }
        }

        // Checked, what was under the line keeps its room, so the line and the page hold still.
        if let next = unplaced.first {
          let count = fields.events.count - unplaced.count
          Button {
            placements.append(
              TimelineScale.Placement(
                id: next.id,
                year: TimelineScale.snapYear(
                  Double(TimelineScale.index(fields.start) + TimelineScale.index(fields.end)) / 2,
                  start: fields.start, end: fields.end)))
            report()
          } label: {
            HStack {
              Label {
                LessonRichText(
                  String(
                    localized: "Place \(next.label) on the timeline", table: "Activities"))
              } icon: {
                Image(systemName: "plus")
              }
              .frame(maxWidth: .infinity, alignment: .leading)
              ActivityCaption(Text(verbatim: "\(count) / \(fields.events.count)"))
                .accessibilityHidden(true)
            }
          }
          .buttonStyle(ActivityTileStyle(mark: .plain))
          .accessibilityValue(
            Text("\(count) of \(fields.events.count) events placed", tableName: "Activities")
          )
          .opacity(isChecked ? 0 : 1)
          .disabled(isChecked)
          .accessibilityHidden(isChecked)
        }

        // Its room stays once the dates show, so a check moves nothing under it.
        if case .choice = context.check, unplaced.isEmpty {
          Button {
            isRevealed = true
          } label: {
            Text(
              "Show the real dates", tableName: "Activities")
          }
          .buttonStyle(.outline)
          .opacity(showsTruth ? 0 : 1)
          .disabled(showsTruth)
          .accessibilityHidden(showsTruth)
        }
      }

      // The learner's own reveal shows the gaps here; a check's are in Explain.
      if isRevealed || isExploring {
        TimelineGaps(fields: fields)
      }
    }
    .announcesStatus(isRevealed ? TimelineGaps(fields: fields).spoken : nil)
  }

  private var track: [TimelineFields.TrackEvent] {
    fields.trackEvents(placements: placements, answer: context.answer, isChecked: isChecked)
  }

  private func eventRow(_ item: TimelineFields.TrackEvent) -> some View {
    let event = item.event
    let guess = item.guess
    let mark: ActivityTileMark = item.isRight.map { $0 ? .right : .wrong } ?? .plain

    return VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .firstTextBaseline) {
        LessonRichText(event.label)
          .typeWeight(.medium)
        Spacer(minLength: 8)
        // The mark's room is kept before the check, so the label doesn't wrap again when it shows.
        Image(systemName: mark.symbol ?? "xmark")
          .foregroundStyle(mark == .right ? Color.success : Color.destructive)
          .opacity(mark.symbol == nil ? 0 : 1)
          .accessibilityHidden(item.isRight == nil)
          .accessibilityLabel(
            mark == .right
              ? Text(
                "Correct", tableName: "Player",
                comment: "[word-status] VoiceOver: a checked word in its right place")
              : Text("Incorrect", tableName: "Player"))
      }

      // The slider's room stays once the real year shows, so the row keeps its size.
      ZStack(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: 6) {
          Slider(
            value: Binding(
              get: { Double(TimelineScale.index(guess)) },
              set: {
                move(event.id, to: TimelineScale.snapYear($0, start: fields.start, end: fields.end))
              }),
            // Years snap in the binding rather than with a step, which would draw a tick per year
            // under the track.
            in: Double(TimelineScale.index(fields.start))...Double(TimelineScale.index(fields.end))
          ) {
            Text(verbatim: LessonRichText.spoken(event.label))
          }
          .chartsAdjustable(
            label: Text(verbatim: LessonRichText.spoken(event.label)), value: formatYear(guess),
            isEnabled: !showsTruth
          ) { steps in
            let step = TimelineScale.yearStep(start: fields.start, end: fields.end)
            let next = TimelineScale.year(TimelineScale.index(guess) + steps * step)
            move(event.id, to: min(fields.end, max(fields.start, next)))
          }

          ChartsSliderScale(
            min: formatYear(fields.start), max: formatYear(fields.end))

          HStack {
            adjustment(item, by: -1)
            Spacer()
            Text(formatYear(guess))
              .typeStyle(.body.weight(.semibold).monospaced())
              .accessibilityHidden(true)
            Spacer()
            adjustment(item, by: 1)
          }
        }
        .opacity(showsTruth ? 0 : 1)
        .disabled(showsTruth)
        .accessibilityHidden(showsTruth)

        if showsTruth {
          Group {
            if item.showsGuess {
              Text(
                "\(formatYear(event.year)). Your guess: \(formatYear(guess))",
                tableName: "Activities")
            } else {
              Text(verbatim: formatYear(event.year))
            }
          }
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
        }
      }
    }
    .padding(12)
    .background(background(mark), in: .rect(cornerRadius: Radius.xl))
    .accessibilityElement(children: showsTruth ? .combine : .contain)
  }

  private func adjustment(_ item: TimelineFields.TrackEvent, by amount: Int) -> some View {
    let year = TimelineScale.year(TimelineScale.index(item.guess) + amount)
    return Button {
      move(item.id, to: year)
    } label: {
      Image(systemName: amount < 0 ? "minus" : "plus").frame(width: 44, height: 44)
    }
    .accessibilityLabel(
      Text(verbatim: LessonRichText.spoken(item.event.label) + " · " + formatYear(year))
    )
    .disabled(year < fields.start || year > fields.end)
  }

  private func background(_ mark: ActivityTileMark) -> Color {
    switch mark {
    case .right: Color.success.opacity(0.1)
    case .wrong: Color.destructive.opacity(0.1)
    default: Color.boxBackground
    }
  }

  private func move(_ id: String, to year: Int) {
    guard !showsTruth, year >= fields.start, year <= fields.end,
      let index = placements.firstIndex(where: { $0.id == id })
    else {
      return
    }

    placements[index].year = year
    report()
  }

  private func report() {
    guard case .interaction = context.check else {
      return
    }

    context.setAnswer(
      placements.count == fields.events.count ? .timeline(placements) : nil)
  }

  private var marks: [TimelineAxis.Mark] {
    let anchors = fields.anchors.map {
      TimelineAxis.Mark(
        label: $0.label + " · " + formatYear($0.year), year: $0.year, guess: nil, kind: .anchor)
    }
    let events =
      isExploring
      ? fields.events.map {
        TimelineAxis.Mark(label: $0.label, year: $0.year, guess: nil, kind: .event)
      }
      : track.map { item in
        showsTruth
          ? TimelineAxis.Mark(
            label: item.event.label, year: item.event.year, guess: item.guess, kind: .event)
          : TimelineAxis.Mark(label: item.event.label, year: item.guess, guess: nil, kind: .guess)
      }

    return anchors + events
  }

  private var axisDescription: Text {
    let dated = marks.sorted { $0.year < $1.year }
      .map {
        $0.kind == .anchor
          ? LessonRichText.spoken($0.label)
          : "\(LessonRichText.spoken($0.label)): \(formatYear($0.year))"
      }
      .joined(separator: ". ")

    return Text(
      "A timeline from \(formatYear(fields.start)) to \(formatYear(fields.end)). \(dated).",
      tableName: "Activities", comment: "VoiceOver: a timeline's range, then each date on it")
  }

  private func formatYear(_ year: Int) -> String {
    fields.formatYear(year)
  }
}

/// Every date down the page, each on its card, with the time between them in color. The gaps under
/// it take the same colors.
private struct TimelineTrack: View {
  private struct Dated: Hashable {
    let label: String
    let year: Int
  }

  private static let leastHeight = 320.0
  /// Clear space between two cards, so each stays near its own date.
  private static let cardGap = 44.0
  private static let dot = 12.0

  @State private var tickWidth = 60.0
  @State private var cardHeights: [Int: CGFloat] = [:]

  let fields: TimelineFields

  private var dated: [Dated] {
    (fields.anchors.map { Dated(label: $0.label, year: $0.year) }
      + fields.events.map { Dated(label: $0.label, year: $0.year) })
      .sorted { $0.year < $1.year }
  }

  var body: some View {
    let dated = dated
    let gap = Double(cardHeights.values.max() ?? 0) + Self.cardGap
    let height = max(Self.leastHeight, gap * Double(dated.count + 1))
    // Half a card's room, so a card at either end sits level with its date.
    let inset = gap / 2
    let y = { (year: Int) in
      inset + (height - inset * 2) * Double(TimelineScale.yearsBetween(fields.start, year))
        / Double(max(TimelineScale.yearsBetween(fields.start, fields.end), 1))
    }
    let cards = TimelineScale.spread(
      dated.map { y($0.year) }, gap: gap, top: inset, bottom: height - inset)
    let axis = tickWidth + 12
    let cardLeft = axis + 20

    GeometryReader { place in
      ForEach(TimelineScale.ticks(start: fields.start, end: fields.end), id: \.self) { tick in
        Text(verbatim: fields.formatYear(tick))
          .typeStyle(.meta.monospacedDigit())
          .foregroundStyle(.mutedForeground)
          .fixedSize()
          .onGeometryChange(for: CGFloat.self) {
            $0.size.width
          } action: {
            tickWidth = max(tickWidth, $0)
          }
          .frame(width: tickWidth, alignment: .leading)
          .position(x: tickWidth / 2, y: y(tick))
      }
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)

      line(from: CGPoint(x: axis, y: y(fields.start)), to: CGPoint(x: axis, y: y(fields.end)))
        .stroke(.vizGrid, lineWidth: 2)

      ForEach(Array(zip(dated, dated.dropFirst()).enumerated()), id: \.offset) { index, pair in
        line(from: CGPoint(x: axis, y: y(pair.0.year)), to: CGPoint(x: axis, y: y(pair.1.year)))
          .stroke(TimelineGaps.color(index), style: StrokeStyle(lineWidth: 4, lineCap: .round))
      }

      ForEach(Array(dated.enumerated()), id: \.offset) { index, date in
        line(
          from: CGPoint(x: axis, y: y(date.year)), to: CGPoint(x: cardLeft, y: cards[index])
        )
        .stroke(.vizGrid, lineWidth: 1.5)

        Circle()
          .fill(Color(.foreground))
          .stroke(Color(.background), lineWidth: 3)
          .frame(width: Self.dot, height: Self.dot)
          .position(x: axis, y: y(date.year))

        card(date)
          .onGeometryChange(for: CGFloat.self) {
            $0.size.height
          } action: {
            cardHeights[index] = $0
          }
          .frame(width: max(place.size.width - cardLeft, 0))
          .position(x: (cardLeft + place.size.width) / 2, y: cards[index])
      }
    }
    .frame(height: height)
  }

  private func line(from: CGPoint, to: CGPoint) -> Path {
    Path {
      $0.move(to: from)
      $0.addLine(to: to)
    }
  }

  private func card(_ date: Dated) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(verbatim: fields.formatYear(date.year))
        .typeStyle(.meta.weight(.semibold).monospacedDigit())
      LessonRichText(date.label).typeStyle(.body)
    }
    .foregroundStyle(Color(.foreground))
    .padding(.horizontal, 12)
    .padding(.vertical, 6)
    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    .activityBox()
    .fixedSize(horizontal: false, vertical: true)
  }
}

private struct TimelineAxis: View {
  struct Mark: Hashable {
    enum Kind {
      case anchor, guess, event
    }

    let label: String
    let year: Int
    let guess: Int?
    let kind: Kind
  }

  let fields: TimelineFields
  let marks: [Mark]
  let formatYear: (Int) -> String

  @ScaledMetric(relativeTo: .caption) private var rowHeight = 22.0

  var body: some View {
    let sorted = marks.sorted { $0.year < $1.year }

    Canvas { context, size in
      let inset = 12.0
      let width = size.width - inset * 2
      let axisY = rowHeight + 4
      let x = { (year: Int) in
        inset + width * Double(TimelineScale.yearsBetween(fields.start, year))
          / Double(max(TimelineScale.yearsBetween(fields.start, fields.end), 1))
      }

      context.stroke(
        Path {
          $0.move(to: CGPoint(x: inset, y: axisY))
          $0.addLine(to: CGPoint(x: inset + width, y: axisY))
        },
        with: .color(Color.border), lineWidth: 2)

      // Both ends always show; a tick between them shows only where its year fits beside the
      // others, so a narrow axis (a phone, a pane of the open iPhone Duo) never overlaps them.
      let ticks = TimelineScale.ticks(start: fields.start, end: fields.end).map { tick in
        let label = context.resolve(
          Text(formatYear(tick)).font(TypeStyle.small.monospaced().font(in: context.environment))
            .foregroundStyle(.mutedForeground))
        let labelWidth = label.measure(in: size).width
        let anchor = ChartsAxis.anchor(
          at: x(tick), plotWidth: size.width, labelWidth: labelWidth)
        let minX = x(tick) - labelWidth * anchor.x
        return (label: label, tick: tick, anchor: anchor, span: minX...(minX + labelWidth + 8))
      }
      var shown = [ticks.first, ticks.count > 1 ? ticks.last : nil].compactMap { $0 }

      for tick in ticks.dropFirst().dropLast()
      where !shown.contains(where: { $0.span.overlaps(tick.span) }) {
        shown.append(tick)
      }

      for tick in shown {
        context.draw(tick.label, at: CGPoint(x: x(tick.tick), y: 0), anchor: tick.anchor)
      }

      for (index, mark) in sorted.enumerated() {
        let y = axisY + rowHeight * Double(index + 1)
        let color: Color =
          mark.kind == .anchor ? .mutedForeground : mark.kind == .guess ? .primary : .success

        if let guess = mark.guess, guess != mark.year {
          context.stroke(
            Path {
              $0.move(to: CGPoint(x: x(guess), y: axisY))
              $0.addLine(to: CGPoint(x: x(mark.year), y: axisY))
            },
            with: .color(Color.primary.opacity(0.5)), lineWidth: 4)
          dot(context, at: CGPoint(x: x(guess), y: axisY), color: .primary, filled: false)
        }

        dot(
          context, at: CGPoint(x: x(mark.year), y: axisY), color: color, filled: mark.kind != .guess
        )
        context.stroke(
          Path {
            $0.move(to: CGPoint(x: x(mark.year), y: axisY + 5))
            $0.addLine(to: CGPoint(x: x(mark.year), y: y - 8))
          },
          with: .color(color.opacity(0.4)), lineWidth: 1)

        let anchor: UnitPoint =
          x(mark.year) < size.width / 3
          ? .leading : x(mark.year) > size.width * 2 / 3 ? .trailing : .center
        if let label = context.resolveSymbol(id: index) {
          context.draw(label, at: CGPoint(x: x(mark.year), y: y), anchor: anchor)
        }
      }
    } symbols: {
      ForEach(Array(sorted.enumerated()), id: \.offset) { index, mark in
        LessonRichText(mark.label)
          .typeStyle(.meta)
          .foregroundStyle(mark.kind == .anchor ? Color.mutedForeground : Color(.foreground))
          .fixedSize()
          .tag(index)
      }
    }
    .frame(height: rowHeight + 4 + rowHeight * Double(marks.count + 1) + 4)
  }

  private func dot(_ context: GraphicsContext, at point: CGPoint, color: Color, filled: Bool) {
    let rect = CGRect(x: point.x - 5, y: point.y - 5, width: 10, height: 10)

    if filled {
      context.fill(Path(ellipseIn: rect), with: .color(color))
    } else {
      context.stroke(Path(ellipseIn: rect), with: .color(color), lineWidth: 2)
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

/// The time between the real dates: under a timeline the learner revealed, and in Explain after a
/// check, which no longer writes them under the line.
private struct TimelineGaps: View {
  let fields: TimelineFields

  @Environment(\.locale) private var locale

  /// A gap's color, on the timeline and beside its words.
  static func color(_ index: Int) -> Color {
    index.isMultiple(of: 2) ? .vizHighlight : .vizSecondary
  }

  var spoken: String {
    datedPairs.map(spokenGap).joined(separator: ". ")
  }

  private var datedPairs: [(earlier: (String, Int), later: (String, Int))] {
    let dated =
      (fields.anchors.map { ($0.label, $0.year) } + fields.events.map { ($0.label, $0.year) })
      .sorted { $0.1 < $1.1 }

    return zip(dated, dated.dropFirst()).map { (earlier: $0, later: $1) }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(Array(datedPairs.enumerated()), id: \.offset) { index, pair in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Circle()
            .fill(Self.color(index))
            .frame(width: 10, height: 10)

          VStack(alignment: .leading, spacing: 4) {
            Text(verbatim: gapText(years(pair)).firstUppercased)
              .typeStyle(.body.weight(.semibold))

            // An event's label is a title, not a clause, so the two are side by side, never in a
            // sentence.
            FlowLayout(spacing: 6, alignment: .firstTextBaseline, rowSpacing: 2) {
              RichInlineText(event(pair.earlier))
              HStack(alignment: .firstTextBaseline, spacing: 6) {
                Image(systemName: "arrow.right").imageScale(.small)
                RichInlineText(event(pair.later))
              }
            }
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
          }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: spokenGap(pair)))
      }
    }
  }

  private func years(_ pair: (earlier: (String, Int), later: (String, Int))) -> Int {
    TimelineScale.yearsBetween(pair.earlier.1, pair.later.1)
  }

  private func event(_ dated: (String, Int)) -> RichInline {
    RichInline(
      localized: LocalizedStringResource(
        "\(placeholder: .object) (\(placeholder: .object))", table: "Activities", locale: locale,
        comment: "An event on a timeline, then its year"),
      inserting: [
        LessonRichText.typeset(dated.0),
        RichInline(text: AttributedString(fields.formatYear(dated.1))),
      ])
  }

  private func spokenGap(_ pair: (earlier: (String, Int), later: (String, Int))) -> String {
    String(
      localized:
        "\(gapText(years(pair))) from \(LessonRichText.spoken(pair.earlier.0)) (\(fields.formatYear(pair.earlier.1))) to \(LessonRichText.spoken(pair.later.0)) (\(fields.formatYear(pair.later.1)))",
      table: "Activities", comment: "The time between two dates of a timeline")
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

extension String {
  fileprivate var firstUppercased: String {
    prefix(1).uppercased(with: .appLanguage) + dropFirst()
  }
}

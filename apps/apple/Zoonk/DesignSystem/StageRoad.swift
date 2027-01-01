import SwiftUI

struct StudyRoad {
  enum Place: Hashable {
    case stage(Int)
    case closer(Int)
    case flag
  }

  struct Mark: Identifiable {
    let id: Place
    let title: String
    var call = false
    var done = false
    /// Done without a lesson studied, since the learner already knew it.
    var known = false
    var actionable = true

    var name: String {
      switch id {
      case .stage(let number):
        [PathStage.name(number), title].filter { !$0.isEmpty }.joined(separator: ", ")
      case .closer(let number):
        [PathStage.name(number), call ? LearnKind.conversation.name : LearnKind.challenge.name]
          .joined(separator: ", ")
      case .flag: title
      }
    }
  }

  let marks: [Mark]
  let current: Place
  let buddy: BuddyLook
  var days: String?
  /// How much of the goal is done, where the screen doesn't say it itself.
  var percent: String?
  var continues = false
}

struct StageRoad: View {
  let road: StudyRoad
  var selected: Int?
  var open: ((StudyRoad.Place) -> Void)?
  var arrival: Arrival?

  private var selection: StudyRoad.Place? {
    let place = selected.map(StudyRoad.Place.stage)
    return place == road.current ? nil : place
  }

  struct Arrival {
    let from: Int
    let progress: Double
    var landed: Double?
  }

  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.dynamicTypeSize) private var size
  @Environment(\.listRowGutter) private var gutter
  @ScaledMetric(relativeTo: .callout) private var diameter: CGFloat = 44

  private var side: CGFloat { min(58, max(arrival == nil ? 44 : 54, diameter)) }
  private var buddyHeight: CGFloat { arrival == nil ? 84 : 144 }
  private var axis: CGFloat {
    let buddy = BuddyFigure.size(of: road.buddy, height: buddyHeight)
    return max(100, buddy.height + side / 2 + (arrival == nil ? 8 : 44))
  }

  var body: some View {
    GeometryReader { proxy in
      let layout = RoadLayout(
        width: proxy.size.width, side: side, gutter: gutter, road: road, selected: selection,
        arrival: arrival)

      ZStack(alignment: .topLeading) {
        line(layout)
        ForEach(road.marks.enumerated(), id: \.element.id) { index, mark in
          let x = layout.x(index)
          if mark.id != .flag, x >= side / 2, x <= layout.last {
            target(mark, here: layout.here == mark.id) {
              RoadMark(
                mark: mark, side: side, here: layout.here == mark.id,
                selected: selection == mark.id,
                done: mark.done && layout.here != mark.id)
            }
            .scaleEffect(landingScale(mark))
            .opacity(
              arrival == nil || arrival?.progress == 1 || road.current == mark.id
                ? 1 : min(1, min(x - side / 2, layout.last - x) / 8)
            )
            .position(x: x, y: axis)
          }
        }
        if let flag = road.marks.last, flag.id == .flag {
          target(flag, here: road.current == .flag) {
            Image(systemName: "flag")
              .resizable().scaledToFit()
              .frame(width: side / 2, height: side / 2)
              .foregroundStyle(Color(.foreground))
          }
          .position(x: layout.flag, y: axis)
        }
        if let days = road.days {
          Text(verbatim: days)
            .typeStyle(.meta.weight(.semibold).monospacedDigit())
            .padding(.leading, 8)
            // It ends where the flag's drawing does, on the page's column.
            .padding(.trailing, side / 4)
            .frame(
              width: min(layout.width, max(layout.width / 2, layout.flag + side / 2)),
              alignment: .trailing
            )
            .offset(y: axis + side / 2)
            .accessibilityHidden(true)
        }
        if let x = layout.buddy, x >= side / 2, x <= layout.width - side / 2 {
          BuddyFigure(
            look: road.buddy, height: buddyHeight,
            expression: .happy,
            reaction: arrival != nil && arrival?.progress != 1 ? ActReaction(act: .hop) : nil
          )
          .frame(width: 0, height: 0, alignment: .bottom)
          .position(x: x, y: axis - layout.above)

          if let percent = road.percent {
            // The buddy says it, ahead or, where the page's edge is near, behind. The small corner is
            // toward who says it.
            let isBehind = layout.width - x < 116
            Text(verbatim: percent)
              .typeStyle(.verdictWord.weight(.semibold).monospacedDigit())
              .foregroundStyle(Color.successText)
              .dynamicTypeSize(...DynamicTypeSize.xxLarge)
              .padding(.horizontal, 10)
              .padding(.vertical, 5)
              .background(
                Color.success.opacity(0.15),
                in: UnevenRoundedRectangle(
                  topLeadingRadius: Radius.xl, bottomLeadingRadius: isBehind ? Radius.xl : 4,
                  bottomTrailingRadius: isBehind ? 4 : Radius.xl, topTrailingRadius: Radius.xl,
                  style: .continuous)
              )
              .fixedSize()
              .frame(width: 0, alignment: isBehind ? .trailing : .leading)
              .position(x: x + (isBehind ? -32 : 32), y: axis - layout.above - 49)
          }
        }
      }
      .frame(width: layout.width, height: proxy.size.height, alignment: .topLeading)
      .animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: selection)
    }
    .frame(height: axis + side / 2 + (road.days == nil ? 8 : TypeStyle.meta.rowHeight(size)))
  }

  private func landingScale(_ mark: StudyRoad.Mark) -> CGFloat {
    guard let arrival, let landed = arrival.landed, mark.id == .stage(arrival.from) else {
      return 1
    }
    return 1 + 0.15 * sin(.pi * landed)
  }

  @ViewBuilder private func target(
    _ mark: StudyRoad.Mark, here: Bool, @ViewBuilder content: () -> some View
  ) -> some View {
    if let open, mark.actionable {
      Button {
        open(mark.id)
      } label: {
        content()
          .frame(width: side, height: side)
          .contentShape(.rect)
          .accessibilityHidden(true)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(verbatim: mark.name))
      .accessibilityValue(Text(verbatim: value(mark, here: here)))
      .accessibilityRemoveTraits(selection == mark.id ? [] : .isSelected)
      .accessibilityAddTraits(selection == mark.id ? .isSelected : [])
    } else {
      content()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: mark.name))
        .accessibilityValue(Text(verbatim: value(mark, here: here)))
    }
  }

  private func value(_ mark: StudyRoad.Mark, here: Bool) -> String {
    if here {
      return String(
        localized: "You are here", table: "Plan", comment: "Spoken on the learner's current phase")
    }
    if mark.id == .flag { return road.days ?? "" }
    if mark.known { return String(localized: .passedOver) }
    return mark.done
      ? String(
        localized: "Done", table: "Plan",
        comment: "[completion-status] Spoken state of a lesson done")
      : ""
  }

  private func line(_ layout: RoadLayout) -> some View {
    let length = max(0, layout.end - layout.start)
    let last = road.marks.indices.last { layout.x($0) <= layout.last } ?? 0
    let reach = road.marks[last].id == layout.here ? side / 2 + 6 : side / 2 - 4
    // A place that comes close to the dots takes the first one's room.
    let meetsDots = layout.x(last) + reach > layout.end
    return Rectangle()
      .fill(.surface3)
      .frame(width: length, height: 3)
      .overlay(alignment: .leading) {
        Rectangle()
          .fill(.success)
          .frame(width: min(length, max(0, layout.blue - layout.start)))
      }
      .mask(alignment: .leading) {
        HStack(spacing: 0) {
          if layout.start == 0 {
            LinearGradient(colors: [.clear, .black], startPoint: .leading, endPoint: .trailing)
              .frame(width: min(length, 40))
          }
          Rectangle()
        }
      }
      .overlay(alignment: .trailing) {
        if layout.more {
          HStack(spacing: 7) {
            if !meetsDots { Circle().frame(width: 7, height: 7) }
            Circle().frame(width: 5, height: 5)
            Circle().frame(width: 4, height: 4)
          }
          .foregroundStyle(Color.studyTrack(contrast))
          .offset(x: layout.flag - side / 4 - 5 - layout.end)
        }
      }
      .position(x: layout.start + length / 2, y: axis)
      .accessibilityHidden(true)
  }
}

private struct RoadLayout {
  let width: CGFloat
  let step: CGFloat
  let origin: CGFloat
  let gap: Int?
  let space: CGFloat
  let flag: CGFloat
  let more: Bool
  let last: CGFloat
  let here: StudyRoad.Place?
  let buddy: CGFloat?
  let above: CGFloat
  let start: CGFloat
  let blue: CGFloat
  let end: CGFloat

  init(
    width: CGFloat, side: CGFloat, gutter: CGFloat, road: StudyRoad, selected: StudyRoad.Place?,
    arrival: StageRoad.Arrival?
  ) {
    self.width = width
    let marks = road.marks
    let current = marks.firstIndex { $0.id == road.current }
    let selectedIndex = marks.firstIndex { $0.id == selected }
    let first = gutter + (current == 0 || selectedIndex == 0 ? side : side - 8) / 2
    let edge = width - gutter - side / 4
    // A narrow phone still shows five places before the dots.
    let fifth = edge - 32 - side / 2
    let near = min(side + 22, max(side + 18, (fifth - first) / 4))
    let from = arrival.flatMap { arrival in marks.firstIndex { $0.id == .stage(arrival.from) } }
    let progress = CGFloat(arrival?.progress ?? 1)
    let gap: Int? = if case .stage = road.current { nil } else { current }
    self.gap = gap
    let starts = marks.first?.id == .stage(1)
    // On a page a plan that fits whole goes from the page's edge to the flag at the other.
    let isWhole = arrival == nil && starts && !road.continues
    // The buddy that arrived stands right beside the flag, not a place away.
    let beside: CGFloat? = arrival == nil && road.current == .flag ? side * 0.75 : nil
    let places = CGFloat(marks.count - (gap == nil || beside != nil ? 1 : 0))
    let step = isWhole ? max(near, (edge - first - (beside ?? 0)) / max(1, places)) : near
    self.step = step
    let focus = selectedIndex ?? (arrival?.landed != nil ? from : nil) ?? current ?? 0
    let space = beside ?? (gap == nil ? 0 : step * progress)
    self.space = space
    let mid =
      arrival == nil && width < 640
      ? min(width * 0.42, max(side / 2, width - step - side - 50)) : width / 2
    let center =
      gap == focus ? min(width * (width < 640 ? 0.42 : 0.5), width - step - side - 50) : mid
    let target = CGFloat(focus) * step + ((gap ?? focus) < focus ? space : 0)
    let source = CGFloat(from ?? focus) * step
    let length = CGFloat(marks.count - 1) * step + space
    var origin = center - (source + (target - source) * progress)
    // On a page the road never starts after the page's edge, nor ends before the flag's.
    if arrival == nil {
      if !road.continues { origin = max(origin, edge - length) }
      if starts { origin = min(origin, first) }
    }
    self.origin = origin
    let finish = origin + length
    more = road.continues || finish - step > edge - side
    flag = more ? edge : min(edge, finish)
    end = flag - (more ? side / 4 + 39 : 8)
    last = flag - (more ? 32 + side / 2 : side)
    start = starts ? max(0, origin) : 0
    here = progress < 1 ? nil : road.current
    let position: CGFloat? = current.map {
      origin + source + (CGFloat($0) * step - source) * progress
    }
    if road.current == .flag, !more, let position {
      buddy = position + (flag - side * 0.75 - position) * progress
    } else if let position, position <= last || arrival != nil {
      buddy = position
    } else {
      buddy = nil
    }
    blue =
      road.current == .flag && progress == 1
      ? flag : buddy ?? position ?? (marks.first?.done == true ? width : 0)
    above = side / 2 + 2 - (gap == nil ? 0 : (side / 2 + 3) * progress)
  }

  func x(_ index: Int) -> CGFloat {
    origin + CGFloat(index) * step + (gap.map { index >= $0 } == true ? space : 0)
  }
}

struct RoadMark: View {
  let mark: StudyRoad.Mark
  let side: CGFloat
  let here: Bool
  let selected: Bool
  let done: Bool

  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    // A stage ahead becomes the ring; one that's done keeps its check inside it.
    let isRing = selected && !done
    let known = done && mark.known
    let filled = here || (done && !known)
    let diameter = here || isRing ? side : side - 8
    Group {
      if case .stage(let number) = mark.id {
        Group {
          if known {
            Image(systemName: "forward.fill").font(.system(size: diameter * 0.36, weight: .bold))
          } else if done {
            Image(systemName: "checkmark").font(.system(size: diameter * 0.43, weight: .bold))
          } else {
            Text(verbatim: String(number))
              .typeStyle(
                (here || isRing ? TypeStyle.readoutTarget : .sectionTitle).monospacedDigit()
              )
              .lineLimit(1).minimumScaleFactor(0.3)
              .padding(.horizontal, diameter * 0.14)
          }
        }
        .foregroundStyle(
          filled ? .boxBackground : known ? .mutedForeground : Color(.foreground)
        )
        .frame(width: diameter, height: diameter)
        .background(filled ? Color.success : .boxBackground, in: .circle)
        .overlay {
          if !filled {
            Circle().strokeBorder(
              Color(.foreground).opacity(isRing || contrast == .increased ? 1 : 0.3),
              lineWidth: isRing ? 2 : 1)
          }
        }
        .background {
          if selected, done {
            Circle().fill(.boxBackground).strokeBorder(Color(.foreground), lineWidth: 2)
              .frame(width: side, height: side)
          }
        }
      } else {
        StudyCover.Art.activity(mark.call ? .conversation : .challenge)
          .mark(side: diameter)
          .opacity(done ? (contrast == .increased ? 0.6 : 0.4) : 1)
          .frame(width: diameter + 4, height: diameter + 4)
          .background(.boxBackground, in: .circle)
      }
    }
    .background {
      if here {
        Circle().fill(halo).padding(-6)
      }
    }
  }

  private var halo: Color {
    if case .closer = mark.id {
      return mark.call
        ? LearnKind.conversation.color.opacity(0.25) : Color(.trickster).opacity(0.25)
    }
    return .success.opacity(0.25)
  }
}

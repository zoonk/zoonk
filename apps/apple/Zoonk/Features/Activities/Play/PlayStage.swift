import SwiftUI

/// The one thing to read from across the table, as large as its stage allows.
struct PlayStepName: View {
  /// A letter's width in this face, for a long name to fit its line.
  private static let letter = 0.68

  let name: String
  let size: CGSize

  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    let fits = size.width / (Double(max(2, name.count)) * Self.letter)
    let points = max(min(size.height, 176, fits), 1)

    Text(withSigns: name)
      .font(TypeStyle.drawn(points, .semibold, legibility: legibility))
      .lineLimit(1)
      .fixedSize()
      .frame(height: points)
      .accessibilityHidden(true)
  }
}

/// The step's name, pale until its first note is due, with a light under it for each click of the
/// count: away from the notes that come.
private struct CountedStepName: View {
  private static let dot = 16.0

  let name: String
  let size: CGSize
  let timeline: PlayTimeline?

  /// How many clicks of a timeline's count have sounded; none once its first note is due.
  @State private var last: (clicks: Int?, timeline: PlayTimeline)?

  private var counted: Int? {
    guard let timeline else { return nil }
    guard let last, last.timeline == timeline else { return 0 }
    return last.clicks
  }

  var body: some View {
    let counted = counted

    PlayStepName(name: name, size: size)
      .opacity(counted == nil ? 1 : 0.3)
      .animation(.easeOut(duration: 0.15), value: counted == nil)
      .overlay(alignment: .bottom) {
        if let counted, let timeline {
          HStack(spacing: 10) {
            ForEach(timeline.clicks.indices, id: \.self) { click in
              Circle()
                .fill(Color(.foreground).opacity(click < counted ? 1 : 0.15))
                .frame(width: Self.dot, height: Self.dot)
            }
          }
          .fixedSize()
          .offset(y: Self.dot + 4)
          .accessibilityHidden(true)
        }
      }
      .environment(\.layoutDirection, .leftToRight)
      // The set skips its own ticks while the app sounds the count, so the lights keep the time.
      .task(id: timeline) {
        guard let timeline else { return }

        for (index, click) in timeline.clicks.enumerated() {
          guard await reach(click) else { return }
          last = (index + 1, timeline)
        }

        guard await reach(timeline.starts[timeline.from]) else { return }
        last = (nil, timeline)
      }
  }

  /// False once the count was cut short.
  private func reach(_ time: Double) async -> Bool {
    try? await Task.sleep(for: .seconds(max(time - CACurrentMediaTime(), 0)))
    return !Task.isCancelled
  }
}

/// The set under way, hands-free: tuning, humming, or the step to play with what comes next. It
/// never scrolls while both hands are busy.
struct PlayStage: View {
  let set: PlaySet

  @Environment(\.windowHeight) private var windowHeight

  var body: some View {
    let session = set.session
    let moment = session.moment
    // A phone lying on its side.
    let isShort = windowHeight > 0 && windowHeight < 512

    Group {
      if let tuning = session.tuning, let strings = session.score.instrument.drawing.strings {
        TunerStage(tuning: tuning, strings: strings)
          .modifier(StageMargins(isShort: isShort))
          .lonePage()
      } else if session.stage == .humming {
        HumStage(share: session.hummed)
          .modifier(StageMargins(isShort: isShort))
          .lonePage()
      } else if isShort {
        HStack(spacing: 24) {
          PlayStepStage(moment: moment, set: set, shows: .words)
          PlayStepStage(moment: moment, set: set, shows: .drawing)
        }
        .modifier(StageMargins(isShort: isShort))
      } else {
        PaneSplit(atHingeOnly: true) {
          PlayStepStage(moment: moment, set: set, shows: .words)
            .modifier(StageMargins())
        } secondary: {
          PlayStepStage(moment: moment, set: set, shows: .drawing)
            .modifier(StageMargins())
        } single: {
          PlayStepStage(moment: moment, set: set, shows: .all)
            .modifier(StageMargins())
        }
      }
    }
    .modifier(PlayAnnouncer(set: set))
  }
}

/// Inside each pane, since a split needs the whole width to find its two pages.
private struct StageMargins: ViewModifier {
  var isShort = false

  func body(content: Content) -> some View {
    content
      .padding(.vertical, isShort ? 8 : 20)
      .scenePadding(.horizontal)
      .frame(maxWidth: isShort ? .infinity : 896, maxHeight: .infinity)
      .frame(maxWidth: .infinity)
  }
}

extension PlayDrawing {
  var strings: [OpenString]? {
    switch self {
    case .frets(let strings), .string(let strings): strings
    default: nil
    }
  }
}

/// What to play now, where the hands go, and what comes next.
private struct PlayStepStage: View {
  enum Pages { case all, words, drawing }

  let moment: PlayMoment
  let set: PlaySet
  let shows: Pages

  var body: some View {
    if let shown = moment.shown, let position = shown.position {
      GeometryReader { proxy in
        let size = proxy.size
        let gap = min(max(size.height * 0.04, 12), 32)

        VStack(spacing: gap) {
          switch shows {
          case .all:
            let nameSize = CGSize(width: size.width, height: size.height * 0.2)

            if isBeside {
              HStack(spacing: gap) {
                CountedStepName(
                  name: shown.name,
                  size: CGSize(width: size.width * 0.45, height: nameSize.height),
                  timeline: moment.timeline
                )
                .frame(maxWidth: .infinity)
                drawing(position)
                  .frame(maxWidth: .infinity)
              }
              .frame(maxHeight: .infinity)
            } else {
              VStack(spacing: gap) {
                CountedStepName(name: shown.name, size: nameSize, timeline: moment.timeline)
                drawing(position)
              }
              .frame(maxHeight: .infinity)
            }

            strip(width: size.width)
          case .words:
            CountedStepName(
              name: shown.name,
              size: CGSize(width: size.width, height: size.height * 0.38),
              timeline: moment.timeline
            )
            .frame(maxHeight: .infinity)
            strip(width: size.width)
          case .drawing:
            drawing(position)
              .frame(maxHeight: .infinity)
          }
        }
        .frame(width: size.width, height: size.height)
      }
    }
  }

  /// A tall drawing stands beside its name.
  private var isBeside: Bool {
    if case .holes = set.score.instrument.drawing { true } else { false }
  }

  @ViewBuilder
  private func drawing(_ position: PlayPosition) -> some View {
    let drawing = set.score.instrument.drawing

    if drawing == .height {
      GeometryReader { proxy in
        SungTrack(
          moment: moment, isLit: set.session.hint != nil, pitch: { set.pitch }, size: proxy.size)
      }
    } else {
      InstrumentPosition(
        drawing: drawing, position: position, positions: moment.steps.compactMap(\.position),
        hint: set.session.hint
      )
    }
  }

  @ViewBuilder
  private func strip(width: Double) -> some View {
    switch (moment.part.view, set.score.instrument.drawing) {
    case (_, .height):
      EmptyView()
    case (.tab?, .frets(let strings)):
      TabTrack(moment: moment, strings: strings.count, width: width)
    case (.staff?, _) where moment.part.abc != nil:
      StaffTrack(moment: moment, width: width)
    default:
      BlockTrack(moment: moment, width: width)
    }
  }
}

/// One string at a time: which to pluck, which way its sound must go, and how near it is.
private struct TunerStage: View {
  /// What to do with the peg, once the string has settled enough to say.
  private enum Turn: CaseIterable {
    case done, tighten, loosen

    init?(_ tuning: PlayTuning) {
      switch tuning.direction {
      case _ where tuning.isInTune: self = .done
      case .higher: self = .tighten
      case .lower: self = .loosen
      case nil: return nil
      }
    }

    var symbol: String {
      switch self {
      case .done: "checkmark"
      case .tighten: "arrow.up"
      case .loosen: "arrow.down"
      }
    }
  }

  private static let widest = 120.0

  let tuning: PlayTuning
  let strings: [PlayDrawing.OpenString]

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @ScaledMetric(relativeTo: .title3) private var markSize = 48.0

  var body: some View {
    GeometryReader { proxy in
      let size = proxy.size
      let turn = Turn(tuning)

      // A phone on its side has no height for all of it, one above the other.
      if size.height < 360, size.width > size.height {
        HStack(spacing: 32) {
          askedString(turn)
          VStack(spacing: 12) {
            heading(turn)
            meter
            row
          }
          .frame(maxWidth: .infinity)
        }
        .frame(width: size.width, height: size.height)
      } else {
        VStack(spacing: 24) {
          heading(turn)
          askedString(turn)
          meter.frame(maxWidth: 672)
          row.frame(maxWidth: 672)
        }
        .frame(width: size.width, height: size.height)
      }
    }
    .accessibilityHidden(true)
  }

  /// In the room of the longest title, so nothing under it moves when one takes a second line.
  private func heading(_ turn: Turn?) -> some View {
    ZStack(alignment: .top) {
      ForEach(Turn.allCases, id: \.self) { each in
        Text(title(each))
          .opacity(each == turn ?? .done ? 1 : 0)
      }
    }
    .typeStyle(.pageTitle)
    .multilineTextAlignment(.center)
  }

  /// The string's name, which way to turn its peg once it settles, and beside them which one to
  /// pluck.
  private func askedString(_ turn: Turn?) -> some View {
    GeometryReader { proxy in
      let size = proxy.size
      let largestMark = min(size.width * 0.28, 144)
      let drawing = min(size.width * 0.44, size.height * 0.8, 320)

      HStack(spacing: 0) {
        VStack(spacing: 4) {
          Color.clear.overlay(alignment: .bottom) {
            if let turn, turn != .loosen { mark(turn, largest: largestMark) }
          }
          PlayStepName(
            name: MusicLabels.stringName(strings[tuning.current].written),
            size: CGSize(width: size.width / 2 - 24, height: size.height * 0.4))
          Color.clear.overlay(alignment: .top) {
            if turn == .loosen { mark(.loosen, largest: largestMark) }
          }
        }
        .frame(maxWidth: .infinity)

        stringToPluck
          .frame(width: drawing, height: drawing)
          .frame(maxWidth: .infinity)
      }
      .frame(width: size.width, height: size.height)
    }
  }

  private func title(_ turn: Turn) -> LocalizedStringResource {
    switch turn {
    case .tighten:
      LocalizedStringResource(
        "Tighten the string", table: "ActivitiesPlay",
        comment: "The title while a string sounds too low: turn its peg to make it tighter.")
    case .loosen:
      LocalizedStringResource(
        "Loosen the string", table: "ActivitiesPlay",
        comment: "The title while a string sounds too high: turn its peg to make it looser.")
    case .done:
      LocalizedStringResource(
        "Tune each string", table: "ActivitiesPlay",
        comment: "Over the tuner, before playing an instrument with strings.")
    }
  }

  private func mark(_ turn: Turn, largest: Double) -> some View {
    Image(systemName: turn.symbol)
      .resizable()
      .scaledToFit()
      .fontWeight(.semibold)
      .foregroundStyle(turn == .done ? .successText : Color(.foreground))
      .frame(maxWidth: largest, maxHeight: largest)
  }

  /// The strings as they lie on the neck, with an open ring on the one to pluck.
  private var stringToPluck: some View {
    let box = 160.0
    let widths = strings.widths
    let gap = box / Double(strings.count)

    return InstrumentDrawing(width: box, height: box) { pen in
      for (index, string) in strings.enumerated() {
        let y = box - gap * (Double(index) + 0.5)
        let isCurrent = index == tuning.current

        pen.text(
          MusicLabels.stringName(string.written), at: CGPoint(x: 16, y: y), size: 18,
          weight: isCurrent ? .semibold : .regular,
          color: isCurrent ? InstrumentPen.ink : .mutedForeground)
        pen.line(
          from: CGPoint(x: 58, y: y), to: CGPoint(x: 156, y: y), width: widths[index],
          color: InstrumentPen.ink.opacity(isCurrent ? 1 : 0.25))

        if isCurrent {
          pen.context.stroke(
            pen.circle(CGPoint(x: 46, y: y), radius: 8), with: .color(InstrumentPen.ink),
            lineWidth: 4)
        }
      }
    }
  }

  private var meter: some View {
    GeometryReader { proxy in
      let width = proxy.size.width
      let zone = max(width * tuning.toleranceCents / Self.widest, 40)

      ZStack {
        Capsule().fill(.surface3).frame(height: 6)
        RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
          .fill(.success.opacity(0.15))
          .strokeBorder(.success, lineWidth: 2)
          .frame(width: zone)

        if let cents = tuning.cents {
          let share = min(max(Double(cents) / Self.widest, -1), 1)
          Capsule()
            .fill(Color(.foreground))
            .frame(width: 10, height: 48)
            .offset(x: share * width / 2)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.15), value: cents)
        }
      }
      .frame(width: width, height: proxy.size.height)
    }
    .frame(height: 64)
    .environment(\.layoutDirection, .leftToRight)
  }

  private var row: some View {
    HStack(spacing: 8) {
      ForEach(Array(strings.enumerated()), id: \.offset) { index, string in
        let isTuned = tuning.tuned[index]
        let isCurrent = index == tuning.current

        Group {
          if isTuned {
            Image(systemName: "checkmark").imageScale(.small)
          } else {
            Text(withSigns: MusicLabels.stringName(string.written))
              .lineLimit(1)
              .minimumScaleFactor(0.5)
          }
        }
        .typeStyle(.stepHeading.weight(.semibold))
        .foregroundStyle(
          isCurrent ? Color(.background) : isTuned ? .successText : Color(.foreground)
        )
        .frame(maxWidth: markSize, maxHeight: markSize)
        .aspectRatio(1, contentMode: .fit)
        .background(
          isCurrent ? Color(.foreground) : isTuned ? .success.opacity(0.15) : .muted, in: .circle)

        if index < strings.count - 1 { Spacer(minLength: 0) }
      }
    }
    .environment(\.layoutDirection, .leftToRight)
  }
}

/// The learner's own easy note sets the key for the songs that follow.
private struct HumStage: View {
  static let line = LocalizedStringResource(
    "Hum a note that feels easy", table: "ActivitiesPlay",
    comment: "Before singing: any note the learner holds sets the key of the songs that follow.")

  let share: Double

  var body: some View {
    GeometryReader { proxy in
      let side = min(proxy.size.width * 0.6, proxy.size.height * 0.45, 320)

      VStack(spacing: 32) {
        ZStack {
          Circle().stroke(.surface3, lineWidth: side * 0.06)
          Circle()
            .trim(from: 0, to: share)
            .stroke(.success, style: StrokeStyle(lineWidth: side * 0.06, lineCap: .round))
            .rotationEffect(.degrees(-90))
          Image(systemName: "waveform")
            .resizable()
            .scaledToFit()
            .frame(width: side / 3)
        }
        .frame(width: side, height: side)
        .accessibilityHidden(true)

        Text(Self.line)
          .typeStyle(.pageTitle)
          .multilineTextAlignment(.center)
      }
      .frame(width: proxy.size.width, height: proxy.size.height)
    }
  }
}

/// Says each step to a learner who can't look at the screen, and judges nothing meanwhile: the
/// microphone hears VoiceOver too.
private struct PlayAnnouncer: ViewModifier {
  let set: PlaySet

  func body(content: Content) -> some View {
    let words = words

    content
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(words)
      .onChange(of: words, initial: true) { _, words in
        guard !words.isEmpty, UIAccessibility.isVoiceOverRunning else { return }
        set.session.beginSpeaking(atMost: 1.5 + Double(words.count) * 0.09)
        announcePolitely(words)
      }
      .onReceive(
        NotificationCenter.default.publisher(
          for: UIAccessibility.announcementDidFinishNotification)
      ) { _ in
        set.session.finishSpeaking()
      }
  }

  private var words: String {
    let session = set.session

    switch session.stage {
    case .idle, .done: return ""
    case .paused:
      return String(
        localized: "Paused", table: "ActivitiesPlay",
        comment: "[playing] VoiceOver: the set stopped and waits for Continue.")
    case .humming:
      return String(localized: HumStage.line)
    case .tuning:
      guard let tuning = session.tuning, let strings = session.score.instrument.drawing.strings
      else { return "" }
      let note = MusicLabels.stringName(strings[tuning.current].written)
      return switch tuning.direction {
      case .higher:
        String(
          localized: "Tune the \(note) string higher", table: "ActivitiesPlay",
          comment: "VoiceOver: the string sounds too low, so tighten it.")
      case .lower:
        String(
          localized: "Tune the \(note) string lower", table: "ActivitiesPlay",
          comment: "VoiceOver: the string sounds too high, so loosen it.")
      case nil:
        String(
          localized: "Tune the \(note) string", table: "ActivitiesPlay",
          comment: "VoiceOver: the instrument's string to tune now, by its note.")
      }
    case .playing:
      return stepWords
    }
  }

  private var stepWords: String {
    let session = set.session
    let steps = session.part.sequence

    // On the beat there's no time to say each note as it comes.
    if session.timeline != nil {
      return session.part.steps.filter { !$0.isRest }.map(\.spokenName).formatted(
        .list(type: .and, width: .narrow).locale(.appLanguage))
    }

    guard steps.indices.contains(session.step), !steps[session.step].isRest else { return "" }
    let step = steps[session.step]
    let before =
      session.score.parts.prefix(session.work.part).flatMap(\.steps) + steps.prefix(session.step)

    // The learner waits for the voice to end, so a shape is described only the first time.
    return before.contains { $0.sound == step.sound }
      ? step.spokenName
      : [step.spokenName, step.spokenPosition(on: session.score.instrument.drawing)]
        .filter { !$0.isEmpty }.joined(separator: ". ")
  }
}

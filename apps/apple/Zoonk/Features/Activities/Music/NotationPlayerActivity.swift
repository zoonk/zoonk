import Observation
import QuartzCore
import SwiftUI

extension ActivityRenderer {
  static let notationPlayer = ActivityRenderer(
    template: "notationPlayer"
  ) { context, fields in
    NotationPlayerCanvas(fields: fields, context: context)
  }
}

struct NotationPlayerFields: Decodable, Hashable, Sendable {
  enum View: String, Codable, Hashable, Sendable {
    case staff, tab
  }

  let notation: String
  let tempo: Int
  let view: View
}

/// Audio and the highlight start together on the same moment of the host clock.
@MainActor
@Observable
final class NotationPlayback {
  struct Event {
    let element: NotationElementID
    let start: Double
  }

  private(set) var startTime: TimeInterval?
  /// The tune was heard to its end since it last started.
  private(set) var isDone = false
  @ObservationIgnored private var events: [Event] = []
  @ObservationIgnored private var finishTask: Task<Void, Never>?

  var isPlaying: Bool { startTime != nil }

  func current(at now: TimeInterval) -> NotationElementID? {
    guard let startTime else {
      return nil
    }

    return events.last { $0.start <= now - startTime }?.element
  }

  func play(_ tune: ABCTune, bpm: Int, audio: MusicAudio) {
    stop(audio: audio)

    let (events, sounds, length) = Self.schedule(tune, bpm: bpm)
    // Without sound the notes still light to the end, so nobody waits on them.
    let start = (audio.soonestHeardTime() ?? CACurrentMediaTime()) + 0.05
    isDone = false
    audio.play(sounds, on: .piano, from: start)
    self.events = events
    startTime = start

    finishTask = Task { [weak self] in
      try? await Task.sleep(for: .seconds(start + length - CACurrentMediaTime()))

      guard let self, !Task.isCancelled else {
        return
      }

      self.startTime = nil
      self.isDone = true
      self.finishTask = nil
    }
  }

  func stop(audio: MusicAudio) {
    finishTask?.cancel()
    finishTask = nil

    if startTime != nil {
      audio.stop()
    }

    startTime = nil
  }

  /// Every note and rest in playing order with its start, the notes as sounds (a tie rings on
  /// instead of striking again), and how long the tune lasts, all in seconds: a beat (abcjs's
  /// beat length for the meter) lasts 60 / `bpm`.
  nonisolated static func schedule(_ tune: ABCTune, bpm: Int) -> (
    events: [Event], sounds: [MusicSound], length: Double
  ) {
    let secondsPerWhole = 60 / Double(bpm) / tune.meter.beatLength
    let played = tune.playOrder.flatMap { bar in
      tune.bars[bar].elements.enumerated().map {
        (NotationElementID(bar: bar, index: $0.offset), $0.element)
      }
    }

    var events: [Event] = []
    var sounds: [MusicSound] = []
    var time = 0.0

    for (index, (id, element)) in played.enumerated() {
      events.append(Event(element: id, start: time))

      for pitch in element.pitches where !pitch.continuesTie {
        var length = element.sounding
        var next = index
        var isTied = pitch.isTied

        while isTied, next + 1 < played.count,
          let held = played[next + 1].1.pitches.first(where: {
            $0.midi == pitch.midi && $0.continuesTie
          })
        {
          next += 1
          length += played[next].1.sounding
          isTied = held.isTied
        }

        sounds.append(MusicSound(at: time, midi: pitch.midi, duration: length * secondsPerWhole))
      }

      time += element.sounding * secondsPerWhole
    }

    return (events, sounds, time)
  }
}

/// A tune written down, its notes lit as they sound. The learner hears it through once and then
/// answers with it in front of them, hearing it again from the bar.
private struct NotationPlayerCanvas: View {
  @State private var audio = MusicAudio()
  @State private var playback = NotationPlayback()
  @State private var isHeard = false

  let fields: NotationPlayerFields
  let context: ActivityCanvasContext
  private let tune: ABCTune

  init(fields: NotationPlayerFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    tune = ABCTune(notation: fields.notation)
  }

  private var title: String {
    tune.title ?? String(localized: "Melody", table: "ActivitiesMusic")
  }

  var body: some View {
    MusicCanvas(audio: audio) {
      if !context.preview {
        Text(verbatim: [title, tune.composer].compactMap(\.self).joined(separator: " · "))
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }

      if tune.hasMusic {
        NotationStaff(tune: tune, showsTab: fields.view == .tab, playback: playback)
          .accessibilityElement()
          .accessibilityLabel(title)
          .accessibilityValue(outlineText)
          .accessibilityAddTraits(.isImage)
      } else {
        Text(
          "This music couldn’t be drawn.", tableName: "ActivitiesMusic",
          comment: "When a melody's notation can't be read"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }

      if context.phase == .explore, tune.hasMusic {
        MusicSoundButton(
          title: playback.isPlaying
            ? Text("Stop", tableName: "ActivitiesMusic")
            : Text("Play the melody", tableName: "ActivitiesMusic")
        ) {
          if playback.isPlaying { playback.stop(audio: audio) } else { play() }
        }
      }
    }
    .toolShown(
      context, action: .listen(isBusy: playback.isPlaying),
      // A tune that can't be drawn has nothing to wait for.
      isOver: (isHeard && !playback.isPlaying) || !tune.hasMusic,
      said: tune.hasMusic ? .init(tone: .neutral, word: title, text: tune.composer) : nil,
      press: play
    )
    .toolSound(!context.preview && context.phase == .answering && tune.hasMusic, listen: play)
    .onChange(of: playback.isDone) { _, isDone in
      if isDone { isHeard = true }
    }
    .onAppear {
      audio.onInterruption = { playback.stop(audio: audio) }
    }
    .onDisappear {
      playback.stop(audio: audio)
      audio.close()
    }
  }

  private func play() {
    playback.play(tune, bpm: fields.tempo, audio: audio)
  }

  private var outlineText: String {
    tune.outline.enumerated().map { bar, pitches in
      let notes = pitches.map { MusicLabels.spoken($0.name) }.joined(separator: ", ")
      return String(
        localized: "Bar \(bar + 1): \(notes).", table: "ActivitiesMusic",
        locale: .appLanguage)
    }
    .joinedSentences()
  }
}

private struct NotationStaff: View {
  @ScaledMetric(relativeTo: .body) private var space = 8
  @ScaledMetric(relativeTo: .caption2) private var tabSpace = 13
  @ScaledMetric(relativeTo: .caption) private var textHeight = 16
  @State private var width: CGFloat = 0

  let tune: ABCTune
  let showsTab: Bool
  let playback: NotationPlayback

  var body: some View {
    let drawing =
      width > 0
      ? NotationDrawing(
        tune: tune, width: width, space: space, tabSpace: showsTab ? tabSpace : nil,
        textHeight: textHeight)
      : NotationDrawing()

    TimelineView(.animation(paused: !playback.isPlaying)) { _ in
      let playing = playback.current(at: CACurrentMediaTime())

      Canvas { context, _ in
        for item in drawing.items {
          let shading: GraphicsContext.Shading =
            item.element != nil && item.element == playing ? .color(.vizAccent) : .foreground

          switch item.mark {
          case .fill(let path):
            context.fill(path, with: shading)
          case .stroke(let path, let width):
            context.stroke(
              path, with: shading, style: StrokeStyle(lineWidth: width, lineCap: .round))
          case .text(let text, let point, let kind):
            draw(text, at: point, kind: kind, shading: shading, in: &context)
          }
        }
      }
    }
    .frame(height: drawing.height)
    .frame(maxWidth: .infinity)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
  }

  private func draw(
    _ text: String, at point: CGPoint, kind: NotationDrawing.TextKind,
    shading: GraphicsContext.Shading, in context: inout GraphicsContext
  ) {
    let style: TypeStyle =
      switch kind {
      case .chordSymbol: .meta
      case .tabFret: .small.weight(.semibold).monospaced()
      case .tupletNumber: .small.italic()
      case .endingNumber: .small
      }

    var resolved = context.resolve(Text(text).font(style.font(in: context.environment)))
    resolved.shading = shading

    switch kind {
    case .tabFret:
      let size = resolved.measure(in: CGSize(width: 100, height: 100))
      let knockout = CGRect(
        x: point.x - size.width / 2 - 1, y: point.y - size.height / 2, width: size.width + 2,
        height: size.height)
      context.fill(Path(knockout), with: .color(Color.card))
      context.draw(resolved, at: point, anchor: .center)
    case .chordSymbol:
      context.draw(resolved, at: point, anchor: .bottomLeading)
    case .tupletNumber:
      context.draw(resolved, at: point, anchor: .center)
    case .endingNumber:
      context.draw(resolved, at: point, anchor: .topLeading)
    }
  }
}

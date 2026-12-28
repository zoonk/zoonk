import AVFoundation
import Combine
import SwiftUI

/// A long text right after another question on it (`continued`) shows its start with a way to read
/// it all again: the learner just read it.
struct ItemSetStimulusView: View {
  let set: PracticeItemSet
  var continued = false
  /// The block, mock or round a recording is asked in, so asking it again elsewhere starts over.
  var askedIn: String?
  var transcript: [PracticeTranscriptLine]?
  /// Only a mock limits a recording's plays, as its exam does.
  var mock: ServedPlays?

  var body: some View {
    if let listening = set.listening {
      VStack(alignment: .leading, spacing: 12) {
        if mock != nil { SetPlace(set: set) }
        ListeningPlayerView(
          listening: listening,
          key: [askedIn, set.id].compactMap(\.self).joined(separator: ":"),
          transcript: transcript ?? listening.transcript,
          mock: mock)
      }
    } else {
      SetTextView(set: set, continued: continued)
    }
  }
}

private struct SetPlace: View {
  let set: PracticeItemSet

  var body: some View { Chip(label) }

  private var label: Text {
    let position = set.position + 1

    return switch set.kind {
    case .audio:
      Text(
        "Question \(position) of \(set.count) on this recording", tableName: "Practice",
        comment: "Where a question sits among the questions about the same recording.")
    case .case:
      Text(
        "Question \(position) of \(set.count) on this case", tableName: "Practice",
        comment: "Where a question sits among the questions about the same case.")
    case .chart:
      if case .map = set.visual {
        Text(
          "Question \(position) of \(set.count) on this map", tableName: "Practice",
          comment: "Where a question sits among the questions about the same map.")
      } else {
        Text(
          "Question \(position) of \(set.count) on this chart", tableName: "Practice",
          comment: "Where a question sits among the questions about the same chart.")
      }
    case .text:
      Text(
        "Question \(position) of \(set.count) on this text", tableName: "Practice",
        comment: "Where a question sits among the questions about the same text.")
    }
  }
}

private struct SetTextView: View {
  let set: PracticeItemSet
  let continued: Bool
  @State private var isExpanded: Bool?
  @Environment(\.isPaneSplit) private var isPaneSplit

  /// Shorter texts fit in the folded height anyway, so they never fold.
  private static let foldMinCharacters = 400

  var body: some View {
    let folds = continued && !isPaneSplit && (set.text?.count ?? 0) >= Self.foldMinCharacters
    let expanded = isExpanded ?? !folds

    VStack(alignment: .leading, spacing: 12) {
      SetPlace(set: set)

      if let title = set.title {
        Text(title).typeStyle(.body.weight(.semibold))
      }

      if let text = set.text {
        LessonTextBlocks(text)
          .typeStyle(.passage)
          .lineLimit(expanded ? nil : 4)
      }

      if folds {
        Button {
          isExpanded = !expanded
        } label: {
          Label {
            if expanded {
              Text("Show less", tableName: "Practice")
            } else {
              Text(
                "Read it all again", tableName: "Practice")
            }
          } icon: {
            Image(systemName: expanded ? "chevron.up" : "chevron.down")
          }
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      }

      if let visual = set.visual {
        LessonVisualView(visual: visual, isQuestion: true)
      }

      if let source = set.source {
        Text(source).typeStyle(.meta).foregroundStyle(.mutedForeground)
      }
    }
    // A chart or a map is framed by its own card.
    .padding(.leading, set.visual == nil ? 14 : 0)
    .overlay(alignment: .leading) {
      if set.visual == nil {
        Rectangle().fill(Color.border).frame(width: 2)
      }
    }
    .accessibilityElement(children: .contain)
  }
}

struct ItemSupportView: View {
  let context: String?
  let image: PracticeImage?
  let visual: LessonVisual?
  /// A mock's review and the mistakes notebook set a question's situation back in the muted color.
  var isMuted = false
  /// A lesson's check reads its context at `.lessonContext` (main's `LessonContext`), the mistakes
  /// notebook at `.smallPassage`.
  var style = TypeStyle.passage

  var body: some View {
    if let context {
      LessonTextBlocks(context)
        .typeStyle(style)
        .foregroundStyle(isMuted ? .mutedForeground : Color(.foreground))
    }

    if let image, let url = URL(string: image.url) {
      AsyncImage(url: url) { phase in
        if let picture = phase.image {
          picture.resizable().scaledToFit()
        } else {
          Color.muted
            .aspectRatio(
              CGFloat(image.width ?? 4) / CGFloat(max(image.height ?? 3, 1)), contentMode: .fit)
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: Radius.xl, style: .continuous))
      .accessibilityLabel(Text(verbatim: image.alt))
    }

    if let visual {
      LessonVisualView(visual: visual, isQuestion: true)
    }
  }
}

/// Kept apart from the view that shows it: folding or unfolding iPhone Duo draws that view again, and
/// nothing the learner did with the recording may change for that.
@MainActor
@Observable
private final class SetRecordings {
  static let shared = SetRecordings()

  var openTranscripts: Set<String> = []
  var failed: Set<String> = []
  /// The mock had no play left for the last one asked.
  var refused: Set<String> = []
  private(set) var playing: String?
  private var reached: [String: TimeInterval] = [:]
  /// Where a seek under way is going: until it lands, the player still reads its old time.
  private var sought: TimeInterval?
  @ObservationIgnored private var player: AVPlayer?
  @ObservationIgnored private var observers: Set<AnyCancellable> = []
  @ObservationIgnored private var shown: [String: Int] = [:]

  func play(
    _ url: URL, key: String, from start: TimeInterval,
    onStarted: @escaping @MainActor () -> Void
  ) {
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    let item = AVPlayerItem(url: url)
    let next = AVPlayer(playerItem: item)
    stop()
    player = next
    playing = key
    failed.remove(key)
    if start > 0 { seek(key, to: start) }
    next.publisher(for: \.timeControlStatus)
      .first(where: { $0 == .playing })
      .receive(on: DispatchQueue.main)
      .sink { [weak self] _ in
        guard let self, player == next else { return }
        onStarted()
      }
      .store(in: &observers)
    // A phone call pauses the sound: the learner's next tap goes on from there.
    next.publisher(for: \.timeControlStatus)
      .dropFirst()
      .filter { $0 == .paused }
      .receive(on: DispatchQueue.main)
      .sink { [weak self] _ in
        guard let self, player == next, item.status != .failed, !hasEnded(item) else { return }
        stop()
      }
      .store(in: &observers)
    item.publisher(for: \.status)
      .filter { $0 == .failed }
      .map { _ in () }
      .merge(
        with: NotificationCenter.default.publisher(
          for: AVPlayerItem.failedToPlayToEndTimeNotification, object: item
        ).map { _ in () }
      )
      .receive(on: DispatchQueue.main)
      .sink { [weak self] in
        guard let self, player == next else { return }
        failed.insert(key)
        stop()
      }
      .store(in: &observers)
    next.play()
  }

  /// How far the last play got, once it's over or paused.
  func elapsed(_ key: String) -> TimeInterval {
    guard playing == key else { return reached[key] ?? 0 }
    if let sought { return sought }
    return player.map { $0.currentTime().seconds }.flatMap { $0.isFinite ? $0 : nil } ?? 0
  }

  func seek(_ key: String, to seconds: TimeInterval) {
    guard playing == key, let player else {
      reached[key] = seconds
      return
    }

    sought = seconds
    Task {
      let landed = await player.seek(
        to: CMTime(seconds: seconds, preferredTimescale: 600), toleranceBefore: .zero,
        toleranceAfter: .zero)
      if landed, self.player == player { sought = nil }
    }
  }

  func ended(_ item: AVPlayerItem?) {
    guard let item, item == player?.currentItem else { return }
    stop()
  }

  private func hasEnded(_ item: AVPlayerItem) -> Bool {
    item.duration.isNumeric && item.currentTime() >= item.duration
  }

  func stop() {
    observers.removeAll()
    if let playing { reached[playing] = elapsed(playing) }
    sought = nil
    player?.pause()
    player = nil
    playing = nil
  }

  func show(_ key: String) {
    shown[key, default: 0] += 1
  }

  /// A view drawn again appears as the old one goes, so this waits a turn before stopping.
  func hide(_ key: String) {
    shown[key, default: 1] -= 1

    Task {
      if shown[key, default: 0] <= 0, playing == key { stop() }
    }
  }
}

private struct RecordingProgress: View {
  let key: String
  let isPlaying: Bool
  let length: TimeInterval
  let title: Text
  /// Practice drags the line back to hear something again; a mock's only shows how far its play got.
  let seeks: Bool

  var body: some View {
    TimelineView(.animation(minimumInterval: 0.5, paused: !isPlaying)) { _ in
      let elapsed = min(SetRecordings.shared.elapsed(key), length)

      VStack(alignment: .leading, spacing: 6) {
        if seeks {
          SeekLine(elapsed: elapsed, length: length) { SetRecordings.shared.seek(key, to: $0) }
            .accessibilityRepresentation {
              Slider(
                value: Binding(
                  get: { elapsed }, set: { SetRecordings.shared.seek(key, to: $0) }),
                in: 0...max(length, 1)
              ) {
                title
              }
              .accessibilityValue(time(elapsed))
            }
        } else {
          Meter(value: elapsed, total: max(length, 1), fill: Color(.foreground))
            .accessibilityHidden(true)
        }

        time(elapsed)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func time(_ elapsed: TimeInterval) -> Text {
    Text("\(clock(elapsed)) of \(clock(length))", tableName: "Practice")
  }

  private func clock(_ seconds: TimeInterval) -> String {
    PlanDate.clock(seconds: Int(seconds.rounded()))
  }
}

/// The line with a dot to drag, as small as the web's: the system slider's thumb would cover it.
private struct SeekLine: View {
  let elapsed: TimeInterval
  let length: TimeInterval
  let onSeek: (TimeInterval) -> Void

  private static let dot: CGFloat = 14
  private static let touchTarget: CGFloat = 44

  var body: some View {
    GeometryReader { line in
      let travel = max(line.size.width - Self.dot, 1)
      let share = min(max(elapsed / max(length, 1), 0), 1)

      ZStack(alignment: .leading) {
        Meter(
          value: share * travel + Self.dot / 2, total: line.size.width, fill: Color(.foreground))
        Circle()
          .fill(Color(.foreground))
          .frame(width: Self.dot, height: Self.dot)
          .offset(x: share * travel)
      }
      .frame(maxHeight: .infinity)
      .contentShape(Rectangle().inset(by: (Self.dot - Self.touchTarget) / 2))
      .gesture(
        DragGesture(minimumDistance: 0).onChanged { drag in
          let place = (drag.location.x - Self.dot / 2) / travel
          onSeek(min(max(place, 0), 1) * length)
        })
    }
    .frame(height: Self.dot)
  }
}

/// A mock counts plays on the server. `record` returns false when it had none left.
struct ServedPlays {
  let limit: Int
  let played: Int
  let record: @MainActor () async -> Bool
}

/// Main's `ListeningStimulus` and `ListeningPlayer`: plays, pauses and goes on from there. In a mock,
/// a play runs to its end, asking past the limit says why it can't, and the exam's own words show.
private struct ListeningPlayerView: View {
  let listening: PracticeItemSet.Listening
  let key: String
  let transcript: [PracticeTranscriptLine]?
  let mock: ServedPlays?

  var body: some View {
    let isPlaying = recordings.playing == key

    VStack(alignment: .leading, spacing: 12) {
      if mock != nil, let task = listening.task {
        LessonTextBlocks(task).typeStyle(.note).foregroundStyle(.mutedForeground)
      }

      VStack(alignment: .leading, spacing: 12) {
        HStack(spacing: 12) {
          playButton(isPlaying: isPlaying)

          VStack(alignment: .leading, spacing: 6) {
            Label {
              title.lineLimit(1)
            } icon: {
              Image(systemName: "headphones")
            }
            .typeStyle(.note.weight(.medium))

            RecordingProgress(
              key: key, isPlaying: isPlaying, length: length, title: title, seeks: mock == nil)
          }
        }

        if recordings.failed.contains(key) {
          FailureLine(
            message: LocalizedStringResource(
              "The recording didn’t load. Check your connection and try again.",
              table: "Practice")
          )
          .typeStyle(.note)
        }

        if recordings.refused.contains(key) {
          Text(Self.refusal)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
      }
      .noticeCard()

      if let transcript, !transcript.isEmpty {
        DisclosureGroup(isExpanded: transcriptExpanded) {
          VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(transcript.enumerated()), id: \.offset) { index, turn in
              VStack(alignment: .leading, spacing: 2) {
                if index == 0 || transcript[index - 1].speaker != turn.speaker {
                  Text(turn.speaker).typeStyle(.note.weight(.semibold))
                }
                Text(RichTextTypography.keepingSpacedMarks(turn.text)).typeStyle(.note)
              }
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.top, 6)
        } label: {
          Text("Transcript", tableName: "Practice")
            .typeStyle(.body.weight(.medium))
        }
      }
    }
    .announcesStatus(recordings.refused.contains(key) ? String(localized: Self.refusal) : nil)
    .onAppear { recordings.show(key) }
    // The next question on another recording: this one's play ends with its questions.
    .onChange(of: key) { previous, key in
      recordings.hide(previous)
      recordings.show(key)
    }
    .onDisappear { recordings.hide(key) }
    .onReceive(NotificationCenter.default.publisher(for: AVPlayerItem.didPlayToEndTimeNotification))
    {
      recordings.ended($0.object as? AVPlayerItem)
    }
  }

  private static let refusal = LocalizedStringResource(
    "You can’t play it again. A mock exam follows the real exam’s rules.", table: "Practice",
    comment: "Under a mock exam's recording, once the learner asks for one play too many.")

  private func playButton(isPlaying: Bool) -> some View {
    let pauses = isPlaying && mock == nil

    return RecordingButton(
      loading: false, playing: pauses, retries: replays, pauses: pauses
    ) {
      if pauses { recordings.stop() } else { play() }
    } label: {
      if pauses {
        Text("Pause", tableName: "Practice")
      } else if isPlaying {
        Text("Playing", tableName: "Practice")
      } else if replays {
        Text("Play it again", tableName: "Practice")
      } else {
        Text("Play the recording", tableName: "Practice")
      }
    }
    .disabled(listening.audio == nil || (isPlaying && !pauses))
  }

  private var recordings: SetRecordings { .shared }

  private var title: Text {
    listening.title.map { Text($0) } ?? Text("Recording", tableName: "Practice")
  }

  private var length: TimeInterval { Double(listening.audio?.durationMs ?? 0) / 1000 }

  private var replays: Bool { mock.map { $0.played > 0 } ?? false }

  private var transcriptExpanded: Binding<Bool> {
    Binding(
      get: { recordings.openTranscripts.contains(key) },
      set: { isOpen in
        if isOpen {
          recordings.openTranscripts.insert(key)
        } else {
          recordings.openTranscripts.remove(key)
        }
      })
  }

  private func play() {
    guard let audio = listening.audio, let url = URL(string: audio.url) else { return }

    if let mock, mock.played >= mock.limit {
      recordings.refused.insert(key)
      return
    }

    let key = key
    let reached = recordings.elapsed(key)
    // The last half second counts as its end: starting over beats a click of sound.
    let start = mock == nil && reached < length - 0.5 ? reached : 0

    recordings.play(url, key: key, from: start) {
      guard let mock else { return }
      Task { @MainActor in
        guard await !mock.record() else { return }
        if recordings.playing == key { recordings.stop() }
        recordings.refused.insert(key)
      }
    }
  }
}

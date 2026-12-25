import AVFoundation
import Combine
import SwiftUI

/// A long text right after another question on it (`continued`) shows its start with a way to read
/// it all again: the learner just read it.
struct ItemSetStimulusView: View {
  let set: PracticeItemSet
  var continued = false
  var showsPlace = true
  /// Where a recording's plays count (the block or mock it's asked in), so asking it again
  /// elsewhere starts with every play.
  var askedIn: String?
  /// Practice gives back one play cut off before its end, as main's `restartOnce` does.
  var restartsOnce = false
  var transcript: [PracticeTranscriptLine]?
  /// A mock counts a recording's plays on the server, the same on any device (`ServedPlays`).
  var served: ServedPlays?

  var body: some View {
    if let listening = set.listening {
      VStack(alignment: .leading, spacing: 12) {
        if showsPlace { SetPlace(set: set) }
        ListeningPlayerView(
          listening: listening,
          playsKey: [askedIn, set.id].compactMap(\.self).joined(separator: ":"),
          restartsOnce: restartsOnce,
          transcript: transcript ?? listening.transcript,
          served: served)
      }
    } else {
      SetTextView(set: set, continued: continued)
    }
  }
}

private struct SetPlace: View {
  let set: PracticeItemSet

  var body: some View {
    let position = set.position + 1

    Group {
      switch set.kind {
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
    .typeStyle(.meta.weight(.medium))
    .foregroundStyle(.mutedForeground)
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

  /// Plays already used, kept while the app runs, so moving between a set's questions keeps the
  /// exam's play limit.
  var used: [String: Int] = [:]
  var openTranscripts: Set<String> = []
  var failed: Set<String> = []
  private(set) var playing: String?
  private var reached: [String: TimeInterval] = [:]
  @ObservationIgnored private var player: AVPlayer?
  @ObservationIgnored private var observers: Set<AnyCancellable> = []
  @ObservationIgnored private var shown: [String: Int] = [:]
  @ObservationIgnored private var restarted: Set<String> = []
  /// The play under way can be given back if it's cut off.
  @ObservationIgnored private var isReturnable = false

  func play(
    _ url: URL, key: String, restartsOnce: Bool, onStarted: @escaping @MainActor () -> Void
  ) {
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    let item = AVPlayerItem(url: url)
    let next = AVPlayer(playerItem: item)
    stop()
    player = next
    playing = key
    failed.remove(key)
    next.publisher(for: \.timeControlStatus)
      .first(where: { $0 == .playing })
      .receive(on: DispatchQueue.main)
      .sink { [weak self] _ in
        guard let self, player == next else { return }
        isReturnable = restartsOnce && !restarted.contains(key)
        onStarted()
      }
      .store(in: &observers)
    // A phone call pauses the sound for good: nothing here resumes it.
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

  /// Once a play is over, how far it got: its end after a full play.
  func elapsed(_ key: String) -> TimeInterval {
    guard playing == key else { return reached[key] ?? 0 }
    return player.map { $0.currentTime().seconds }.flatMap { $0.isFinite ? $0 : nil } ?? 0
  }

  func ended(_ item: AVPlayerItem?) {
    guard let item, item == player?.currentItem else { return }
    isReturnable = false
    stop()
  }

  private func hasEnded(_ item: AVPlayerItem) -> Bool {
    item.duration.isNumeric && item.currentTime() >= item.duration
  }

  func stop() {
    observers.removeAll()
    if isReturnable, let playing {
      restarted.insert(playing)
      used[playing, default: 1] -= 1
    }
    isReturnable = false
    if let playing { reached[playing] = elapsed(playing) }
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

private struct RecordingProgress<PlaysLeft: View>: View {
  let key: String
  let isPlaying: Bool
  let length: TimeInterval
  @ViewBuilder let playsLeft: PlaysLeft

  var body: some View {
    TimelineView(.animation(minimumInterval: 0.5, paused: !isPlaying)) { _ in
      let elapsed = min(SetRecordings.shared.elapsed(key), length)

      VStack(alignment: .leading, spacing: 6) {
        Meter(value: elapsed, total: max(length, 1), fill: Color(.foreground))
          .accessibilityHidden(true)

        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Text("\(clock(elapsed)) of \(clock(length))", tableName: "Practice")
          Spacer(minLength: 0)
          playsLeft
        }
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func clock(_ seconds: TimeInterval) -> String {
    PlanDate.clock(seconds: Int(seconds.rounded()))
  }
}

/// Counting a play returns false when none were left (another device used the last one).
struct ServedPlays {
  let played: Int
  let record: @MainActor () async -> Bool
}

/// Main's `ListeningPlayer`: a play doesn't pause, as in the exam, until the answers are in.
private struct ListeningPlayerView: View {
  let listening: PracticeItemSet.Listening
  let playsKey: String
  let restartsOnce: Bool
  let transcript: [PracticeTranscriptLine]?
  let served: ServedPlays?

  var body: some View {
    let answered = transcript != nil
    let isPlaying = recordings.playing == playsKey

    VStack(alignment: .leading, spacing: 12) {
      if let task = listening.task {
        LessonTextBlocks(task).typeStyle(.note).foregroundStyle(.mutedForeground)
      }

      VStack(alignment: .leading, spacing: 12) {
        HStack(spacing: 12) {
          playButton(answered: answered, isPlaying: isPlaying)

          VStack(alignment: .leading, spacing: 6) {
            Label {
              if let title = listening.title {
                Text(title).lineLimit(1)
              } else {
                Text("Recording", tableName: "Practice")
              }
            } icon: {
              Image(systemName: "headphones")
            }
            .typeStyle(.note.weight(.medium))

            RecordingProgress(
              key: playsKey, isPlaying: isPlaying,
              length: Double(listening.audio?.durationMs ?? 0) / 1000
            ) {
              if !answered { Text(playsLeftLine) }
            }
          }
        }

        if recordings.failed.contains(playsKey) {
          FailureLine(
            message: LocalizedStringResource(
              "The recording didn’t load. Check your connection and try again.",
              table: "Practice")
          )
          .typeStyle(.note)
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
                Text(turn.text).typeStyle(.note)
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
    .announcesStatus(announcement(answered: answered, isPlaying: isPlaying))
    .onAppear { recordings.show(playsKey) }
    // The next question on another recording: this one's play ends with its questions.
    .onChange(of: playsKey) { previous, key in
      recordings.hide(previous)
      recordings.show(key)
    }
    .onDisappear { recordings.hide(playsKey) }
    .onReceive(NotificationCenter.default.publisher(for: AVPlayerItem.didPlayToEndTimeNotification))
    {
      recordings.ended($0.object as? AVPlayerItem)
    }
  }

  private func playButton(answered: Bool, isPlaying: Bool) -> some View {
    RecordingButton(
      loading: false, playing: isPlaying && answered, retries: played > 0 && !answered
    ) {
      if isPlaying { recordings.stop() } else { play(answered: answered) }
    } label: {
      if isPlaying && answered {
        Text("Stop", tableName: "Practice")
      } else if isPlaying {
        Text("Playing", tableName: "Practice")
      } else if played > 0 {
        Text("Play it again", tableName: "Practice")
      } else {
        Text("Play the recording", tableName: "Practice")
      }
    }
    // Once it has played, the announcement says it instead.
    .accessibilityValue(answered || played > 0 ? Text(verbatim: "") : Text(playsLeftLine))
    .disabled(listening.audio == nil || (!answered && (isPlaying || playsLeft == 0)))
  }

  private var recordings: SetRecordings { .shared }

  private var played: Int {
    max(served?.played ?? 0, recordings.used[playsKey] ?? 0)
  }

  private var playsLeft: Int { max(listening.plays - played, 0) }

  private var playsLeftLine: LocalizedStringResource {
    playsLeft == 0
      ? LocalizedStringResource("No plays left", table: "Practice")
      : LocalizedStringResource(
        "\(playsLeft) plays left", table: "Practice",
        comment: "How many more times the learner can play an exam recording.")
  }

  private var transcriptExpanded: Binding<Bool> {
    Binding(
      get: { recordings.openTranscripts.contains(playsKey) },
      set: { isOpen in
        if isOpen {
          recordings.openTranscripts.insert(playsKey)
        } else {
          recordings.openTranscripts.remove(playsKey)
        }
      })
  }

  /// Silent while an exam recording plays, since speech over it would cover what the learner must
  /// hear, and while its failure line says the recording didn't load.
  private func announcement(answered: Bool, isPlaying: Bool) -> String? {
    answered || isPlaying || recordings.failed.contains(playsKey)
      ? nil : String(localized: playsLeftLine)
  }

  private func play(answered: Bool) {
    guard let audio = listening.audio, let url = URL(string: audio.url) else { return }

    let key = playsKey
    recordings.play(url, key: key, restartsOnce: restartsOnce && !answered) {
      guard !answered else { return }
      recordings.used[key] = played + 1
      if let served {
        Task { @MainActor in
          guard await !served.record() else { return }
          if recordings.playing == key { recordings.stop() }
          recordings.used[key] = listening.plays
        }
      }
    }
  }
}

/// Main's `RecordingQuestions`: what else to listen for, since the recording plays only once or
/// twice for all its questions.
struct RecordingQuestionsView: View {
  let questions: [PracticeQuestion]

  var body: some View {
    if !questions.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        Text("Next questions", tableName: "Practice")
          .typeStyle(.note.weight(.medium))
          .accessibilityAddTraits(.isHeader)

        Grid(alignment: .leadingFirstTextBaseline, horizontalSpacing: 8, verticalSpacing: 6) {
          ForEach(questions, id: \.itemId) { question in
            GridRow {
              Text(verbatim: "\((question.set?.position ?? 0) + 1).").monospacedDigit()
              LessonRichText(question.question)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
          }
        }
      }
      .padding(.top, 8)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

extension [PracticeQuestion] {
  /// The questions still to come about the recording `question` asks about.
  func nextOnRecording(after question: PracticeQuestion) -> [PracticeQuestion] {
    guard let set = question.set, set.listening != nil,
      let index = firstIndex(where: { $0.itemId == question.itemId })
    else { return [] }

    return self[(index + 1)...].filter { $0.set?.id == set.id }
  }
}

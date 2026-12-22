import SwiftUI

/// An instrument course's practice, Review or stage end: one set in place of questions, then what
/// it earned.
struct PlayBlock: View {
  private enum Shown { case bridge, set, result }
  private enum End {
    case finished(Components.Schemas.StudyBlockCompletion)
    case failed
  }

  @Environment(\.scenePhase) private var scenePhase
  @State private var set: PlaySet
  @State private var shown: Shown
  @State private var finishing = VisitRequest<End>()
  @AppStorage(ListenedOnDevice.key) private var hasListened = false

  let detail: QuestionBlockDetail
  let score: PlayScore
  let finish: (PlayedSet) async throws -> Components.Schemas.StudyBlockCompletion
  let onFinished: (Components.Schemas.StudyBlockCompletion) -> Void

  init(
    detail: QuestionBlockDetail, score: PlayScore,
    finish: @escaping (PlayedSet) async throws -> Components.Schemas.StudyBlockCompletion,
    onFinished: @escaping (Components.Schemas.StudyBlockCompletion) -> Void
  ) {
    self.detail = detail
    self.score = score
    self.finish = finish
    self.onFinished = onFinished
    let kept = PlayBlockDraft(blockID: detail.block.id).work.flatMap { $0.fits(score) ? $0 : nil }
    let set = PlaySet(score: score, work: kept)
    _set = State(initialValue: set)
    _shown = State(
      initialValue: set.session.stage == .done
        ? .result : kept?.hasStarted == true ? .set : .bridge)
  }

  var body: some View {
    Group {
      switch shown {
      case .bridge: bridge
      case .set: PlaySetScreen(set: set)
      case .result: result
      }
    }
    .background(Color(.systemBackground))
    .taskProgressBar(
      TaskSegments(
        segments: segments, label: Text(detail.block.displayTitle),
        value: Text(
          Double(current) / Double(max(score.parts.count, 1)),
          format: .percent.precision(.fractionLength(0))))
    )
    .followsLeftHanded()
    .onAppear {
      let draft = PlayBlockDraft(blockID: detail.block.id)
      set.onWork = { work, _ in
        // A finished set stays kept while it's played again, until the new one is finished too.
        if draft.work?.isPlayedOut(score) != true || work.isPlayedOut(score) { draft.keep(work) }
      }
      set.onDone = { _ in shown = .result }
    }
    .onDisappear {
      finishing.leave()
      set.leave()
    }
    .onChange(of: scenePhase) { _, phase in
      if phase == .background { set.pause() }
    }
  }

  private var current: Int {
    shown == .result ? score.parts.count : set.session.work.part
  }

  private var segments: [TaskSegment] {
    .parts(score.parts.count, current: current)
  }

  private func start(along: Bool = false, again: Bool = false) {
    finishing.leave()
    shown = .set
    set.start(along: along, again: again)
  }

  private var bridge: some View {
    PracticeTaskLayout(note: hasListened ? nil : .microphone) {
      Text(
        "Keep the screen where you can see it", tableName: "ActivitiesPlay",
        comment: "Before playing an instrument with both hands, with the phone standing on a table."
      )
      .typeStyle(.pageTitle)
      .accessibilityAddTraits(.isHeader)
      PlayBridgePicture(score: score)
    } actions: {
      PracticeActionRow {
        PracticeSecondaryButton(title: NoMicrophoneLabel.title, icon: .noMicrophone) {
          start(along: true)
        }
        PracticeMainButton(
          title: LocalizedStringResource(
            "Start", table: "Player", comment: "[start-button] Starts a practice")
        ) {
          start()
        }
      }
    }
  }

  private var result: some View {
    let played = set.session.work.played(score)
    let hasFailed = if case .failed = finishing.outcome { true } else { false }

    return PracticeTaskLayout(
      note: hasFailed
        ? BarNote(LocalizedStringResource("Something went wrong. Try again.", table: "Player"))
        : nil
    ) {
      Text(PlayWords(score).done(listened: played.listened))
        .typeStyle(.pageTitle)
        .accessibilityAddTraits(.isHeader)
      PlayedStrips(score: score, played: played)
    } actions: {
      PracticeActionRow {
        PracticeSecondaryButton(
          title: PlayWords.again, icon: nil, isDisabled: finishing.isRunning
        ) {
          start(again: true)
        }
        PracticeMainButton(
          title: LocalizedStringResource("Continue", table: "Player"),
          isBusy: finishing.isRunning
        ) {
          send(played)
        }
      }
    }
  }

  private func send(_ played: PlayedSet) {
    let (finish, onFinished) = (finish, onFinished)
    let draft = PlayBlockDraft(blockID: detail.block.id)
    finishing.run {
      do {
        return .finished(try await finish(played))
      } catch is QuestionBlockWriteObsolete {
        return nil
      } catch {
        return .failed
      }
    } then: { end in
      if case .finished(let completion) = end {
        draft.keep(nil)
        onFinished(completion)
      }
    }
  }
}

/// An unfinished block's set, kept on the device until it's finished.
struct PlayBlockDraft {
  let blockID: String

  private var key: String { "playBlock:\(blockID)" }

  var work: PlayWork? {
    UserDefaults.standard.data(forKey: key).flatMap {
      try? JSONDecoder().decode(PlayWork.self, from: $0)
    }
  }

  func keep(_ work: PlayWork?) {
    UserDefaults.standard.set(work.flatMap { try? JSONEncoder().encode($0) }, forKey: key)
  }
}

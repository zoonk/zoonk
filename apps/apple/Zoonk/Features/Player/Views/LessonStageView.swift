import SwiftUI

struct LessonStageView: View {
  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.lessonTutor) private var tutor
  @Environment(\.lessonAudio) private var audio
  @Environment(\.spokenAnswerRecording) private var recording
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.activityRenderers) private var activityRenderers
  @State private var isCheckSlow = false
  @State private var visibleRightAnswer: String?
  /// A spoken answer's Record button is the bar's main action, where Check is on other steps, with
  /// what to do with it right over the bar.
  @State private var recordInBar = RecordInBar()

  let store: LessonPlayerStore
  let state: LessonPlayerState

  private struct ShownPrompt: Equatable {
    let stepId: String
    let url: URL?
  }

  private static let turnId = "turn"
  private static let screenId = "screen"
  /// How long the bar takes to rise to a verdict.
  private static let verdictRise = 250

  /// What a step has added under the rest, where the page may have run out of room: "Show the
  /// next step" adds a worked example's step, and each decision a case's replies and what comes
  /// next. As on main, a case's first screen after its intro adds nothing.
  private func addedBelow(_ step: LessonStep) -> Int? {
    switch step.content {
    case .workedExample: state.revealed[step.id]
    case .chapterCase: max((state.revealed[step.id] ?? 0) - 1, 0)
    default: nil
    }
  }

  /// The open decision's chart scrolls into view ahead of the turn, so the learner reads the data
  /// before the choices.
  private func decisionVisual(_ step: LessonStep) -> String? {
    guard case .chapterCase(let content) = step.content else {
      return nil
    }

    return CaseProgress(
      content: content, picks: state.simulationChoices(step.id),
      shown: state.revealed[step.id] ?? 0
    ).decisionVisual
  }

  private func showDecisionVisual(_ scroll: ScrollViewProxy) {
    withAnimation(reduceMotion ? nil : .default) {
      scroll.scrollTo(CaseStepView.decisionVisualId)
    }
  }

  private var listenAgain: Bool {
    state.isSelfCorrecting && store.promptAudio.prompt != nil && store.promptAudio.failed == nil
  }

  private func announce(_ shown: ShownVerdict, step: LessonStep) {
    var announcement = AttributedString(
      LessonBarVerdict.announcement(
        shown, language: store.lesson?.language, listenAgain: listenAgain,
        answersOnCanvas: shown.answersOnCanvas(activityRenderers),
        comesBack: state.queue.lastIndex(of: step.id).map { $0 > state.position } ?? false))
    announcement.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(announcement).post()
  }

  /// A check that failed or runs slow, in the bar's note over the button that sent it; on a spoken
  /// screen it takes the recording's line's place while it shows.
  private var checkNote: BarNote? {
    if state.checkFailed {
      return BarNote(
        LocalizedStringResource(
          "We couldn’t check your answer this time. Try again.", table: "Player"))
    }

    if isCheckSlow, state.phase == .checking {
      return BarNote(
        LocalizedStringResource(
          "Still checking. This is taking longer than usual.", table: "Player"), tone: .status)
    }

    return nil
  }

  private func visit(_ step: LessonStep) -> String {
    "\(step.id)/\(state.rounds[step.id] ?? 0)/\(state.wordsVersion)"
  }

  private func recapView(_ recap: LessonRecap, on step: LessonStep) -> some View {
    let visit = visit(step)

    return LessonRecapView(
      recap: recap,
      isExpanded: Binding {
        store.openRecap == visit
      } set: {
        store.openRecap = $0 ? visit : nil
      })
  }

  private func band(_ shown: ShownVerdict?, step: LessonStep, explains: Bool) -> BarBand? {
    guard let shown else { return nil }

    let save: VerdictSave? =
      shown.result.map { $0.savedMistake && !$0.isCorrect ? .saved : nil } ?? nil

    let dispute = store.spokenDisputes[step.id]

    return BarBand(tone: shown.verdict.tone, arrives: !state.reviewing, dispute: dispute) {
      LessonBarVerdict(
        shown: shown, language: store.lesson?.language, visibleAnswer: visibleRightAnswer,
        save: save,
        listenAgain: listenAgain,
        streak: state.hyperdriveStreak(for: step.id), dispute: dispute,
        explain: explains ? { openExplain(shown, step: step) } : nil)
    }
  }

  private func openExplain(_ shown: ShownVerdict, step: LessonStep) {
    store.explain(visit(step))

    if let lessonId = store.lesson?.id {
      UsageAnalytics.track(
        .answerExplained(
          lessonID: lessonId, stepKind: step.kind.rawValue, verdict: shown.verdict.name))
    }
  }

  var body: some View {
    if let step = state.currentStep {
      let spokenMode = step.spokenAnswerMode(
        canSpeak: recording.input != nil, cantTalk: store.cantTalkToday,
        cantListen: store.cantListenToday,
        answer: state.currentAnswer,
        heard: state.currentResult?.heard)
      let prompt = ShownPrompt(
        stepId: step.id,
        url: step.shownPromptAudio(spokenMode: spokenMode, cantListen: store.cantListenToday))
      let shown = ShownVerdict(state)
      let work = store.work(for: step.id, round: state.rounds[step.id] ?? 0)
      let explains =
        shown.map { store.explains($0, renderers: activityRenderers, work: work) } ?? false
      let isExplaining = explains && store.explaining == visit(step)
      let isChecked = state.phase == .feedback
      // A reader, so a wide screen never shows the one-column version first.
      GeometryReader { proxy in
        let space = PaneSpace(proxy)
        let pages = space.panes(primaryShare: 0.5, stacked: isStacked)
        let isExplainingBeside = pages != nil && isExplaining
        let isAskingBeside = pages != nil && store.isAsking && !isExplainingBeside
        let isPanelBeside = isAskingBeside || isExplainingBeside
        let spread =
          isPanelBeside
          ? nil
          : space.panes(
            primaryShare: 0.5, stacked: isStacked,
            passageHeight: step.hasPassage ? windowHeight : nil
          )
        // Help that's always beside a teaching screen leaves its pause nothing to offer.
        let offersHelp =
          spread != nil && step.teachesInText && tutor.panel != nil && !store.isGuest
        // The explain panel keeps it; the row beside the question waits for the screens after it.
        let recap = state.explanationsFollow ? nil : state.recap
        let map = store.lesson?.summary
        let teachesKnowledge = store.lesson?.targetLanguage == nil
        let offersDidntGetIt = store.lesson?.offersDidntGetIt(on: step) == true
        let isUnsupported = step.kind == .unsupported
        let bankAtBottom =
          spread == nil && step.hasWordBank(answer: state.currentAnswer, spokenMode: spokenMode)

        HStack(spacing: 0) {
          if let pages = spread {
            ScrollViewReader { scroll in
              LessonPage(store: store) {
                LessonNotice(state: state, store: store)

                VStack(alignment: .leading, spacing: 20) {
                  LessonIdeaHeader(step: step, map: map)
                  LessonStepView(step: step, state: state, store: store, part: .screen)
                  LessonStepNotes(step: step, store: store, isChecked: isChecked)
                }
                .id(Self.screenId)

                if offersDidntGetIt {
                  LessonDidntGetIt(store: store)
                }

                // The page the learner reads ends with what the question rests on.
                if let recap {
                  recapView(recap, on: step)
                }
              }
              // A worked example adds its steps beside this page; a case adds to its end.
              .onChange(of: step.isChapterCase ? addedBelow(step) : nil) {
                guard decisionVisual(step) == nil else { return }
                withAnimation(reduceMotion ? nil : .default) {
                  scroll.scrollTo(Self.screenId, anchor: .bottom)
                }
              }
              .onChange(of: decisionVisual(step)) { _, visual in
                if visual != nil { showDecisionVisual(scroll) }
              }
            }
            .frame(width: pages.primary)
          }

          ScrollViewReader { scroll in
            LessonPage(store: store, fillsHeight: bankAtBottom) {
              if spread == nil {
                LessonNotice(state: state, store: store)
              }

              VStack(alignment: .leading, spacing: 20) {
                if spread == nil, !(step.showsOwnResult && state.currentResult != nil) {
                  LessonIdeaHeader(step: step, map: map)
                  LessonStepView(step: step, state: state, store: store, part: .screen)
                }

                // One container, so the id names the whole turn rather than each of its views.
                VStack(alignment: .leading, spacing: spread?.passageBeside == true ? 8 : 20) {
                  LessonStepView(step: step, state: state, store: store, part: .turn)

                  if offersHelp {
                    LessonScreenHelp(store: store)
                  }

                  if spread == nil {
                    LessonStepNotes(step: step, store: store, isChecked: isChecked)
                  }
                }
                .id(Self.turnId)
              }
              .id(Self.screenId)

              if isChecked, case .spokenAnswer(let content, _) = step.content,
                let heard = state.currentResult?.heard, state.currentResult?.isDisputed != true
              {
                LessonSpokenWordsView(
                  heard: heard, language: content.language,
                  transcript: state.currentResult?.answerText,
                  take: state.reviewing ? nil : store.spokenDisputes[step.id]?.localTake)
              }

              if spread == nil, offersDidntGetIt {
                LessonDidntGetIt(store: store)
              } else if step.strugglePause != nil, !offersHelp, !offersDidntGetIt {
                LessonPauseOffer(step: step, store: store)
              }

              if spread == nil, !isChecked, let recap {
                recapView(recap, on: step)
              }
            }
            .onChange(of: shown) { old, shown in
              guard let shown else { return }

              // A verdict "I said it right" changed takes focus instead (`SpokenDisputedVerdict`).
              let isDisputed = old?.step.id == shown.step.id && shown.result?.isDisputed == true
              if old?.verdict.name != shown.verdict.name || old?.step.id != shown.step.id,
                !isDisputed
              {
                announce(shown, step: step)
              }
            }
            .onChange(of: step.showsOwnResult && state.currentResult != nil) {
              if $1 { scroll.scrollTo(Self.turnId, anchor: .top) }
            }
            // A worked example's newest step is its last. A case's turn is its newest
            // decision, which main scrolls into view as little as it can.
            .onChange(of: addedBelow(step)) {
              // A spread shows the chart on the other page; this one still shows the turn.
              guard spread != nil || decisionVisual(step) == nil else { return }
              withAnimation(reduceMotion ? nil : .default) {
                scroll.scrollTo(Self.turnId, anchor: step.isChapterCase ? nil : .bottom)
              }
            }
            .onChange(of: decisionVisual(step)) { _, visual in
              if spread == nil, visual != nil { showDecisionVisual(scroll) }
            }
            // As main's `RevealWhenShown`, a checked answer scrolls into sight over the verdict
            // under it, a screen come back to already checked included, once the bar has its
            // new height.
            .onChange(of: isChecked, initial: true) { _, isChecked in
              guard isChecked else { return }
              Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(Self.verdictRise))
                withAnimation(reduceMotion ? nil : .default) {
                  if step.showsSortedBoard {
                    scroll.scrollTo(Self.screenId, anchor: .top)
                  } else {
                    scroll.scrollTo(ActivityStepView.answerId)
                  }
                }
              }
            }
            // Raising the keyboard reveals only a field's text; the learner's turn shows whole above
            // the action bar instead. Typing to Ask leaves the lesson where it is.
            .task {
              for await _ in NotificationCenter.default.notifications(
                named: UIResponder.keyboardDidShowNotification)
              where !store.isAsking {
                withAnimation {
                  scroll.scrollTo(Self.turnId, anchor: .bottom)
                }
              }
            }
          }
          .bottomBar(
            note: checkNote ?? recordInBar.note
              ?? (shown == nil ? nil : store.spokenDisputes[step.id]?.barNote),
            band: band(shown, step: step, explains: explains)
          ) {
            LessonActionBar(store: store, state: state, step: step, promptAudio: prompt.url)
          }
          .transformEnvironment(\.windowWidth) { width in
            if isPanelBeside, let pages { width = pages.primary }
          }
          .environment(recordInBar)
          // The hinge is the trailing page's safe area, so its content and the action bar stay
          // clear of the crease. One column keeps to the page before it, as `PaneSplit`'s does.
          .safeAreaPadding(.leading, spread?.gap ?? 0)
          .safeAreaPadding(.trailing, pages == nil ? space.lonePageInset : 0)
          .frame(width: isPanelBeside ? pages?.primary : nil)
          .frame(maxWidth: isPanelBeside ? nil : .infinity, maxHeight: .infinity, alignment: .top)

          if let pages, isPanelBeside {
            Group {
              if isExplainingBeside, let shown {
                VerdictExplainPane(close: store.closeExplain) {
                  LessonExplainView(shown: shown, store: store, recap: state.recap)
                }
              } else {
                LessonAskPanel(store: store, isBeside: true)
              }
            }
            .safeAreaPadding(.leading, pages.gap)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
          }
        }
        .background {
          if step.isRead, teachesKnowledge, !isUnsupported {
            LessonPaper()
          }
        }
        .paneSplit(spread != nil)
        .environment(\.passageBeside, spread?.passageBeside == true)
        .onPreferenceChange(VisibleRightAnswer.self) { visibleRightAnswer = $0 }
        .environment(\.isLessonStepChecked, isChecked)
        .environment(\.answerArrives, !state.reviewing)
        .environment(
          \.lessonScreenHeight,
          proxy.size.height + proxy.safeAreaInsets.top + proxy.safeAreaInsets.bottom
        )
        .environment(\.lessonPageHeight, proxy.size.height)
        .environment(store.promptAudio)
        .environment(work)
        .onChange(of: pages != nil, initial: true) { _, isSpread in
          store.isSpread = isSpread
        }
      }
      .ignoresStaleKeyboard()
      // A screen whose answer starts over (a missed question coming straight back) is made anew,
      // as another screen would be, so its canvas starts over too.
      .id(visit(step))
      .announcesBuddyOffer(.misses, isShown: store.showsStruggleOffer && !step.showsOwnResult)
      // A first miss's verdict leaves when the learner presses Try again or changes the answer,
      // which VoiceOver can't see: it hears this once, and Check is back.
      .announcesStatus(
        state.phase == .playing && !state.isSelfCorrecting
          && state.selfCorrected.contains(step.id)
          ? String(localized: "Change your answer, then check it again.", table: "Player")
          : nil
      )
      .onChange(of: prompt, initial: true) { _, shown in
        store.promptAudio.enter(prompt: shown.url, audio: audio)
      }
      .slowCheck(state.phase == .checking, isSlow: $isCheckSlow)
      .simultaneousGesture(TapGesture().onEnded { store.touches += 1 })
      .scrollDismissesKeyboard(.interactively)
      .answerSounds(
        verdict: state.countedVerdict(step.id).map(SoundCue.verdict), live: !state.reviewing,
        soundsEnabled: store.soundsEnabled
      )
      .onChange(of: shown?.fixing == true) { _, isFixing in
        if isFixing, !state.reviewing {
          Sounds.shared.play(.miss, silent: !store.soundsEnabled)
        }
      }
    }
  }
}

struct LessonPage<Content: View>: View {
  let store: LessonPlayerStore
  var fillsHeight = false
  @ViewBuilder let content: Content

  var body: some View {
    FillingScrollView(fillsHeight: fillsHeight) {
      VStack(alignment: .leading, spacing: 24) {
        content
      }
      .taskColumn(alignment: .leading)
    }
    .onScrollPhaseChange { _, phase in
      if phase != .idle {
        store.touches += 1
      }
    }
  }
}

private struct LessonIdeaHeader: View {
  let step: LessonStep
  let map: LessonSummary?

  var body: some View {
    if let map, let index = step.idea(in: map) {
      LessonIdeaStrip(summary: map, index: index)
    }
  }
}

/// Last, so a line arriving after the screen shows moves nothing. After a check the source is
/// Explain's.
private struct LessonStepNotes: View {
  let step: LessonStep
  let store: LessonPlayerStore
  let isChecked: Bool

  var body: some View {
    if let slot = step.exampleLineSlot {
      LessonExampleLine(everyday: slot.line, own: store.exampleLines[step.id])
    }

    if let citation = step.citation, !(isChecked && !step.isLanguageStep) {
      LessonCitationView(citation: citation)
    }
  }
}

extension LessonPlayerState.Notice {
  var line: String {
    switch self {
    case .answerNotSaved:
      String(
        localized: "Your answer here didn’t save. Answer it again to finish the lesson.",
        table: "Player")
    case .pictureReady:
      String(
        localized: "This question was waiting for its picture. Answer it to finish the lesson.",
        table: "Player")
    case .writingSkipped:
      String(
        localized: "Writing is off for today.", table: "Player")
    case .changeNotSaved:
      String(
        localized: "That didn’t save. Try again.", table: "Player",
        comment: "A change couldn't be saved")
    case .speakingSkipped:
      String(
        localized: "Speaking is off for today.", table: "Player",
        comment:
          "Shown after the learner chose \"I can't talk now\": the lesson's questions answered out loud are off until tomorrow. Word it like its twin \"Writing is off for today.\" (shown after \"Can't write now\"), naming the spoken questions the way that line names the written ones."
      )
    }
  }
}

extension LessonPlayerState {
  /// What the stage's notice says; a quick check shows its progress there instead.
  var noticeLine: String? {
    guard quickCheckProgress == nil else { return nil }

    return notice?.line
  }
}

/// Return does what the main button says, as on main.
struct LessonActionBar: View {
  let store: LessonPlayerStore
  let state: LessonPlayerState
  /// Nil on the lesson map, which is read like a screen.
  let step: LessonStep?
  var promptAudio: URL? = nil
  var isInExplain = false

  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.lessonTutor) private var tutor
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked
  @Environment(RecordInBar.self) private var recordInBar: RecordInBar?

  var body: some View {
    Group {
      if !isStacked || state.canGoBack || store.explaining != nil || promptAudio == nil {
        StepBackButton(
          label: Text(
            "Previous screen", tableName: "Player")
        ) {
          if store.explaining != nil {
            store.closeExplain()
          } else {
            store.goBack()
          }
        }
        .disabled(
          store.explaining == nil && (!state.canGoBack || recordInBar?.isChecking == true))
      }

      if step?.kind == .unsupported {
        UpdateAppButton { title, isBusy, open in
          BusyButton(isBusy: isBusy, action: open) {
            Text(title)
          }
          .buttonStyle(sizeClass == .compact ? .outline.tight : .outline)
        }
      }

      if showsDontKnow {
        Button {
          store.dontKnow()
        } label: {
          Text(
            "I don’t know yet", tableName: "Player"
          )
        }
        // Main's `QuestionDontKnow`: tighter on a phone, so Check keeps the larger part of the row.
        .buttonStyle(sizeClass == .compact ? .outline.tight : .outline)
      }

      if let promptAudio {
        LessonAudioButton(url: promptAudio, style: .bar)
      }

      Group {
        if state.phase == .playing, !state.isSelfCorrecting, let record = recordInBar?.button,
          recordInBar?.isChecking == false
        {
          record
        } else {
          primaryButton
        }
      }
      .barMainAction()

      // The buddy can't see a screen this build can't show, so there's nothing to ask about.
      if step?.kind != .unsupported, tutor.panel != nil {
        askButton
      }
    }
  }

  private var primaryButton: some View {
    let primary = primaryAction
    return BusyButton(isBusy: primary.isBusy) {
      switch primary.action {
      case .check:
        Task { await store.check(gradeActivity: activityGrade) }
      case .continueLesson:
        store.continueLesson()
      case .dontKnow:
        store.dontKnow()
      case .tryAgain:
        store.tryAgain()
      }
    } label: {
      TaskActionLabel(title: primary.title)
    }
    .disabled(primary.isDisabled)
    .keyboardShortcut(.defaultAction)
    .buttonStyle(.mainAction)
  }

  private var askButton: some View {
    let offers = store.showsStruggleOffer

    return TutorAskControl(offers: offers) {
      // Beside the lesson, Ask also closes the panel, as an inspector's button does; elsewhere it
      // opens it, including one left open beside the lesson before iPhone Duo closed.
      if isInExplain {
        store.askFromExplain()
      } else if store.isAsking, store.isSpread {
        store.isAsking = false
      } else {
        store.ask(suggestionId: offers ? "simpler" : nil)
      }
    }
    .tutorAskIcon()
    .overlay(alignment: .topTrailing) {
      if offers {
        Circle()
          .fill(Color(.foreground))
          .frame(width: 8, height: 8)
          .padding(4)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
    }
  }

  /// A written answer's way to see a good answer, left of Check.
  private var showsDontKnow: Bool {
    guard let step, step.isWriting, state.phase == .playing else {
      return false
    }

    return state.answers[step.id] == nil
  }

  private var activityGrade: ((ActivityStepContent, ActivityAnswer) -> Bool)? {
    step.flatMap(activityRenderers.grade(for:))
  }

  enum PrimaryKind {
    case check, continueLesson, dontKnow, tryAgain
  }

  /// Main's `EnterButton`: Return presses it, so its label stands alone.
  struct PrimaryAction {
    let action: PrimaryKind
    let title: LocalizedStringResource
    var isBusy = false
    var isDisabled = false

    /// The run confirms each move, then goes on from its consequence; the way back keeps the new
    /// run once a move changed; a rule saves where it has somewhere to, else it just continues;
    /// only the twist is checked, as any question.
    static func situation(
      _ step: LessonStep, state: LessonPlayerState, canKeep: (Situation) -> Bool
    ) -> PrimaryAction? {
      guard case .simulation(let content) = step.content else { return nil }

      switch content.screen {
      case .run where state.isRunDeciding(step.id, content: content):
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource("Confirm", table: "Player"),
          isDisabled: state.simulationChoices(step.id).count <= (state.revealed[step.id] ?? 0))
      case .run:
        return PrimaryAction(action: .continueLesson, title: LessonActionBar.continueTitle)
      case .wayBack where state.simulationChoices(step.id).isEmpty:
        return PrimaryAction(action: .continueLesson, title: LessonActionBar.continueTitle)
      case .wayBack:
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource(
            "Keep this one", table: "Player",
            comment:
              "After changing one move and comparing, keeps the new run as the learner's."
          ))
      case .rule where !canKeep(content.situation):
        return PrimaryAction(action: .continueLesson, title: LessonActionBar.continueTitle)
      case .rule:
        return PrimaryAction(
          action: .continueLesson, title: LocalizedStringResource("Save rule", table: "Player"))
      case .twist:
        return nil
      }
    }

    static func chapterCase(_ step: LessonStep, state: LessonPlayerState) -> PrimaryAction? {
      guard case .chapterCase(let content) = step.content else { return nil }
      switch CaseProgress(
        content: content, picks: state.simulationChoices(step.id),
        shown: state.revealed[step.id] ?? 0)
      {
      case .intro:
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource(
            "Start", table: "Player", comment: "[start-button] Starts a challenge after its intro"))
      case .ended:
        return PrimaryAction(
          action: .check,
          title: LocalizedStringResource(
            "See result", table: "Player"))
      case .deciding(_, _, _, let pending):
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource(
            "Confirm", table: "Player"),
          isDisabled: pending == nil)
      }
    }
  }

  private var primaryAction: PrimaryAction {
    guard let step else {
      return PrimaryAction(action: .continueLesson, title: Self.continueTitle)
    }

    if state.phase == .playing, recordInBar?.isChecking == true {
      return PrimaryAction(action: .check, title: checkTitle(step), isBusy: true)
    }

    if state.phase == .playing, state.isSelfCorrecting {
      return PrimaryAction(
        action: .tryAgain,
        title: LocalizedStringResource(
          "Try again", table: "Player",
          comment:
            "Button under a missed answer the learner gets to fix themselves: gives the answer back to change it."
        ))
    }

    switch state.phase {
    case .feedback:
      return PrimaryAction(action: .continueLesson, title: Self.continueTitle)
    case .checking:
      return PrimaryAction(
        action: .check, title: checkTitle(step), isBusy: true)
    case .playing, .map, .completed:
      break
    }

    // Passed like a finished screen, so it reads Continue wherever it is in the lesson.
    if step.kind == .unsupported {
      return PrimaryAction(action: .continueLesson, title: Self.continueTitle)
    }

    if let situation = PrimaryAction.situation(step, state: state, canKeep: store.canKeep) {
      return situation
    }

    // The learner's own rule moves on once it's a sentence, prefilled or built; never checked.
    if step.isSituationRule {
      return PrimaryAction(
        action: .continueLesson, title: Self.continueTitle,
        isDisabled: (state.currentAnswer ?? step.prefilledRule) == nil)
    }

    if step.isRead {
      if case .workedExample(let content) = step.content,
        (state.revealed[step.id] ?? 1) < content.steps.count
      {
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource(
            "Next step", table: "Player"))
      }

      return PrimaryAction(action: .continueLesson, title: Self.continueTitle)
    }

    if let chapterCase = PrimaryAction.chapterCase(step, state: state) { return chapterCase }

    // The opening guess reveals with or without a pick, under one label. The reveal often points at
    // the picture, so it waits for one still being drawn, as the options do.
    if state.revealsWithoutGuess {
      return PrimaryAction(
        action: .dontKnow, title: checkTitle(step),
        isDisabled: step.isRequiredPictureDrawing(openedAt: store.openedAt))
    }

    return PrimaryAction(
      action: .check, title: checkTitle(step),
      isDisabled: !step.canCheck(state.currentAnswer, openedAt: store.openedAt))
  }

  private func checkTitle(_ step: LessonStep) -> LocalizedStringResource {
    if step.isSituation {
      return LocalizedStringResource("See result", table: "Player")
    }

    if step.kind == .hook {
      return LocalizedStringResource(
        "See answer", table: "Player")
    }

    // A board checked pair by pair checks itself with its last pair, so its action waits as
    // Continue.
    return step.checksEachPair
      ? Self.continueTitle
      : LocalizedStringResource("Check", table: "Player")
  }

  private static let continueTitle = LocalizedStringResource(
    "Continue", table: "Player")
}

extension LessonStep {
  @MainActor
  var showsSortedBoard: Bool {
    if case .activity(let content) = self.content,
      content.template == ActivityRenderer.categorize.template
    {
      return true
    }
    return checksEachPair
  }

  /// Main's `checksEachPair`: a board that checks each pair as it's made and sends itself with the
  /// last one.
  @MainActor
  var checksEachPair: Bool {
    switch content {
    case .language(let exercise, _): exercise.kind == .matchColumns
    case .activity(let content): content.template == ActivityRenderer.matchPairs.template
    default: false
    }
  }

  func canCheck(_ answer: LessonAnswer?, openedAt: Date) -> Bool {
    guard let answer, !isRequiredPictureDrawing(openedAt: openedAt) else {
      return false
    }

    return switch answer {
    case .typedAnswer(let text), .spokenAnswer(let text):
      !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    case .fillBlank(let answers):
      !answers.contains { $0.isEmpty }
    case .reading(let words), .listening(let words):
      !words.isEmpty
    case .matchColumns(let pairs, _):
      if case .language(let exercise, _) = content {
        pairs.count == (exercise.content.pairs ?? []).count
      } else {
        false
      }
    default:
      true
    }
  }

}

private struct LessonNotice: View {
  let state: LessonPlayerState
  let store: LessonPlayerStore

  var body: some View {
    if let step = state.currentStep, store.refusedSteps.contains(step.id), state.notice == nil {
      let message = [
        String(localized: "An answer wasn’t saved.", table: "Mock"),
        String(localized: "This question comes back at the end of the lesson", table: "Player"),
      ].joined(separator: " ")
      Label(message, systemImage: "icloud.slash")
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .announcesStatus(message)
    } else if let quickCheck = state.quickCheckProgress {
      Chip(
        Text(
          "Quick check · \(quickCheck.current) of \(quickCheck.total)", tableName: "Player"),
        systemImage: "bolt")
    } else if state.isSecondTry {
      Chip(
        Text(
          "Again", tableName: "Player",
          comment:
            "Chip over a lesson question the learner missed earlier, now asked again at the lesson's end."
        ),
        systemImage: "arrow.counterclockwise")
    } else if let order = state.orderNotice, state.notice == nil {
      orderNotice(order)
    } else {
      switch state.notice {
      case .answerNotSaved:
        Label {
          Text(LessonPlayerState.Notice.answerNotSaved.line)
        } icon: {
          Image(systemName: "icloud.slash")
        }
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .waitsForAnswer(state.phase == .playing)
      case .pictureReady:
        Label {
          Text(LessonPlayerState.Notice.pictureReady.line)
        } icon: {
          Image(systemName: "photo")
        }
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .waitsForAnswer(state.phase == .playing)
      case .changeNotSaved:
        Label {
          Text(LessonPlayerState.Notice.changeNotSaved.line)
        } icon: {
          Image(systemName: "icloud.slash")
        }
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      case .writingSkipped:
        skipped(.writingSkipped, systemImage: "pencil.slash")
      case .speakingSkipped:
        skipped(.speakingSkipped, systemImage: "mic.slash")
      case nil:
        EmptyView()
      }
    }
  }

  /// The app changed the goal's order; "Change" plays this lesson the other way and keeps that
  /// pick for the goal.
  private func orderNotice(_ order: LessonOrderValue) -> some View {
    HStack {
      Label {
        if order == .tryFirst {
          Text(
            "Lessons now let you try first, since you often pick that.",
            tableName: "Player",
            comment:
              "Shown once, on the first screen of a lesson, after the app changed the course's lessons to put the situation (something to decide or try) before its explanation, because the learner kept choosing that."
          )
        } else {
          Text(
            "Lessons now explain first, since you often pick that.",
            tableName: "Player",
            comment:
              "Shown once, on the first screen of a lesson, after the app changed the course's lessons to put the explanation before the situation, because the learner kept choosing that."
          )
        }
      } icon: {
        Image(systemName: "arrow.up.arrow.down")
      }
      .foregroundStyle(.mutedForeground)

      Spacer(minLength: 8)

      Button {
        store.switchOrder(keep: true)
      } label: {
        Text(
          "Change", tableName: "Player",
          comment:
            "Button beside the line saying lessons now start differently: plays this lesson the other way and keeps that choice for the course."
        )
      }
      .buttonStyle(.ghost.onEdge(.trailing))
    }
    .typeStyle(.note)
  }

  private func skipped(_ notice: LessonPlayerState.Notice, systemImage: String) -> some View {
    HStack {
      Label {
        Text(notice.line)
      } icon: {
        Image(systemName: systemImage)
      }
      .foregroundStyle(.mutedForeground)

      Spacer(minLength: 8)

      if state.skipRestore != nil {
        let canRestore = state.phase == .playing

        Button {
          store.restoreSkipped()
        } label: {
          Text(
            "Turn back on", tableName: "Player"
          )
        }
        .buttonStyle(.ghost.onEdge(.trailing))
        .opacity(canRestore ? 1 : 0)
        .disabled(!canRestore)
        .accessibilityHidden(!canRestore)
      }
    }
    .typeStyle(.note)
  }
}

extension View {
  /// A line that asks for an answer is over once the answer is checked: it goes clear and keeps its
  /// room, so nothing under it moves.
  fileprivate func waitsForAnswer(_ isWaiting: Bool) -> some View {
    opacity(isWaiting ? 1 : 0).accessibilityHidden(!isWaiting)
  }
}

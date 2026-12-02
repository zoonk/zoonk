import SwiftUI

struct LessonStageView: View {
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.lessonTutor) private var tutor
  @Environment(\.lessonAudio) private var audio
  @Environment(\.spokenAnswerRecording) private var recording
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.activityRenderers) private var activityRenderers
  @State private var isCheckSlow = false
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

  /// What a step has added under the rest, where the page may have run out of room: "Show the
  /// next step" adds a worked example's step, and each decision a challenge's replies and what
  /// comes next. As on main, a challenge's first screen after its intro adds nothing.
  private func addedBelow(_ step: LessonStep) -> Int? {
    switch step.kind {
    case .workedExample: state.revealed[step.id]
    case .challenge: max((state.revealed[step.id] ?? 0) - 1, 0)
    default: nil
    }
  }

  /// The open decision's chart scrolls into view ahead of the turn, so the learner reads the data
  /// before the choices.
  private func decisionVisual(_ step: LessonStep) -> String? {
    guard case .challenge(let content) = step.content else {
      return nil
    }

    return ChallengeProgress(
      content: content, picks: state.challengePicks(step.id), shown: state.revealed[step.id] ?? 0
    ).decisionVisual
  }

  private func showDecisionVisual(_ scroll: ScrollViewProxy) {
    withAnimation(reduceMotion ? nil : .default) {
      scroll.scrollTo(ChallengeStepView.decisionVisualId)
    }
  }

  /// Main's verdict is a live status region: VoiceOver says the bar whole as it arrives, wherever
  /// focus is.
  private func announce(_ shown: ShownVerdict, step: LessonStep) {
    var announcement = AttributedString(
      LessonBarVerdict.announcement(
        shown, language: store.lesson?.language,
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
          "We couldn't check your answer this time. Try again.", table: "Player",
          comment: "The server couldn't grade a written or spoken answer"))
    }

    if isCheckSlow, state.phase == .checking {
      return BarNote(
        LocalizedStringResource(
          "Still checking. This is taking longer than usual.", table: "Player",
          comment: "Grading the answer is taking longer than usual"), tone: .status)
    }

    return nil
  }

  private func visit(_ step: LessonStep) -> String {
    "\(step.id)/\(state.rounds[step.id] ?? 0)"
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

  /// The verdict in the bar's band, in its tone. The band rises with a check, and comes back still
  /// when the learner looks back at an answered screen.
  private func band(_ shown: ShownVerdict?, step: LessonStep, explains: Bool) -> BarBand? {
    guard let shown else { return nil }

    let save: VerdictSave? =
      shown.result.map { $0.savedMistake && !$0.isCorrect ? .saved : nil } ?? nil

    return BarBand(tone: shown.verdict.tone, arrives: !state.reviewing) {
      LessonBarVerdict(
        shown: shown, language: store.lesson?.language, save: save,
        streak: state.hyperdriveStreak(for: step.id),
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
        lockedAnswer: state.phase == .playing ? nil : state.currentAnswer,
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
        // While asking or explaining on a spread, the screen shows whole in one column on the
        // leading page, so the learner sees what it's about, and the panel has the trailing page.
        let isExplainingBeside = pages != nil && isExplaining
        let isAskingBeside = pages != nil && store.isAsking && !isExplainingBeside
        let isPanelBeside = isAskingBeside || isExplainingBeside
        let spread = isPanelBeside ? nil : pages
        // Help that's always beside a teaching screen leaves its pause nothing to offer.
        let offersHelp =
          spread != nil && step.teachesInText && tutor.panel != nil && !store.isGuest
        let recap = state.recap
        let map = store.lesson?.taggedSummary
        let teachesKnowledge = store.lesson?.targetLanguage == nil
        let offersDidntGetIt = store.lesson?.offersDidntGetIt(on: step) == true
        let opensWithMap = step.opensLesson && map != nil
        let isUnsupported = step.kind == .unsupported
        let bankAtBottom = spread == nil && step.keepsBankAtBottom(spokenMode: spokenMode)

        HStack(spacing: 0) {
          if let pages = spread {
            ScrollViewReader { scroll in
              LessonPage(store: store, fillsHeight: opensWithMap) {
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
              // A worked example adds its steps beside this page; a challenge adds to its end.
              .onChange(of: step.kind == .challenge ? addedBelow(step) : nil) {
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
            LessonPage(
              store: store, fillsHeight: bankAtBottom || (spread == nil && opensWithMap)
            ) {
              if spread == nil {
                LessonNotice(state: state, store: store)
              }

              VStack(alignment: .leading, spacing: 20) {
                if spread == nil {
                  LessonIdeaHeader(step: step, map: map)
                  LessonStepView(step: step, state: state, store: store, part: .screen)
                }

                // One container, so the id names the whole turn rather than each of its views.
                VStack(alignment: .leading, spacing: 20) {
                  LessonStepView(step: step, state: state, store: store, part: .turn)

                  if offersHelp {
                    LessonScreenHelp(store: store)
                  }
                }
                .id(Self.turnId)

                if spread == nil {
                  LessonStepNotes(step: step, store: store, isChecked: isChecked)
                }
              }

              // Main's `LessonSpokenWords`: how each word of a spoken answer sounded stays on the
              // page, under the answer, where there's room to practice one.
              if isChecked, case .spokenAnswer(let content, _) = step.content,
                let heard = state.currentResult?.heard
              {
                LessonSpokenWordsView(heard: heard, language: content.language)
              }

              if spread == nil, offersDidntGetIt {
                LessonDidntGetIt(store: store)
              } else if step.strugglePause != nil, !offersHelp, !offersDidntGetIt {
                LessonPauseOffer(step: step, store: store)
              }

              // After a check, what the question rests on is Explain's.
              if spread == nil, !isChecked, let recap {
                recapView(recap, on: step)
              }
            }
            // The bar grows into the verdict over the page's foot, so the answer the learner just
            // gave comes up over it.
            .onChange(of: shown) { old, shown in
              guard let shown else { return }

              withAnimation(reduceMotion ? nil : .easeOut(duration: 0.2)) {
                scroll.scrollTo(Self.turnId, anchor: .bottom)
              }

              if old?.verdict.name != shown.verdict.name || old?.step.id != shown.step.id {
                announce(shown, step: step)
              }
            }
            // A worked example's newest step is its last. A challenge's turn is its newest
            // decision, which main scrolls into view as little as it can.
            .onChange(of: addedBelow(step)) {
              // A spread shows the chart on the other page; this one still shows the turn.
              guard spread != nil || decisionVisual(step) == nil else { return }
              withAnimation(reduceMotion ? nil : .default) {
                scroll.scrollTo(Self.turnId, anchor: step.kind == .challenge ? nil : .bottom)
              }
            }
            .onChange(of: decisionVisual(step)) { _, visual in
              if spread == nil, visual != nil { showDecisionVisual(scroll) }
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
            note: checkNote ?? recordInBar.note,
            band: band(shown, step: step, explains: explains)
          ) {
            LessonActionBar(
              store: store, state: state, step: step, promptAudio: prompt.url,
              showsOwnAsk: offersHelp || offersDidntGetIt)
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
      // A screen whose answer starts over (a missed question coming straight back) is made anew,
      // as another screen would be, so its canvas starts over too.
      .id(visit(step))
      .announcesBuddyOffer(.misses, isShown: store.showsStruggleOffer && !step.showsOwnResult)
      // A first miss's verdict leaves when the learner presses Try again or changes the answer,
      // which VoiceOver can't see: it hears this once, and Check is back.
      .announcesStatus(
        state.phase == .playing && state.notice != .selfCorrect
          && state.selfCorrected.contains(step.id)
          ? String(localized: "Change your answer, then check it again.", table: "Player")
          : nil
      )
      .onChange(of: prompt, initial: true) { _, shown in
        store.promptAudio.enter(prompt: shown.url, audio: audio)
      }
      .task(id: step.id) {
        if step.hasExampleLineSlot {
          await store.loadExampleLine(stepId: step.id)
        }
      }
      .slowCheck(state.phase == .checking, isSlow: $isCheckSlow)
      .simultaneousGesture(TapGesture().onEnded { store.touches += 1 })
      .scrollDismissesKeyboard(.interactively)
      .onChange(of: state.countedVerdict(step.id)) { _, isCorrect in
        if let isCorrect, !state.reviewing {
          Sounds.shared.play(isCorrect ? .right : .miss, silent: !store.soundsEnabled)
        }
      }
      // The first miss on a word bank is a verdict too, with its sound.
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
    LessonExampleLine(line: store.exampleLines[step.id])

    if let citation = step.citation, !(isChecked && !step.isLanguageStep) {
      LessonCitationView(citation: citation)
    }
  }
}

extension LessonPlayerState.Notice {
  var line: String {
    switch self {
    case .selfCorrect:
      String(
        localized: "Not quite. Look again and fix it yourself, then check.", table: "Player",
        comment: "A wrong language answer the learner can fix once")
    case .answerNotSaved:
      String(
        localized: "Your answer here didn't save. Answer it again to finish the lesson.",
        table: "Player",
        comment: "The lesson came back to a screen whose answer was never saved")
    case .pictureReady:
      String(
        localized: "This question was waiting for its picture. Answer it to finish the lesson.",
        table: "Player",
        comment: "A question left out while its picture was drawn came back once it was drawn")
    case .writingSkipped:
      String(
        localized: "Writing is off for today.", table: "Player")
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
    quickCheckProgress == nil ? notice?.line : nil
  }
}

/// Return does what the main button says, as on main.
struct LessonActionBar: View {
  let store: LessonPlayerStore
  let state: LessonPlayerState
  /// Nil on the lesson map, which is read like a screen.
  let step: LessonStep?
  var promptAudio: URL? = nil
  var showsOwnAsk = false
  /// The row as Explain's foot on a phone: the way back closes Explain and the buddy opens after
  /// it, and every control keeps its place.
  var isInExplain = false

  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.lessonTutor) private var tutor
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(RecordInBar.self) private var recordInBar: RecordInBar?

  var body: some View {
    Group {
      // Dimmed rather than hidden where it can't go back, so checking an answer or recording moves
      // nothing in the row.
      StepBackButton(
        label: Text(
          "Previous screen", tableName: "Player", comment: "Goes back one screen in the lesson")
      ) {
        if store.explaining != nil {
          store.closeExplain()
        } else {
          store.goBack()
        }
      }
      .disabled(
        store.explaining == nil && (!state.canGoBack || recordInBar?.isChecking == true))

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
            "I don't know yet", tableName: "Player",
            comment:
              "Reveals the answer: a good answer to a written question, or the answer to the lesson's opening guess"
          )
        }
        // Main's `QuestionDontKnow`: tighter on a phone, so Check keeps the larger part of the row.
        .buttonStyle(sizeClass == .compact ? .outline.tight : .outline)
      }

      if let promptAudio {
        LessonAudioButton(url: promptAudio, style: .bar)
      }

      Group {
        if state.phase == .playing, state.notice != .selfCorrect, let record = recordInBar?.button,
          recordInBar?.isChecking == false
        {
          record
        } else {
          primaryButton
        }
      }
      .barMainAction()

      // The buddy can't see a screen this build can't show, so there's nothing to ask about.
      if step?.kind != .unsupported,
        showsLessonAsk(
          isExplanation: step?.kind == .explanation, hasPanel: tutor.panel != nil,
          hasOwnAsk: showsOwnAsk)
      {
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
      Text(primary.title)
    }
    .disabled(primary.isDisabled)
    .keyboardShortcut(.defaultAction)
    .buttonStyle(.mainAction)
  }

  /// After two misses on one idea the button says the buddy has another way to explain it: the
  /// buddy glances once and a dot stays until it's opened, and it opens with "Explain it more
  /// simply" ready.
  private var askButton: some View {
    let offers = store.showsStruggleOffer

    return Button {
      // Beside the lesson, Ask also closes the panel, as an inspector's button does; elsewhere it
      // opens it, including one left open beside the lesson before iPhone Duo closed.
      if isInExplain {
        store.askFromExplain()
      } else if store.isAsking, store.isSpread {
        store.isAsking = false
      } else {
        store.ask(suggestionId: offers ? "simpler" : nil)
      }
    } label: {
      TutorAskLabel(offers: offers)
    }
    .tutorAskIcon()
    .overlay(alignment: .topTrailing) {
      if offers {
        Circle()
          .fill(Color(.foreground))
          .frame(width: 8, height: 8)
          .padding(4)
          .accessibilityHidden(true)
      }
    }
  }

  /// A written answer's way to see a good answer, left of Check, when "Explain first" isn't offered.
  private var showsDontKnow: Bool {
    guard let step, step.isWriting, state.phase == .playing, !state.canExplainFirst else {
      return false
    }

    return state.answers[step.id] == nil
  }

  private var activityGrade: ((ActivityStepContent, ActivityAnswer) -> Bool)? {
    step.flatMap(activityRenderers.grade(for:))
  }

  private enum PrimaryKind {
    case check, continueLesson, dontKnow, tryAgain
  }

  /// Main's `EnterButton`: Return presses it, so its label stands alone.
  private struct PrimaryAction {
    let action: PrimaryKind
    let title: LocalizedStringResource
    var isBusy = false
    var isDisabled = false
  }

  private var primaryAction: PrimaryAction {
    guard let step else {
      return PrimaryAction(action: .continueLesson, title: Self.continueTitle)
    }

    if state.phase == .playing, recordInBar?.isChecking == true {
      return PrimaryAction(action: .check, title: checkTitle(step), isBusy: true)
    }

    if state.phase == .playing, state.notice == .selfCorrect {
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

    if step.isRead {
      if case .workedExample(let content) = step.content,
        (state.revealed[step.id] ?? 1) < content.steps.count
      {
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource(
            "Next step", table: "Player",
            comment: "Reveals the next part of a worked example"))
      }

      return PrimaryAction(
        action: .continueLesson,
        title: state.isLastScreen
          ? Self.continueTitle
          : LocalizedStringResource(
            "Next", table: "Player", comment: "Moves to the next screen of the lesson"))
    }

    if case .challenge(let content) = step.content {
      switch ChallengeProgress(
        content: content, picks: state.challengePicks(step.id), shown: state.revealed[step.id] ?? 0)
      {
      case .intro:
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource(
            "Start", table: "Player", comment: "Starts a challenge after its intro"))
      case .ended:
        return PrimaryAction(
          action: .check,
          title: LocalizedStringResource(
            "See result", table: "Player", comment: "Checks a finished challenge"))
      case .deciding(_, _, _, let pending):
        return PrimaryAction(
          action: .continueLesson,
          title: LocalizedStringResource(
            "Confirm", table: "Player", comment: "Confirms a decision in a challenge"),
          isDisabled: pending == nil)
      }
    }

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
    if step.kind == .hook {
      return LocalizedStringResource(
        "See answer", table: "Player", comment: "Reveals a hook's answer after a guess")
    }

    // A board checked pair by pair checks itself with its last pair, so its action waits as
    // Continue.
    return step.checksEachPair
      ? Self.continueTitle
      : LocalizedStringResource("Check", table: "Player", comment: "Checks the learner's answer")
  }

  private static let continueTitle = LocalizedStringResource(
    "Continue", table: "Player", comment: "Moves past a screen or a verdict")
}

extension LessonStep {
  var showsOwnResult: Bool {
    kind == .challenge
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

  /// One column gives a word bank's turn the page's spare height, so the bank waits at its
  /// bottom, under the thumb, and holds still while the answer grows.
  func keepsBankAtBottom(spokenMode: SpokenAnswerMode? = nil) -> Bool {
    if spokenMode == .listen {
      return true
    }

    guard case .language(let exercise, _) = content else {
      return false
    }

    return [.reading, .listening, .fillBlank].contains(exercise.kind)
  }
}

private struct LessonNotice: View {
  let state: LessonPlayerState
  let store: LessonPlayerStore

  var body: some View {
    if let quickCheck = state.quickCheckProgress {
      Chip(
        Text(
          "Quick check\u{00A0}· \(quickCheck.current) of \(quickCheck.total)", tableName: "Player",
          comment: "While \"I already know this\" asks the lesson's checks"),
        systemImage: "bolt")
    } else if state.isSecondTry, state.phase == .playing {
      Chip(
        Text(
          "Second try", tableName: "Player",
          comment:
            "Chip over a lesson question the learner missed earlier, now asked again at the lesson's end."
        ),
        systemImage: "arrow.counterclockwise")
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
      case .pictureReady:
        Label {
          Text(LessonPlayerState.Notice.pictureReady.line)
        } icon: {
          Image(systemName: "photo")
        }
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      case .writingSkipped:
        skipped(.writingSkipped, systemImage: "pencil.slash")
      case .speakingSkipped:
        skipped(.speakingSkipped, systemImage: "mic.slash")
      case .selfCorrect, nil:
        EmptyView()
      }
    }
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
            "Turn back on", tableName: "Player",
            comment:
              "Takes back \"Skip writing questions today\" or \"I can't talk now\": the questions it left out come back"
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

func showsLessonAsk(isExplanation: Bool, hasPanel: Bool, hasOwnAsk: Bool) -> Bool {
  hasPanel && !(isExplanation && hasOwnAsk)
}

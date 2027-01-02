import SwiftUI

extension BarNote {
  /// A check that failed or runs slow, in the bar's note over the button that sent it; on a spoken
  /// screen it takes the recording's line's place while it shows.
  static func lessonCheck(failed: Bool, slow: Bool) -> BarNote? {
    if failed {
      return BarNote(
        LocalizedStringResource(
          "We couldn’t check your answer this time. Try again.", table: "Player"))
    }

    if slow {
      return BarNote(
        LocalizedStringResource(
          "Still checking. This is taking longer than usual.", table: "Player"), tone: .status)
    }

    return nil
  }
}

struct LessonStageView: View {
  @Environment(\.windowWidth) private var windowWidth
  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.isWideBar) private var isWide
  @Environment(\.lessonTutor) private var tutor
  @Environment(\.lessonBuddy) private var buddy
  @Environment(\.lessonAudio) private var audio
  @Environment(\.spokenAnswerRecording) private var recording
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.activityRenderers) private var activityRenderers
  @State private var isCheckSlow = false
  @State private var visibleRightAnswer: String?
  /// A spoken answer's Record button is the bar's main action, where Check is on other steps, with
  /// what to do with it right over the bar.
  @State private var recordInBar = RecordInBar()
  @State private var toolInBar = ToolInBar()

  let store: LessonPlayerStore
  let state: LessonPlayerState

  private struct ShownPrompt: Equatable {
    let stepId: String
    let url: URL?
    let line: URL?
  }

  private static let turnId = "turn"
  private static let screenId = "screen"
  /// Under it, a drawn lesson's drawing and its words come before the strip over them.
  private static let ideaHeight: CGFloat = 744
  /// How long the bar takes to rise to a verdict.
  private static let verdictRise = 250

  private var listenAgain: Bool {
    state.isSelfCorrecting && state.currentStep?.isHeard != true
      && store.promptAudio.prompt != nil && store.promptAudio.failed == nil
  }

  private func announce(_ shown: ShownVerdict, step: LessonStep) {
    guard step.drawnBoard == nil else {
      let words = [String(localized: Self.boardDone), shown.result?.feedback].compactMap(\.self)
      return announcePolitely(words.joinedSentences())
    }

    var announcement = AttributedString(
      LessonBarVerdict.announcement(
        shown, language: store.lesson?.language, listenAgain: listenAgain,
        answersOnCanvas: shown.answersOnCanvas(activityRenderers),
        comesBack: state.queue.lastIndex(of: step.id).map { $0 > state.position } ?? false))
    announcement.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(announcement).post()
  }

  private var checkNote: BarNote? {
    BarNote.lessonCheck(failed: state.checkFailed, slow: isCheckSlow && state.phase == .checking)
  }

  /// Where a try on a tool shows: the options it was picked from, or a result at the canvas's foot.
  private func tryEnd(_ step: LessonStep) -> (id: String, anchor: UnitPoint?)? {
    if step.shownTool != nil { return (Self.screenId, .bottom) }
    guard let tool = step.handsOn, state.practiceView != .bridge else { return nil }
    if tool.renderer?.endsWithResult == true { return (Self.turnId, .bottom) }
    if case .choice = tool.check { return (ActivityStepView.answerId, nil) }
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
    if state.phase == .feedback, case .activity(let content) = step.content,
      let assessment = PracticeAssessment(sketch: state.currentResult?.sketch)
    {
      return assessment.band(
        content: content, arrives: !state.reviewing, next: store.continueLesson)
    }
    if let player = store.drawnPlayer(for: step) {
      return player.band(arrives: !player.isPast, soundsEnabled: store.soundsEnabled)
    }
    if let said = said(on: step) {
      return BarBand(tone: said.tone, arrives: !state.reviewing) {
        ToolResult(said: said, replay: toolInBar.canReplay ? toolInBar.replayed : nil)
      }
    }
    guard let shown else { return nil }

    // The voice says it and the answers show it, so only the bar's color is left to add.
    if step.isHeard {
      return BarBand(tone: shown.tone, arrives: !state.reviewing) { Color.clear.frame(height: 0) }
    }

    let save: VerdictSave? =
      shown.result.map { $0.savedMistake && !$0.isCorrect ? .saved : nil } ?? nil

    if step.drawnBoard != nil {
      return BarBand(tone: .right, arrives: !state.reviewing) {
        VerdictBar(tone: .right) {
          VerdictBarHeader(Text(Self.boardDone)) {
            if let save { VerdictBarSave(save: save) }
          }
          if let explanation = shown.result?.feedback {
            VerdictBarReason { LessonRichText(explanation) }
          }
        }
      }
    }

    let dispute = store.spokenDisputes[step.id]

    return BarBand(tone: shown.tone, arrives: !state.reviewing, dispute: dispute) {
      LessonBarVerdict(
        shown: shown, language: store.lesson?.language, visibleAnswer: visibleRightAnswer,
        save: save,
        listenAgain: listenAgain,
        streak: state.hyperdriveStreak(for: step.id), dispute: dispute,
        explain: explains ? { openExplain(shown, step: step) } : nil)
    }
  }

  /// What the last press or try on a tool came to: in the tool's own words, or why it isn't it.
  private func said(on step: LessonStep) -> ToolInBar.Said? {
    if let said = toolInBar.said { return said }
    guard state.phase == .playing, state.missedTry != nil, let tool = step.handsOn,
      tool.renderer?.saysMiss != true
    else {
      return nil
    }
    let answer: ActivityAnswer? =
      if case .activity(let answer) = state.currentAnswer { answer } else { nil }
    return ToolInBar.Said(text: tool.missLine(answer))
  }

  private static let boardDone = LocalizedStringResource(
    "Everything’s in place", table: "Player",
    comment:
      "Once the learner has put every situation on the drawing it goes with, whatever they missed along the way."
  )

  private func openExplain(_ shown: ShownVerdict, step: LessonStep) {
    store.explain(visit(step))

    store.services.track(
      .answerExplained(stepKind: step.kind.rawValue, verdict: shown.verdict.name))
  }

  var body: some View {
    if let step = state.currentStep {
      let spokenMode = step.spokenAnswerMode(
        canSpeak: recording.input != nil, cantTalk: store.cantTalkToday,
        cantListen: store.cantListenToday, comesBack: state.isSecondTry,
        answer: state.currentAnswer,
        heard: state.currentResult?.heard)
      let prompt = ShownPrompt(
        stepId: step.id,
        url: step.shownPromptAudio(spokenMode: spokenMode, cantListen: store.cantListenToday),
        line: step.lineAudio(
          spokenMode: spokenMode,
          isShown: state.currentResult != nil || state.helped.contains(step.id)))
      let reply = ReplyLine(step: step, language: store.lesson?.targetLanguage)
      let shown = ShownVerdict(state)
      let sound = step.drawnBoard == nil ? state.countedVerdict(step.id) : nil
      let player = store.drawnPlayer(for: step)
      let said = said(on: step)
      let work = store.work(for: step.id, round: state.rounds[step.id] ?? 0)
      let explains =
        step.drawnBoard == nil
        && shown.map { store.explains($0, renderers: activityRenderers, work: work) } ?? false
      let isExplaining = explains && store.explaining == visit(step)
      let isChecked = state.phase == .feedback
      // A reader, so a wide screen never shows the one-column version first.
      GeometryReader { proxy in
        let space = PaneSpace(proxy)
        let window = CGSize(width: windowWidth, height: windowHeight)
        // Ask and Explain fill a page of their own beside any screen.
        let pages = space.panes(
          primaryShare: 0.5, stacked: isStacked, window: window, reading: .page)
        let isExplainingBeside = pages != nil && isExplaining
        let isAskingBeside = pages != nil && store.isAsking && !isExplainingBeside
        let isPanelBeside = isAskingBeside || isExplainingBeside
        let spread =
          isPanelBeside
          ? nil
          : space.panes(
            primaryShare: 0.5, stacked: isStacked, window: window,
            reading: store.appliedFigure(for: step.id) == nil ? step.reading : .page)
        // Help that's always beside a teaching screen leaves its pause nothing to offer.
        let offersHelp =
          spread != nil && step.teachesInText && tutor.panel != nil && buddy?.answers != false
        let recap = step.drawnBoard == nil ? state.recap : nil
        let showsIdea =
          (store.drawing == nil && store.lesson?.icons == nil)
          || proxy.size.height >= Self.ideaHeight
        let map = store.lesson?.summary
        let teachesKnowledge = store.lesson?.targetLanguage == nil
        let isUnsupported = step.kind == .unsupported
        // A bank sits by the thumb on a phone, and endings share the height that's left there; on a
        // wide window, as on main, both keep their own.
        let fillsHeight =
          step.drawnBoard != nil
          ? !DrawnBoardView.isWide(windowWidth, isPaneSplit: spread != nil)
          : spread == nil && !isWide
            && step.hasWordBank(answer: state.currentAnswer, spokenMode: spokenMode)

        HStack(spacing: 0) {
          if let pages = spread {
            LessonPage(store: store, centersContent: step.isHeard) {
              LessonNotice(state: state, store: store)

              VStack(alignment: .leading, spacing: 20) {
                if !step.isHeard { LessonIdeaHeader(step: step, map: showsIdea ? map : nil) }
                LessonStepView(step: step, state: state, store: store, part: .screen)
                LessonStepNotes(step: step, store: store, isChecked: isChecked)
              }
              .id(Self.screenId)

              // The page the learner reads ends with what the question rests on.
              if let recap, !step.isHeard {
                recapView(recap, on: step)
              }
            }
            .frame(width: pages.primary)
          }

          let practicing = step.practice != nil && state.practiceView != .bridge
          ScrollViewReader { scroll in
            LessonPage(
              store: store, fillsHeight: fillsHeight, centersContent: step.isHeard,
              spacing: practicing ? 4 : 24
            ) {
              if spread == nil {
                LessonNotice(state: state, store: store)
              }

              VStack(alignment: .leading, spacing: practicing ? 8 : 20) {
                if spread == nil {
                  if !step.isHeard { LessonIdeaHeader(step: step, map: showsIdea ? map : nil) }
                  LessonStepView(step: step, state: state, store: store, part: .screen)
                }

                // One container, so the id names the whole turn rather than each of its views.
                VStack(
                  alignment: .leading,
                  spacing: practicing ? 4 : (spread?.passageBeside == true ? 8 : 20)
                ) {
                  LessonStepView(step: step, state: state, store: store, part: .turn)
                    .id(visit(step))

                  PracticeHints(
                    state: state, personal: state.personalHints,
                    visible: store.isVisible && !store.isAsking && store.explaining == nil,
                    next: store.showPracticeHint
                  ) {
                    store.select(.activity(.solution))
                    Task { await store.check(gradeActivity: activityRenderers.grade(for: step)) }
                  }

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
                let result = state.currentResult, let heard = result.heard, !result.isCorrect,
                !result.isDisputed
              {
                LessonSpokenWordsView(
                  heard: heard, language: content.language, line: content.targetText,
                  needsSound: content.romanization != nil,
                  transcript: result.answerText,
                  take: state.reviewing ? nil : store.spokenDisputes[step.id]?.localTake)
              }

              if spread == nil, !isChecked, !step.isHeard, let recap {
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
            .announcesStatus(player?.said ?? said?.spoken)
            // What came out rises over the page's foot, so a drawing left under it comes back up.
            .onChange(of: player?.said) { _, said in
              guard said != nil else { return }
              withAnimation(reduceMotion ? nil : .default) {
                scroll.scrollTo(Self.screenId, anchor: .top)
              }
            }
            .onChange(of: step.kind == .workedExample ? state.revealed[step.id] : nil) {
              withAnimation(reduceMotion ? nil : .default) {
                scroll.scrollTo(Self.turnId, anchor: .bottom)
              }
            }
            // As main's `RevealWhenShown`, a checked answer scrolls into sight over the verdict
            // under it, a screen come back to already checked included, once the bar has its
            // new height.
            .onChange(of: isChecked || said != nil, initial: true) { _, hasCome in
              let end = tryEnd(step)
              guard hasCome, isChecked || end != nil else { return }
              Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(Self.verdictRise))
                withAnimation(reduceMotion ? nil : .default) {
                  if let end {
                    scroll.scrollTo(end.id, anchor: end.anchor)
                  } else if step.practice != nil || step.showsSortedBoard
                    || shown?.isSolution == true
                  {
                    scroll.scrollTo(Self.screenId, anchor: .top)
                  } else {
                    scroll.scrollTo(ActivityStepView.answerId)
                  }
                }
              }
            }
            // Raising the keyboard reveals only a field's text; the learner's turn shows whole above
            // the action bar instead. A practice's turn is its whole canvas, which can hold several
            // fields, so there the field being typed in keeps the place iOS gives it. Typing to Ask
            // leaves the lesson where it is.
            .task {
              for await _ in NotificationCenter.default.notifications(
                named: UIResponder.keyboardDidShowNotification)
              where !store.isAsking && step.practice == nil {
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
            LessonActionBar(
              store: store, state: state, step: step,
              promptAudio: step.isHeard ? nil : prompt.url ?? prompt.line)
          }
          .transformEnvironment(\.windowWidth) { width in
            if isPanelBeside, let pages { width = pages.primary }
          }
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
          if step.isRead, !step.isDrawnTry, teachesKnowledge, !isUnsupported, !step.isHeard {
            LessonPaper()
          }
        }
        .paneSplit(spread != nil)
        // The progress over the stage spans both pages beside a panel too.
        .preference(key: PaneSplitKey.self, value: spread != nil || isPanelBeside)
        .environment(\.passageBeside, spread?.passageBeside == true)
        .onPreferenceChange(VisibleRightAnswer.self) { visibleRightAnswer = $0 }
        .environment(\.answerArrives, !state.reviewing)
        .environment(
          \.lessonScreenHeight,
          proxy.size.height + proxy.safeAreaInsets.top + proxy.safeAreaInsets.bottom
        )
        .environment(\.lessonPageHeight, proxy.size.height)
        .environment(\.replyLine, reply)
        .environment(\.sentReplies, state.sentReplies(in: step))
        .environment(recordInBar)
        .environment(toolInBar)
        .environment(
          \.uploadSketch,
          store.services.help.contains(.photos)
            ? SketchUpload { image, _ in
              await store.uploadSketch(image, stepId: step.id, reopened: nil)
            } : nil
        )
        .modifier(LeavesSketch(store: store, state: state, step: step))
        .environment(store.promptAudio)
        .environment(store.ownTake)
        .environment(work)
        .onChange(of: pages != nil, initial: true) { _, isSpread in
          store.isSpread = isSpread
        }
      }
      .ignoresStaleKeyboard()
      // A screen whose answer starts over (a missed question coming straight back) is made anew,
      // as another screen would be, so its canvas starts over too.
      .modifier(
        LessonCodeHints(
          isOffered: store.services.help.contains(.hints), state: state, step: step, work: work,
          track: store.services.track,
          onShown: { store.usedHint(on: step.id) }
        ) {
          request in
          await store.hint(stepId: step.id, request: request)
        }
      )
      .id(reply?.partner ?? (visit(step) + (state.practiceView?.rawValue ?? "")))
      .offersBuddyHelp(on: step, store: store)
      // A first miss's verdict leaves when the learner presses Try again or changes the answer,
      // which VoiceOver can't see: it hears this once, and Check is back.
      .announcesStatus(
        state.phase == .playing && !state.isSelfCorrecting
          && state.selfCorrected.contains(step.id)
          ? String(localized: "Change your answer, then check it again.", table: "Player")
          : nil
      )
      .onChange(of: prompt, initial: true) { _, shown in
        store.promptAudio.enter(
          prompt: shown.url, line: shown.line,
          isSaid: shown.line != nil && state.currentResult != nil, audio: audio)
        if let reply {
          store.promptAudio.arrive(
            reply,
            autoplay: !store.cantListenToday && !state.reviewing
              && store.enteredReply == step.id, audio: audio)
        }
      }
      .onChange(of: recordInBar.isRecording) { store.isRecordingAnswer = $1 }
      .onDisappear { store.isRecordingAnswer = false }
      .slowCheck(state.phase == .checking, isSlow: $isCheckSlow)
      .simultaneousGesture(TapGesture().onEnded { store.touches += 1 })
      .scrollDismissesKeyboard(.interactively)
      .answerSounds(
        verdict: shown?.isSolution == true ? nil : sound.map(SoundCue.verdict),
        live: !state.reviewing,
        soundsEnabled: store.soundsEnabled
      )
      .onChange(of: shown?.fixing == true) { _, isFixing in
        if isFixing, !state.reviewing {
          Sounds.shared.play(.miss, silent: !store.soundsEnabled)
        }
      }
      .onChange(of: said) { _, said in
        if said?.tone == .almost, state.phase == .playing {
          Sounds.shared.play(.miss, silent: !store.soundsEnabled)
        }
      }
    }
  }
}

struct LessonPage<Content: View>: View {
  let store: LessonPlayerStore
  var fillsHeight = false
  var centersContent = false
  var spacing: CGFloat = 24
  @ViewBuilder let content: () -> Content

  var body: some View {
    FillingScrollView(fillsHeight: fillsHeight, centersContent: centersContent) {
      VStack(alignment: .leading, spacing: spacing) {
        SeparateView(content: content)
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
    // A drawn screen has it in its list.
    if let slot = step.exampleLineSlot, step.drawnExplanation == nil {
      LessonExampleLine(everyday: slot.line, own: store.exampleLines[step.id])
    }

    if let citation = step.citation, !step.isHeard, !(isChecked && !step.isLanguageStep) {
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

struct LessonAskButton: View {
  @Environment(\.lessonTutor) private var tutor
  let store: LessonPlayerStore
  var isInExplain = false
  var canOffer = true

  var body: some View {
    let offers = canOffer && store.offersHelp

    if tutor.panel != nil {
      TutorAskControl(offers: offers) {
        if store.isAsking, store.isSpread, !isInExplain {
          store.isAsking = false
          return
        }

        store.services.track(.tutorOpened(offered: offers))

        if isInExplain {
          store.askFromExplain()
        } else {
          store.ask()
        }
      }
      .tutorAskIcon()
    }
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
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked
  @Environment(RecordInBar.self) private var recordInBar: RecordInBar?
  @Environment(ToolInBar.self) private var toolInBar: ToolInBar?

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
          store.explaining == nil
            && (!state.canGoBack || recordInBar?.isChecking == true || player?.isBusy == true))
      }

      recordInBar?.resendButton

      if state.practiceView == .debrief, !isSolved {
        PracticeRetryButton(action: store.repeatPractice)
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
          .disabled(recordInBar?.isRecording == true)
      } else if state.phase == .playing, let toolInBar, toolInBar.hasSound {
        ToolSoundButton(listen: toolInBar.listened)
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
      if step?.kind != .unsupported {
        LessonAskButton(store: store, isInExplain: isInExplain)
      }
    }
  }

  /// What came out right has nothing to try again.
  private var isSolved: Bool {
    state.currentResult.map { $0.checked && $0.isCorrect } ?? false
  }

  private var player: DrawnPlayer? { step.flatMap(store.drawnPlayer(for:)) }

  private var primaryButton: some View {
    let primary = primaryAction
    return BusyButton(isBusy: primary.isBusy, icon: primary.icon) {
      switch primary.action {
      case .check:
        Task { await store.check(gradeActivity: activityGrade) }
      case .continueLesson:
        store.continueLesson()
      case .dontKnow:
        store.dontKnow()
      case .playDrawing:
        player?.press(soundsEnabled: store.soundsEnabled)
      case .tool:
        toolInBar?.pressed()
      case .tryAgain:
        store.tryAgain()
      }
    } label: {
      if step?.isHeard == true {
        Image(systemName: primary.action.mark)
          .typeStyle(.section)
          .accessibilityLabel(primary.title)
      } else {
        TaskActionLabel(primary.title)
      }
    }
    .disabled(primary.isDisabled)
    .keyboardShortcut(.defaultAction)
    // Main's Right Arrow turns only to the screen Continue goes to: it never checks an answer.
    .shortcut(.next, isEnabled: primary.action == .continueLesson && !primary.isDisabled) {
      store.continueLesson()
    }
    .buttonStyle(.mainAction)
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

  enum PrimaryKind: Equatable {
    case check, continueLesson, dontKnow, playDrawing, tool, tryAgain

    /// On a screen that's heard, whose child doesn't read yet.
    var mark: String {
      switch self {
      case .check: "checkmark"
      case .tryAgain: "arrow.counterclockwise"
      case .continueLesson, .dontKnow: "arrow.right"
      case .playDrawing, .tool: "play.fill"
      }
    }
  }

  /// Main's `EnterButton`: Return presses it, so its label stands alone.
  struct PrimaryAction {
    let action: PrimaryKind
    let title: Text
    var icon: ActionIcon?
    var isBusy = false
    var isDisabled = false

    init(
      action: PrimaryKind, title: LocalizedStringResource, isBusy: Bool = false,
      isDisabled: Bool = false
    ) {
      self.action = action
      self.title = Text(title)
      self.isBusy = isBusy
      self.isDisabled = isDisabled
    }

    init(_ tool: ToolInBar.Action) {
      self.init(
        action: .tool, title: tool.title, isBusy: tool.isBusy, isDisabled: tool.isDisabled)
      icon = tool.plays ? .play : nil
    }

    /// The lesson's own words for what the press does to its drawing.
    init(plays press: String, isDisabled: Bool) {
      action = .playDrawing
      title = Text(verbatim: press)
      icon = .play
      self.isDisabled = isDisabled
    }
  }

  private var primaryAction: PrimaryAction {
    guard let step else {
      return PrimaryAction(action: .continueLesson, title: Self.continueTitle)
    }

    if state.phase == .playing, recordInBar?.isChecking == true {
      return PrimaryAction(action: .check, title: checkTitle(step), isBusy: true)
    }

    if state.phase == .playing, let action = toolInBar?.action {
      return PrimaryAction(action)
    }

    // Where touching is the answer, touching again is the next try: there's nothing to press first.
    if state.phase == .playing, state.isSelfCorrecting, step.handsOn?.answersOnTouch == true {
      return PrimaryAction(action: .check, title: Self.continueTitle, isDisabled: true)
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

    if state.practiceView == .bridge {
      return PrimaryAction(
        action: .continueLesson,
        title: step.handsOn != nil
          ? Self.continueTitle
          : LocalizedStringResource(
            "Start", table: "Player", comment: "[start-button] Starts a practice"))
    }

    if let player, !player.isDone {
      return PrimaryAction(plays: player.press, isDisabled: player.isBusy)
    }

    if step.shownTool != nil, !state.hasPlayed(step.id) {
      return PrimaryAction(
        action: .continueLesson, title: Self.continueTitle, isDisabled: true)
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
    if case .activity(let content) = step.content, content.check.isExplore {
      return LocalizedStringResource(
        "See result", table: "Player", comment: "See how a completed plan turns out")
    }
    if step.kind == .reply { return Self.sendTitle }
    if step.drawnBoard != nil { return Self.continueTitle }
    if step.kind == .hook {
      return LocalizedStringResource(
        "See answer", table: "Player")
    }

    if case .activity(let activity) = step.content,
      activity.answersOnTouch || activity.renderer?.continuesAfterCheck == true
    {
      return Self.continueTitle
    }
    return step.checksEachPair
      ? Self.continueTitle
      : LocalizedStringResource("Check", table: "Player")
  }

  static let sendTitle = LocalizedStringResource(
    "Send", table: "Player", comment: "Send a reply built from word tiles in a conversation")

  private static let continueTitle = LocalizedStringResource(
    "Continue", table: "Player")
}

extension LessonStep {
  @MainActor
  var showsSortedBoard: Bool {
    if case .activity(let content) = self.content,
      content.renderer?.showsSortedBoard == true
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
    case .activity(let content): content.renderer?.checksEachPair == true
    default: false
    }
  }

  func canCheck(_ answer: LessonAnswer?, openedAt: Date) -> Bool {
    guard let answer, !isRequiredPictureDrawing(openedAt: openedAt) else {
      return false
    }

    if case .activity(let activity) = content, case .activity(let value) = answer {
      if value.kind == "revealed" { return !activity.check.isExplore }
      if let tool = activity.tool { return tool.complete(value) }
      if activity.usesControls { return activity.reading(value) != nil }
    }
    return switch answer {
    case .typedAnswer(let text), .spokenAnswer(let text):
      !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    case .fillBlank(let answers):
      !answers.contains { $0.isEmpty }
    case .reading(let words), .reply(let words), .listening(let words):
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

/// Leaving a drawing for later is off the way to the work, so it waits in the screen's menu.
private struct LeavesSketch: ViewModifier {
  /// Whether leaving it for later couldn't be saved.
  @State private var leaving = VisitRequest<Bool>()

  let store: LessonPlayerStore
  let state: LessonPlayerState
  let step: LessonStep

  private var isDrawing: Bool {
    step.handsOn?.template == SketchFields.template && state.practiceView == .exercise
      && state.phase == .playing
  }

  func body(content: Content) -> some View {
    content
      // Beside the screen, so the option its own question offers isn't replaced.
      .background {
        Color.clear.lessonAnswerOption(isDrawing ? .notNow : nil) {
          if state.practicingAgain {
            store.goBack()
            return
          }
          leaving.run {
            await store.submitPractice(._defer, stepId: step.id, reopened: nil) == nil
          }
        }
      }
      .alert(
        Text("Something went wrong. Try again.", tableName: "Player"),
        isPresented: Binding(
          get: { leaving.outcome == true }, set: { if !$0 { leaving.outcome = nil } })
      ) {}
  }
}

/// The sound a tool's question is about, once the learner is finding its notes.
private struct ToolSoundButton: View {
  let listen: () -> Void

  var body: some View {
    Button(action: listen) {
      Image(systemName: "speaker.wave.2")
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
    .shortcut(.audio, perform: listen)
    .containerValue(\.isBarReplay, true)
    .accessibilityLabel(
      Text(
        "Listen", tableName: "ActivitiesMusic",
        comment:
          "[play-sound] Button that plays the sound, tune or rhythm the lesson's screen is about"))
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
            "[missed-question] Chip over a lesson question the learner missed earlier, now asked again at the lesson's end."
        ),
        systemImage: "arrow.counterclockwise")
    } else {
      switch state.notice {
      case .answerNotSaved:
        waiting(.answerNotSaved, systemImage: "icloud.slash")
      case .pictureReady:
        waiting(.pictureReady, systemImage: "photo")
      case .writingSkipped:
        skipped(.writingSkipped, systemImage: "pencil.slash")
      case .speakingSkipped:
        skipped(.speakingSkipped, systemImage: "mic.slash")
      case nil:
        EmptyView()
      }
    }
  }

  private func waiting(_ notice: LessonPlayerState.Notice, systemImage: String) -> some View {
    Label {
      Text(notice.line)
    } icon: {
      Image(systemName: systemImage)
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
    .waitsForAnswer(state.phase == .playing)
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

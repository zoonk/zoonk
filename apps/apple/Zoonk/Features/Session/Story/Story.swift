import SwiftUI

/// What the story hands its first screen (a result's own page), which draws its own bar and dots.
struct StoryOpening {
  /// How many screens follow the page.
  let after: Int
  /// To the first of them, given how many screens the page showed, so the dots after it count
  /// them; nil when none follows.
  let next: ((_ shown: Int) -> Void)?
  /// Whether Back brought the learner here, so the page is still.
  let returned: Bool
}

/// What the story hands its last screen (Up next, the day's end), which draws its own bar.
struct StoryEnd {
  /// Whether Continue just opened it, so it may play its one beat.
  let arrives: Bool
  /// To the story's last earned screen; nil when there is none to go back to.
  let back: (() -> Void)?
  /// The story's dots with the last one lit; nil for a story of one screen.
  let dots: StepDots?
}

/// Main's `Story`: what a finished task earned, one screen per beat in the order core sent them,
/// then `end`'s screen (Up next) or `onDone`. A result with a page of its own opens the story with
/// it (`opening`). A screen plays its beat (motion, sound, haptic) once, when Continue first opens
/// it in a `live` story: Back, a screen seen again and a story read back later are still and
/// silent, and that one opens on its last screen. A result's own page is the task's Done, and plays
/// Done's sound as it first opens.
struct Story: View {
  @Environment(AppRouter.self) private var router
  @Environment(BuddyStore.self) private var buddyStore
  @Environment(CertificatesStore.self) private var certificates
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @Environment(PushNotifications.self) private var notifications
  @Environment(SettingsStore.self) private var settings
  @Environment(StudyRemindersStore.self) private var reminders
  @Environment(StudySessionStore.self) private var sessions
  @Environment(\.celebrates) private var celebrates
  @Environment(\.openURL) private var openURL
  @Environment(\.scenePhase) private var scenePhase

  let beats: [StoryBeat]
  var testedOut = false
  var rematch: DuelRematch?
  let live: Bool
  var soundsOverride: Bool?
  /// False where the task already played Done's sound as it finished, or its result is read back.
  var openingSound = true
  var opening: ((StoryOpening) -> AnyView)?
  var end: ((StoryEnd) -> AnyView)?
  var lastDetail: (() -> AnyView)?
  /// The last screen's own actions in place of Continue, where the story ends on them.
  var lastActions: (() -> AnyView)?
  /// A note over `lastActions`, such as one of them failing.
  var lastNote: BarNote?
  /// A screen's own options in the header's menu, such as a duel's answers.
  var menu: ((StoryBeat) -> AnyView?)?
  /// The last Continue of a story with no `end` and no `lastActions`.
  var onDone: () -> Void = {}

  @State private var position: Position?
  @State private var furthest = Self.opening
  /// How many screens the opening page showed (a result's steps), said as Continue leaves it.
  @State private var openingScreens = 1
  /// Screens the learner has opened in this story, marked shown and reported once.
  @State private var opened: Set<Int> = []
  @State private var certificateShown: CertificateCode?
  @State private var wearing = VisitRequest<MutationResult<Void>>()
  @State private var reminding = VisitRequest<Bool>()
  @State private var keepingGoing = VisitRequest<Bool>()
  /// The reminder asked about, as the learner set it. Once answered it stays: the time's binding
  /// unwraps it, and SwiftUI reads that binding again as its screen leaves.
  @State private var ask: ReminderAsk?
  @State private var askAnswered = false
  /// The last screen's choice was made, so the story's own last actions take its place.
  @State private var lastChoiceMade = false
  /// Each glasses screen's choice, by its beat, so going back to it still shows it.
  @State private var worn: [String: Bool] = [:]

  private static let opening = -1

  struct Position: Equatable {
    var index: Int
    var arrives: Bool

    func limited(to last: Int) -> Self {
      index <= last ? self : Self(index: last, arrives: false)
    }
  }

  private var hasEnd: Bool { end != nil }
  private var hasOpening: Bool { opening != nil }
  private var last: Int { beats.count - (hasEnd ? 0 : 1) }
  /// The screens after the opening page.
  private var after: Int { beats.count + (hasEnd ? 1 : 0) }
  private var total: Int { lead + after }
  private var lead: Int { hasOpening ? openingScreens : 0 }
  private var soundsEnabled: Bool {
    soundsOverride ?? settings.preferences.value?.soundsEnabled ?? true
  }

  private var start: Position {
    Position(index: hasOpening ? Self.opening : live ? 0 : max(last, 0), arrives: live)
  }

  private var facts: StoryFacts {
    StoryFacts(
      buddy: learner.summary.value?.buddy ?? BuddyLook(), buddyName: learner.buddyDisplayName,
      testedOut: testedOut, rematch: rematch, soundsEnabled: soundsEnabled)
  }

  var body: some View {
    let position = (position ?? start).limited(to: last)

    content(position)
      .task {
        guard self.position == nil else { return }
        self.position = start
        furthest = start.index
        ask = live ? beats.lazy.compactMap(\.reminder).first.map(ReminderAsk.init) : nil

        if start.index != Self.opening {
          arrive(at: start.index, plays: live && openingSound)
        } else if live, openingSound, celebrates {
          Sounds.shared.play(.done, silent: !soundsEnabled)
        }
      }
      .onChange(of: position.index) {
        AccessibilityNotification.ScreenChanged().post()
      }
      .onChange(of: last) { _, last in
        self.position = self.position?.limited(to: last)
      }
      // Beats that arrive while the result's own page is read, such as a mock's once it settles.
      .onChange(of: beats.lazy.compactMap(\.reminder).first) { _, reminder in
        if live, ask == nil, !askAnswered, let reminder {
          ask = ReminderAsk(reminder)
        }
      }
      .onChange(of: scenePhase) { _, phase in
        if phase == .active, reminding.outcome == false { recheckPermission() }
      }
      .onDisappear {
        wearing.leave()
        reminding.leave()
        keepingGoing.leave()
      }
      .presentsSheet(item: $certificateShown) { certificate in
        CertificateSheet(code: certificate.id)
          .zoonkSheet()
      }
  }

  @ViewBuilder
  private func content(_ position: Position) -> some View {
    let index = position.index

    if index == Self.opening, let opening {
      opening(
        StoryOpening(
          after: after,
          next: after > 0
            ? { shown in
              openingScreens = max(shown, 1)
              go(to: 0)
            } : nil,
          returned: furthest > Self.opening))
    } else if index >= 0, index < beats.count {
      beatScreen(beats[index], index: index, arrives: position.arrives)
    } else if let end {
      end(
        StoryEnd(
          arrives: position.arrives,
          back: beats.isEmpty && !hasOpening ? nil : { go(to: beats.count - 1) },
          dots: dots(at: lead + beats.count)))
    }
  }

  private func dots(at current: Int) -> StepDots? {
    total > 1 ? StepDots(current: current, total: total) : nil
  }

  private func beatScreen(_ beat: StoryBeat, index: Int, arrives: Bool) -> some View {
    let choice = choice(beat)
    let isLastBeat = index == last && !hasEnd

    return PracticeTaskLayout(
      note: choiceNote(choice) ?? (isLastBeat ? lastNote : nil), startsAtTop: beat.startsAtTop
    ) {
      StoryBeatScreen(
        beat: beat, facts: facts, arrives: arrives, worn: worn[beat.id],
        ask: choice == .reminder ? Binding($ask) : nil
      )
      .environment(\.celebrates, celebrates && arrives)
      .id(beat.id)
      if isLastBeat, let lastDetail {
        StoryWordsPage { lastDetail() }
      }
    } actions: {
      bar(beat, index: index, choice: choice)
    }
    .taskProgressBar(dots(at: lead + index))
    .modifier(StoryMenu(options: menu?(beat)))
  }

  /// What a screen asks the learner, with "Not now" beside its yes.
  fileprivate enum Choice: Equatable {
    case glasses(BuddyGlasses)
    case reminder
    case nextLevel(NextLevelOffer)
  }

  private var isChoosing: Bool {
    wearing.isRunning || reminding.isRunning || keepingGoing.isRunning
  }

  /// Back, the screen's own second action, then Continue, the story's last actions or the screen's
  /// choice.
  @ViewBuilder
  private func bar(_ beat: StoryBeat, index: Int, choice: Choice?) -> some View {
    let isLast = index == last && !hasEnd
    let next = { index < last ? go(to: index + 1) : onDone() }
    // A story that ends on its own actions has no Continue to run after the choice: they take
    // its place.
    let leave = isLast && lastActions != nil ? { lastChoiceMade = true } : next

    PracticeActionRow {
      if choice == nil, index > 0 || hasOpening {
        StepBackButton(
          label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen")
        ) {
          go(to: index - 1)
        }
        .disabled(isChoosing)
      }

      if let choice {
        PracticeSecondaryButton(
          title: LocalizedStringResource(
            "Not now", table: "Session",
            comment:
              "Moves on from an offer after a task: new glasses for the buddy, a daily reminder or the next level of a finished goal."
          ),
          icon: nil
        ) {
          decline(choice, on: beat)
          leave()
        }
        .disabled(isChoosing)
      }

      if choice == nil, let rematch = openRematch(beat) {
        PracticeSecondaryButton(
          title: LocalizedStringResource(
            "Later", table: "Session",
            comment:
              "[button] Beside “Rematch” after a quiz duel the learner didn't win: puts the rematch off and goes on."
          ),
          icon: nil, action: next)

        PracticeMainButton(
          title: LocalizedStringResource(
            "Rematch", table: "Home",
            comment: "A second go at the Trickster, the character a stage's fight is against")
        ) {
          router.open(.challenge(planItemId: rematch))
        }
      }

      if case .certificate(let certificate) = beat {
        CertificateAction(facts: certificate.certificate) {
          certificateShown = CertificateCode(id: certificate.code)
        }
      }

      if let choice {
        PracticeMainButton(title: choice.acceptTitle, isBusy: isChoosing) {
          accept(choice, on: beat, then: leave)
        }
      } else if openRematch(beat) != nil {
        EmptyView()
      } else if isLast, let lastActions {
        lastActions()
      } else {
        ResultContinueButton(action: next)
      }
    }
    .id(beat.id)
  }

  /// A lost duel that can be fought again now: the bar offers it, or going on.
  private func openRematch(_ beat: StoryBeat) -> String? {
    guard case .duelOutcome(let duel) = beat, !duel.won, case .open(let planItemID)? = rematch
    else { return nil }

    return planItemID
  }

  /// What the screen asks, until the learner answers. Once the glasses are on, or the reminder is
  /// answered, going back shows Continue, not the choice again.
  private func choice(_ beat: StoryBeat) -> Choice? {
    guard !lastChoiceMade else { return nil }

    switch beat {
    case .milestone(let milestone) where milestone.milestoneKind == .glasses:
      guard worn[beat.id] != true, let glasses = BuddyGlasses(rawValue: milestone.key),
        glasses != .unrecognized
      else { return nil }

      return .glasses(glasses)
    case .week(let week) where week.reminder != nil && ask != nil && !askAnswered:
      return .reminder
    case .nextLevel(let beat) where live && beat.offer.isOneStep:
      return .nextLevel(beat.offer)
    default:
      return nil
    }
  }

  private func decline(_ choice: Choice, on beat: StoryBeat) {
    switch choice {
    case .glasses: worn[beat.id] = false
    case .reminder: askAnswered = true
    case .nextLevel: break
    }
  }

  private func accept(_ choice: Choice, on beat: StoryBeat, then leave: @escaping () -> Void) {
    switch choice {
    case .glasses(let glasses):
      wearing.run {
        await buddyStore.wear(glasses)
      } then: { result in
        if case .done = result {
          worn[beat.id] = true
          leave()
        }
      }
    case .reminder:
      remind(then: leave)
    case .nextLevel(let offer):
      keepingGoing.run {
        await offer.accept(plans: plans, learner: learner)
      } then: { saved in
        if saved == true {
          router.popToRoots()
          router.select(.learn)
        }
      }
    }
  }

  private func choiceNote(_ choice: Choice?) -> BarNote? {
    switch choice {
    case .glasses:
      if case .failed = wearing.outcome { return BarNote(.didntSave) }
      return nil
    case .nextLevel:
      return keepingGoing.outcome == false ? BarNote(.didntSave) : nil
    case .reminder:
      guard reminding.outcome == false else { return nil }

      return BarNote(
        LocalizedStringResource(
          "Notifications are off for Zoonk.", table: "Reminders",
          comment: "The system blocks the app's notifications, so push reminders can't show"),
        tone: .status,
        action: BarNote.Action(
          label: Text(
            "Open Settings", tableName: "Reminders",
            comment: "[system-settings] Opens the system's notification settings for the app")
        ) {
          if let url = URL(string: UIApplication.openNotificationSettingsURLString) {
            openURL(url)
          }
        })
    case nil:
      return nil
    }
  }

  /// The system asks for permission only here, after the learner's yes. The story waits for that
  /// answer alone: turning the reminder on needs the system's token, which can take minutes.
  private func remind(then leave: @escaping () -> Void) {
    guard let time = ask?.time else { return }

    reminding.run {
      await reminders.turnOnPush(at: time)
    } then: { allowed in
      if allowed == true {
        askAnswered = true
        leave()
      }
    }
  }

  /// Back from Settings with notifications allowed, the note that they're off goes.
  private func recheckPermission() {
    Task {
      if await notifications.isAuthorized(), reminding.outcome == false {
        reminding.outcome = nil
      }
    }
  }

  private func go(to index: Int) {
    wearing.leave()
    reminding.leave()
    keepingGoing.leave()
    let fresh = live && index > furthest
    furthest = max(furthest, index)
    position = Position(index: index, arrives: fresh)
    arrive(at: index, plays: fresh)
  }

  /// Marks what the screen shows as seen, and on the press that first opens it plays its sound
  /// and reports it.
  private func arrive(at index: Int, plays: Bool) {
    guard index >= 0, opened.insert(index).inserted else { return }

    if index < beats.count {
      markShown(beats[index])
    }

    guard live else { return }

    UsageAnalytics.track(
      .storyScreenShown(
        length: total, position: lead + index + 1,
        screen: index < beats.count ? beats[index].screen : "next"))

    if plays, index < beats.count, let sound = beats[index].sound {
      Sounds.shared.play(sound, silent: !soundsEnabled)
    }
  }

  private func markShown(_ beat: StoryBeat) {
    switch beat {
    case .milestone(let milestone) where milestone.shownAt == nil:
      Task { await sessions.markShown(milestone.milestone) }
    case .certificate(let certificate) where certificate.shownAt == nil:
      certificates.closeMoments([certificate.code])
    case .week where ask != nil:
      Task { await reminders.claimOffer() }
    default:
      break
    }
  }
}

extension Story.Choice {
  fileprivate var acceptTitle: LocalizedStringResource {
    switch self {
    case .glasses:
      LocalizedStringResource(
        "Wear them", table: "Session",
        comment:
          "Puts the new glasses on the learner's buddy. The buddy wears them, not the learner.")
    case .nextLevel:
      LocalizedStringResource(
        "Keep going", table: "Session",
        comment: "Starts the next level of a goal the learner finished.")
    case .reminder:
      LocalizedStringResource(
        "Remind me", table: "Session",
        comment: "Turns on a daily study reminder at the time shown above.")
    }
  }
}

extension StoryBeat {
  fileprivate var reminder: Week.Reminder? {
    if case .week(let week) = self { week.reminder } else { nil }
  }

  /// Its line stands under the header and its words start the column, as Up next's.
  fileprivate var startsAtTop: Bool {
    if case .nextLevel = self { true } else { false }
  }
}

private struct StoryWordsPage<Content: View>: View {
  @ViewBuilder let content: Content

  @Environment(\.stagePage) private var page

  var body: some View {
    if page != .object { content }
  }
}

private struct StoryMenu: ViewModifier {
  let options: AnyView?

  func body(content: Content) -> some View {
    content.taskOptions(
      isShown: options != nil,
      label: Text("More options", tableName: "Home")
    ) {
      options
    }
  }
}

private struct CertificateCode: Identifiable {
  let id: String
}

/// What a result's own page draws from the story it opens.
struct ResultPage {
  /// How many screens follow the page (what the task earned).
  let after: Int
  /// Into what was earned, given how many steps the page showed; nil when nothing follows.
  let into: ((_ shown: Int) -> Void)?
  /// Whether Back brought the learner here from what was earned, so the page is still and its
  /// steps open on their last.
  let returned: Bool

  /// The Continue of a page of one screen.
  var next: (() -> Void)? {
    into.map { into in { into(1) } }
  }

  /// The story's dots over a page of one screen, its own lit; nil when nothing follows it. A page
  /// of steps draws its own (`ResultSteps`).
  var dots: StepDots? {
    after > 0 ? StepDots(current: 0, total: after + 1) : nil
  }
}

/// Main's `ResultStory`: a result with a page of its own (a mock's report, a call's steps, a test's
/// score), then what the task earned, one screen each. The page's way on moves to the last screen
/// there is: while earned screens follow, the page gets `page.into` for its Continue.
struct ResultStory<Page: View, WayOn: View>: View {
  let earned: [StoryBeat]
  /// False for a result read back later, which opens still and silent.
  var live = true
  var soundsOverride: Bool?
  /// False where the page's Done sound already played, or its result is read back.
  var openingSound = true
  /// A note over the way on, such as one of its actions failing.
  var lastNote: BarNote?
  @ViewBuilder let page: (ResultPage) -> Page
  @ViewBuilder let wayOn: () -> WayOn

  /// Where the page's steps were left, so coming back from what was earned reopens them there.
  @State private var stepsPlace: ResultStepsPlace?

  var body: some View {
    Story(
      beats: earned, live: live, soundsOverride: soundsOverride,
      openingSound: openingSound,
      opening: { opening in
        AnyView(
          page(ResultPage(after: opening.after, into: opening.next, returned: opening.returned))
            .environment(\.celebrates, !opening.returned)
            .environment(\.keptResultStepsPlace, $stepsPlace))
      },
      lastActions: { AnyView(wayOn()) }, lastNote: lastNote)
  }
}

/// The Continue a result's page shows while earned screens follow it.
struct ResultContinueButton: View {
  var isBusy = false
  let action: () -> Void

  var body: some View {
    PracticeMainButton(
      title: LocalizedStringResource(
        "Continue", table: "Session", comment: "Moves to the story's next screen"),
      isBusy: isBusy, action: action)
  }
}

private struct CertificateAction: View {
  @Environment(SkillTestStore.self) private var tests
  @Environment(AppRouter.self) private var router
  let facts: CertificateFacts
  let view: () -> Void

  var body: some View {
    if facts.testedAt == nil, let language = facts.targetLanguage, let level = facts.level {
      let options = tests.options(.language(language))
      button(
        options.value?.options.first { $0.target.level == level && $0.testedAt == nil }?.route(
          replacing: nil)
      ).loads(options)
    } else {
      button(facts.skillTest)
    }
  }

  @ViewBuilder private func button(_ route: SkillTestRoute?) -> some View {
    if let route {
      PracticeSecondaryButton(title: SkillTestRoute.take, icon: nil) {
        router.open(.skillTest(route))
      }
    } else {
      PracticeSecondaryButton(
        title: LocalizedStringResource(
          "View", table: "Session", comment: "Opens the certificate the learner just earned."),
        icon: nil, action: view
      )
      .accessibilityLabel(Text("View certificate", tableName: "Plan"))
    }
  }
}

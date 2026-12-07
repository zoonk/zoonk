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
  @Environment(BuddyStore.self) private var buddyStore
  @Environment(CertificatesStore.self) private var certificates
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  @Environment(StudySessionStore.self) private var sessions
  @Environment(\.celebrates) private var celebrates

  let beats: [StoryBeat]
  var goalID: String?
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
  /// A screen's own second action beside Continue, such as a duel's review of its answers.
  var secondAction: ((StoryBeat) -> AnyView?)?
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
  @State private var glassesChosen = false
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
      goalID: goalID, testedOut: testedOut, rematch: rematch, soundsEnabled: soundsEnabled)
  }

  var body: some View {
    let position = (position ?? start).limited(to: last)

    content(position)
      .task {
        guard self.position == nil else { return }
        self.position = start
        furthest = start.index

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
      .onDisappear { wearing.leave() }
      .sheet(item: $certificateShown) { certificate in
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
        .preference(key: StoryShowsBeat.self, value: true)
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
    let glasses = glassesChoice(beat)
    let note: BarNote?
    if glasses != nil, case .failed = wearing.outcome {
      note = BarNote(
        LocalizedStringResource(
          "That didn't save. Try again.", table: "Today", comment: "A change couldn't be saved"))
    } else {
      note = index == last && !hasEnd ? lastNote : nil
    }

    return PracticeTaskLayout(isResult: true, note: note, centersContent: true) {
      StoryBeatScreen(beat: beat, facts: facts, arrives: arrives, worn: worn[beat.id])
        .environment(\.celebrates, celebrates && arrives)
        .id(beat.id)
      if index == last, !hasEnd, let lastDetail {
        lastDetail()
      }
    } actions: {
      bar(beat, index: index, glasses: glasses)
    }
    .taskProgressBar(dots(at: lead + index))
  }

  // MARK: - Bar

  /// Back, the screen's own second action, then Continue or the story's last actions.
  @ViewBuilder
  private func bar(_ beat: StoryBeat, index: Int, glasses: BuddyGlasses?) -> some View {
    let isLast = index == last && !hasEnd
    let next = { index < last ? go(to: index + 1) : onDone() }
    // A story that ends on its own actions has no Continue to run after the choice: they take
    // its place.
    let leave = isLast && lastActions != nil ? { glassesChosen = true } : next

    PracticeActionRow {
      StepBackButton(
        label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen")
      ) {
        go(to: index - 1)
      }
      .disabled(wearing.isRunning || (index == 0 && !hasOpening))

      if glasses != nil {
        PracticeSecondaryButton(
          title: LocalizedStringResource(
            "Not now", table: "Session",
            comment: "Moves on from new glasses without putting them on the buddy"),
          icon: nil
        ) {
          worn[beat.id] = false
          leave()
        }
        .disabled(wearing.isRunning)
      }

      if let second = secondAction?(beat) {
        second
      }

      if case .certificate(let certificate) = beat {
        PracticeSecondaryButton(
          title: LocalizedStringResource(
            "View", table: "Session", comment: "Opens the certificate the learner just earned."),
          icon: nil
        ) {
          certificateShown = CertificateCode(id: certificate.code)
        }
      }

      if isLast, let lastActions, glasses == nil {
        lastActions()
      } else if let glasses {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Wear them", table: "Session",
            comment:
              "Puts the new glasses on the learner's buddy. The buddy wears them, not the learner."),
          isBusy: wearing.isRunning
        ) {
          wearing.run {
            await buddyStore.wear(glasses)
          } then: { result in
            if case .done = result {
              worn[beat.id] = true
              leave()
            }
          }
        }
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Continue", table: "Session", comment: "Moves to the story's next screen"),
          action: next)
      }
    }
    .id(beat.id)
  }

  /// New glasses the learner can put on the buddy here, until they choose. Once they're on, going
  /// back shows Continue, not the choice again.
  private func glassesChoice(_ beat: StoryBeat) -> BuddyGlasses? {
    guard !glassesChosen, worn[beat.id] != true, case .milestone(let milestone) = beat,
      milestone.milestoneKind == "glasses",
      let glasses = BuddyGlasses(rawValue: milestone.key), glasses != .unrecognized
    else { return nil }

    return glasses
  }

  // MARK: - Walk

  private func go(to index: Int) {
    wearing.leave()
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
    default:
      break
    }
  }
}

/// True while a story shows one of its earned screens, whose bar holds only the way out and the
/// dots: a host's own menu waits for the story's last screen.
struct StoryShowsBeat: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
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
  var goalID: String?
  /// False for a result read back later, which opens still and silent.
  var live = true
  var soundsOverride: Bool?
  /// False where the page's Done sound already played, or its result is read back.
  var openingSound = true
  /// A note over the way on, such as one of its actions failing.
  var lastNote: BarNote?
  @ViewBuilder let page: (ResultPage) -> Page
  @ViewBuilder let wayOn: () -> WayOn

  var body: some View {
    Story(
      beats: earned, goalID: goalID, live: live, soundsOverride: soundsOverride,
      openingSound: openingSound,
      opening: { opening in
        AnyView(
          page(ResultPage(after: opening.after, into: opening.next, returned: opening.returned))
            .environment(\.celebrates, !opening.returned))
      },
      lastActions: { AnyView(wayOn()) }, lastNote: lastNote)
  }
}

/// The Continue a result's page shows while earned screens follow it.
struct ResultContinueButton: View {
  let action: () -> Void

  var body: some View {
    PracticeMainButton(
      title: LocalizedStringResource(
        "Continue", table: "Session", comment: "Moves to the story's next screen"),
      action: action)
  }
}

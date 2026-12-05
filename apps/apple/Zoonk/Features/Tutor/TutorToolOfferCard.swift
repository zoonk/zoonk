import SwiftUI

enum TutorPlace: Hashable, Sendable {
  case account
  case subscription
  case startGoal(goal: String)
  case chapterTest(chapterId: String)
  case chooseFocus(goalId: String)
  case call(conversationId: String)
  case mockChooser
  case subject(subjectKey: String)
  case mistakes
  case pronunciation(goalId: String)
  case statistics
  case logbook
  case memory
  case energy
  case mission(Components.Schemas.StudyMissionOpens)
  /// What a mission's block opened.
  case missionStep(StudyDestination)
  /// A practice call the buddy offered, to set up before it starts.
  case practiceCall(Components.Schemas.TutorToolOfferConversationCall)
}

struct TutorPlaces {
  let open: @MainActor (TutorPlace) -> Void

  static let unavailable = TutorPlaces { _ in }
}

extension EnvironmentValues {
  @Entry var tutorPlaces = TutorPlaces.unavailable
}

/// One that needs a subscription looks like any other; tapping its action shows the gate there.
struct TutorToolOfferCard: View {
  @Environment(\.tutorPlaces) private var places
  @State private var isGated = false

  let offer: Components.Schemas.TutorToolOffer

  var body: some View {
    if let content = offerContent { card(content) }
  }

  private func card(_ content: Content) -> some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 12) {
        if let description = content.description {
          description
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }

        if isGated, let gate = content.gate {
          SubscribeGate(title: gate)
        } else if let action = content.action {
          switch action {
          case .open(let label, let place):
            Button {
              if content.gate != nil {
                isGated = true
              } else {
                places.open(place)
              }
            } label: {
              label
            }
            .buttonStyle(.outline)
          case .practiceCall(let label):
            Button {
              if case .TutorToolOfferConversationCall(let call) = offer {
                places.open(.practiceCall(call))
              }
            } label: {
              label
            }
            .buttonStyle(.outline)
          case .chooseVariety(let goalID, let region):
            TutorVarietyApply(goalID: goalID, region: region)
          case .chooseCountry(let country, let goalID):
            TutorContentCountryApply(goalID: goalID, country: country)
          case .setHomeCountry(let country, let name):
            TutorHomeCountryApply(country: CountryChoice(code: country, name: name))
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    } label: {
      HStack {
        if let flag = content.flag {
          Text(verbatim: flag)
            .accessibilityHidden(true)
        }

        content.title
      }
    }
  }

  private enum Action {
    case open(Text, TutorPlace)
    case practiceCall(Text)
    case chooseVariety(goalID: String, region: String)
    case chooseCountry(String, goalID: String)
    case setHomeCountry(String, name: String)
  }

  private struct Content {
    /// Decorative: the title names the country it shows.
    var flag: String?
    let title: Text
    var description: Text?
    let action: Action?
    /// What the gate says when the learner's plan doesn't include it.
    var gate: Text?
  }

  private var offerContent: Content? {
    let open = Text("Open", tableName: "Tutor", comment: "Opens the app place the buddy offered")

    switch offer {
    case .TutorToolOfferUnknown: return nil
    case .TutorToolOfferStartGoal(let start):
      return Content(
        title: Text(
          "Start a new goal", tableName: "Tutor"),
        description: Text(
          "“\(start.goal)”", tableName: "Tutor", comment: "The goal the learner said, quoted"),
        action: .open(
          Text("Start", tableName: "Tutor"),
          .startGoal(goal: start.goal)),
        gate: start.access == .plusRequired
          ? Text(
            "Starting another goal needs a subscription", tableName: "Tutor"
          ) : nil)
    case .TutorToolOfferChapterTest(let test):
      return Content(
        title: Text(
          "Test: \(test.chapterTitle)", tableName: "Tutor"),
        description: Text(
          "Pass it to skip up to \(test.lessonsLeft) lessons you already know.", tableName: "Tutor",
          comment: "What passing a chapter's test does"),
        action: .open(
          Text("Take the test", tableName: "Tutor"),
          .chapterTest(chapterId: test.chapterId)))
    case .TutorToolOfferChooseFocus(let focus):
      return Content(
        title: Text(
          "Choose where to focus", tableName: "Tutor"),
        description: Text(
          "Find which subjects should get more of your study time.", tableName: "Tutor"),
        action: .open(
          Text("Open", tableName: "Tutor", comment: "Opens choosing the plan's focus"),
          .chooseFocus(goalId: focus.goalId)))
    case .TutorToolOfferConversationCall(let call) where call.call.paused:
      return Content(
        title: Text(call.unitTitle),
        description: Text(
          "Calls are paused for everyone right now. Try again later.", tableName: "Tutor"),
        action: nil)
    case .TutorToolOfferConversationCall(let call):
      return Content(
        title: Text(call.unitTitle),
        description: call.call.character.map { character in
          Text(
            "A short call out loud with \(character.name), \(character.role).", tableName: "Tutor")
        }
          ?? Text(
            "A short call out loud, at your level.", tableName: "Tutor"),
        action: .practiceCall(
          Text("Practice", tableName: "Tutor", comment: "Opens a unit's practice call")))
    case .TutorToolOfferMockExam(let mock):
      return Content(
        title: Text(
          "Take a mock exam", tableName: "Tutor"),
        action: .open(
          Text("Choose", tableName: "Tutor"), .mockChooser),
        gate: mock.access == .plusRequired
          ? Text(
            "Mock exams need a subscription", tableName: "Tutor") : nil)
    case .TutorToolOfferEssay(let essay):
      return Content(
        title: Text(essay.subject),
        description: essayCadence(essay.cadence.rawValue),
        action: .open(open, .subject(subjectKey: essay.subjectKey)),
        gate: essay.access == .plusRequired
          ? Text(
            "Essay practice needs a subscription", tableName: "Tutor") : nil)
    case .TutorToolOfferMistakes(let mistakes):
      return Content(
        title: Text(
          "Mistakes notebook", tableName: "Tutor"
        ),
        description: Text(
          "\(mistakes.open) mistakes to fix, with practice that brings each one back.",
          tableName: "Tutor", comment: "What the mistakes notebook holds"),
        action: .open(open, .mistakes))
    case .TutorToolOfferPronunciation(let pronunciation):
      return Content(
        title: Text(
          "Say \(pronunciation.count) words again", tableName: "Tutor",
          comment: "The buddy offers pronunciation practice"),
        description: Text(pronunciation.words.formatted(.list(type: .and))),
        action: .open(
          Text("Practice", tableName: "Tutor", comment: "Opens pronunciation practice"),
          .pronunciation(goalId: pronunciation.goalId)))
    case .TutorToolOfferVariety(let variety):
      let name = Locale.current.varietyNameInSentence(
        language: variety.targetLanguage, region: variety.targetRegion)

      return Content(
        flag: variety.languageFlag.flatMap(flagEmoji),
        title: Text(
          Locale.current.varietyName(
            language: variety.targetLanguage, region: variety.targetRegion)),
        description: varietyNote(
          language: variety.targetLanguage, region: variety.targetRegion,
          taughtRegion: variety.taughtRegion
        ).map { Text($0) }
          ?? Text(
            "Your buddy and practice calls use \(name).", tableName: "Tutor",
            comment:
              "{variety} is a language with a country, written as it reads inside a sentence, such as “Spanish (Mexico)”."
          ),
        action: .chooseVariety(goalID: variety.goalId, region: variety.targetRegion))
    case .TutorToolOfferCountry(let country):
      let variety = country.lessonVariety.flatMap {
        try? PracticeJSON.recode($0, as: LessonVariety.self)
      }

      switch country.kind {
      case .contentCountry:
        return Content(
          flag: flagEmoji(country.country),
          title: Text(contentCountryLine(country.countryName)),
          description: Text(
            [
              String(
                localized:
                  "Applying it rebuilds your plan for this country. The lessons you've finished stay done.",
                table: "Tutor",
                comment: "What applying the content country the buddy offered does"),
              variety.map(lessonLanguageLine),
            ].compactMap(\.self).joined(separator: "\n")),
          action: .chooseCountry(country.country, goalID: country.goalId))
      case .homeCountry:
        return Content(
          flag: flagEmoji(country.country),
          title: Text(
            "Where you live: \(country.countryName)", tableName: "Tutor",
            comment:
              "{country} is a country's name. It always follows the colon, so it never needs an article or a case."
          ),
          description: Text(
            "For new goals and your examples. It doesn't change the plans you already have.",
            tableName: "Tutor"),
          action: .setHomeCountry(country.country, name: country.countryName))
      }
    case .TutorToolOfferStats:
      return Content(
        title: Text("Statistics", tableName: "Tutor"),
        description: Text(
          "Energy, belt, right answers and when you study best.", tableName: "Tutor"),
        action: .open(open, .statistics))
    case .TutorToolOfferLogbook:
      return Content(
        title: Text("Logbook", tableName: "Tutor"),
        description: Text(
          "What you did this week next to the last, and what comes next.", tableName: "Tutor"),
        action: .open(open, .logbook))
    case .TutorToolOfferMemory:
      return Content(
        title: Text("Memory", tableName: "Tutor"),
        description: Text(
          "See, correct or delete what your buddy remembers about you.", tableName: "Tutor"),
        action: .open(open, .memory))
    case .TutorToolOfferPlus(let plus):
      return Content(
        title: Text(
          "Subscription", tableName: "Tutor"),
        description: plus.subscribed
          ? Text(
            "Your plan and its billing.", tableName: "Tutor")
          : Text(
            "What it includes and its price.", tableName: "Tutor"),
        action: .open(
          plus.subscribed
            ? Text("Manage", tableName: "Tutor")
            : Text("Subscribe", tableName: "Tutor"),
          .subscription))
    }
  }

  private func essayCadence(_ cadence: String) -> Text {
    switch cadence {
    case "biweekly":
      Text(
        "Practiced every other week in your plan, each draft graded.", tableName: "Tutor",
        comment: "Describes how often essay practice comes in the learner's plan.")
    case "finalWeeks":
      Text(
        "Practiced in the final weeks before the exam, each draft graded.", tableName: "Tutor",
        comment: "Describes how often essay practice comes in the learner's plan.")
    default:
      Text(
        "Practiced every week in your plan, each draft graded.", tableName: "Tutor",
        comment: "Describes how often essay practice comes in the learner's plan.")
    }
  }
}

/// Applied once the goal has the country, so it stays applied when the thread opens again.
private struct TutorVarietyApply: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let goalID: String
  let region: String

  var body: some View {
    TutorApplyButton(
      isApplied: learner.summary.value?.goals.first { $0.id == goalID }?.variety?.region == region,
      label: Text("Apply", tableName: "Tutor"),
      applied: Text(
        "Saved. You can change it in your plan.", tableName: "Tutor")
    ) {
      await learner.setTargetRegion(region, goalID: goalID)
    }
  }
}

/// Applied once the goal has the country; the card already said what applying rebuilds, so it
/// doesn't ask again.
private struct TutorContentCountryApply: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let goalID: String
  let country: String

  var body: some View {
    TutorApplyButton(
      isApplied: learner.summary.value?.goals.first { $0.id == goalID }?.contentCountry?.code
        == country,
      label: Text("Apply", tableName: "Tutor"),
      applied: Text(
        "Saved. Your new plan is getting ready, and you can keep studying.",
        tableName: "Tutor"
      )
    ) {
      await learner.setContentCountry(country, goalID: goalID)
    }
  }
}

/// Applied once the learner's profile has the country, which never rebuilds a plan.
private struct TutorHomeCountryApply: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings

  let country: CountryChoice

  var body: some View {
    TutorApplyButton(
      isApplied: learner.summary.value?.homeCountry == country.code,
      label: Text("Save", tableName: "Tutor"),
      applied: Text(
        "Saved. You can change it in Preferences.", tableName: "Tutor")
    ) {
      let saved = await settings.updatePreferences(.homeCountry(country))

      if saved {
        learner.showHomeCountry(country.code)
      }

      return saved
    }
  }
}

/// The button leaves once it's applied, and VoiceOver lands on what it did.
private struct TutorApplyButton: View {
  let isApplied: Bool
  let label: Text
  let applied: Text
  /// False when it didn't save.
  let apply: () async -> Bool

  @State private var isSaving = false
  @State private var failed = false
  @AccessibilityFocusState private var isResultFocused: Bool

  var body: some View {
    if isApplied {
      applied
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .accessibilityFocused($isResultFocused)
    } else {
      BusyButton(isBusy: isSaving, action: run) {
        label
      }
      .buttonStyle(.outline)

      if failed {
        FailureLine(
          message: LocalizedStringResource(
            "That didn't save. Try again.", table: "Tutor")
        )
        .typeStyle(.note)
      }
    }
  }

  private func run() {
    isSaving = true
    failed = false

    Task {
      failed = !(await apply())
      isSaving = false
      isResultFocused = !failed
    }
  }
}

/// A practice call the buddy offered, set up in a sheet the window presents over the screen, never
/// from the offer: a resize can take the offer's pane away, and the sheet and a start under way
/// stay. Closing the sheet ends the start; once the call starts, it opens in the sheet's place.
struct TutorPracticeCallSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @State private var minutes: Int?
  @State private var start = CallStart()

  let call: Components.Schemas.TutorToolOfferConversationCall

  var body: some View {
    if let conversation: LanguageUnit.Conversation = try? PracticeJSON.recode(call.call) {
      NavigationStack {
        ZoonkList {
          PracticeCallSection(
            conversation: conversation, chapterId: call.chapterId, goalId: call.goalId,
            minutes: $minutes, start: start
          ) { conversationId in
            router.open(.conversation(conversationId: conversationId))
          }
        }
        .navigationTitle(Text(call.unitTitle))
        .navigationBarTitleDisplayMode(.inline)
        .sheetClose { dismiss() }
      }
      .presentationDetents([.medium, .large])
      .closesOnNavigation()
      .onDisappear { start.leave() }
    }
  }
}

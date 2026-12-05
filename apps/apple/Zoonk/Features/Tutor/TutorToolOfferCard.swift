import SwiftUI

enum TutorPlace: Hashable, Sendable {
  case account
  case subscription
  /// Sends the learner's words to goal setup, which opens already reading them.
  case sendGoal(String)
  case course(courseId: String, title: String)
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
    if let content = offerContent {
      switch content.apply {
      case .variety(let goalID, let region)?:
        TutorVarietyApply(heading: content.heading, goalID: goalID, region: region)
      case .contentCountry(let country, let goalID)?:
        TutorContentCountryApply(heading: content.heading, goalID: goalID, country: country)
      case .homeCountry(let country)?:
        TutorHomeCountryApply(heading: content.heading, country: country)
      case nil:
        card(content)
      }
    }
  }

  private func card(_ content: Content) -> some View {
    TutorOfferCardFrame(heading: content.heading) {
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
        }
      }

      if let course = content.course {
        TutorCatalogCourseRow(course: course)
      }
    }
  }

  private enum Action {
    case open(Text, TutorPlace)
    case practiceCall(Text)
  }

  /// Main's offer tile: a symbol, a kind's dot or a flag beside the title.
  fileprivate enum Tile: View {
    case symbol(String, tint: Color = .mutedForeground)
    case kind(LearnKind)
    /// A flag, decorative: the title names what it shows.
    case emoji(String)

    /// Main's `FlagTile`: the flag, or `fallback` for a region without one.
    static func flag(_ code: String?, fallback: String) -> Tile {
      code.flatMap(flagEmoji).map(Tile.emoji) ?? .symbol(fallback)
    }

    var body: some View {
      switch self {
      case .symbol(let name, let tint):
        RowSymbol(name)
          .foregroundStyle(tint)
      case .kind(let kind):
        KindDot(kind: kind)
      case .emoji(let flag):
        Text(verbatim: flag)
          .accessibilityHidden(true)
      }
    }
  }

  /// A setting the card saves on its press.
  private enum Apply {
    case variety(goalID: String, region: String)
    case contentCountry(String, goalID: String)
    case homeCountry(CountryChoice)
  }

  private struct Content {
    let tile: Tile
    let title: Text
    var description: Text?
    var action: Action?
    var apply: Apply?
    /// What the gate says when the learner's plan doesn't include it.
    var gate: Text?
    var course: TutorCatalogCourse?

    var heading: TutorOfferHeading {
      TutorOfferHeading(tile: tile, title: title, description: description)
    }
  }

  private var offerContent: Content? {
    let open = Text("Open", tableName: "Tutor", comment: "Opens the app place the buddy offered")

    switch offer {
    case .TutorToolOfferUnknown: return nil
    case .TutorToolOfferStartGoal(let start):
      // Older offers have no topic, so they name the card and quote the learner's words instead.
      let topic = start.topic.flatMap { $0.isEmpty ? nil : $0 }

      return Content(
        tile: .symbol("plus"),
        title: topic.map { Text($0) }
          ?? Text(
            "Start a new goal", tableName: "Tutor", comment: "The buddy offers starting a goal"),
        description: topic == nil
          ? Text(
            "“\(start.goal)”", tableName: "Tutor", comment: "The goal the learner said, quoted")
          : Text(
            "New goal", tableName: "Navigation",
            comment: "Goal switcher option that starts another goal"),
        action: .open(
          Text(
            "Build my plan", tableName: "Onboarding",
            comment: "Sends the typed goal to start building a plan"),
          .sendGoal(start.goal)),
        gate: start.access == .plusRequired
          ? Text(
            "Starting another goal needs a subscription", tableName: "Tutor",
            comment:
              "A free learner tried to start another goal from the buddy: either they study as many goals at once as their plan allows or they started as many new goals as it allows recently, so it names neither"
          ) : nil,
        course: start.course.map {
          TutorCatalogCourse(
            id: $0.id, title: $0.title, description: $0.description,
            imageURL: $0.imageUrl.flatMap(URL.init(string:)))
        })
    case .TutorToolOfferChapterTest(let test):
      return Content(
        tile: .symbol("forward"),
        title: Text(
          "Test: \(test.chapterTitle)", tableName: "Tutor",
          comment: "The buddy offers a chapter's test-out; the argument is the chapter"),
        description: Text(
          "Pass it to skip up to \(test.lessonsLeft) lessons you already know.", tableName: "Tutor",
          comment: "What passing a chapter's test does"),
        action: .open(
          Text("Take the test", tableName: "Tutor", comment: "Opens a chapter's test-out"),
          .chapterTest(chapterId: test.chapterId)))
    case .TutorToolOfferChooseFocus(let focus):
      return Content(
        tile: .symbol("scope"),
        title: Text(
          "Choose where to focus", tableName: "Tutor",
          comment: "The buddy offers choosing the plan's focus"),
        description: Text(
          "Find which subjects should get more of your study time.", tableName: "Tutor",
          comment: "What choosing the plan's focus does"),
        action: .open(
          Text("Open", tableName: "Tutor", comment: "Opens choosing the plan's focus"),
          .chooseFocus(goalId: focus.goalId)))
    case .TutorToolOfferConversationCall(let call) where call.call.paused:
      return Content(
        tile: .kind(.conversation),
        title: Text(call.unitTitle),
        description: Text(
          "Calls are paused for everyone right now. Try again later.", tableName: "Tutor",
          comment: "The buddy offers a practice call while calls are paused for everyone"),
        action: nil)
    case .TutorToolOfferConversationCall(let call):
      return Content(
        tile: .kind(.conversation),
        title: Text(call.unitTitle),
        description: call.call.character.map { character in
          Text(
            "A short call out loud with \(character.name), \(character.role).", tableName: "Tutor",
            comment: "The buddy offers a practice call; the arguments are who the learner talks to")
        }
          ?? Text(
            "A short call out loud, at your level.", tableName: "Tutor",
            comment: "The buddy offers a practice call"),
        action: .practiceCall(
          Text("Practice", tableName: "Tutor", comment: "Opens a unit's practice call")))
    case .TutorToolOfferMockExam(let mock):
      return Content(
        tile: .kind(.mock),
        title: Text(
          "Take a mock exam", tableName: "Tutor", comment: "The buddy offers a mock exam"),
        action: .open(
          Text("Choose", tableName: "Tutor", comment: "Opens choosing a mock exam"), .mockChooser),
        gate: mock.access == .plusRequired
          ? Text(
            "Mock exams need a subscription", tableName: "Tutor",
            comment: "A free learner tried to take a mock exam from the buddy") : nil)
    case .TutorToolOfferEssay(let essay):
      return Content(
        tile: .kind(.essay),
        title: Text(essay.subject),
        description: essayCadence(essay.cadence.rawValue),
        action: .open(open, .subject(subjectKey: essay.subjectKey)),
        gate: essay.access == .plusRequired
          ? Text(
            "Essay practice needs a subscription", tableName: "Tutor",
            comment: "A free learner tried to practice essays from the buddy") : nil)
    case .TutorToolOfferMistakes(let mistakes):
      return Content(
        tile: .kind(.mistakes),
        title: Text(
          "Mistakes notebook", tableName: "Tutor", comment: "The buddy offers the mistakes notebook"
        ),
        description: Text(
          "\(mistakes.open) mistakes to fix, with practice that brings each one back.",
          tableName: "Tutor", comment: "What the mistakes notebook holds"),
        action: .open(open, .mistakes))
    case .TutorToolOfferPronunciation(let pronunciation):
      return Content(
        tile: .symbol("mic", tint: .warning),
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
        tile: .flag(variety.languageFlag, fallback: "translate"),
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
              "The buddy offers the language as the country lessons already teach speaks it; the argument is like 'Spanish (Mexico)'"
          ),
        apply: .variety(goalID: variety.goalId, region: variety.targetRegion))
    case .TutorToolOfferCountry(let country):
      let variety = country.lessonVariety.flatMap {
        try? PracticeJSON.recode($0, as: LessonVariety.self)
      }

      switch country.kind {
      case .contentCountry:
        return Content(
          tile: .flag(country.languageFlag, fallback: "mappin"),
          title: Text(
            "Country: \(country.countryName)", tableName: "Tutor",
            comment:
              "{country} is a country's name. It always follows the colon, so it never needs an article or a case."
          ),
          description: Text(
            [
              String(
                localized: "We'll make a new plan for it. Finished lessons stay done.",
                table: "Tutor"),
              variety.map(lessonLanguageLine),
            ].compactMap(\.self).joined(separator: "\n")),
          apply: .contentCountry(country.country, goalID: country.goalId))
      case .homeCountry:
        return Content(
          tile: .flag(country.languageFlag, fallback: "mappin"),
          title: Text(
            "Where you live: \(country.countryName)", tableName: "Tutor",
            comment:
              "The buddy offers saving the country the learner lives in; the argument is a country's name, such as Portugal"
          ),
          description: Text(
            "For new goals and your examples. It doesn't change the plans you already have.",
            tableName: "Tutor", comment: "What the country the learner lives in changes"),
          apply: .homeCountry(CountryChoice(code: country.country, name: country.countryName)))
      }
    case .TutorToolOfferStats:
      return Content(
        tile: .symbol("chart.bar"),
        title: Text("Statistics", tableName: "Tutor", comment: "The buddy offers the statistics"),
        description: Text(
          "Energy, belt, right answers and when you study best.", tableName: "Tutor",
          comment: "What the statistics show"),
        action: .open(open, .statistics))
    case .TutorToolOfferLogbook:
      return Content(
        tile: .symbol("book.pages"),
        title: Text("Logbook", tableName: "Tutor", comment: "The buddy offers the week's logbook"),
        description: Text(
          "What you did this week next to the last, and what comes next.", tableName: "Tutor",
          comment: "What the logbook shows"),
        action: .open(open, .logbook))
    case .TutorToolOfferMemory:
      return Content(
        tile: .symbol("brain"),
        title: Text("Memory", tableName: "Tutor", comment: "The buddy offers what it remembers"),
        description: Text(
          "See, correct or delete what your buddy remembers about you.", tableName: "Tutor",
          comment: "What the memory settings do"),
        action: .open(open, .memory))
    case .TutorToolOfferPlus(let plus):
      return Content(
        tile: .symbol("sparkles"),
        title: Text(
          "Subscription", tableName: "Tutor", comment: "The buddy offers the subscription page"),
        description: plus.subscribed
          ? Text(
            "Your plan and its billing.", tableName: "Tutor",
            comment: "What the subscription page shows a subscriber")
          : Text(
            "What it includes and its price.", tableName: "Tutor",
            comment: "What the subscription page shows"),
        action: .open(
          plus.subscribed
            ? Text("Manage", tableName: "Tutor", comment: "Opens the learner's subscription")
            : Text("Subscribe", tableName: "Tutor", comment: "Opens the subscription page"),
          .subscription))
    }
  }

  private func essayCadence(_ cadence: String) -> Text {
    switch cadence {
    case "biweekly":
      Text(
        "Practiced every other week in your plan, each draft graded.", tableName: "Tutor",
        comment: "How often an exam's essay is practiced")
    case "finalWeeks":
      Text(
        "Practiced in the final weeks before the exam, each draft graded.", tableName: "Tutor",
        comment: "How often an exam's essay is practiced")
    default:
      Text(
        "Practiced every week in your plan, each draft graded.", tableName: "Tutor",
        comment: "How often an exam's essay is practiced")
    }
  }
}

private struct TutorCatalogCourse {
  let id: String
  let title: String
  let description: String?
  let imageURL: URL?
}

/// Main's `CatalogCourseRow`: a ready course that teaches the new goal's subject, under its start.
private struct TutorCatalogCourseRow: View {
  @Environment(\.tutorPlaces) private var places
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @ScaledMetric(relativeTo: .body) private var size = 44

  let course: TutorCatalogCourse

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Divider()

      Text("A ready course in the catalog", tableName: "Tutor")
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
        .padding(.top, 8)

      Button {
        places.open(.course(courseId: course.id, title: course.title))
      } label: {
        ListRow(
          Text(course.title), description: course.description.map { Text($0) },
          stackedLeadingSpacing: 8
        ) {
          CourseArtwork(imageURL: course.imageURL, cornerRadius: Radius.xl)
            .frame(width: size)
        }
        .lineLimit(dynamicTypeSize.isAccessibilitySize ? 4 : 2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .disclosureChevron()
      }
      .buttonStyle(.plain)
    }
  }
}

private struct TutorOfferHeading {
  let tile: TutorToolOfferCard.Tile
  let title: Text
  let description: Text?
}

/// Main's `OfferCard`: the tile beside the title and what it says, then the card's action. `note`
/// says how it went, in the description's place and type, once the card is used.
private struct TutorOfferCardFrame<Note: View, Actions: View>: View {
  let heading: TutorOfferHeading
  var showsDescription = true
  @ViewBuilder let note: Note
  @ViewBuilder let actions: Actions

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 12) {
        HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
          heading.tile
            .markColumn()

          VStack(alignment: .leading, spacing: 2) {
            heading.title
              .typeStyle(.rowTitle)
              .accessibilityAddTraits(.isHeader)

            if showsDescription, let description = heading.description {
              description
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
            }

            note
          }
        }

        actions
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .contain)
  }
}

extension TutorOfferCardFrame where Note == EmptyView {
  init(heading: TutorOfferHeading, @ViewBuilder actions: () -> Actions) {
    self.init(heading: heading, note: { EmptyView() }, actions: actions)
  }
}

/// Applied once the goal has the country, so it stays applied when the thread opens again.
private struct TutorVarietyApply: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let heading: TutorOfferHeading
  let goalID: String
  let region: String

  var body: some View {
    TutorApplyCard(
      heading: heading,
      isApplied: learner.summary.value?.goals.first { $0.id == goalID }?.variety?.region == region,
      label: Text("Apply", tableName: "Tutor", comment: "Applies a plan change the buddy proposed"),
      applied: Text(
        "Saved. You can change it in your plan.", tableName: "Tutor",
        comment: "The learner saved the country the buddy offered; the plan is the Plan tab")
    ) {
      await learner.setTargetRegion(region, goalID: goalID)
    }
  }
}

/// Applied once the goal has the country; the card already said what changing it does, so it
/// doesn't ask again.
private struct TutorContentCountryApply: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let heading: TutorOfferHeading
  let goalID: String
  let country: String

  var body: some View {
    TutorApplyCard(
      heading: heading,
      isApplied: learner.summary.value?.goals.first { $0.id == goalID }?.contentCountry?.code
        == country,
      label: Text(
        "Change country", tableName: "Tutor",
        comment: "Moves the goal's lessons to the country the buddy offered"),
      applied: Text(
        "Saved. Your new plan is getting ready, and you can keep studying.",
        tableName: "Tutor",
        comment:
          "The learner applied the content country the buddy offered; the plan is rebuilt for it"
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

  let heading: TutorOfferHeading
  let country: CountryChoice

  var body: some View {
    TutorApplyCard(
      heading: heading,
      isApplied: learner.summary.value?.homeCountry == country.code,
      label: Text("Save", tableName: "Tutor", comment: "Saves what the buddy offered"),
      applied: Text(
        "Saved. You can change it in Preferences.", tableName: "Tutor",
        comment: "The learner saved the country they live in, which the buddy offered")
    ) {
      let saved = await settings.updatePreferences(.homeCountry(country))

      if saved {
        learner.showHomeCountry(country.code)
      }

      return saved
    }
  }
}

/// Main's `ApplyOfferCard`: nothing is saved before the press. Once the setting has the card's
/// value, the button and the description leave, what it did takes the description's place, and
/// VoiceOver lands there.
private struct TutorApplyCard: View {
  let heading: TutorOfferHeading
  let isApplied: Bool
  let label: Text
  let applied: Text
  /// False when it didn't save.
  let apply: () async -> Bool

  @State private var isSaving = false
  @State private var failed = false
  @AccessibilityFocusState private var isResultFocused: Bool

  var body: some View {
    TutorOfferCardFrame(heading: heading, showsDescription: !isApplied) {
      if isApplied {
        applied
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .accessibilityFocused($isResultFocused)
      }
    } actions: {
      if !isApplied {
        BusyButton(isBusy: isSaving, action: run) {
          label
        }
        .buttonStyle(.outline)
      }

      if failed {
        FailureLine(
          message: LocalizedStringResource(
            "That didn't save. Try again.", table: "Tutor",
            comment: "Applying the country the buddy offered failed")
        )
        .typeStyle(.body)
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

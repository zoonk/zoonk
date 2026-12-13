import SwiftUI

struct LanguageUnit: Decodable, Equatable, Sendable {
  struct Conversation: Decodable, Equatable, Sendable {
    struct Character: Decodable, Equatable, Sendable {
      let name: String
      let role: String
    }

    /// Nil while the unit has no character of its own yet.
    let character: Character?
    let paused: Bool
  }

  struct Mistake: Decodable, Equatable, Identifiable, Sendable {
    enum Skill: String, Decodable, Sendable {
      case listening, speaking, words, writing
    }

    let answer: String?
    let correctAnswer: String?
    let explanation: String?
    let id: String
    let question: String
    let skill: Skill
  }

  /// A pattern noticed in the unit's recent mistakes; `typos` when they were slips.
  struct Pattern: Decodable, Equatable, Sendable {
    let id: String
    let kind: String
    let title: String
  }

  /// Mispronounced words due to be said again today; `words` names the first few.
  struct Pronunciation: Decodable, Equatable, Sendable {
    let count: Int
    let words: [String]
  }

  struct Tip: Decodable, Equatable, Hashable, Sendable {
    let text: String
    let tip: GrammarTip?
    let title: String
  }

  struct Unit: Decodable, Equatable, Sendable {
    let chapterId: String
    let description: String?
    let levelRange: String?
    /// The plan's next unit after this one, which a finished unit offers.
    let nextChapterId: String?
    let objectives: [String]
    let position: Int?
    let title: String
  }

  struct Words: Decodable, Equatable, Sendable {
    let count: Int
    let sample: [String]
  }

  let canTestOut: Bool
  let conversation: Conversation?
  let goalId: String?
  let grammarTips: [Tip]
  let lessons: [GoalChapter.Lesson]
  let mistakes: [Mistake]
  let pattern: Pattern?
  let pronunciation: Pronunciation?
  /// The finished lessons' summary cards, in lesson order.
  let summaries: [GoalChapter.Summary]
  let unit: Unit
  let words: Words?
}

extension GoalContentAPI {
  func unit(token: String, goalId: String?, chapterId: String) async throws -> LanguageUnit {
    try await clients.perform(token: token) { client in
      switch try await client.getLanguageUnit(
        path: .init(chapterId: chapterId), query: .init(goalId: goalId))
      {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }
}

struct LanguageUnitScreen: View {
  @Environment(GoalContentStore.self) private var store
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @State private var isReporting = false

  let chapterId: String

  var body: some View {
    if let summary = learner.summary.value {
      let unit = store.unit(goalId: summary.shownGoal?.id, chapterId: chapterId)
      // Only to tell whether this is the plan's current unit, as main's page asks.
      let plan = summary.shownGoal.map { plans.plan(goalId: $0.id) }
      let resources: [any CachedResource] = plan.map { [unit, $0] } ?? [unit]

      Group {
        switch unit.state {
        case .loaded(let value):
          LanguageUnitContent(
            unit: value,
            isCurrentUnit: plan?.value?.plan.nextChapter?.chapterId == chapterId)
        case .failed(.notFound), .empty:
          StateMessage {
            Label {
              Text(
                "This unit isn't in your plan", tableName: "Plan",
                comment: "Shown for a unit that isn't in the learner's plan")
            } icon: {
              Image(systemName: "character.book.closed")
            }
          }
          .lonePage()
        case .failed:
          PageLoadFailure {
            Label {
              Text(
                "Couldn't load this unit", tableName: "Plan",
                comment: "Title shown when a language unit failed to load")
            } icon: {
              Image(systemName: "wifi.exclamationmark")
            }
          } retry: {
            await unit.refresh()
          }
        case .idle, .loading:
          ProgressView()
        }
      }
      .barTitleAfterHero(
        unit.value?.unit.title
          ?? String(
            localized: "Unit", table: "Navigation",
            comment: "Title shown instead of a unit of a language plan until it can open")
      )
      .toolbar {
        ToolbarItem(placement: .primaryAction) {
          Menu {
            Button {
              isReporting = true
            } label: {
              Label {
                Text(
                  "Report a problem", tableName: "Plan",
                  comment: "Opens the feedback form about the unit page")
              } icon: {
                Image(systemName: "flag")
              }
            }
          } label: {
            Label {
              Text("Unit options", tableName: "Plan", comment: "Spoken label of the unit's … menu")
            } icon: {
              Image(systemName: "ellipsis")
            }
          }
        }
      }
      .feedbackSheet(
        isPresented: $isReporting,
        context: FeedbackContext(contentID: chapterId, contentKind: .chapter, screen: "unit"),
        isReport: true
      )
      .loads(resources)
    }
  }
}

struct LanguageUnitContent: View {
  @Environment(AppRouter.self) private var router
  @Environment(GoalContentStore.self) private var store
  @Environment(\.legibilityWeight) private var legibilityWeight
  @State private var practicing = VisitRequest<PracticeEnd>()
  /// Above the split, so folding keeps the lessons the plan leaves out open.
  @State private var showsLeftOut: Bool?
  @ScaledMetric(relativeTo: .body) private var markSize = 14.0

  let unit: LanguageUnit
  /// The plan's current unit: only there does the next lesson stand out, as on main.
  let isCurrentUnit: Bool

  var body: some View {
    PaneSplit(primaryShare: 0.55) {
      ZoonkList {
        unitAndLessons
      }
    } secondary: {
      ZoonkList {
        practice
      }
    } single: {
      ZoonkList {
        unitAndLessons
        practice
      }
    }
    .bottomBar(
      note: unit.lessons.everyLessonDone ? practicing.note : nil,
      ask: .chapter(chapterId: unit.unit.chapterId)
    ) {
      if unit.lessons.everyLessonDone, let goalId = unit.goalId {
        FinishedBarActions(
          next: unit.unit.nextChapterId.map { chapterId in
            (
              Text("Next unit", tableName: "Plan", comment: "Opens the plan's next language unit"),
              { router.open(.languageUnit(chapterId: chapterId)) }
            )
          }, isPracticing: practicing.isRunning
        ) {
          practicing.practice(
            areaId: unit.unit.chapterId, goalId: goalId, store: store, router: router,
            nothingToPractice: String(
              localized: "Nothing to practice in this unit yet.", table: "Plan",
              comment: "Says the unit has nothing to practice"))
        }
      } else if let next = unit.lessons.first(where: { $0.state == .next }) {
        Button {
          router.open(.lesson(lessonId: next.lessonId))
        } label: {
          if unit.lessons.contains(where: { $0.state == .done }) {
            Text("Continue", tableName: "Plan", comment: "Opens the unit's next lesson")
          } else {
            Text(
              "Start", tableName: "Plan", comment: "[start-button] Opens the unit's first lesson")
          }
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .onDisappear {
      practicing.leave()
    }
  }

  @ViewBuilder
  private var unitAndLessons: some View {
    let lessons = unit.lessons
    let done = lessons.filter { $0.state == .done }.count

    Section {
      PageHeader(unit.unit.title)

      if !lessons.isEmpty {
        LessonsMeter(lessons: lessons, place: place)
          .listRowSeparator(.hidden)
      } else if let place {
        Text(verbatim: place)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
          .listRowSeparator(.hidden)
      }
    }

    if !lessons.isEmpty {
      LessonListSection(lessons: lessons, upNext: isCurrentUnit, showsLeftOut: $showsLeftOut)
    }

    if !unit.unit.objectives.isEmpty {
      let finished = !lessons.isEmpty && done == lessons.count

      Section {
        ForEach(unit.unit.objectives.prefix(3), id: \.self) { objective in
          Label {
            Text(objective)
          } icon: {
            CanDoMark(done: finished)
          }
        }
      } header: {
        if finished {
          SectionTitle(
            Text(
              "I can already…", tableName: "Plan", comment: "Section of what a finished unit taught"
            ))
        } else {
          SectionTitle(
            Text(
              "By the end of this unit", tableName: "Plan",
              comment: "Section of what a unit teaches"))
        }
      }
    }

  }

  @ViewBuilder
  private var practice: some View {
    if unit.conversation != nil || unit.canTestOut || !unit.mistakes.isEmpty || unit.pattern != nil
      || unit.pronunciation != nil
    {
      Section {
        if let conversation = unit.conversation {
          conversationRow(conversation)
        }

        if unit.canTestOut {
          Button {
            router.open(.testOut(.start(.chapter(unit.unit.chapterId))))
          } label: {
            ListRow(
              Text(
                "Already know this?", tableName: "Plan", comment: "Offers the chapter's test-out")
            ) {
              Image(systemName: "forward")
                .foregroundStyle(.mutedForeground)
                .accessibilityHidden(true)
            } trailing: {
              Text("Take the test", tableName: "Plan", comment: "What the test-out row opens")
                .typeStyle(.meta)
            }
            .disclosureChevron()
          }
        }

        if !unit.mistakes.isEmpty {
          DisclosureGroup {
            ForEach(unit.mistakes) { mistake in
              mistakeRow(mistake)
            }
          } label: {
            ListRow(
              Text("Your mistakes", tableName: "Plan", comment: "Section of a unit's mistakes")
            ) {
              KindDot(kind: .mistakes)
            } trailing: {
              Text(unit.mistakes.count, format: .number)
            }
          }
        }

        patternAndPronunciation
      } header: {
        SectionTitle(
          Text("Practice", tableName: "Plan", comment: "[noun] Section of a chapter's practice"))
      }
    }

    reference
  }

  /// Main's `PracticeConversation`: a row that opens the call's preview, or says calls are paused.
  @ViewBuilder
  private func conversationRow(_ conversation: LanguageUnit.Conversation) -> some View {
    let title = Text(
      "Practice a conversation", tableName: "Plan", comment: "Section of the unit's practice call")

    if conversation.paused {
      ListRow(
        title,
        description: Text(
          "Calls are paused", tableName: "Plan", comment: "Practice calls are paused for everyone")
      ) {
        KindDot(kind: .conversation)
      }
    } else {
      Button {
        router.open(.call(.practice(chapterId: unit.unit.chapterId, goalId: unit.goalId)))
      } label: {
        ListRow(
          title,
          description: conversation.character.map { character in
            Text(
              "with \(character.name)\u{00A0}· \(character.role)", tableName: "Plan",
              comment: "Who the practice call is with: the character's name and role")
          }
        ) {
          KindDot(kind: .conversation)
        }
      }
    }
  }

  private func mistakeRow(_ mistake: LanguageUnit.Mistake) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      skillName(mistake.skill)
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)

      LessonTextBlocks(mistake.question)
        .typeStyle(.body.weight(.medium))

      if let answer = mistake.answer {
        MistakeAnswerRow(text: answer, isRight: false, isLiteral: true)
      }

      if let correctAnswer = mistake.correctAnswer {
        MistakeAnswerRow(text: correctAnswer, isRight: true, isLiteral: true)
      }

      if let explanation = mistake.explanation {
        LessonTextBlocks(explanation)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .padding(.vertical, 4)
  }

  @ViewBuilder
  private var patternAndPronunciation: some View {
    if let pattern = unit.pattern {
      Button {
        router.open(.pattern(patternId: pattern.id))
      } label: {
        if pattern.kind == "typos" {
          practiceRow(
            title: Text("Just typos", tableName: "Plan", comment: "Recent mistakes were slips"),
            detail: Text(
              "Your recent mistakes were typos, not a rule to learn.", tableName: "Plan"),
            systemImage: "keyboard")
        } else {
          practiceRow(
            title: Text(
              "We noticed a pattern", tableName: "Plan",
              comment: "A rule the learner keeps getting wrong, noticed in the unit's mistakes"),
            detail: Text(pattern.title), systemImage: "sparkles")
        }
      }
    }

    if let pronunciation = unit.pronunciation {
      Button {
        router.open(.pronunciation(goalId: unit.goalId))
      } label: {
        practiceRow(
          title: Text(
            "Say \(pronunciation.count) words again", tableName: "Plan",
            comment: "Mispronounced words due to be said again today"),
          detail: Text(pronunciation.words.formatted(.list(type: .and))),
          systemImage: "mic")
      }
    }
  }

  @ViewBuilder
  private var reference: some View {
    let words = unit.words.flatMap { $0.count > 0 ? $0 : nil }

    if !unit.grammarTips.isEmpty || words != nil || !unit.summaries.isEmpty {
      Section {
        if !unit.grammarTips.isEmpty {
          DisclosureGroup {
            VStack(alignment: .leading, spacing: 24) {
              ForEach(unit.grammarTips, id: \.self) { tip in
                VStack(alignment: .leading, spacing: 8) {
                  Text(tip.title)
                    .typeStyle(.body.weight(.semibold))
                    .accessibilityAddTraits(.isHeader)
                  if let steps = tip.tip {
                    GrammarTipSteps(tip: steps, size: .row)
                  } else {
                    Text(
                      (try? AttributedString(markdown: tip.text)) ?? AttributedString(tip.text),
                      legibility: legibilityWeight
                    )
                    .typeStyle(.body)
                    .foregroundStyle(Color(.foreground))
                  }
                }
              }
            }
            .padding(.vertical, 4)
          } label: {
            ListRow(
              Text("Grammar tips", tableName: "Plan", comment: "Section of a unit's grammar tips")
            ) {
              referenceMark("book.pages")
            } trailing: {
              Text(unit.grammarTips.count, format: .number)
            }
          }
          .disclosureGroupStyle(.foldUnderLabel)
        }

        if let words {
          DisclosureGroup {
            Text(wordsLine(words))
              .foregroundStyle(.mutedForeground)
          } label: {
            ListRow(
              Text(
                "Words in this unit", tableName: "Plan",
                comment: "Folds a few of the words a unit teaches")
            ) {
              referenceMark("translate")
            } trailing: {
              Text(words.count, format: .number)
            }
          }
          .disclosureGroupStyle(.foldUnderLabel)
        }

        if !unit.summaries.isEmpty {
          DisclosureGroup {
            LessonSummaries(summaries: unit.summaries)
          } label: {
            ListRow(
              Text("Unit summary", tableName: "Plan", comment: "Folds a unit's lesson summaries")
            ) {
              // Main's lucide NotebookText, as on the chapter page.
              referenceMark("text.book.closed")
            }
          }
          .disclosureGroupStyle(.foldUnderLabel)
        }
      } header: {
        SectionTitle(
          Text(
            "For reference", tableName: "Plan",
            comment: "Section of a chapter with its mind map and summaries, to look back at"))
      }
    }
  }

  private func referenceMark(_ systemImage: String) -> some View {
    Image(systemName: systemImage)
      .resizable()
      .scaledToFit()
      .frame(width: markSize, height: markSize)
      .accessibilityHidden(true)
  }

  /// A few of the unit's words, then how many more it teaches: "hola · gracias · adiós and 12 more".
  private func wordsLine(_ words: LanguageUnit.Words) -> String {
    let sample = words.sample.joined(separator: "\u{00A0}· ")
    let more = words.count - words.sample.count

    guard more > 0 else {
      return sample
    }

    return String(
      localized: "\(sample) and \(more.formatted(.number.locale(.appLanguage))) more",
      table: "Plan",
      comment: "A few of a unit's words, then how many more it teaches")
  }

  private func practiceRow(title: Text, detail: Text, systemImage: String) -> some View {
    Label {
      VStack(alignment: .leading, spacing: 2) {
        title
          .foregroundStyle(.primary)
        detail
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .lineLimit(1)
      }
    } icon: {
      Image(systemName: systemImage)
    }
  }

  private func skillName(_ skill: LanguageUnit.Mistake.Skill) -> Text {
    switch skill {
    case .listening: Text("Listening", tableName: "Plan", comment: "A language skill")
    case .speaking: Text("Speaking", tableName: "Plan", comment: "A language skill")
    case .words: Text("Words", tableName: "Plan", comment: "A language skill")
    case .writing: Text("Writing", tableName: "Plan", comment: "A language skill")
    }
  }

  /// A unit outside the learner's plan has no number.
  private var place: String? {
    let range = unit.unit.levelRange.flatMap { $0.isEmpty ? nil : $0 }

    guard let position = unit.unit.position else {
      return range
    }

    if let range {
      return String(
        localized: "Unit \(position)\u{00A0}· \(range)", table: "Plan",
        locale: .appLanguage, comment: "A unit's number and its level range")
    }

    return String(
      localized: "Unit \(position)", table: "Plan", locale: .appLanguage, comment: "A unit's number"
    )
  }
}

/// Main's `CanDoMark`: a ring for what a unit will teach, filled green once it has.
private struct CanDoMark: View {
  let done: Bool

  var body: some View {
    Image(systemName: done ? "circle.fill" : "circle")
      .imageScale(.small)
      .typeStyle(.small)
      .foregroundStyle(done ? Color.success : Color(.foreground).opacity(0.3))
      .markColumn()
      .accessibilityHidden(true)
  }
}

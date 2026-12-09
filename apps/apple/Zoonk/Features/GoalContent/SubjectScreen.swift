import SwiftUI

struct SubjectScreen: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @State private var isReporting = false

  let subjectKey: String

  var body: some View {
    if let goal = learner.summary.value?.shownGoal {
      let syllabus = plans.syllabus(goalId: goal.id)
      let subject = syllabus.value?.subjects.first { $0.key == subjectKey }

      Group {
        if let view = syllabus.value, let subject {
          SubjectContent(goal: goal, syllabus: view, subject: subject)
        } else {
          switch syllabus.state {
          case .idle, .loading:
            ProgressView()
          case .failed(let error) where error != .notFound:
            PageLoadFailure {
              Label {
                if goal.kind == .exam {
                  Text(
                    "Couldn't load this subject", tableName: "Plan",
                    comment: "Title shown when a subject failed to load")
                } else {
                  Text(
                    "Couldn't load this module", tableName: "Plan",
                    comment:
                      "Title shown when a module failed to load. A module is a part of a plan that isn't for an exam."
                  )
                }
              } icon: {
                Image(systemName: "wifi.exclamationmark")
              }
            } retry: {
              await syllabus.refresh()
            }
          default:
            StateMessage {
              Label {
                if goal.kind == .exam {
                  Text(
                    "This subject isn't in your plan", tableName: "Plan",
                    comment: "Shown for a subject the learner's plan doesn't have")
                } else {
                  Text(
                    "This module isn't in your plan", tableName: "Plan",
                    comment:
                      "Shown for a module the learner's plan doesn't have. A module is a part of a plan that isn't for an exam."
                  )
                }
              } icon: {
                Image(systemName: "books.vertical")
              }
            }
            .lonePage()
          }
        }
      }
      .barTitleAfterHero(subject?.shortName ?? String(localized: AppTab.plan.title))
      .toolbar {
        ToolbarItem(placement: .primaryAction) {
          Menu {
            Button {
              isReporting = true
            } label: {
              Label {
                Text(
                  "Report a problem", tableName: "Plan",
                  comment: "Opens the feedback form about the subject page")
              } icon: {
                Image(systemName: "flag")
              }
            }
          } label: {
            Label {
              if goal.kind == .exam {
                Text(
                  "Subject options", tableName: "Plan",
                  comment: "Spoken label of the subject's … menu")
              } else {
                Text("Module options", tableName: "Plan")
              }
            } icon: {
              Image(systemName: "ellipsis")
            }
          }
        }
      }
      .feedbackSheet(
        isPresented: $isReporting, context: FeedbackContext(screen: "subject"), isReport: true
      )
      .loads(syllabus)
    }
  }
}

private struct SubjectContent: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  // Above the panes, so a fold or a resize that rebuilds them keeps what the learner opened.
  @State private var showsAllChapters = false
  @State private var showsDoneChapters = false
  @State private var showsLeftOut = false
  @State private var openTopics: Set<SyllabusSubject.Topic.ID> = []
  @State private var showsTopics = false
  @State private var restoring = VisitRequest<Bool>()
  @State private var writeFailed = false

  let goal: LearnerGoal
  let syllabus: GoalSyllabus
  let subject: SyllabusSubject

  var body: some View {
    PaneSplit(primaryShare: 0.55) {
      ZoonkList {
        header
        coversSection
        chaptersSection
        moreSection
      }
    } secondary: {
      // As on the web, only the side pane names the questions and the next date.
      ZoonkList {
        writtenSections
        SubjectDetails(subject: subject, edition: syllabus.questionsSource?.edition)
      }
    } single: {
      ZoonkList {
        header
        writtenSections
        coversSection
        chaptersSection
        moreSection
      }
    }
    .sheet(isPresented: $showsTopics) {
      SubjectTopicsSheet(goal: goal, syllabus: syllabus, subject: subject, open: $openTopics)
    }
    .bottomBar(
      note: writeNote,
      ask: .subject(goalId: goal.id, subjectKey: subject.key, module: goal.kind != .exam)
    ) {
      // A written part's main action is writing: its lessons are a small part of its time.
      // An unfinished task opens where it was left; once the day's grading is used the bar says
      // when it returns instead of offering a tap that would be refused.
      // Every task waiting for an exam choice leaves nothing to write until it's made, on Today.
      if let written, written.pendingChoice?.all == true {
        Button {
          router.showRoot(of: .today)
        } label: {
          Text("Choose on Today", tableName: "Plan")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      } else if let written, let returnsOn = written.returnsOn {
        Label {
          Text(WritingLabels.gradingReturns(returnsOn))
        } icon: {
          Image(systemName: "clock")
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .frame(maxWidth: .infinity, minHeight: 44)
      } else if let written {
        WriteNowButton(
          goalId: goal.id, taskKey: written.unfinished?.taskKey,
          continues: written.unfinished != nil, failed: $writeFailed
        )
        .keyboardShortcut(.defaultAction)
      } else if let chapterId = nextChapterId {
        Button {
          router.open(chapterRoute(chapterId))
        } label: {
          if subject.lessonsDone > 0 {
            Text("Continue", tableName: "Plan", comment: "Opens the subject's next chapter")
          } else {
            Text(
              "Start", tableName: "Plan",
              comment: "[start-button] Opens the subject's first chapter")
          }
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .onDisappear {
      restoring.leave()
    }
  }

  private var written: GoalPlan.WrittenPractice.Subject? {
    syllabus.writtenPractice?.subject(for: subject)
  }

  private var writeNote: BarNote? {
    if writeFailed {
      return BarNote(
        LocalizedStringResource(
          "That didn't go through. Try again in a moment.", table: "Plan"))
    }

    guard let choice = written?.pendingChoice else { return nil }

    if choice.all {
      return BarNote(WritingLabels.choiceLine(choice.groups), tone: .status)
    }

    return BarNote(
      WritingLabels.choiceLine(choice.groups, task: choice.task), tone: .status,
      action: .init(
        label: Text("Choose on Today", tableName: "Plan"),
        perform: { router.showRoot(of: .today) }))
  }

  private var nextChapterId: String? {
    guard subject.notPlannedReason == nil else {
      return nil
    }

    return subject.chapters.first { $0.state != .done && $0.chapterId != nil }?.chapterId
  }

  private var isExam: Bool { goal.kind == .exam }

  private var sharedExams: [GoalSyllabus.SharedExam] { syllabus.sharedExams(of: subject) }

  /// Main's `SubjectFacts`: where the subject comes from when its name doesn't say, and its weight
  /// when the exam gives no question count. How far in it is, the readouts under it say.
  private var facts: [String] {
    if let written {
      return writtenFacts(written)
    }

    return [origin, examShare].compactMap(\.self)
  }

  /// A written part says how many questions, its official time and its share of the exam.
  private func writtenFacts(_ written: GoalPlan.WrittenPractice.Subject) -> [String] {
    [
      written.questions.map {
        String(
          localized: "\($0) questions", table: "Plan",
          comment: "[assessment-count] A written part's questions")
      },
      written.minutes.map { studyDuration(minutes: $0) },
      written.share.map {
        String(
          localized: "\(WritingLabels.share($0)) of the exam",
          table: "Exam", comment: "A subject's weight")
      },
    ].compactMap(\.self)
  }

  private var origin: String? {
    if subject.isExtra {
      return syllabus.extraLabel
    }

    if let group = subject.group {
      return group
    }

    return subject.source == "notice" && syllabus.fromMaterial
      ? String(localized: "From your material", table: "Plan") : nil
  }

  private var examShare: String? {
    guard (subject.questions ?? 0) == 0, let share = subject.share else {
      return nil
    }

    return String(
      localized:
        "\(share.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))) of the exam",
      table: "Exam", comment: "A subject's weight")
  }

  private var knownLine: Text? {
    if let topicsKnown = subject.topicsKnown, !subject.topics.isEmpty {
      return topicsKnown > 0
        ? Text(
          "\(topicsKnown) topics you already know", tableName: "Plan",
          comment: "A row of topics placement showed the learner knows")
        : nil
    }

    return subject.lessonsKnown > 0
      ? Text("\(subject.lessonsKnown) lessons you already know", tableName: "Plan") : nil
  }

  private var header: some View {
    Section {
      PageHeader(
        subject.shortName,
        facts: facts)

      if let knownLine {
        knownLine
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .listRowSeparator(.hidden)
      }

      if !sharedExams.isEmpty {
        AlsoInExams(exams: sharedExams)
          .listRowSeparator(.hidden)
      }

      // A written part's headline is its estimated points instead: lessons are a small part of
      // its time.
      if written == nil {
        SubjectReadouts(subject: subject)
      }

      if let reason = subject.notPlannedReason.flatMap(SubjectNotPlannedNotice.Reason.init) {
        SubjectNotPlannedNotice(
          goalId: goal.id, reason: reason, areas: subject.areas, module: goal.kind != .exam,
          restoring: restoring
        )
        .listRowSeparator(.hidden)
      }
    }
  }

  @ViewBuilder
  private var writtenSections: some View {
    if let written {
      SubjectWrittenSections(written: written)
    }
  }

  /// Main's `SubjectMore`: what else the subject holds, one row each: its mind maps, and what the
  /// exam asks of it, whose topics open in a sheet.
  @ViewBuilder
  private var moreSection: some View {
    let mindMaps = learner.summary.value?.places.mindMaps == true

    if mindMaps || !subject.topics.isEmpty {
      Section {
        if mindMaps {
          Button {
            router.open(.mindMaps(subjectKey: subject.key))
          } label: {
            ListRow(Text("Mind maps", tableName: "Plan", comment: "Opens the subject's mind maps"))
            {
              RowSymbol(LearnKind.mindMap.systemImage)
            }
            .disclosureChevron()
          }
        }

        if !subject.topics.isEmpty {
          Button {
            showsTopics = true
          } label: {
            ListRow(SubjectTopicsSheet.title(fromMaterial: syllabus.fromMaterial)) {
              RowSymbol("checklist")
            } trailing: {
              topicsCount
            }
            .disclosureChevron()
          }
        }
      }
    }
  }

  private var topicsCount: Text {
    if let studied = subject.topicsStudied {
      return Text(
        "\(studied) of \(subject.topics.count) topics", tableName: "Plan",
        comment: "Topics studied of the subject's topics")
    }

    return Text(
      "\(subject.topics.count) topics", tableName: "Plan", comment: "How many topics a subject has")
  }

  /// What a subject out of the plan would teach, when it has no chapters or topics to say it.
  @ViewBuilder
  private var coversSection: some View {
    if !subject.covers.isEmpty {
      Section {
        ForEach(Array(subject.covers.enumerated()), id: \.offset) { _, name in
          ListRow(Text(name))
        }
      } header: {
        SectionTitle(
          Text(
            "What it covers", tableName: "Plan",
            comment:
              "Titles the list of what a subject or module contains, on its page while it's out of the learner's plan, so they can decide whether to add it back. Their plan doesn't teach it, so the title names its contents without promising they'll learn them."
          ))
      }
    }
  }

  /// Main's `SubjectChapters`: the chapters done under one line, then the next few.
  @ViewBuilder
  private var chaptersSection: some View {
    let chapters = subject.chapters
    let done = chapters.doneChapters
    let ahead = chapters.filter { $0.state != .done }
    let shown = showsAllChapters ? ahead : Array(ahead.prefix(5))
    let hidden = ahead.count - shown.count

    if !chapters.isEmpty {
      Section {
        if !done.isEmpty {
          SubjectDoneChapters(goal: goal, chapters: done, isExpanded: $showsDoneChapters)
        }

        ForEach(shown) { chapter in
          SubjectChapterRow(goal: goal, chapter: chapter)
        }

        if hidden > 0 {
          MoreRowsFold(
            words: Text(
              "\(hidden) more chapters", tableName: "Plan",
              comment: "Shows the phase's chapters left out around the next one"),
            isUnfolded: $showsAllChapters)
        }
      } header: {
        SectionTitle(
          Text("Chapters", tableName: "Plan", comment: "Section of a subject's chapters"))
      }
      .sectionSpacing(subject.leftOutTopics.isEmpty ? listSectionGap : 0)

      // Main's fold sits flush under the chapter list, divided like its rows though outside it:
      // it isn't a chapter.
      if !subject.leftOutTopics.isEmpty {
        Section {
          LeftOutTopicsRows(names: subject.leftOutTopics, isUnfolded: $showsLeftOut)
        } footer: {
          LeftOutWhy()
        }
        .sectionSeparator(.visible, edges: .top)
      }
    }
  }

  private func chapterRoute(_ chapterId: String) -> AppRoute {
    goal.kind == .language ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId)
  }
}

private struct SubjectChapterRow: View {
  let goal: LearnerGoal
  let chapter: SyllabusSubject.Chapter

  var body: some View {
    Group {
      if let chapterId = chapter.chapterId {
        NavigationLink(
          value: goal.kind == .language
            ? AppRoute.languageUnit(chapterId: chapterId) : AppRoute.chapter(chapterId: chapterId)
        ) {
          content
            .disclosureChevron()
        }
        .navigationLinkIndicatorVisibility(.hidden)
      } else {
        content
      }
    }
    .currentRow(chapter.state == .current)
  }

  /// Main's `SyllabusChapterRow`: one line, its state drawn by the mark, and when the plan studies
  /// it next.
  private var content: some View {
    ListRow(
      Text(chapter.title)
        .foregroundStyle(
          chapter.state == .done || chapter.chapterId == nil
            ? .mutedForeground : Color(.foreground))
    ) {
      StatusMark(status: status)
    } trailing: {
      if chapter.state != .done, let nextDate = chapter.nextDate {
        Text(PlanDate.text(nextDate, today: PlanDate.today()))
      }
    }
  }

  private var status: StatusMark.Status {
    if chapter.known {
      return .skipped
    }

    switch chapter.state {
    case .done: return .done
    case .current: return .next
    case .upcoming: return .todo
    }
  }
}

/// Main's `SubjectReadouts`: how far into the subject as the headline ("36% prepared", or "40%
/// done" where nothing is tested), what it rests on at the line's end ("11 of 15 right"), and the
/// bar under both. An exam subject out of the plan keeps its preparation, since the exam still
/// tests it; any other subject out of it has nothing to show.
private struct SubjectReadouts: View {
  let subject: SyllabusSubject

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    if subject.preparation != nil || subject.notPlannedReason == nil {
      VStack(alignment: .leading, spacing: 12) {
        AccessibilityStack(alignment: .lastTextBaseline, spacing: 12, stackedSpacing: 4) {
          FigureLine(headline)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)

          if let mastery = subject.mastery, mastery.answered > 0 {
            FigureLine(
              AttributedString(
                localized: "**\(mastery.correct)** of **\(mastery.answered)** right",
                table: "Plan",
                comment:
                  "Beside a subject's preparation: how many of the questions the learner answered were right, like \"11 of 15 right\"."
              ),
              figure: .readout
            )
            .fixedSize(horizontal: false, vertical: true)
          }
        }

        CoverageBar(studied: coverage.studied, known: coverage.known)
      }
      .layoutBlock(.readout)
      .padding(.bottom, 8)
      .accessibilityElement(children: .combine)
      .listRowSeparator(.hidden)
    }
  }

  private var coverage: (studied: Double, known: Double) {
    if let preparation = subject.preparation {
      return (preparation, 0)
    }

    return (subject.coverage.studied, subject.coverage.known)
  }

  private var headline: AttributedString {
    guard let preparation = subject.preparation else {
      return AttributedString(
        localized: "**\(goalProgressPercent(coverage.studied))** done", table: "Plan",
        comment: "How much of the plan is done, its share drawn large, like \"3% done\"")
    }

    let percent = preparation.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))

    return AttributedString(
      localized: "**\(percent)** prepared", table: "Plan",
      comment:
        "The exam preparation readout on the Plan, its share drawn large, like \"14% prepared\"")
  }
}

/// Main's `SubjectDetails`: the subject's questions on the exam, when the plan studies it next and
/// the lessons it skips.
private struct SubjectDetails: View {
  let subject: SyllabusSubject
  let edition: String?

  var body: some View {
    let questions = subject.questions ?? 0
    let nextDate = subject.nextDate

    if questions > 0 || nextDate != nil || subject.lessonsKnown > 0 {
      Section {
        if questions > 0 {
          row(questionsLabel) {
            Text(questions, format: .number)
              .typeStyle(.data)
          }
        }

        if let nextDate {
          row(Text("Next date", tableName: "Plan")) {
            Text(PlanDate.text(nextDate, today: PlanDate.today()))
              .typeStyle(.data)
          }
        }

        if subject.lessonsKnown > 0 {
          row(
            Text(
              "Skipped", tableName: "Plan",
              comment: "[lesson-count-label] Label of a subject's lessons the learner already knew")
          ) {
            Text(
              "\(subject.lessonsKnown) lessons", tableName: "Plan",
              comment: "How many lessons a chapter has")
          }
        }
      } header: {
        SectionTitle(Text("Details", tableName: "Plan"))
      }
    }
  }

  private var questionsLabel: Text {
    if let edition {
      return Text(
        "Questions · \(edition)", tableName: "Plan",
        comment:
          "Labels a subject's count of questions from a past exam. The exam's name and year go last, after the separator, with no article before them."
      )
    }

    return Text(
      "Questions", tableName: "Plan",
      comment: "[count-label] Labels the number of questions in an exam or a mock exam.")
  }

  private func row(_ label: Text, @ViewBuilder value: () -> some View) -> some View {
    LabeledContent {
      value()
        .foregroundStyle(Color(.foreground))
    } label: {
      label
        .foregroundStyle(.mutedForeground)
    }
  }
}

/// Main's `DoneChapters`: the chapters done fold under one line that counts them.
private struct SubjectDoneChapters: View {
  let goal: LearnerGoal
  let chapters: [SyllabusSubject.Chapter]
  @Binding var isExpanded: Bool

  var body: some View {
    DisclosureGroup(isExpanded: $isExpanded) {
      ForEach(chapters) { chapter in
        SubjectChapterRow(goal: goal, chapter: chapter)
      }
    } label: {
      ListRow(line.foregroundStyle(.mutedForeground)) {
        StatusMark(status: chapters.allSatisfy(\.known) ? .skipped : .done)
      }
    }
  }

  private var line: Text {
    let known = chapters.count { $0.known }
    let done = chapters.count - known
    let doneText = Text(
      "\(done) chapters done", tableName: "Plan",
      comment: "A subject's chapters done, on the line they fold under")

    if known == 0 {
      return doneText
    }

    if done == 0 {
      return Text(
        "\(known) chapters skipped because you already know them", tableName: "Plan",
        comment: "A subject's chapters the learner tested out of, on the line they fold under")
    }

    let skipped = Text(
      "\(known) skipped because you already know them", tableName: "Plan",
      comment: "After the chapters done: how many the learner tested out of")

    return Text(
      "\(doneText), \(skipped)", tableName: "Plan",
      comment: "The chapters done, then the ones skipped, on the line they fold under")
  }
}

/// Main's topics sheet behind "What the exam asks": the subject's topics under the notice's
/// headings, each item with the sub-items the notice numbers under it ("1", "1.1"), folding open
/// those and its chapters.
private struct SubjectTopicsSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router

  let goal: LearnerGoal
  let syllabus: GoalSyllabus
  let subject: SyllabusSubject
  @Binding var open: Set<SyllabusSubject.Topic.ID>

  var body: some View {
    let headings = subject.topics.reduce(into: [String?]()) { headings, topic in
      if headings.last != .some(topic.heading) {
        headings.append(topic.heading)
      }
    }
    let showFrequency = setsApart(subject.topics.map { $0.frequency == "high" })

    NavigationStack {
      ZoonkList {
        ForEach(Array(headings.enumerated()), id: \.offset) { _, heading in
          Section {
            ForEach(
              groupTopics(subject.topics.filter { $0.heading == heading }, name: \.name),
              id: \.topic.id
            ) { group in
              TopicGroupRow(
                goal: goal, group: group, showFrequency: showFrequency,
                isExpanded: Binding {
                  open.contains(group.topic.id)
                } set: { isOpen in
                  if isOpen { open.insert(group.topic.id) } else { open.remove(group.topic.id) }
                }
              ) { route in
                dismiss()
                router.open(route)
              }
            }
          } header: {
            if let heading {
              SectionLabel(Text(heading))
            }
          }
        }
      }
      .navigationTitle(Self.title(fromMaterial: syllabus.fromMaterial))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
    .presentationDetents([.medium, .large])
    .zoonkSheet()
  }

  static func title(fromMaterial: Bool) -> Text {
    fromMaterial
      ? Text(
        "What your material covers", tableName: "Plan",
        comment: "Opens a subject's topics, from the learner's own material")
      : Text(
        "What the exam asks", tableName: "Plan",
        comment: "Opens a subject's topics, from the exam's official notice or guide")
  }
}

extension TopicGroup where Topic == SyllabusSubject.Topic {
  /// Its topics studied (or known) of all of them; nil for a lone topic or one without a status.
  fileprivate var studiedCount: (studied: Int, total: Int)? {
    guard !children.isEmpty, items.allSatisfy({ $0.status != nil }) else {
      return nil
    }

    return (items.count { $0.status == "studied" || $0.status == "known" }, items.count)
  }

  /// "Asked a lot" when any of its topics is.
  fileprivate var isFrequent: Bool {
    items.contains { $0.frequency == "high" }
  }

  /// Its topics' chapters, each once.
  fileprivate var chapters: [SyllabusSubject.Chapter] {
    var seen = Set<String>()
    return items.flatMap(\.chapters).filter { seen.insert($0.chapterId ?? $0.title).inserted }
  }
}

/// Main's `TopicMarkState`: how far a topic, or an item with its sub-items, is studied.
private enum TopicMarkState: Equatable {
  case studied
  case known
  case toStudy
  case notPlanned
  case inProgress(share: Double)

  init?(_ topic: SyllabusSubject.Topic) {
    switch topic.status {
    case "studied": self = .studied
    case "known": self = .known
    case "toStudy": self = .toStudy
    case "notPlanned": self = .notPlanned
    case "inProgress":
      let total = topic.chapters.reduce(0) { $0 + $1.lessonsTotal }
      let done = topic.chapters.reduce(0) { $0 + $1.lessonsDone }
      self = .inProgress(share: total > 0 ? Double(done) / Double(total) : 0)
    default: return nil
    }
  }

  /// An item's mark from its own topic and its sub-items', leaving out those outside the plan.
  init?(group topics: [SyllabusSubject.Topic]) {
    guard topics.allSatisfy({ $0.status != nil }) else {
      return nil
    }

    let planned = topics.filter { $0.status != "notPlanned" }
    let known = planned.count { $0.status == "known" }
    let studied = planned.count { $0.status == "studied" || $0.status == "known" }
    let begun = planned.count { $0.status == "inProgress" }

    if planned.isEmpty {
      self = .notPlanned
    } else if known == planned.count {
      self = .known
    } else if studied == planned.count {
      self = .studied
    } else if studied + begun == 0 {
      self = .toStudy
    } else {
      self = .inProgress(share: (Double(studied) + Double(begun) / 2) / Double(planned.count))
    }
  }

  /// What VoiceOver says of it after the topic's words.
  var words: Text {
    switch self {
    case .studied:
      Text("Studied", tableName: "Plan")
    case .known:
      Text("You know this", tableName: "Plan", comment: "A topic the learner already knows")
    case .inProgress:
      Text("In progress", tableName: "Plan", comment: "A topic the learner has started")
    case .notPlanned:
      Text("Not in your plan", tableName: "Plan")
    case .toStudy:
      Text("To study", tableName: "Plan", comment: "A topic the learner hasn't started")
    }
  }

  var isMuted: Bool { self == .notPlanned }
}

/// Main's `TopicMark`: a check once studied or known, a ring filling while in progress, a quiet
/// dot to study, and a minus outside the plan.
private struct TopicMark: View {
  let mark: TopicMarkState?

  @ScaledMetric(relativeTo: .body) private var ring = 14.0

  var body: some View {
    Group {
      switch mark {
      case .studied, .known:
        StatusMark(status: .done)
      case .toStudy:
        StatusMark(status: .todo)
      case .inProgress(let share):
        GoalRing(share: max(0.15, share), size: ring) {}
          .markColumn()
      case .notPlanned:
        Image(systemName: "minus.circle")
          .foregroundStyle(Color.mutedForeground.opacity(0.7))
          .markColumn()
      case nil:
        Color.clear
          .frame(width: 0, height: 0)
          .markColumn()
      }
    }
    .accessibilityHidden(true)
  }
}

/// Main's `TopicNumber`: the notice's item number, quiet and mono, before the topic's words.
private func numberedTopic(_ number: String?, _ text: String, legibility: LegibilityWeight?)
  -> Text
{
  guard let number else {
    return Text(verbatim: text)
  }

  var label = AttributedString(number)
  label.font = TypeStyle.note.monospaced().runFont(legibility: legibility)
  label.foregroundColor = .mutedForeground

  return Text(label + AttributedString(" " + text))
}

/// Main's `TopicNote`: why a topic is skipped or outside the plan.
private func topicNote(_ topic: SyllabusSubject.Topic) -> Text? {
  let reason = topic.status == "known" ? "known" : topic.notPlannedReason
  // Only an exam's subjects list topics.
  return reason.map { planOutsideReason($0, module: false) }
}

/// Main's `TopicGroupRow`: an item with its mark, its studied count and "Asked a lot" when it sets
/// some apart, folding open its sub-items, then its chapters.
private struct TopicGroupRow: View {
  @Environment(\.legibilityWeight) private var legibility

  let goal: LearnerGoal
  let group: TopicGroup<SyllabusSubject.Topic>
  /// Whether "Asked a lot" sets any of the subject's topics apart (`setsApart`).
  let showFrequency: Bool
  @Binding var isExpanded: Bool
  /// Opens a chapter from the sheet, which closes on the way.
  let onOpen: (AppRoute) -> Void

  var body: some View {
    let chapters = group.chapters

    if group.children.isEmpty && chapters.isEmpty {
      line
    } else {
      DisclosureGroup(isExpanded: $isExpanded) {
        ForEach(group.children, id: \.topic.id) { child in
          ChildTopicRow(child: child)
        }

        ForEach(chapters) { chapter in
          chapterRow(chapter)
        }
      } label: {
        line
      }
      .disclosureGroupStyle(.foldUnderLabel)
    }
  }

  private var line: some View {
    let mark = TopicMarkState(group: group.items)

    return ListRow(
      numberedTopic(group.number, group.text, legibility: legibility)
        .foregroundStyle(mark?.isMuted == true ? .mutedForeground : Color(.foreground)),
      description: group.children.isEmpty ? topicNote(group.topic) : nil
    ) {
      TopicMark(mark: mark)
    } trailing: {
      HStack(spacing: 8) {
        if showFrequency, group.isFrequent {
          FrequencyChip()
        }

        if let count = group.studiedCount {
          Text(verbatim: "\(count.studied)/\(count.total)")
            .monospacedDigit()
            .accessibilityLabel(
              Text(
                "\(count.studied) of \(count.total) topics studied", tableName: "Plan",
                comment: "Read aloud for a topic's count of its sub-items studied, shown as \"3/5\""
              ))
        }
      }
    }
    .accessibilityValue(mark?.words ?? Text(verbatim: ""))
  }

  @ViewBuilder
  private func chapterRow(_ chapter: SyllabusSubject.Chapter) -> some View {
    if let chapterId = chapter.chapterId {
      Button {
        onOpen(
          goal.kind == .language
            ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId))
      } label: {
        Text(chapter.title)
          .foregroundStyle(Color(.foreground))
          .disclosureChevron()
      }
    } else {
      Text(chapter.title)
        .foregroundStyle(.mutedForeground)
    }
  }
}

/// Main's `ChildTopic`: a sub-item under its item's words, deeper ones further in.
private struct ChildTopicRow: View {
  @Environment(\.legibilityWeight) private var legibility
  @ScaledMetric(relativeTo: .body) private var indent = 20.0

  let child: TopicGroup<SyllabusSubject.Topic>.Child

  var body: some View {
    let mark = TopicMarkState(child.topic)

    ListRow(
      numberedTopic(child.number, child.text, legibility: legibility)
        .typeWeight(.regular, legibility: legibility)
        .foregroundStyle(mark?.isMuted == true ? .mutedForeground : Color(.foreground)),
      description: topicNote(child.topic)
    ) {
      TopicMark(mark: mark)
    }
    .padding(.leading, indent * Double(min(max(child.depth - 1, 0), 2)))
    .accessibilityElement(children: .combine)
    .accessibilityValue(mark?.words ?? Text(verbatim: ""))
  }
}

/// Main's `LeftOutWhy`: why the fold above leaves topics out, and the way to fit them in.
private struct LeftOutWhy: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text(
        "They don't fit before your date.", tableName: "Plan",
        comment:
          "Under the folded list of a module's or a subject's topics that the learner's plan leaves out: they don't fit in the study time before the date the learner set. Followed by a button to change the plan."
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      Button {
        router.showRoot(of: .plan)
      } label: {
        Text("Adjust plan", tableName: "Plan", comment: "Opens the plan's settings to change them")
      }
      .buttonStyle(.outline)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .listRowSeparator(.hidden)
    .layoutSectionText()
  }
}

/// Main's `NotPlannedCallout`: a notice card saying why the subject isn't in the plan, with the way
/// back main offers for each reason.
private struct SubjectNotPlannedNotice: View {
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans

  enum Reason: String {
    case skipped, time, missing
  }

  let goalId: String
  let reason: Reason
  let areas: [String]
  /// A goal that isn't an exam lists modules, so the notice says "module" too.
  let module: Bool
  let restoring: VisitRequest<Bool>

  var body: some View {
    // On the first line's baseline, as main's notice sets its mark, where a label centers it.
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: "minus.circle")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 10) {
        switch reason {
        case .skipped:
          if module {
            Text(
              "You took this module out of your plan.", tableName: "Plan",
              comment:
                "On a module's page, on a plan that isn't for an exam: the learner took this module out of their plan. Followed by a button to add it back."
            )
          } else {
            Text(
              "You took this subject out of your plan.", tableName: "Plan",
              comment: "Why a subject isn't in the plan: the learner skipped it")
          }

          BusyButton(isBusy: restoring.isRunning, icon: .addLessons) {
            restore()
          } label: {
            Text("Add it back", tableName: "Plan")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
        case .time:
          Button {
            router.showRoot(of: .plan)
          } label: {
            Text(timeLine)
              .foregroundStyle(Color(.foreground))
              .multilineTextAlignment(.leading)
          }
          // Borderless, so in a list row only the sentence answers a tap.
          .buttonStyle(.borderless)
        case .missing where module:
          Text(
            "This module isn't in your plan yet.", tableName: "Plan",
            comment:
              "On a module's page, on a plan that isn't for an exam: no lesson of the plan teaches this module yet."
          )
        case .missing:
          Text(
            "This subject isn't in your plan yet.", tableName: "Plan",
            comment: "Why a subject isn't in the plan: no lesson teaches it yet")
        }

        if restoring.outcome == false {
          FailureLine(
            message: LocalizedStringResource(
              "That didn't work. Try again in a moment.", table: "Plan",
              comment: "Says the subject didn't come back into the plan")
          )
        }
      }
      .foregroundStyle(Color(.foreground))
    }
    .typeStyle(.note)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .panel()
  }

  /// The reason, then "Adjust plan" in ink and underlined, as two sentences sit.
  private var timeLine: AttributedString {
    let reason =
      module
      ? String(
        localized: "This module isn't in your plan. Other modules come first.", table: "Plan",
        comment:
          "Why a module isn't in the learner's plan, on a plan that isn't for an exam: their study time goes to modules that matter more first. Followed by a link to change the plan."
      )
      : String(
        localized: "This subject isn't in your plan. Other subjects come first.", table: "Plan",
        comment:
          "Why a subject isn't in the learner's plan: their study time goes to subjects that matter more first. Followed by a link to change the plan."
      )
    var link = AttributedString(
      localized: "Adjust plan", table: "Plan", comment: "Opens the plan's settings to change them")
    link.underlineStyle = .single

    return AttributedString([reason, ""].joinedSentences()) + link
  }

  private func restore() {
    restoring.run { [plans, goalId, areas] in
      switch await plans.change(goalId: goalId, edits: [.restoreAreas(areas)]) {
      case .done(.invalid), .failed: return false
      case .done: return true
      case .obsolete: return nil
      }
    }
  }
}

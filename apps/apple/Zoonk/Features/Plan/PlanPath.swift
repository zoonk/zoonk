import SwiftUI

/// Main's `PathSection`: the plan's path. Its rows say what it is, so its title is for VoiceOver.
struct PlanPathSection: View {
  @Environment(PlanStore.self) private var store

  let context: PlanContext

  var body: some View {
    PageSection {
      if context.goal.kind == .language,
        let alphabet = store.languageUnits(goalId: context.goal.id).value?.alphabet
      {
        PlanAlphabetRow(alphabet: alphabet, goalId: context.goal.id, skip: context.alphabetSkip)
      }

      PlanPathRows(context: context)
    } header: {
      Color.clear
        .frame(height: 0)
        .accessibilityElement()
        .accessibilityLabel(
          Text("Your path", tableName: "Plan", comment: "Section of the plan's phases and chapters")
        )
        .accessibilityAddTraits(.isHeader)
        .containerValue(\.spokenHeadingOnly, true)
    }
  }
}

/// Main's `PendingRedoSection`: the lessons the learner asked to redo.
struct PlanPendingRedoSection: View {
  let plan: GoalPlan

  var body: some View {
    if !plan.pendingRedos.isEmpty {
      PageSection {
        ForEach(plan.pendingRedos) { redo in
          PlanMarkedRow(title: Text(verbatim: redo.lessonTitle)) {
            Image(systemName: "arrow.counterclockwise")
              .foregroundStyle(Color(.foreground))
              .accessibilityLabel(Text("Redo", tableName: "Tutor"))
          }
        }
      } header: {
        SectionTitle(Text("Lessons to redo", tableName: "Plan"))
      }
    }
  }
}

/// Main's `PathStageList`: finished runs folded where they sit, the learner's stage open on its
/// chapters, the next two, then the rest behind their count, ending at the goal's flag.
struct PlanPathRows: View {
  let context: PlanContext
  /// Off where nothing opens (onboarding's reveal, a shared plan's page): no flag ends the list.
  var endsAtFlag = true

  var body: some View {
    PathStageRows(rows: PathStageRow.list(context.plan.stages), context: context)

    if endsAtFlag {
      finishRow
    }
  }

  /// Main's `FinishItem`: where the path ends, which opens nothing; an exam's page is under More.
  private var finishRow: some View {
    PathRowLayout {
      Image(systemName: "flag")
        .foregroundStyle(Color(.foreground))
    } title: {
      Text(context.goal.displayName)
    }
    .accessibilityElement(children: .combine)
  }
}

/// One row of the Plan's path: a run of two or more finished stages folded into one row, a stage of
/// its own, or the far stages folded behind their count.
enum PathStageRow: Identifiable {
  case finished([PlanStage])
  case stage(PlanStage)
  case far([PlanStage])

  /// Stages after the open one that keep a row of their own; a longer plan folds the rest.
  private static let nearStages = 2
  /// Folding fewer than this many stages behind one row would save no room.
  private static let smallestFarFold = 3

  /// The stages the row holds.
  var stages: [PlanStage] {
    switch self {
    case .stage(let stage): [stage]
    case .finished(let stages), .far(let stages): stages
    }
  }

  var id: String {
    switch self {
    case .stage(let stage): "\(stage.number)"
    case .finished(let stages): "finished:\(stages.first?.number ?? 0)"
    case .far(let stages): "far:\(stages.first?.number ?? 0)"
    }
  }

  /// Each run of stages over the same way (studied, or known before they were studied) becomes one
  /// row where it sits; a lone one, and every other stage, keeps its own, since a fold around one
  /// stage would only repeat its name.
  static func foldFinished(_ stages: [PlanStage]) -> [PathStageRow] {
    stages.reduce(into: []) { rows, stage in
      guard let over = stage.over else {
        rows.append(.stage(stage))
        return
      }

      switch rows.last {
      case .finished(let run) where run.first?.over == over:
        rows[rows.count - 1] = .finished(run + [stage])
      case .stage(let previous) where previous.over == over:
        rows[rows.count - 1] = .finished([previous, stage])
      default:
        rows.append(.stage(stage))
      }
    }
  }

  /// Mirrors main's `listPathStageRows`: a long plan has more than a hundred stages.
  static func list(_ stages: [PlanStage]) -> [PathStageRow] {
    let nearEnd = nearEnd(stages)
    let near = foldFinished(Array(stages[..<nearEnd]))
    let far = Array(stages[nearEnd...])

    return far.isEmpty ? near : near + [.far(far)]
  }

  private static func nearEnd(_ stages: [PlanStage]) -> Int {
    guard let open = stages.firstIndex(where: { $0.state != .done }) else {
      return stages.count
    }

    let ahead = stages.indices.filter { $0 > open && stages[$0].state != .done }
    let farStart = ahead.count > nearStages ? ahead[nearStages] : stages.count

    return stages.count - farStart < smallestFarFold ? stages.count : farStart
  }
}

/// A list of the path's rows, each opening what it folds.
struct PathStageRows: View {
  let rows: [PathStageRow]
  let context: PlanContext?

  var body: some View {
    ForEach(rows) { row in
      switch row {
      case .stage(let stage):
        PlanStageItem(context: context, stage: stage)
      case .finished(let stages):
        PathFoldRow(id: row.id, goalId: context?.goal.id) {
          PathMark(status: stages.first?.over == .known ? .skipped : .done)
        } title: {
          Text(verbatim: PlanStage.names(stages))
            .accessibilityValue(Text(verbatim: PlanStage.spokenOver(stages.first?.over)))
        } content: {
          ForEach(stages) { stage in
            PlanStageItem(context: context, stage: stage)
          }
        }
      case .far(let stages):
        PathFoldRow(id: row.id, goalId: context?.goal.id) {
          EmptyView()
        } title: {
          Text(
            "\(stages.count) more stages", tableName: "Plan",
            comment: "A fold of the plan's far numbered parts, opened to list them")
        } content: {
          PathStageRows(rows: PathStageRow.foldFinished(stages), context: context)
        }
      }
    }
  }
}

/// A row of the path: its mark in a column as wide as a stage's tile, then its title and value. In a
/// list with no marks (`marksColumn` off), its title starts on the column's edge.
struct PathRowLayout<Mark: View, Title: View, Value: View>: View {
  var marksColumn = true
  @ViewBuilder let mark: Mark
  @ViewBuilder let title: Title
  @ViewBuilder var value: Value

  var body: some View {
    HStack(spacing: PathRowMetrics.gap) {
      // Held in a stack so a row with no mark, such as the far stages' fold, keeps the column, and
      // kept at the column's size so a large text size never draws it over the title.
      if marksColumn {
        ZStack { mark.layoutPart(.mark) }
          .font(.system(size: 16))
          .frame(width: PathRowMetrics.mark)
      }

      // Stacked at accessibility sizes, so a count never breaks "Stage 1" across lines.
      AccessibilityStack(spacing: PathRowMetrics.gap, stackedSpacing: 4) {
        title
          .layoutPart(.label)
          .typeStyle(.rowTitle)
          .frame(maxWidth: .infinity, alignment: .leading)

        value
          .layoutPart(.value)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
          .fixedSize()
      }
    }
    .alignmentGuide(.rowSeparatorStart) { _ in 0 }
    .layoutRow(.listGroup)
  }
}

extension PathRowLayout where Value == EmptyView {
  init(
    marksColumn: Bool = true, @ViewBuilder mark: () -> Mark, @ViewBuilder title: () -> Title
  ) {
    self.init(marksColumn: marksColumn, mark: mark, title: title) { EmptyView() }
  }
}

enum PathRowMetrics {
  /// The stage's tile, a check or the goal's flag share this column, as wide as the tile.
  static let mark: CGFloat = 24
  static let gap: CGFloat = 12
  /// Main's `nested-rows`: under a stage with no mark, whose name starts on the column's edge, its
  /// rows sit one level in, their marks where a row's words start.
  static let nestedIndent: CGFloat = MarkColumnMetrics.width + MarkColumnMetrics.gap
}

/// A fold of stages: a run finished, or the far ones behind their count.
private struct PathFoldRow<Mark: View, Title: View, Content: View>: View {
  @Environment(PlanStore.self) private var store

  let id: String
  let goalId: String?
  @ViewBuilder let mark: Mark
  @ViewBuilder let title: Title
  @ViewBuilder let content: Content

  @State private var localOpen = false

  private var isOpen: Binding<Bool> {
    guard let goalId else { return $localOpen }

    return Binding {
      store.pathFoldOpen(goalId: goalId, fold: id)
    } set: {
      store.setPathFoldOpen(goalId: goalId, fold: id, $0)
    }
  }

  var body: some View {
    DisclosureGroup(isExpanded: isOpen) {
      content
    } label: {
      PathRowLayout {
        // Open, a finished run's stages carry their own checks, so the fold's would count one more;
        // its label stays where it was.
        if !isOpen.wrappedValue {
          mark
        }
      } title: {
        title
          .foregroundStyle(.mutedForeground)
      }
    }
    // The stages it folds keep the path's edge, as main's.
    .disclosureGroupStyle(.foldOnRail)
  }
}

/// A stage of its own: its number's tile, its name and its lessons, open on its chapters, what closes
/// them and what ends it. A far stage comes without its chapters, so its row opens nothing.
private struct PlanStageItem: View {
  @Environment(PlanStore.self) private var store

  let context: PlanContext?
  let stage: PlanStage

  @State private var localOpen: Bool?

  private var isOpen: Binding<Bool> {
    guard let goalId = context?.goal.id else {
      return Binding {
        localOpen ?? (stage.state == .current)
      } set: {
        localOpen = $0
      }
    }

    return Binding {
      store.stageDisclosure(goalId: goalId, stage: stage.number).isExpanded
        ?? (stage.state == .current)
    } set: { isExpanded in
      store.setStageDisclosure(goalId: goalId, stage: stage.number) {
        $0.isExpanded = isExpanded
      }
    }
  }

  var body: some View {
    if stage.chapters.isEmpty {
      HStack(spacing: 12) {
        PathStageLabel(stage: stage)
          .frame(maxWidth: .infinity, alignment: .leading)

        DisclosureChevron(holdsRoom: true)
      }
    } else {
      DisclosureGroup(isExpanded: isOpen) {
        PlanStageChapters(context: context, stage: stage)
      } label: {
        PathStageLabel(stage: stage)
      }
      .disclosureGroupStyle(.foldPath)
    }
  }
}

struct PathMark: View {
  let status: StatusMark.Status

  var body: some View {
    StatusMark(status: status)
      .frame(width: PathRowMetrics.mark)
  }
}

/// Main's `PathStageRowContent`: where a stage stands as the mark a lesson's row has (done, known,
/// where the learner is, ahead), its name, and its lessons, as "5 of 12" where the learner is.
struct PathStageLabel: View {
  let stage: PlanStage
  /// Off where a stage's length isn't given, such as where a test starts the learner.
  var showsCount = true
  /// Off where the stage has no state of its own to show: a shared plan nobody has walked, or over
  /// the lesson a test starts the learner on, whose row shows it. Its name starts on the column's
  /// edge, its rows one level under it (`foldNested`).
  var showsMark = true

  var body: some View {
    PathRowLayout(marksColumn: showsMark) {
      if showsMark {
        PathMark(status: mark)
      }
    } title: {
      Text(verbatim: stage.name)
        .foregroundStyle(stage.state == .done ? Color.mutedForeground : Color(.foreground))
    } value: {
      if showsCount {
        if stage.state == .current {
          Text("\(stage.lessonsDone) of \(stage.lessonsTotal)", tableName: "DesignSystem")
        } else {
          Text(verbatim: planLessonCount(stage.lessonsTotal))
        }
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(Text(verbatim: spokenState))
  }

  private var mark: StatusMark.Status {
    switch stage.state {
    case .current: .next
    case .done: stage.over == .known ? .skipped : .done
    case .upcoming: .todo
    }
  }

  private var spokenState: String {
    switch (stage.state, stage.progress) {
    case (.done, _):
      PlanStage.spokenOver(stage.over)
    case (.current, _):
      String(
        localized: "You are here", table: "Plan", comment: "Spoken on the learner's current phase")
    case (.upcoming, .started):
      String(
        localized: "In progress", table: "Plan",
        comment: "Spoken on a phase the learner started that isn't where they are on the path")
    case (.upcoming, _):
      ""
    }
  }
}

/// Main's `JourneyChapters`: a stage's chapters in path order, each followed by what closes its
/// blocks, then what ends the stage.
struct PlanStageChapters: View {
  let context: PlanContext?
  let stage: PlanStage

  var body: some View {
    // A unit's call ends the stage on its unit's row, when there is one.
    let endsOnUnit = stage.end?.kind == .call && stage.chapters.contains { $0.unitCall != nil }

    ForEach(stage.chapters) { chapter in
      PlanChapterRow(context: context, chapter: chapter)

      let closers = chapter.ownClosers
      if let first = closers.first {
        PathCloserRow(kind: first.kind, state: PathStageEnd.State.of(closers))
      }

      if let call = chapter.unitCall, let context {
        PlanUnitCallRow(call: call, context: context)
      }
    }

    if let end = stage.end, !endsOnUnit {
      if end.kind == .trickster, let planItemId = end.planItemId, context != nil {
        PlanRouteLink(route: .challenge(planItemId: planItemId)) {
          PathCloserRow(kind: end.kind, state: end.state)
        }
      } else {
        PathCloserRow(kind: end.kind, state: end.state)
      }
    }
  }
}

/// Main's `CloserRowContent`: what closes a run of lessons on a list of the path (a practice, a
/// unit's call or the Trickster), or a check once it's done, an open ring once passed over. The
/// Plan and a chapter's page share it.
struct PathCloserRow: View {
  let kind: PathStageEnd.Kind
  let state: PathStageEnd.State

  @ScaledMetric(relativeTo: .body) private var faceSize = 16.0

  /// A fight the learner lost or put off is still theirs to win, so it reads as one not yet tried.
  private var shown: PathStageEnd.State {
    kind == .trickster && state == .skipped ? .todo : state
  }

  var body: some View {
    ListRow(
      Text(verbatim: name)
        .foregroundStyle(shown == .done ? Color.mutedForeground : Color(.foreground))
    ) {
      switch shown {
      case .done:
        StatusMark(status: .done)
      case .skipped:
        StatusMark(status: .skippedBlock)
      case .todo:
        switch kind {
        case .trickster:
          TricksterCharacter(faceOnly: true)
            .frame(width: faceSize, height: faceSize)
            .markColumn()
        case .call: KindMark(kind: .conversation)
        case .practice: KindMark(kind: .practice)
        }
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(Text(verbatim: spokenState))
  }

  private var name: String {
    switch kind {
    case .trickster: GoalStop.Kind.trickster.name
    case .call: GoalStop.Kind.call.name
    case .practice: GoalStop.Kind.practice.name
    }
  }

  private var spokenState: String {
    switch shown {
    case .done:
      String(localized: ", done", table: "Today", comment: "Said after a finished block's title")
    case .skipped:
      String(
        localized: ", skipped", table: "Today",
        comment: "[block-status] Said after a skipped block's title")
    case .todo: ""
    }
  }
}

extension PathStageEnd.State {
  /// Done once every one is, passed over once every one is over and one was skipped.
  static func of(_ closers: [PathStageEnd]) -> Self {
    if closers.allSatisfy({ $0.state == .done }) { return .done }
    return closers.allSatisfy { $0.state != .todo } ? .skipped : .todo
  }
}

extension PlanChapter {
  /// What closes the chapter's blocks in this stage; a unit's call has its own row, which says who
  /// the learner talks to.
  var ownClosers: [PathStageEnd] {
    unitCall == nil ? closers : closers.filter { $0.kind != .call }
  }
}

extension PlanStage {
  /// A run of finished stages under one row: "Stages 1–3".
  static func names(_ stages: [PlanStage]) -> String {
    let first = stages.first?.number ?? 0
    let last = stages.last?.number ?? first

    return String(
      localized: "Stages \(first)–\(last)", table: "Plan", locale: .appLanguage,
      comment:
        "Names a run of finished numbered parts of a learning plan, folded into one row, such as “Stages 1–3”."
    )
  }
}

struct PlanChapterRow: View {
  let context: PlanContext?
  let chapter: PlanChapter

  var body: some View {
    if !chapter.skills.isEmpty {
      DisclosureGroup {
        FoldedNames(names: chapter.skills)
      } label: {
        content
      }
      .disclosureGroupStyle(.fold)
    } else if let context, let chapterId = chapter.chapterId {
      PlanRouteLink(route: route(chapterId, context: context)) {
        content
      }
      .currentRow(chapter.state == .current, keepsSeparators: true)
    } else if let context, chapter.far, let skillId = chapter.skillId {
      // Past the weeks the plan writes ahead: its outline is the learner's to ask for.
      Button {
        context.show(
          .farTopic(skillId: skillId, title: chapter.title, lessons: chapter.lessonsTotal))
      } label: {
        content
          .disclosureChevron()
          .paddedAsDividedRow()
      }
      .padsItselfAsDividedRow()
    } else {
      content.currentRow(chapter.state == .current, keepsSeparators: true)
    }
  }

  private var content: some View {
    // An exam's subject chip takes the cells' place, so its row says it in words.
    let pending = chapter.writing && !chapter.far && chapter.chapterId == nil
    return ListRow(
      title.foregroundStyle(chapter.state == .done ? Color.mutedForeground : Color(.foreground)),
      description: pending && chapter.subject != nil ? planNotReadyLine(lessons: 0) : nil,
      valuePart: chapter.subject == nil && chapter.cells?.isEmpty == false ? .glyphs : .inferred
    ) {
      PlanChapterMark(chapter: chapter, status: mark)
    } trailing: {
      value
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel { label in
      if let markWords {
        Text(markWords)
      }

      label

      if let spokenNote {
        spokenNote
      }
    }
  }

  /// An exam's subject; where the learner is, the chapter's cells; ahead, how many lessons.
  @ViewBuilder private var value: some View {
    if let subject = chapter.subject {
      Text(verbatim: subject)
        .chip()
    } else if let cells = chapter.cells, !cells.isEmpty {
      ChapterCells(cells: cells)
    } else if chapter.state != .done, !chapter.writing, chapter.lessonsTotal > 0 {
      if chapter.lessonsDone > 0 {
        Text("\(chapter.lessonsDone) of \(chapter.lessonsTotal)", tableName: "DesignSystem")
      } else {
        Text(verbatim: planLessonCount(chapter.lessonsTotal))
      }
    }
  }

  /// What the mark says, read before the title: the row has no count.
  private var markWords: LocalizedStringResource? {
    switch mark {
    case .next:
      LocalizedStringResource(
        "chapterMarkNext", defaultValue: "Up next", table: "Plan",
        comment: "Spoken on the path's next chapter, before its title")
    case .done:
      LocalizedStringResource(
        "chapterMarkDone", defaultValue: "Done", table: "Plan",
        comment: "[completion-status] Spoken on a done chapter, before its title")
    case .skipped:
      LocalizedStringResource(
        "chapterMarkSkipped", defaultValue: "Skipped", table: "Plan",
        comment: "[item-status] Spoken on a chapter the learner already knew, before its title")
    case .todo where chapter.lessonsDone > 0 && chapter.lessonsTotal > 0 && !chapter.writing:
      LocalizedStringResource(
        "\(chapter.lessonsDone) of \(chapter.lessonsTotal) lessons done", table: "Plan",
        locale: .appLanguage, comment: "Spoken on a started chapter, before its title")
    case .todo, .skippedBlock:
      nil
    }
  }

  private var title: Text {
    Text(verbatim: chapter.shownTitle)
  }

  /// What its mark or its dashed cells say that no other words do; its skipped mark is spoken as
  /// `markWords`.
  private var spokenNote: Text? {
    if chapter.chapterId == nil, chapter.far {
      return planNotReadyLine(lessons: chapter.lessonsTotal)
    }

    if chapter.chapterId == nil, chapter.writing, chapter.subject == nil {
      return planNotReadyLine(lessons: 0)
    }

    return nil
  }

  private var mark: StatusMark.Status {
    if chapter.isSkipped {
      return .skipped
    }

    switch chapter.state {
    case .done: return .done
    case .current: return .next
    case .upcoming: return .todo
    }
  }

  private func route(_ chapterId: String, context: PlanContext) -> AppRoute {
    context.goal.kind == .language
      ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId)
  }
}

/// Main's `ChapterRowMark`: what a chapter's row says by its mark, such as part done (a ring).
struct PlanChapterMark: View {
  let chapter: PlanChapter
  let status: StatusMark.Status

  @ScaledMetric(relativeTo: .body) private var ring = 14.0

  var body: some View {
    if status == .todo && !chapter.writing && chapter.lessonsDone > 0
      && chapter.lessonsTotal > 0
    {
      GoalRing(share: Double(chapter.lessonsDone) / Double(chapter.lessonsTotal), size: ring) {}
        .markColumn()
        .accessibilityHidden(true)
    } else {
      StatusMark(status: status)
    }
  }
}

struct PlanSyllabusSection: View {
  /// The rows' width, which decides their columns, so each heading sits over its own.
  @State private var rowWidth: CGFloat = 0

  let goalKind: LearnerGoal.Kind
  let syllabus: GoalSyllabus
  var choices: [GoalPlan.ExamChoice] = []

  var body: some View {
    let pending = choices.filter { $0.subjects.isEmpty && $0.section != nil }
    let isExam = goalKind == .exam
    let showQuestions =
      syllabus.subjects.contains { ($0.questions ?? 0) > 0 }
      && syllabus.subjects.allSatisfy { $0.writtenPart != nil || ($0.questions ?? 0) > 0 }

    PageSection {
      SharedExamsNote(exams: syllabus.sharedExams)

      // Main's groups: the notice's in its order, then the optional study.
      ForEach(syllabus.subjectGroups(pending: pending.compactMap(\.section))) { group in
        if group.extra {
          SectionLabel(Text(syllabus.extraLabel))
            .listRowSeparator(.hidden)
        } else if let name = group.name {
          SectionLabel(Text(name))
            .listRowSeparator(.hidden)
        }

        ForEach(group.subjects) { subject in
          PageLink(route: .subject(subjectKey: subject.key)) {
            SyllabusSubjectRow(
              subject: subject, isExam: isExam, showQuestions: showQuestions,
              sharedExams: syllabus.sharedExams(of: subject),
              width: $rowWidth)
          }
        }
        ForEach(pending.filter { $0.section == group.name }) { choice in
          LabeledContent {
            HStack(spacing: 6) {
              Image(systemName: "circle.dashed").accessibilityHidden(true)
              Text("Not set", tableName: "Plan", comment: "An exam choice not made yet")
            }
            .foregroundStyle(.mutedForeground)
          } label: {
            Text(choice.group)
          }
        }
      }
    } header: {
      SectionTitle(
        isExam
          ? Text("Subjects", tableName: "Plan", comment: "Section of an exam's subjects")
          : Text("Modules", tableName: "Plan", comment: "Section of a plan's modules")
      ) {
        // An exam's bar is one fill, which needs no key.
        if !isExam {
          CoverageLegend()
        }
      }
    } footer: {
      SectionFooter {
        SyllabusSources(syllabus: syllabus)
      }
    }
  }
}

/// Main's quiet "Sources": where the subjects' question counts and the course's weights come from,
/// for the learner who wants to check.
private struct SyllabusSources: View {
  let syllabus: GoalSyllabus

  var body: some View {
    if syllabus.questionsSource != nil || syllabus.courseWeights?.source != nil {
      QuietDisclosure(label: Text("Sources", tableName: "Plan")) {
        VStack(alignment: .leading, spacing: 8) {
          if let source = syllabus.questionsSource {
            QuestionsSourceText(edition: source.edition, url: source.url)
          }

          if let weights = syllabus.courseWeights {
            CourseWeightsText(subjects: syllabus.subjects, weights: weights)
          }
        }
        .tint(.mutedForeground)
      }
    }
  }
}

/// Main's `CourseWeightsNote`: how the learner's course weighs the exam's parts, which the plan's
/// time follows, its source linked.
private struct CourseWeightsText: View {
  let subjects: [SyllabusSubject]
  let weights: GoalSyllabus.CourseWeights

  var body: some View {
    if let sentence {
      Text(sentence)
    }
  }

  private var sentence: AttributedString? {
    guard let source = weights.source, let url = URL(string: source.url) else {
      return nil
    }

    let publisher = sourceHost(url)
    let lightest = weights.subjects.map(\.weight).min() ?? 0
    let heavier = weights.subjects.filter { $0.weight > lightest }.map { part in
      subjects.first { $0.name == part.name }?.shortName ?? part.name
    }
    let sentence =
      heavier.isEmpty
      ? String(
        localized:
          "\(weights.course) at \(weights.institution) counts every part of the exam the same. Weights from \(publisher).",
        table: "Plan",
        comment:
          "How the learner's course weighs an exam's parts, all the same; the last argument is the source's site"
      )
      : String(
        localized:
          "\(weights.course) at \(weights.institution) counts \(heavier.formatted(.list(type: .and))) more, so your plan gives them more of your time. Weights from \(publisher).",
        table: "Plan",
        comment:
          "How the learner's course weighs an exam's parts: the ones counted more; the last argument is the source's site"
      )

    return linkingSource(sentence, publisher: publisher, url: url)
  }
}

/// Main's `PlanChoiceLine`: which option of an exam's choice the plan follows, with Change as a
/// link at its end.
struct PlanChoiceLine: View {
  let line: String
  let change: () -> Void

  var body: some View {
    SentenceWithAction(
      AttributedString(line),
      action: String(
        localized: "Change", table: "Plan",
        comment: "Opens the plan's settings to change what the line before it says"),
      separator: "\u{00A0}· ", perform: change
    )
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
    .listRowSeparator(.hidden)
  }
}

/// Phones list the study places nowhere else, so the Plan's "More" leads to the lessons done and
/// saved and to the chapters' mind maps, drawn as its other places are.
struct PlanStudyPlaceRows: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  var body: some View {
    if tabBarPlacement?.listsStudyPlaces != true, let places = learner.summary.value?.places {
      if places.lessons {
        PageLink(route: .lessons()) {
          ListRow(
            Text(
              "Your lessons", tableName: "Plan",
              comment: "Opens the page of the lessons the learner finished or saved")
          ) {
            Image(systemName: AppTab.lessons.systemImage)
          }
        }
      }

      if places.mindMaps {
        PageLink(route: .mindMaps()) {
          ListRow(Text("Mind maps", tableName: "Plan", comment: "Opens the goal's mind maps")) {
            Image(systemName: LearnKind.mindMap.systemImage)
          }
        }
      }
    }
  }
}

/// Main's `PathLinkRow`: a quiet way out of the path, in the secondary color.
struct PlanPathLink: View {
  let systemImage: String
  @ViewBuilder let title: Text

  var body: some View {
    ListRow(title.foregroundStyle(.mutedForeground)) {
      Image(systemName: systemImage)
        .imageScale(.small)
    }
  }
}

struct SyllabusSubjectRow: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.stacksContent) private var isStacked

  let subject: SyllabusSubject
  let isExam: Bool
  var showQuestions = false
  var sharedExams: [GoalSyllabus.SharedExam] = []
  /// The row's own width, which its section's headings follow.
  @Binding var width: CGFloat

  /// Main's container widths: a wider bar from 32rem, the question count too from 42rem.
  private static let wideFrom: CGFloat = 512
  private static let questionsFrom: CGFloat = 672
  private static let questionsWidth: CGFloat = 104
  private static let columnGap: CGFloat = 14

  /// Main's `minmax(5rem, 40%)` beside the name, then up to 14rem.
  private static func barWidth(_ width: CGFloat) -> CGFloat {
    width < wideFrom ? max(80, width * 0.4) : 224
  }

  /// As wide as the widest share, so every subject's bar ends on one edge.
  private static func shareWidth(dynamicTypeSize: DynamicTypeSize, legibility: LegibilityWeight?)
    -> CGFloat
  {
    TypeStyle.data.width(
      of: 1.0.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage)),
      dynamicTypeSize: dynamicTypeSize, legibility: legibility)
  }

  var body: some View {
    let share = isExam ? (subject.preparation ?? 0) : subject.lessonShare
    // The exam doesn't test its optional study, so its row counts lessons where others measure.
    let measured =
      subject.notPlannedReason == nil && !subject.isExtra && (!isExam || subject.preparation != nil)
    let shownShare = subject.isExtra ? nil : (measured ? share : subject.preparation)
    let shareWidth = Self.shareWidth(dynamicTypeSize: dynamicTypeSize, legibility: legibilityWeight)

    RowLayout {
    } words: {
      if isStacked || dynamicTypeSize.isAccessibilitySize {
        VStack(alignment: .leading, spacing: measured ? 6 : 2) {
          name
          if measured { bar } else { note }
        }
      } else {
        HStack(spacing: Self.columnGap) {
          name
            .frame(maxWidth: .infinity, alignment: .leading)

          if showQuestions && width >= Self.questionsFrom {
            questions
              .frame(width: Self.questionsWidth, alignment: .trailing)
          }

          if measured {
            bar.frame(width: Self.barWidth(width))
          } else {
            note
              .multilineTextAlignment(width >= Self.questionsFrom ? .leading : .trailing)
              .frame(
                minWidth: width >= Self.questionsFrom
                  ? Self.barWidth(width) + (shownShare == nil ? shareWidth + 12 : 0) : nil,
                alignment: .leading)
          }
        }
      }
    } value: {
      if let shownShare {
        Text(shownShare, format: .percent.precision(.fractionLength(0)))
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
          // Side by side, every share as wide as the widest, so the bars end on one edge; stacked
          // under the words, on their edge.
          .frame(
            minWidth: isStacked ? nil : shareWidth,
            alignment: .trailing)
      }
    }
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .accessibilityElement(children: .combine)
  }

  private var note: some View {
    Group {
      if subject.notPlannedReason == "skipped" {
        Text("Skipped\u{00A0}· your choice", tableName: "Plan")
      } else if let reason = subject.notPlannedReason {
        planOutsideReason(reason, module: !isExam)
      } else if isExam && !subject.isExtra && subject.preparation == nil {
        Text("Not measured yet", tableName: "Plan")
      } else {
        Text("\(subject.lessonsDone) of \(subject.lessonsTotal) lessons", tableName: "Plan")
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .balancedLines()
    .layoutPart(.note)
  }

  /// Main's subject bar: an exam's preparation, else the lessons studied and those already known.
  @ViewBuilder private var bar: some View {
    Group {
      if isExam {
        Meter(value: subject.preparation ?? 0, fill: .success)
          .accessibilityHidden(true)
      } else {
        CoverageBar(studied: subject.coverage.studied, known: subject.coverage.known)
      }
    }
    .layoutPart(.note, words: false)
  }

  /// Its name, the other exams that share it, and why it isn't in the plan.
  private var name: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(subject.shortName)
        .typeStyle(.rowTitle)
        .foregroundStyle(
          subject.notPlannedReason == nil ? Color(.foreground) : .mutedForeground
        )
        .layoutPart(.label, text: Text(subject.shortName))

      AlsoInExams(exams: sharedExams)
    }
  }

  @ViewBuilder private var questions: some View {
    if let count = subject.questions, count > 0 {
      Text(
        "\(count) questions", tableName: "Plan",
        comment: "[assessment-count] How many questions a subject has on the exam."
      )
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
      .lineLimit(1)
    }
  }
}

/// Main's `useWritingLine`: a topic not outlined yet says about how many lessons it has, else
/// "Not ready yet".
func planNotReadyLine(lessons: Int) -> Text {
  guard lessons > 0 else {
    return Text(
      "Not ready yet", tableName: "Plan",
      comment: "[topic-status] A topic whose lessons aren't ready")
  }

  return Text(verbatim: planLessonCount(lessons))
}

/// Main's `useWritingLine`: a topic not written yet, a far one by about how many lessons it has,
/// any other "Not ready yet".
func writingLine(far: Bool, lessons: Int?) -> Text? {
  far ? farTopicLine(lessons: lessons) : planNotReadyLine(lessons: 0)
}

/// Main's `useFarTopicLine`: how many lessons a topic will have, before they're outlined.
func farTopicLine(lessons: Int?) -> Text? {
  lessons.map { Text(verbatim: planLessonCount($0)) }
}

/// A path row with a mark: the goal's finish, a lesson to redo.
struct PlanMarkedRow<Mark: View>: View {
  let title: Text
  var titleStyle = TypeStyle.rowTitle
  @ViewBuilder let mark: Mark

  var body: some View {
    ListRow(title, titleStyle: titleStyle) {
      mark
    }
    .accessibilityElement(children: .combine)
  }
}

/// `module` names what the learner took out as the Plan's list does: an exam's subjects, any other
/// goal's modules.
func planOutsideReason(_ reason: String?, module: Bool) -> Text {
  switch reason {
  case "skipped" where module:
    Text(
      "Not in your plan\u{00A0}· you took this module out", tableName: "Plan",
      comment:
        "Why a module or a step on the path isn't in the learner's plan: they took the module out. Said on a plan that isn't for an exam, whose list is titled \"Modules\"."
    )
  case "skipped":
    Text(
      "Not in your plan\u{00A0}· you took this subject out", tableName: "Plan",
      comment:
        "Why a topic, subject or step on the path isn't in the learner's plan: they took its subject out."
    )
  case "known":
    Text("Skipped\u{00A0}· you already know it", tableName: "Plan")
  case "pastBasics":
    Text("Skipped\u{00A0}· you already know the basics", tableName: "Plan")
  case "skippedBase":
    Text("Skipped\u{00A0}· your choice", tableName: "Plan")
  case "missing":
    Text(
      "Not ready yet", tableName: "Plan",
      comment: "[topic-status] A topic whose lessons aren't ready")
  default:
    Text("Not in your plan", tableName: "Plan", comment: "A phase the plan holds nothing of")
  }
}

/// Main's name for the exam's optional study, such as its strategy: outside what the official
/// guide tests, or just optional when the exam has none.
func examExtraLabel(hasNotice: Bool, document: ExamDocument) -> String {
  guard hasNotice else {
    return String(
      localized: "Optional", table: "Plan",
      comment:
        "[plan-label] Labels an exam's optional study, such as its strategy, when the exam has no official guide"
    )
  }

  switch document {
  case .notice:
    return String(
      localized: LocalizedStringResource(
        "notInNotice", defaultValue: "Not in the official guide", table: "Plan",
        comment:
          "[public-notice] Labels an exam's optional study, such as its strategy, which the exam's public notice doesn't list"
      ))
  case .guide:
    return String(
      localized: "Not in the official guide", table: "Plan",
      comment:
        "[official-guide] Labels a language certificate's optional study, such as its strategy, which its official guide doesn't list"
    )
  }
}

extension PlanChapter {
  /// Core leaves the title empty for lessons being written in the goal's own course.
  var shownTitle: String {
    if !skills.isEmpty {
      return String(
        localized: "\(skills.count) chapters you already know", table: "Plan",
        locale: .appLanguage)
    }

    return title.isEmpty
      ? String(
        localized: "More lessons", table: "Plan",
        comment: "A chapter whose lessons are still being written")
      : title
  }
}

/// Main's `FoldedNames`: names a fold opens to, which open nothing themselves, as one quiet list of
/// bullets hanging off the rows' title edge.
struct FoldedNames: View {
  let names: [String]

  @ScaledMetric(relativeTo: .subheadline) private var bulletWidth = 8.0
  @ScaledMetric(relativeTo: .subheadline) private var bulletGap = 6.0
  @State private var nest = UUID()

  var body: some View {
    let hang = bulletWidth + bulletGap

    RowLayout(hasMark: true) {
      Color.clear.frame(width: 0, height: 0)
    } words: {
      VStack(alignment: .leading, spacing: 4) {
        ForEach(Array(names.enumerated()), id: \.offset) { _, name in
          HStack(alignment: .firstTextBaseline, spacing: bulletGap) {
            Text(verbatim: "•")
              .frame(width: bulletWidth, alignment: .leading)
              .accessibilityHidden(true)
            Text(name)
              .layoutPart(.label, text: Text(name))
          }
        }
      }
      .alignmentGuide(.leading) { $0[.leading] + hang }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
    } value: {
    }
    .layoutNest(nest)
    .listRowSeparator(.hidden)
  }
}

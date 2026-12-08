import SwiftUI

/// Main's `RevealStructure`: everything the plan holds, in the groups the Plan shows it in: an
/// exam's subjects, or the path's phases. Each group opens to the names it holds, and nothing here
/// leaves the screen or looks like it would: changing the plan is the readouts above.
struct RevealStructure: View {
  let context: PlanContext
  let syllabus: Resource<GoalSyllabus>
  /// What starts now, which heads the plan.
  let firstStep: RevealFirstStep?
  /// What's open, kept above the panes so a rotation or a fold keeps it.
  @Binding var open: Set<String>

  var body: some View {
    switch syllabus.state {
    case .loaded(let syllabus) where syllabus.hasSubjectPages:
      if let firstStep {
        Section {
          firstStep
        }
      }

      RevealSubjects(goal: context.goal, syllabus: syllabus, open: $open)
    case .loaded, .empty, .failed:
      RevealPath(context: context, firstStep: firstStep, open: $open)
    case .idle, .loading:
      EmptyView()
    }
  }
}

private struct RevealPath: View {
  let context: PlanContext
  let firstStep: RevealFirstStep?
  @Binding var open: Set<String>

  var body: some View {
    let phases = context.plan.phases
    let rail = PathRail(phases: phases)

    if !phases.isEmpty {
      PageSection {
        firstStep

        ForEach(Array(phases.enumerated()), id: \.element.id) { position, phase in
          RevealPhaseRow(
            context: context, phase: phase, rail: rail.state(phase),
            edge: PathRail.edge(position: position, total: phases.count),
            isExpanded: $open.contains("phase:\(phase.index)"))
        }
        .railPath()
      } header: {
        // Main's is read aloud only: the readouts above already lead into the path.
        Color.clear
          .frame(height: 0)
          .accessibilityElement()
          .accessibilityLabel(
            Text(
              "Your path", tableName: "Plan",
              comment: "Section of the plan's phases and chapters")
          )
          .accessibilityAddTraits(.isHeader)
      }
      // Main's path follows the readouts closely: the readouts' row already leaves room under them.
      .sectionSpacing(0)
    }
  }
}

/// Main's reveal `PhaseRow`: its node on the path's rail, how many chapters it holds, and a fold
/// that names them.
private struct RevealPhaseRow: View {
  let context: PlanContext
  let phase: PlanPhase
  let rail: RailState
  let edge: RailEdge?
  @Binding var isExpanded: Bool

  var body: some View {
    let names = phase.chapters.filter { !$0.isWritingAhead }.map(\.shownTitle)
    // Open, its names sit on the rail through its node, the line walked down to the next one.
    let label = PlanPhaseLabel(
      context: context, phase: phase,
      description: stackedLines(
        names.isEmpty ? nil : chaptersLine(names.count),
        phase.leftOutTopics.isEmpty ? nil : leftOutTopicsLine(phase.leftOutTopics.count)),
      rail: (isExpanded && rail == .place ? .walked : rail, edge), showsEnd: false)

    if names.isEmpty {
      label
    } else {
      DisclosureGroup(isExpanded: $isExpanded) {
        FoldedNames(names: names)
          .railNode(edge == .end ? nil : rail.under, hasNode: false)
      } label: {
        label
      }
      .disclosureGroupStyle(.foldOnRail)
    }
  }
}

private struct RevealSubjects: View {
  let goal: LearnerGoal
  let syllabus: GoalSyllabus
  @Binding var open: Set<String>

  var body: some View {
    let groups = syllabus.subjectGroups

    ForEach(Array(groups.enumerated()), id: \.element.id) { index, group in
      PageSection {
        ForEach(group.subjects) { subject in
          RevealSubjectRow(goal: goal, subject: subject, open: $open)
        }
      } header: {
        VStack(alignment: .leading, spacing: 12) {
          if index == 0 {
            SectionTitle(
              syllabus.goal.kind == "exam"
                ? Text("Subjects", tableName: "Plan", comment: "Section of an exam's subjects")
                : Text("Modules", tableName: "Plan", comment: "Section of a plan's modules"))
          }

          if group.extra {
            SectionLabel(Text(syllabus.extraLabel))
          } else if let name = group.name {
            SectionLabel(Text(name))
          }
        }
      }
    }
  }
}

/// Opens in place to the names it holds: its topics, else its chapters, then the topics the plan's
/// date leaves out.
private struct RevealSubjectRow: View {
  let goal: LearnerGoal
  let subject: SyllabusSubject
  @Binding var open: Set<String>

  /// Main shows the exam's question count from a 32rem column: a phone's has no room for it.
  @Environment(\.horizontalSizeClass) private var sizeClass

  var body: some View {
    let names =
      (subject.topics.isEmpty ? subject.chapters.map(\.title) : subject.topics.map(\.name))
      + subject.leftOutTopics

    if names.isEmpty {
      label
    } else {
      DisclosureGroup(isExpanded: $open.contains("subject:\(subject.key)")) {
        FoldedNames(names: names)
      } label: {
        label
      }
    }
  }

  /// Lessons still being written aren't the learner's business on a plan made a minute ago, so
  /// only the learner's own choices say why a subject isn't planned.
  private var notPlanned: Bool {
    subject.notPlannedReason != nil && subject.notPlannedReason != "missing"
  }

  private var label: some View {
    ListRow(
      Text(subject.shortName)
        .foregroundStyle(notPlanned ? .mutedForeground : Color(.foreground)),
      description: stackedLines(
        line,
        subject.leftOutTopics.isEmpty ? nil : leftOutTopicsLine(subject.leftOutTopics.count))
    ) {
    } trailing: {
      if sizeClass == .regular, let questions = subject.questions, questions > 0 {
        Text(
          "\(questions) questions", tableName: "Plan",
          comment: "[assessment-count] The number of questions in an exam or a mock exam.")
      }
    }
    .accessibilityElement(children: .combine)
  }

  /// Why it isn't in the plan, else how much it holds.
  private var line: Text? {
    if notPlanned {
      return planOutsideReason(subject.notPlannedReason, module: goal.kind != .exam)
    }

    if !subject.topics.isEmpty {
      return Text(
        "\(subject.topics.count) topics", tableName: "Plan",
        comment: "How many topics a subject has")
    }

    return subject.chapters.isEmpty ? nil : chaptersLine(subject.chapters.count)
  }
}

private func chaptersLine(_ count: Int) -> Text {
  Text(
    "\(count) chapters", tableName: "Plan",
    comment: "How many chapters a subject has")
}

/// Two lines of a row's description, one over the other, either of them absent.
private func stackedLines(_ first: Text?, _ second: Text?) -> Text? {
  switch (first, second) {
  case (let first?, let second?): Text("\(first)\(Text(verbatim: "\n"))\(second)")
  case (let line?, nil), (nil, let line?): line
  case (nil, nil): nil
  }
}

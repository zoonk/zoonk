import SwiftUI

extension Resource where Value == GoalSyllabus {
  /// Nil while loading. Other goals and exams without subjects reveal the path by chapter.
  var revealSubjects: [SyllabusSubject]? {
    switch state {
    case .idle, .loading:
      return nil
    case .loaded(let syllabus) where syllabus.goal.kind == "exam" && syllabus.hasSubjectPages:
      return syllabus.subjects.filter {
        $0.notPlannedReason == nil || $0.notPlannedReason == "missing"
      }
    case .loaded, .empty, .failed:
      return []
    }
  }
}

extension PlanPhase {
  var revealChapters: [String] {
    chapters.map(\.title).filter { !$0.isEmpty }
  }
}

struct RevealStructure: View {
  let context: PlanContext
  let syllabus: Resource<GoalSyllabus>
  @Binding var open: Set<String>?
  var titled = false

  private struct Part: Identifiable {
    let id: String
    let name: String
    let names: [String]
    var topics = false

    var line: Text? {
      guard !names.isEmpty else { return nil }
      if topics {
        return Text(
          "\(names.count) topics", tableName: "Plan",
          comment: "How many topics a subject has")
      }
      return Text(
        "\(names.count) chapters", tableName: "Plan",
        comment: "How many chapters a subject has")
    }
  }

  private var parts: [Part] {
    guard let subjects = syllabus.revealSubjects else { return [] }
    if !subjects.isEmpty {
      return subjects.map { subject in
        let topics = !subject.topics.isEmpty
        return Part(
          id: "subject:\(subject.key)", name: subject.shortName,
          names: topics ? subject.topics.map(\.name) : subject.chapters.map(\.title),
          topics: topics)
      }
    }
    return context.plan.walkedPhases.compactMap { phase in
      let names = phase.revealChapters
      guard !names.isEmpty else { return nil }
      return Part(id: "phase:\(phase.index)", name: phase.label, names: names)
    }
  }

  var body: some View {
    let rows = parts
    if let first = rows.first {
      let expanded = Binding(get: { open ?? [first.id] }, set: { open = $0 })
      PageSection {
        ForEach(rows) { part in
          let label = ListRow(Text(part.name), description: part.line)
          if part.names.isEmpty {
            label
          } else {
            DisclosureGroup(isExpanded: expanded.contains(part.id)) {
              FoldedNames(names: part.names)
            } label: {
              label
            }
          }
        }
      } header: {
        if titled {
          SectionTitle(
            Text(
              "Your path", tableName: "Plan", comment: "Section of the plan's phases and chapters"))
        }
      }
    }
  }
}

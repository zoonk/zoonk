import SwiftUI
import ZoonkSchoolsAPI

/// One row of the paths about to be given, as a teacher changes it.
struct EditPathSheet: View {
  private static let mostGoals = 6

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var finding = VisitRequest<Bool>()

  let path: ProposedPath
  let paths: PathsFor
  let opened: OpenPath

  var body: some View {
    DetailsSheet(
      title: Text(withSigns: path.goal.name),
      subtitle: Text(
        verbatim: StudentNames.words(path.students.map(\.name.short), most: StudentNames.fewest))
    ) {
      Section {
        ForEach(path.stops) { stop in
          row(
            stop,
            path.canTakeOut
              ? StopButton(does: .takeOut, title: stop.title) {
                change { $0.takeOut(stop, of: path) }
              } : nil)
        }
      }

      if path.canAdd {
        Section {
          ForEach(path.more) { stop in
            row(
              stop,
              StopButton(does: .add, title: stop.title) {
                change { $0.add(stop, to: path) }
              })
          }
        } header: {
          MoreStopsTitle()
        }
      }

      if !path.goals.isEmpty { goals }
      if path.students.count > 1 { students }

      Section {
        Button {
          opened.isOpen = false
          change { $0.leaveOut(path) }
        } label: {
          Text(
            "Don’t give this one", tableName: "Paths",
            comment:
              "[button] Leaves a few students out of the learning paths a teacher is about to give."
          )
          .typeStyle(.button)
          .multilineTextAlignment(.leading)
          .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
          .contentShape(.rect)
        }
        .tint(.primary)
      }
    }
    .onDisappear { finding.leave() }
  }

  private func row(_ stop: ProposedStop, _ button: StopButton?) -> some View {
    StopRow(stop: stop, paths: paths, classSubjectID: path.classSubjectID, button: button)
  }

  private func change(_ edit: (inout PathChanges) -> Void) {
    edit(&dependencies.teacher.paths.changes[paths, default: PathChanges()])
  }

  // MARK: Another skill

  private var goals: some View {
    Section {
      ForEach(path.goals.prefix(Self.mostGoals)) { goal in
        Button {
          pick(goal)
        } label: {
          HStack(spacing: 12) {
            ArtView(
              art: .picture(goal.picture, fallback: PictureKind.practice.sticker), side: 32)
            Text(withSigns: goal.name)
              .typeStyle(.body)
              .wholeWords(goal.name, in: .body)
              .multilineTextAlignment(.leading)
              .frame(maxWidth: .infinity, alignment: .leading)
          }
          .disclosureChevron()
        }
        .tint(.primary)
      }
      if finding.outcome == false { FailureLine(message: PathProblem.notSaved) }
    } header: {
      SectionTitle(
        Text(
          "Work on something else", tableName: "Paths",
          comment: "[heading] Other skills some students could work on in place of this one."))
    }
    .disabled(finding.isRunning)
    .opacity(finding.isRunning ? 0.6 : 1)
  }

  /// What they'd do for it takes this one's place.
  private func pick(_ goal: PathGoal) {
    let read = dependencies.teacher.paths.proposed[paths.to(goal, for: path)]

    finding.run {
      await read.refresh()
      let found = read.lastReadFailed ? nil : read.value
      return found?.rows.isEmpty == false ? nil : false
    } then: { failed in
      // Once the sheet is closed it changes nothing: they may have changed something else since.
      guard failed == nil, let found = read.value else { return }
      opened.isOpen = false
      change { $0.pick(goal, found.rows, for: path) }
    }
  }

  // MARK: Who it's for

  private var students: some View {
    Section {
      ForEach(path.students, id: \.personID) { student in
        MarkedRow(alignment: .center, stackedSpacing: 12) {
          PersonFace(
            person: FacePerson(id: student.personID, initials: student.name.initials), size: 36)
        } content: {
          Text(verbatim: student.name.short).typeStyle(.rowTitle)
        } end: {
          Button {
            // What was being looked for was for all of them.
            finding.leave()
            change { $0.split(student, from: path) }
            opened.key = path.key(of: student)
          } label: {
            Text(
              "Own path", tableName: "Paths",
              comment:
                "[button] Gives one student of a few a learning path apart from the others, to change by itself."
            )
          }
          .buttonStyle(.outline)
          .accessibilityLabel(
            Text(verbatim: "\(String(localized: "Own path", table: "Paths")), \(student.name.full)")
          )
        }
      }
    } header: {
      SectionTitle(Text("Students", tableName: "Paths"))
    }
  }
}

/// What could be added, under what's there.
struct MoreStopsTitle: View {
  var body: some View {
    SectionTitle(
      Text(
        "Add an activity", tableName: "Paths",
        comment: "[heading] Activities a teacher could put on a student's learning path."))
  }
}

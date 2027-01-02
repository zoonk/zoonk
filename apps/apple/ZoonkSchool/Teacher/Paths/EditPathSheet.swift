import SwiftUI
import ZoonkSchoolsAPI

/// One row of the paths about to be given, as a teacher changes it.
struct EditPathSheet: View {
  private static let mostGoals = 6

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var shown: ProposedPath
  @State private var finding = VisitRequest<Bool>()

  let draft: PathsDraft
  let paths: PathsFor

  init(first path: ProposedPath, draft: PathsDraft, paths: PathsFor) {
    _shown = State(initialValue: path)
    self.draft = draft
    self.paths = paths
  }

  var body: some View {
    let path = shown

    DetailsSheet(title: Text(withSigns: path.goal.name)) {
      Section {
        ForEach(path.stops) { stop in
          row(
            stop,
            path.canTakeOut
              ? StopButton(does: .takeOut, title: stop.title) {
                draft.change { $0.takeOut(stop, of: path) }
              } : nil)
        }
      }

      if path.canAdd {
        Section {
          ForEach(path.more) { stop in
            row(
              stop,
              StopButton(does: .add, title: stop.title) {
                draft.change { $0.add(stop, to: path) }
              })
          }
        } header: {
          MoreStopsTitle()
        }
      }

      if !path.goals.isEmpty { goals(of: path) }
      if path.students.count > 1 { students(of: path) }

      Section {
        Button {
          leaveOut(path)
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
    // The row that's gone stays on its sheet until the sheet is.
    .onChange(of: draft.open) { _, open in if let open { shown = open } }
    .onDisappear { finding.leave() }
  }

  private func row(_ stop: ProposedStop, _ button: StopButton?) -> some View {
    StopRow(stop: stop, paths: paths, classSubjectID: shown.classSubjectID, button: button)
  }

  private func leaveOut(_ path: ProposedPath) {
    draft.isOpen = false
    draft.change { $0.replace(path, with: []) }
  }

  // MARK: Another skill

  private func goals(of path: ProposedPath) -> some View {
    Section {
      ForEach(path.goals.prefix(Self.mostGoals)) { goal in
        Button {
          pick(goal, for: path)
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
  private func pick(_ goal: PathGoal, for path: ProposedPath) {
    let read = dependencies.teacher.paths.proposed[
      .init(
        classID: paths.classID, classSubjectID: path.classSubjectID,
        personIDs: path.students.map(\.personID), skillID: goal.id)]

    finding.run {
      await read.refresh()
      guard !read.lastReadFailed, let found = read.value, !found.rows.isEmpty else { return false }
      draft.isOpen = false
      draft.change { $0.replace(path, with: found.rows) }
      return nil
    }
  }

  // MARK: Who it's for

  private func students(of path: ProposedPath) -> some View {
    Section {
      ForEach(path.students, id: \.personID) { student in
        HStack(spacing: 12) {
          PersonFace(
            person: FacePerson(id: student.personID, initials: student.name.initials), size: 36)
          Text(verbatim: student.name.short)
            .typeStyle(.rowTitle)
            .frame(maxWidth: .infinity, alignment: .leading)
          Button {
            draft.isOpen = false
            draft.change { $0.split(student.personID, from: path) }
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

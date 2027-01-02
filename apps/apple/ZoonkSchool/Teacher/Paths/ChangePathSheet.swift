import SwiftUI
import ZoonkSchoolsAPI

/// A student's path to change, and what somebody came to put on it when that isn't what it's for.
struct PathToChange: Identifiable {
  let path: StudentWork.Path
  let classID: String
  let personID: String
  /// Nil is what the path is for.
  var skillID: String?

  var id: String { "\(path.id):\(skillID ?? "")" }

  init(_ path: StudentWork.Path, classID: String, personID: String, skillID: String? = nil) {
    self.path = path
    self.classID = classID
    self.personID = personID
    self.skillID = skillID
  }
}

/// Changes the path a student is on: takes out what they haven't opened, and adds to its end.
struct ChangePathSheet: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var change = OneChange()
  /// They opened it while it was on the screen.
  @State private var wasOpened = false

  let changing: PathToChange

  private var work: Resource<StudentWork> {
    dependencies.teacher.paths.work[changing.personID]
  }

  /// As it is now, or the one they're on by now in its place. Nil once its last activity was taken out.
  private var now: StudentWork.Path? {
    let paths = work.value?.paths ?? []
    return paths.first { $0.id == changing.path.id }
      ?? paths.first {
        $0.classSubjectID == changing.path.classSubjectID && $0.mayChange && !$0.isFinished
      }
  }

  private var path: StudentWork.Path { now ?? changing.path }

  private var found: PathsFor {
    PathsFor(
      classID: changing.classID, classSubjectID: path.classSubjectID,
      personIDs: [changing.personID], skillID: changing.skillID ?? path.goal.id)
  }

  var body: some View {
    let path = path
    let read = dependencies.teacher.paths.proposed[found]

    DetailsSheet(title: Text(withSigns: path.goal.name)) {
      Section {
        ForEach(path.stops) { stop in
          let button =
            stop.isOpened
            ? nil
            : StopButton(does: .takeOut, title: stop.title, isBusy: change.running == stop.id) {
              takeOut(stop)
            }
          StopWords(
            stop: ShownStop(stop), line: stop.isDone ? StopLine.done : stop.kind.words,
            button: button
          ) { EmptyView() }
          .accessibilityElement(children: .combine)
          .beside(button)
        }
        if let failure { failure }
      }

      if path.stops.count < ProposedPath.mostStops { additions(to: path, read) }
    }
    .loads(read, work, refreshable: false)
    .onChange(of: work.value != nil && now == nil) { _, isGone in if isGone { dismiss() } }
    .onDisappear { change.leave() }
  }

  /// What a skill needs, for this student.
  @ViewBuilder
  private func additions(to path: StudentWork.Path, _ read: Resource<ProposedPaths>) -> some View {
    switch read.state {
    case .loaded(let found):
      let more = path.stops.additions(from: found.rows.flatMap { $0.stops + $0.more })

      if !more.isEmpty {
        Section {
          ForEach(more) { stop in
            StopRow(
              stop: stop, paths: self.found, classSubjectID: path.classSubjectID,
              button: StopButton(
                does: .add, title: stop.title, isBusy: change.running == stop.id
              ) { add(stop, to: path) })
          }
        } header: {
          MoreStopsTitle()
        }
      }
    case .failed, .empty: Section { PartNotRead(read: read).listBlock() }
    case .idle, .loading:
      Section { ProgressView().frame(maxWidth: .infinity, minHeight: 96).listBlock() }
    }
  }

  private func takeOut(_ stop: GivenStop) {
    let store = dependencies.teacher.paths
    wasOpened = false
    change.run(stop.id, stop.id) {
      await store.takeBack(stop.id, key: $0)
    } then: {
      wasOpened = !$0
    }
  }

  private func add(_ stop: ProposedStop, to path: StudentWork.Path) {
    guard let last = path.stops.last else { return }
    let store = dependencies.teacher.paths
    wasOpened = false
    change.run(stop.id, [AnyHashable(last.id), AnyHashable(stop)]) {
      await store.add(stop, after: last.id, key: $0)
    }
  }

  private var failure: FailureLine? {
    if let problem = change.problem {
      // The path was read again, and shows what it is by itself.
      if problem.reason == "notThere" { return nil }
      return FailureLine(
        message: PathProblem.words(problem), reports: problem == .failed ? .line : nil)
    }
    return wasOpened
      ? FailureLine(
        message: LocalizedStringResource("Someone has opened it already", table: "Paths"),
        reports: nil) : nil
  }
}

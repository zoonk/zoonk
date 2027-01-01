import SwiftUI
import ZoonkSchoolsAPI

/// The learning paths some students of a class could be given, to look at, change and give.
struct PathsPage: SchoolPage {
  static let title = LocalizedStringResource(
    "Paths", table: "Paths",
    comment: "[heading] The learning paths of a class's students: a few activities each.")

  let paths: PathsFor

  var failureScreen: FailureScreen { .classes }
  var screen: some View { PathsScreen(page: self) }
}

/// What a teacher changed in them, which is saved nowhere until it's given. It counts only while the
/// school proposes what it did when they began.
@MainActor
@Observable
final class PathsDraft {
  private var proposed: ProposedPaths?
  private(set) var paths: ProposedPaths?
  var isOpen = false
  private var openID: String?

  /// The row that's open to change.
  var open: ProposedPath? { paths?.rows.first { $0.id == openID } }

  func take(_ proposed: ProposedPaths?) {
    guard let proposed, proposed != self.proposed else { return }
    self.proposed = proposed
    paths = proposed
    isOpen = false
  }

  func open(_ path: ProposedPath) {
    openID = path.id
    isOpen = true
  }

  func change(_ edit: (inout ProposedPaths) -> Void) {
    if var changed = paths {
      edit(&changed)
      paths = changed
    }
  }
}

private struct PathsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var draft = PathsDraft()
  @State private var giving = OneChange()
  @State private var making = OneChange()
  /// Who got theirs while others wait for what's missing.
  @State private var given: PathsGiven?

  let page: PathsPage

  private var read: Resource<ProposedPaths> { dependencies.teacher.paths.proposed[page.paths] }

  var body: some View {
    Group {
      switch read.state {
      case .loaded(let proposed): list(draft.paths ?? proposed)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(String(localized: PathsPage.title))
    .bottomBar(note: note) { buttons }
    .loads(read)
    .onChange(of: read.value, initial: true) { draft.take($1) }
    .task(id: given) {
      guard given != nil, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
      given = nil
    }
    .looksAgain(while: draft.paths?.isMaking == true) { await read.refresh() }
    .presentsSheet(isPresented: $draft.isOpen) {
      if let path = draft.open { EditPathSheet(first: path, draft: draft, paths: page.paths) }
    }
    .onVisitEnd {
      giving.leave()
      making.leave()
      given = nil
    }
  }

  private func list(_ paths: ProposedPaths) -> some View {
    ZoonkList {
      Section { PageHeader(PathsPage.title) }

      if paths.rows.isEmpty {
        Section {
          SchoolShelf {
            SchoolCover(
              .kind(.nothing),
              title: String(
                localized: "Nobody needs a path now", table: "Paths",
                comment: "No student of a class needs a learning path now."), ground: .calm)
          }
          .listBlock()
        }
      } else {
        Section {
          ForEach(paths.rows) { path in
            Button {
              draft.open(path)
            } label: {
              PathWords(path: path)
            }
            .tint(.primary)
            .accessibilityLabel(
              Text(
                "Change \(path.goal.name)", tableName: "Paths",
                comment:
                  "[button] Opens a learning path to change it. The variable is the skill it's for."
              )
            )
            .accessibilityValue(
              Text(
                verbatim: (path.students.map(\.name.full) + path.stops.map { ShownStop($0).words })
                  .joined(separator: ", ")))
          }
        }
      }
    }
  }

  // MARK: The buttons

  @ViewBuilder private var buttons: some View {
    switch draft.paths?.next {
    case .give(let students):
      BusyButton(isBusy: giving.running != nil, action: give) {
        Text(
          "Give them to \(students) students", tableName: "Paths",
          comment: "[button] Gives some students of a class their learning paths.")
      }
      .buttonStyle(.mainAction)
    case .make(let count, let ready):
      // It says it's only for the ones that have everything.
      if ready > 0 {
        BusyButton(isBusy: giving.running != nil, action: give) {
          giveReady(ready)
        }
        .buttonStyle(.outline)
      }
      BusyButton(isBusy: making.running != nil, action: make) {
        Text(
          "Make \(count) activities", tableName: "Paths",
          comment:
            "[button] Has the lessons and questions some learning paths are missing written.")
      }
      .buttonStyle(.mainAction)
    case .nothing, nil: EmptyView()
    }
  }

  private func giveReady(_ count: Int) -> Text {
    count == 1
      ? Text(
        "Give the one that’s ready", tableName: "Paths",
        comment:
          "[button] Gives the learning path that has all of its activities, and leaves the others for later."
      )
      : Text(
        "Give the \(count) that are ready", tableName: "Paths",
        comment:
          "[button] Gives the learning paths that have all of their activities, and leaves the others for later."
      )
  }

  private func give() {
    guard let paths = draft.paths, !paths.ready.isEmpty else { return }
    let (store, classID, ready) = (dependencies.teacher.paths, page.paths.classID, paths.ready)
    given = nil

    giving.run("give", ready) { key in
      await store.give(ready, in: classID, key: key)
    } then: { given in
      if ready.count == paths.rows.count {
        router.goBack(saying: Self.words(given))
      } else {
        self.given = given
      }
    }
  }

  private func make() {
    guard let missing = draft.paths?.missing, !missing.isEmpty else { return }
    let store = dependencies.teacher.paths
    making.run("make", missing) { _ in await store.make(missing) }
  }

  // MARK: What happened

  private var note: BarNote? {
    if let problem = giving.problem {
      return BarNote(PathProblem.words(problem), reports: problem == .failed ? .line : nil)
    }
    if making.problem != nil { return BarNote(PathProblem.notSaved) }
    if let given { return BarNote(Self.words(given), tone: .status, reports: nil) }
    guard let paths = draft.paths, !paths.rows.isEmpty else { return nil }

    if paths.needsPlan {
      return BarNote(
        LocalizedStringResource(
          "What isn’t made yet waits for your school’s plan", table: "Paths",
          comment: "Activities nobody wrote wait until the school picks a plan."), tone: .status,
        reports: nil)
    }
    if paths.isMaking, paths.missing.isEmpty {
      return BarNote(
        LocalizedStringResource(
          "Being made. It takes a few minutes.", table: "Paths",
          comment: "Some activities are being written. They show up by themselves."),
        tone: .status, reports: nil)
    }
    return nil
  }

  /// By what the school says: whoever had one already keeps it, and isn't counted.
  private static func words(_ given: PathsGiven) -> LocalizedStringResource {
    given.givenTo == 0
      ? LocalizedStringResource(
        "They already have a path", table: "Paths",
        comment: "Nobody was given a learning path, since each of these students has one.")
      : LocalizedStringResource(
        "\(given.givenTo) students have a path", table: "Paths",
        comment: "Learning paths were just given to some students of a class.")
  }
}

/// Students who would do the same things, and what they'd do.
private struct PathWords: View {
  let path: ProposedPath

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      HStack(spacing: 12) {
        FaceStack(
          people: path.students.map { FacePerson(id: $0.personID, initials: $0.name.initials) },
          most: 6, size: 36, countsRest: true)
        Spacer(minLength: 0)
      }
      .disclosureChevron()
      Text(withSigns: path.goal.name)
        .typeStyle(.rowTitle)
        .wholeWords(path.goal.name, in: .rowTitle)
        .multilineTextAlignment(.leading)
      StopChain(stops: path.stops.map(ShownStop.init))
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.vertical, 8)
    .contentShape(.rect)
  }
}

/// Why a path wasn't given or changed, in a teacher's words.
enum PathProblem {
  static var notSaved: LocalizedStringResource {
    LocalizedStringResource("That didn’t save. Try again.", table: "Paths")
  }

  static func words(_ problem: ChangeProblem) -> LocalizedStringResource {
    switch problem.reason {
    case "nobody":
      LocalizedStringResource("Someone you picked isn’t in the class anymore", table: "Paths")
    case "notThere":
      LocalizedStringResource(
        "Something here isn’t there anymore. Look again.", table: "Paths",
        comment: "An activity of a learning path was taken away before it could be given.")
    case "pathFull":
      LocalizedStringResource(
        "That’s as long as a path gets", table: "Paths",
        comment: "A learning path has as many activities as one may have.")
    case "tooOldForThem":
      LocalizedStringResource("This is for older students", table: "Paths")
    case "yearClosed":
      LocalizedStringResource("This year is closed", table: "Paths")
    default: notSaved
    }
  }
}

extension View {
  /// While something is being written, the page looks again, so it shows up by itself.
  fileprivate func looksAgain(while isWriting: Bool, _ look: @escaping () async -> Void)
    -> some View
  {
    task(id: isWriting) {
      while isWriting, (try? await Task.sleep(for: .seconds(30))) != nil { await look() }
    }
  }
}

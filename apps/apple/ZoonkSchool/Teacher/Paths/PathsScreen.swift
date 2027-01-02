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

/// The path that's open to change. Its sheet would be drawn with an older copy of the page's own state.
@MainActor
@Observable
final class OpenPath {
  var isOpen = false
  /// One of its students, whoever else comes to share it.
  var key: String?
}

private struct PathsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var opened = OpenPath()
  @State private var giving = OneChange()
  @State private var making = OneChange()
  /// Who got theirs while others wait for what's missing.
  @State private var given: PathsGiven?

  let page: PathsPage

  private var store: PathsStore { dependencies.teacher.paths }
  private var read: Resource<ProposedPaths> { store.proposed[page.paths] }

  /// With everything a teacher changed in them.
  private var paths: ProposedPaths? {
    read.value.map { (store.changes[page.paths] ?? PathChanges()).shown(in: $0) }
  }

  private var open: ProposedPath? {
    paths?.rows.first { path in path.students.contains { path.key(of: $0) == opened.key } }
  }

  var body: some View {
    Group {
      switch read.state {
      case .loaded: if let paths { list(paths) }
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(String(localized: PathsPage.title))
    .bottomBar(note: note) { buttons }
    .loads(read)
    .task { await store.readPickedAgain(on: page.paths) }
    .onChange(of: read.value, initial: true) { _, proposed in
      if let proposed { store.changes[page.paths]?.keep(onlyIn: proposed) }
      if open == nil { opened.isOpen = false }
    }
    .task(id: given) {
      guard given != nil, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
      given = nil
    }
    .looksAgain(while: paths?.isMaking == true) {
      await read.refresh()
      await store.readPickedAgain(on: page.paths)
    }
    .presentsSheet(isPresented: $opened.isOpen) {
      if let open { EditPathSheet(path: open, paths: page.paths, opened: opened) }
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
            PathRow(path: path) {
              opened.key = path.id
              opened.isOpen = true
            } putBack: {
              store.changes[page.paths]?.putBack(path)
            }
          }
        }
      }
    }
  }

  // MARK: The buttons

  @ViewBuilder private var buttons: some View {
    switch paths?.next {
    case .give(let students):
      BusyButton(isBusy: giving.running != nil, action: give) {
        Text(
          "Give them to \(students) students", tableName: "Paths",
          comment: "[button] Gives some students of a class their learning paths.")
      }
      .buttonStyle(.mainAction)
    case .make(let count, let ready):
      if ready > 0 {
        makeButton(count).buttonStyle(.outline)
        BusyButton(isBusy: giving.running != nil, action: give) {
          Text(
            "Give what’s ready to \(ready) students", tableName: "Paths",
            comment:
              "[button] Gives some students of a class the learning paths that have all of their activities, and leaves the others for later."
          )
        }
        .buttonStyle(.mainAction)
      } else {
        makeButton(count).buttonStyle(.mainAction)
      }
    case .nothing, nil: EmptyView()
    }
  }

  private func makeButton(_ count: Int) -> some View {
    BusyButton(isBusy: making.running != nil, action: make) {
      Text(
        "Make \(count) activities", tableName: "Paths",
        comment: "[button] Has the lessons and questions some learning paths are missing written.")
    }
  }

  private func give() {
    guard let paths, !paths.ready.isEmpty else { return }
    let (store, classID, ready) = (store, page.paths.classID, paths.ready)
    given = nil

    giving.run("give", ready) { key in
      await store.give(ready, in: classID, key: key)
    } then: { given in
      if ready.count == paths.going.count {
        router.goBack(saying: Self.words(given))
      } else {
        self.given = given
      }
    }
  }

  private func make() {
    guard let missing = paths?.missing, !missing.isEmpty else { return }
    let (store, page) = (store, page.paths)
    making.run("make", missing) { _ in await store.make(missing, on: page) }
  }

  // MARK: What happened

  private var note: BarNote? {
    if let problem = giving.problem {
      return BarNote(PathProblem.words(problem), reports: problem == .failed ? .line : nil)
    }
    if making.problem != nil { return BarNote(PathProblem.notSaved) }
    if let given { return BarNote(Self.words(given), tone: .status, reports: nil) }
    guard let paths, !paths.going.isEmpty else { return nil }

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

/// Students who would do the same things, and what they'd do. A press opens it to change. Whoever is left out
/// keeps their place, faint, with the button that puts them back.
private struct PathRow: View {
  let path: ProposedPath
  let open: () -> Void
  let putBack: () -> Void

  private var names: String { StudentNames.words(path.students.map(\.name.short)) }
  private var stops: [ShownStop] { path.stops.map(ShownStop.init) }
  private var saysStops: Text { Text(verbatim: stops.map(\.words).joined(separator: ", ")) }

  var body: some View {
    if path.isLeftOut {
      words {
        Button(action: putBack) { Text("Undo", tableName: "Paths") }
          .buttonStyle(.outline)
          .accessibilityLabel(
            Text(verbatim: "\(String(localized: "Undo", table: "Paths")), \(names)"))
      }
    } else {
      Button(action: open) { words { DisclosureChevron() } }
        .tint(.primary)
        .accessibilityLabel(
          Text(
            "Change \(path.goal.name) for \(names)", tableName: "Paths",
            comment:
              "[button] Opens the learning path of some students to change it. The first variable is the skill it's for, and the second their names."
          )
        )
        .accessibilityValue(saysStops)
    }
  }

  private func words(@ViewBuilder end: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 14) {
      MarkedRow(alignment: .center, stackedSpacing: 12) {
        FaceStack(
          people: path.students.map { FacePerson(id: $0.personID, initials: $0.name.initials) },
          most: StudentNames.fewest, size: 36
        )
        .isFaint(path.isLeftOut)
      } content: {
        Text(
          verbatim: StudentNames.words(path.students.map(\.name.short), most: StudentNames.fewest)
        )
        .typeStyle(.body)
        .fixedSize(horizontal: false, vertical: true)
      } end: {
        end()
      }
      Text(withSigns: path.goal.name)
        .typeStyle(.rowTitle)
        .wholeWords(path.goal.name, in: .rowTitle)
      StopChain(stops: stops)
        .isFaint(path.isLeftOut)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(saysStops)
    }
    .multilineTextAlignment(.leading)
    .foregroundStyle(path.isLeftOut ? .mutedForeground : Color(.foreground))
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.vertical, 8)
    .contentShape(.rect)
  }
}

extension View {
  /// What isn't going to be given, still there to be put back.
  fileprivate func isFaint(_ isFaint: Bool) -> some View {
    opacity(isFaint ? 0.4 : 1).grayscale(isFaint ? 1 : 0)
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

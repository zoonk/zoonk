import Observation
import SwiftUI
import ZoonkSchoolsAPI

typealias SchoolAlarms = ZoonkSchoolsAPI.Components.Schemas.SeeAlarmsOutput
typealias MissingChild = SchoolAlarms.AlarmsPayloadPayload

/// The children nobody can find, at every school somebody answers for. Nothing is kept from one
/// opening to the next: who's missing is only ever the school's own answer.
@MainActor
@Observable
final class Alarms {
  /// The last answer stays when one doesn't come: a lost line finds no child.
  private var bySchool: [String: SchoolAlarms] = [:]
  private var schools: [String] = []

  /// By school, in the order of their menu.
  var all: [SchoolAlarm] {
    schools.compactMap { id in
      bySchool[id].flatMap { $0.alarms.isEmpty ? nil : SchoolAlarm(id: id, missing: $0.alarms) }
    }
  }

  func hasAny(at schoolID: String) -> Bool { all.contains { $0.id == schoolID } }

  var isRinging: Bool { all.contains { $0.missing.contains { !$0.isTaken } } }

  /// Asks again and again while the app is open, as often as the web does.
  func watch(_ schools: [String], client: SchoolsClient, cache: SchoolCache) async {
    self.schools = schools

    repeat {
      await withTaskGroup { group in
        for id in schools { group.addTask { await self.look(at: id, client, cache) } }
      }
    } while (try? await Task.sleep(for: .seconds(15))) != nil
  }

  private func look(at id: String, _ client: SchoolsClient, _ cache: SchoolCache) async {
    guard let session = cache.session.authenticatedSession,
      let now = try? await client.ask(
        session, { try await $0.seeAlarms(body: .json(.init(schoolId: id))).ok.body.json.data }),
      !Task.isCancelled
    else { return }

    let before = bySchool[id]
    if now != before { bySchool[id] = now }
    // A family answered or somebody called one: what's open about them is read again.
    if let before, before.revision != now.revision { cache.invalidate([.today, .attendance]) }
  }
}

/// Keeps who's missing known for whoever the page is for, and rings until somebody takes it.
struct WatchesAlarms: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.scenePhase) private var scenePhase
  @State private var ring = AlarmRing()

  let alarms: Alarms
  let who: SchoolPerson

  func body(content: Content) -> some View {
    content
      .task(id: Watched(schools: who.answeredSchools.map(\.id), isOpen: scenePhase == .active)) {
        guard scenePhase == .active else { return }
        await alarms.watch(
          who.answeredSchools.map(\.id), client: dependencies.client, cache: dependencies.cache)
      }
      .task(id: alarms.isRinging && scenePhase == .active) {
        guard alarms.isRinging, scenePhase == .active else { return }
        repeat { ring.play() } while (try? await Task.sleep(for: .seconds(4))) != nil
      }
      .onChange(of: alarms.all.map(\.question)) { _, questions in
        if !questions.isEmpty {
          AccessibilityNotification.Announcement(questions.joined(separator: " ")).post()
        }
      }
  }
}

private struct Watched: Equatable {
  let schools: [String]
  let isOpen: Bool
}

extension SchoolPerson {
  /// Where they're told about a child nobody can find.
  var answeredSchools: [SchoolHere] {
    kind == .adult ? schools.filter { !$0.isTown && $0.areas["attendance"] != nil } : []
  }
}

/// The children of one school nobody can find.
struct SchoolAlarm: Identifiable, Equatable {
  /// The school's.
  let id: String
  let missing: [MissingChild]

  var question: String {
    let names = missing.map { child in
      let name = child.name
      return child.className.map { "\(name) (\($0))" } ?? name
    }.formatted(.list(type: .and).locale(.appLanguage))

    return missing.count == 1
      ? String(
        localized: "Where is \(names)?", table: "Today",
        comment:
          "A child isn't at school and the family didn't know. Nobody knows where they are.")
      : String(
        localized: "Where are \(names)?", table: "Today",
        comment:
          "Several children aren't at school and their families didn't know. Nobody knows where they are."
      )
  }

  var page: URL {
    missing.count == 1
      ? WebAddress.school("absences/\(missing[0].absenceId)", query: ["school": id])
      : WebAddress.school("absences", query: ["school": id])
  }
}

/// A page, or a task over it, with whoever is missing above it until somebody settles it.
struct UnderAlarms<Page: View>: View {
  @Environment(Alarms.self) private var alarms
  @ViewBuilder let page: Page

  var body: some View {
    // The page keeps its place here, so an alarm that starts or ends never builds it again.
    VStack(spacing: 0) {
      ForEach(alarms.all) { AlarmBar(alarm: $0) }
      page
    }
    .background(Color(.background).ignoresSafeArea())
  }
}

private struct AlarmBar: View {
  @Environment(\.dynamicTypeSize) private var typeSize

  let alarm: SchoolAlarm

  var body: some View {
    let isLarge = typeSize.isAccessibilitySize
    let layout =
      isLarge
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
      : AnyLayout(HStackLayout(spacing: 12))

    layout {
      if !isLarge {
        HStack(spacing: -8) {
          ForEach(alarm.missing.prefix(3), id: \.absenceId) { child in
            PersonFace(person: FacePerson(id: child.personId, name: child.name), size: 32)
          }
        }
      }
      Text(verbatim: alarm.question)
        .typeStyle(.body.weight(.semibold))
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      WebPageButton(
        words: Text(
          "Find out", tableName: "Today",
          comment:
            "[button] Under “Where is Omar?”: opens what's known of a child nobody has heard from."),
        page: alarm.page
      )
      .buttonStyle(.mainAction)
      .fixedSize()
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity)
    .background(.warning)
    // The same amber by day and by night, with words as dark on it.
    .environment(\.colorScheme, .light)
    .accessibilityElement(children: .contain)
  }
}

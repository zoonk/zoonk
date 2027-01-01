import Observation
import SwiftUI
import ZoonkSchoolsAPI

typealias SchoolAlarms = ZoonkSchoolsAPI.Components.Schemas.SeeAlarmsOutput
typealias MissingChild = SchoolAlarms.AlarmsPayloadPayload

/// The children nobody can find, at every school somebody answers for. The last answer stays while the
/// line is gone, since that finds no child, and goes with the school or the session it was for.
@MainActor
@Observable
final class Alarms {
  private let reads: SchoolReads<String, SchoolAlarms>
  private let cache: SchoolCache
  private var schools: [String] = []

  init(client: SchoolsClient, cache: SchoolCache) {
    self.cache = cache
    reads = SchoolReads(client, cache, domains: []) {
      try await $0.seeAlarms(body: .json(.init(schoolId: $1))).ok.body.json.data
    }
  }

  /// By school, in the order of their menu.
  var all: [SchoolAlarm] {
    schools.compactMap { id in
      let missing = reads[id].value?.alarms ?? []
      return missing.isEmpty ? nil : SchoolAlarm(id: id, missing: missing)
    }
  }

  func hasAny(at schoolID: String) -> Bool { all.contains { $0.id == schoolID } }

  var isRinging: Bool { all.contains { $0.missing.contains { !$0.isTaken } } }

  /// Asks again and again while the app is open, as often as the web does.
  func watch(_ schools: [String]) async {
    self.schools = schools

    repeat {
      await withTaskGroup { group in
        for id in schools { group.addTask { await self.look(at: id) } }
      }
    } while (try? await Task.sleep(for: .seconds(15))) != nil
  }

  private func look(at id: String) async {
    let read = reads[id]
    let before = read.value?.revision
    await read.refresh()
    // A family answered or somebody called one: what's open about them is read again.
    if let before, let now = read.value?.revision, now != before {
      cache.invalidate([.today, .attendance])
    }
  }
}

/// Keeps who's missing known for whoever the page is for, and rings until somebody takes it.
struct WatchesAlarms: ViewModifier {
  @Environment(Alarms.self) private var alarms
  @Environment(\.scenePhase) private var scenePhase
  @State private var ring = AlarmRing()

  let who: SchoolPerson

  func body(content: Content) -> some View {
    content
      .task(id: Watched(schools: who.answeredSchools.map(\.id), isOpen: scenePhase == .active)) {
        guard scenePhase == .active else { return }
        await alarms.watch(who.answeredSchools.map(\.id))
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

import Observation
import SwiftUI

/// The learner's own sentences about how they learn, and the order their active goal's lessons
/// play in. Main's `HowYouLearnView`.
struct HowYouLearn: Equatable, Sendable {
  struct Saying: Equatable, Sendable, Identifiable {
    let id: String
    var text: String
  }

  struct Order: Equatable, Sendable {
    let goalId: String
    let goalTitle: String
    var value: LessonOrderValue
    /// The app may still change the order from how the learner studies.
    var followsStudy: Bool
  }

  var sayings: [Saying]
  var order: Order?
}

struct HowYouLearnAPI: Sendable {
  let clients: APIClientFactory

  func get(token: String) async throws -> HowYouLearn {
    switch try await clients.perform(token: token, operation: { try await $0.getHowYouLearn() }) {
    case .ok(let response):
      let view = try response.body.json
      return HowYouLearn(
        sayings: view.sayings.map { HowYouLearn.Saying(id: $0.id, text: $0.text) },
        order: view.order.flatMap { order in
          LessonOrderValue(order.value).map {
            HowYouLearn.Order(
              goalId: order.goalId, goalTitle: order.goalTitle, value: $0,
              followsStudy: order.followsStudy)
          }
        })
    case .unauthorized: throw APIError.unauthorized
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  func add(_ text: String, token: String) async throws -> HowYouLearn.Saying {
    let output = try await clients.perform(token: token) {
      try await $0.createSaying(body: .json(.init(text: text)))
    }

    switch output {
    case .created(let response):
      let saying = try response.body.json.saying
      return HowYouLearn.Saying(id: saying.id, text: saying.text)
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound: throw APIError.notFound
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  func edit(id: String, text: String, token: String) async throws {
    let output = try await clients.perform(token: token) {
      try await $0.updateSaying(path: .init(sayingId: id), body: .json(.init(text: text)))
    }

    switch output {
    case .ok: return
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound: throw APIError.notFound
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  func remove(id: String, token: String) async throws {
    let output = try await clients.perform(token: token) {
      try await $0.deleteSaying(path: .init(sayingId: id))
    }

    switch output {
    case .noContent, .notFound: return
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .internalServerError, .undocumented: throw APIError.network
    }
  }

  func setOrder(goalId: String, order: LessonOrderValue, token: String) async throws {
    let player = LessonPlayerAPI(clients: clients)

    guard try await player.setLessonOrder(goalId: goalId, order: order, token: token) else {
      throw APIError.notFound
    }
  }
}

@MainActor
@Observable
final class HowYouLearnStore {
  let view: Resource<HowYouLearn>
  private let saves: QueuedSaves<HowYouLearn>
  private let api: HowYouLearnAPI

  init(api: HowYouLearnAPI, cache: AppCache) {
    self.api = api
    view = cache.resource(audience: .signedIn, domains: [.learningProfile]) { session in
      guard let session else { return nil }
      return try await api.get(token: session.bearerToken)
    }
    saves = QueuedSaves(view, cache: cache)
  }

  /// False when it didn't save.
  func add(_ text: String) async -> Bool {
    let pending = HowYouLearn.Saying(id: "new-\(text)", text: text)

    let change = { (view: HowYouLearn) in view.adding(pending) }

    let result = await saves.save(change, invalidating: [.learningProfile]) { [api] in
      try await api.add(text, token: $0.bearerToken)
    } confirm: { view, saved in
      var view = view
      view.sayings = view.sayings.map { $0.id == pending.id ? saved : $0 }
      return view
    }

    return result?.didSave == true
  }

  func edit(id: String, text: String) async -> Bool {
    let change = { (view: HowYouLearn) in view.editing(id: id, text: text) }

    let result = await saves.save(change, invalidating: [.learningProfile]) { [api] in
      try await api.edit(id: id, text: text, token: $0.bearerToken)
    } confirm: { view, _ in
      change(view)
    }

    return result?.didSave == true
  }

  func remove(id: String) async -> Bool {
    let change = { (view: HowYouLearn) in view.removing(id: id) }

    let result = await saves.save(change, invalidating: [.learningProfile]) { [api] in
      try await api.remove(id: id, token: $0.bearerToken)
    } confirm: { view, _ in
      change(view)
    }

    return result?.didSave == true
  }

  /// The learner's own pick: from then on the app never changes it.
  func setOrder(_ value: LessonOrderValue) async -> Bool {
    guard let goalId = view.value?.order?.goalId else { return false }
    let change = { (view: HowYouLearn) in view.ordered(value) }

    let result = await saves.save(change, invalidating: [.learningProfile]) { [api] in
      try await api.setOrder(goalId: goalId, order: value, token: $0.bearerToken)
    } confirm: { view, _ in
      change(view)
    }

    return result?.didSave == true
  }
}

extension HowYouLearn {
  fileprivate func adding(_ saying: Saying) -> HowYouLearn {
    var view = self
    view.sayings.append(saying)
    return view
  }

  fileprivate func editing(id: String, text: String) -> HowYouLearn {
    var view = self
    view.sayings = sayings.map { $0.id == id ? Saying(id: id, text: text) : $0 }
    return view
  }

  fileprivate func removing(id: String) -> HowYouLearn {
    var view = self
    view.sayings.removeAll { $0.id == id }
    return view
  }

  fileprivate func ordered(_ value: LessonOrderValue) -> HowYouLearn {
    var view = self
    view.order?.value = value
    view.order?.followsStudy = false
    return view
  }
}

extension MutationResult {
  fileprivate var didSave: Bool {
    if case .done = self { true } else { false }
  }
}

struct HowYouLearnView: View {
  @Environment(HowYouLearnStore.self) private var store
  @State private var editing: TextEditing?
  @State private var orderSave = VisitRequest<Bool>()
  @State private var removal = VisitRequest<Bool>()

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(Self.title)
      }

      if let view = store.view.value {
        if orderSave.outcome == false || removal.outcome == false {
          SettingsSaveError()
        }

        Section {
          ForEach(view.sayings) { saying in
            TextItemRow(text: saying.text) {
              edit(saying)
            } delete: {
              removal.run { [store] in await store.remove(id: saying.id) }
            }
          }

          Button(action: add) {
            Label {
              Text(
                "Add how you learn", tableName: "Settings",
                comment:
                  "Opens a field where the learner writes, in their own words, how they learn best."
              )
            } icon: {
              Image(systemName: "plus")
            }
          }
        }

        if let order = view.order {
          Section {
            Picker(selection: orderBinding(order)) {
              Text(
                "Try it first", tableName: "Settings",
                comment:
                  "A way to order a course's lessons: each starts with something to decide or try, then explains it."
              )
              .tag(LessonOrderValue.tryFirst)
              Text(
                "Explain it first", tableName: "Settings",
                comment:
                  "A way to order a course's lessons: each explains the idea before the learner decides or tries something."
              )
              .tag(LessonOrderValue.explainFirst)
            } label: {
              Text(
                "How lessons start", tableName: "Settings",
                comment:
                  "Names the choice of how a course's lessons are ordered, for screen readers.")
            }
            .pickerStyle(.inline)
            .labelsHidden()
          } header: {
            SectionTitle(Text(verbatim: order.goalTitle))
          } footer: {
            if order.followsStudy {
              SectionFooter {
                Text(
                  "Follows how you study", tableName: "Settings",
                  comment:
                    "Under the choice of how lessons start: until the learner picks, the app may change it from how they study."
                )
              }
            }
          }
        }
      }
    }
    .barTitleAfterHero(String(localized: Self.title))
    .overlay {
      SettingsLoadingState(state: store.view.state) {
        Task { await store.view.refresh() }
      }
    }
    .loads(store.view)
    .editTextSheet($editing)
    .onVisitEnd {
      orderSave.leave()
      removal.leave()
    }
  }

  static let title = LocalizedStringResource(
    "How you learn", table: "Settings",
    comment:
      "A page inside Settings with the learner's own sentences about how they learn and how lessons start."
  )

  private static let label = Text(
    "How you learn", tableName: "Settings",
    comment: "The field where the learner writes, in their own words, how they learn best.")

  private func add() {
    editing = TextEditing(
      title: Text("How do you learn best?", tableName: "Settings"), label: Self.label,
      prompt: Text(
        "Explain with football examples", tableName: "Settings",
        comment: "An example the learner could write about how they learn best."),
      limit: ProfileDraft.sayingLimit, multiline: true, value: ""
    ) { [store] text in
      await store.add(text)
    }
  }

  private func edit(_ saying: HowYouLearn.Saying) {
    editing = TextEditing(
      title: Text(
        "Edit", tableName: "Settings",
        comment: "Title of the sheet where the learner rewrites one sentence about how they learn."),
      label: Self.label, limit: ProfileDraft.sayingLimit, multiline: true, value: saying.text
    ) { [store] text in
      await store.edit(id: saying.id, text: text)
    }
  }

  private func orderBinding(_ order: HowYouLearn.Order) -> Binding<LessonOrderValue> {
    Binding {
      order.value
    } set: { value in
      orderSave.run { [store] in await store.setOrder(value) }
    }
  }
}

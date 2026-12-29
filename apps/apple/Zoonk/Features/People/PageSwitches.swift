import SwiftUI

/// The switches of one visit to one's own page, or to a sheet of it. Each saves by itself, so the
/// others stay usable, and one that wasn't taken goes back and says so on its row until it's moved
/// again.
@Observable @MainActor final class PageSwitches {
  private var requests: [String: VisitRequest<PageIssue>] = [:]

  func issue(_ id: String) -> PageIssue? { requests[id]?.outcome }

  func move(_ id: String, _ edit: PageEdit, in store: PeopleStore) {
    let saving = store.move(edit)
    request(id).run { await saving.value }
  }

  func refuse(_ ids: [String]) {
    for request in requests.values { request.outcome = nil }
    for id in ids { request(id).outcome = .refused(ids: [id], texts: []) }
  }

  func leave() {
    for request in requests.values { request.leave() }
  }

  private func request(_ id: String) -> VisitRequest<PageIssue> {
    if let request = requests[id] { return request }
    let request = VisitRequest<PageIssue>()
    requests[id] = request
    return request
  }
}

struct PageToggle<Label: View>: View {
  @Environment(PeopleStore.self) private var store
  let id: String
  let isOn: Bool
  let switches: PageSwitches
  let edit: (Bool) -> PageEdit
  @ViewBuilder let label: Label

  var body: some View {
    Toggle(isOn: Binding(get: { isOn }, set: { switches.move(id, edit($0), in: store) })) {
      VStack(alignment: .leading, spacing: 4) {
        label
        if let issue = switches.issue(id) { PageIssueNote(issue: issue) }
      }.fixedSize(horizontal: false, vertical: true)
    }
  }
}

struct PageSwitch: View {
  let row: PageRow
  let switches: PageSwitches

  var body: some View {
    PageToggle(id: row.id, isOn: row.shown, switches: switches, edit: row.showing) {
      Text(verbatim: row.title).typeStyle(.rowTitle)
        .foregroundStyle(row.shown ? Color.primary : Color.mutedForeground)
      if let detail = row.detail {
        Text(verbatim: detail).typeStyle(.meta).foregroundStyle(.mutedForeground)
      }
    }
  }

  init(row: PageRow, switches: PageSwitches) {
    self.row = row
    self.switches = switches
  }

  init(_ id: String, shown: Bool, section: VisibilitySection, switches: PageSwitches) {
    self.init(
      row: PageRow(
        id: id, title: String(localized: "On your page", table: "People"), shown: shown,
        section: section), switches: switches)
  }
}

extension PageRow {
  func showing(_ isShown: Bool) -> PageEdit {
    .visibility(.init(id: id, isShown: isShown, section: section))
  }
}

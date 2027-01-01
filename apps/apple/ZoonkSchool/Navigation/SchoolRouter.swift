import Observation
import SwiftUI

/// What one window shows: its place, the pages opened from each, the tasks over them and a sheet over
/// that. It lasts as long as one person's session here.
@MainActor
@Observable
final class SchoolRouter {
  var place = SchoolPlace.today
  private(set) var tasks: [AnySchoolPage] = []
  private var paths: [SchoolPlace: [AnySchoolPage]] = [:]
  private var shownSheet: AnySchoolPage?

  func path(of place: SchoolPlace) -> Binding<[AnySchoolPage]> {
    Binding(get: { self.paths[place] ?? [] }, set: { self.paths[place] = $0 })
  }

  /// The task over `layer`: the places are layer 0 and each task the next. Clearing it closes the
  /// ones it opened too.
  func task(over layer: Int) -> Binding<AnySchoolPage?> {
    Binding(
      get: { self.tasks.indices.contains(layer) ? self.tasks[layer] : nil },
      set: { if $0 == nil, self.tasks.count > layer { self.tasks.removeSubrange(layer...) } })
  }

  /// Only the top layer shows the sheet: what a task covers can't present anything.
  func sheet(over layer: Int) -> Binding<AnySchoolPage?> {
    Binding(
      get: { layer == self.tasks.count ? self.shownSheet : nil },
      set: { if layer == self.tasks.count { self.shownSheet = $0 } })
  }

  func isTop(_ layer: Int) -> Bool { layer == tasks.count && shownSheet == nil }

  /// A page opens over the place somebody is in, after closing any task, and a task over everything.
  /// One that's already open is gone back to.
  func open(_ page: some SchoolPage) {
    let opened = AnySchoolPage(page)
    shownSheet = nil

    if page.isTask {
      tasks = Self.going(to: opened, in: tasks)
    } else {
      tasks = []
      paths[place] = Self.going(to: opened, in: paths[place] ?? [])
    }
  }

  /// What follows a task, in its place: closing it goes back to where that one was opened.
  func openNext(_ page: some SchoolPage) {
    if !tasks.isEmpty { tasks.removeLast() }
    open(page)
  }

  func show(sheet: some SchoolPage) {
    shownSheet = AnySchoolPage(sheet)
  }

  /// Another place, at its first page.
  func open(_ place: SchoolPlace) {
    shownSheet = nil
    tasks = []
    paths[place] = []
    self.place = place
  }

  /// Every place at its first page: what was open in them was another school's.
  func forgetPages() {
    shownSheet = nil
    tasks = []
    paths = [:]
  }

  private static func going(to page: AnySchoolPage, in pages: [AnySchoolPage]) -> [AnySchoolPage] {
    pages.firstIndex(of: page).map { Array(pages[...$0]) } ?? pages + [page]
  }
}

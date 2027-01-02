import SwiftUI

/// Instead of a page about a child that was read on another day: today's is asked for, and with no
/// signal it says so. Yesterday's "at school" is never shown as today's.
struct AnotherDay: View {
  let family: Resource<FamilyToday>

  var body: some View {
    Group {
      if family.lastReadFailed {
        PageNotRead(family)
      } else {
        PageLoading()
      }
    }
    .loads(family)
    .modifier(ReadsToday(family: family))
  }
}

/// A family's part under the day of somebody who works at a school.
struct FamilyUnderDay: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let schools: [SchoolHere]
  let answers: FamilyAnswers

  var body: some View {
    let family = dependencies.today.family
    let isAnotherDays = dependencies.today.isAnotherDays(in: schools)

    switch family.state {
    case .loaded(let day) where !isAnotherDays:
      FamilyDay(day: day, schools: schools, answers: answers)
    case .empty:
      EmptyView()
    case .loaded, .failed, .idle, .loading:
      Section {
        VStack(alignment: .leading) {
          if family.lastReadFailed {
            PartNotRead(read: family)
          } else {
            ProgressView().frame(maxWidth: .infinity, minHeight: 120)
          }
        }
        .modifier(ReadsToday(family: family))
        .listBlock()
      }
    }
  }
}

/// Asks once: a page that then says it didn't load is a new one to SwiftUI, whose task would ask
/// again for as long as there's no signal.
private struct ReadsToday: ViewModifier {
  let family: Resource<FamilyToday>

  func body(content: Content) -> some View {
    content.task {
      if !family.lastReadFailed { await family.refresh() }
    }
  }
}

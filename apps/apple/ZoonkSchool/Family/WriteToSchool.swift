import SwiftUI
import ZoonkSchoolsAPI

/// Beside a family's messages: writes to somebody at school about one of their children, asked first
/// where there are several. Nothing for somebody with none.
struct WriteToSchool: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    let children = dependencies.today.family.value?.children ?? []

    if let first = children.first {
      Button {
        if children.count > 1 {
          router.open(WhoToWriteAboutPage())
        } else {
          router.open(WhoToWritePage(childID: first.id))
        }
      } label: {
        WriteLabel()
      }
      .buttonStyle(.outline)
    }
  }
}

struct WriteLabel: View {
  var body: some View {
    Label {
      Text(
        "Write", tableName: "Messages",
        comment:
          "On the page of messages: writes to families, and for a family, to somebody at school.")
    } icon: {
      Image(systemName: "pencil")
    }
  }
}

/// Which of a family's children they write to the school about.
private struct WhoToWriteAboutPage: SchoolPage {
  var failureScreen: FailureScreen { .children }
  var screen: some View { WhoToWriteAbout() }
}

private struct WhoToWriteAbout: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    PickChild(
      title: String(
        localized: "Who is it about?", table: "Family",
        comment: "Asks a parent which of their children they write to the school about."),
      children: dependencies.today.family.value?.children ?? []
    ) { router.open(WhoToWritePage(childID: $0.id)) }
  }
}

/// Asks somebody with several children which one it's about, by their faces.
struct PickChild: View {
  let title: String
  let children: [FamilyChild]
  let pick: (FamilyChild) -> Void

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(title).listBlock()
        Doors {
          ForEach(children, id: \.id) { child in
            Door(child.name, art: .faces([child.face])) { pick(child) }
          }
        }
        .followsBlock()
        .listRowSeparator(.hidden)
        .listBlock()
      }
    }
    .barTitleAfterHero(title)
  }
}

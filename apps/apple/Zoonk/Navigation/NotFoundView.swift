import SwiftUI

struct NotFoundView: View {
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var session

  private var title: Text {
    Text(
      "This page isn’t here", tableName: "Navigation",
      comment: "Title shown when a link leads to something that doesn't exist")
  }

  var body: some View {
    if session.account != nil {
      StateMessage {
        VStack(spacing: 24) {
          TitleBuddy(expression: .think)
          title
            .typeStyle(.pageTitle)
            .foregroundStyle(Color(.foreground))
            .balancedLines()
            .multilineTextAlignment(.center)
            .accessibilityAddTraits(.isHeader)

          Button {
            router.showRoot(of: .search)
          } label: {
            HStack(spacing: 12) {
              Image(systemName: AppTab.search.systemImage)
                .accessibilityHidden(true)
              SearchScreen.prompt
            }
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .frame(maxWidth: .infinity, alignment: .leading)
            .fieldBorder(minHeight: 48)
          }
          .buttonStyle(.plain)
        }
        .frame(maxWidth: 448)
      }
      .lonePage()
      .bottomBar {
        if !router.tasks.isEmpty {
          today
        }
      }
    } else {
      outsideApp
    }
  }

  private var outsideApp: some View {
    StateMessage {
      StopMessage(
        title: title,
        symbol: "exclamationmark.magnifyingglass"
      ) {
        Text(
          "The link may be old or mistyped.", tableName: "Navigation",
          comment: "Explains why a link leads to something that doesn't exist"
        )
        .typeStyle(.lead)
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: 384, alignment: .leading)
    }
    .lonePage()
    .bottomBar { today }
  }

  private var today: some View {
    Button {
      router.showRoot(of: .today)
    } label: {
      Text(
        "Today", tableName: "Navigation",
        comment: "Opens Today from a link that leads to something that doesn't exist")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }
}

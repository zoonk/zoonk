import SwiftUI

struct NotFoundView: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    StateMessage {
      StopMessage(
        title: Text(
          "This page isn't here", tableName: "Navigation",
          comment: "Title shown when a link leads to something that doesn't exist"),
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
    } actions: {
      Button {
        router.showRoot(of: .today)
      } label: {
        Text(
          "Today", tableName: "Navigation",
          comment: "Opens Today from a link that leads to something that doesn't exist")
      }
      .buttonStyle(.mainAction)
      .padding(.top, 24)
    }
    .lonePage()
  }
}

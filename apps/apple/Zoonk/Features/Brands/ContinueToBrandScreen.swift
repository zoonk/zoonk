import SwiftUI

/// Main's `/continue`: asked once per company, before someone first learns with one that sees who
/// its learners are.
struct ContinueToBrandScreen: View {
  @Environment(SessionStore.self) private var session

  let company: Brand
  let isStarting: Bool
  let error: GoalError?
  let agree: () -> Void
  let cancel: () -> Void

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 24) {
          CompanyMark(company, size: 56)
          PageHeader(title)
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      if let user = session.account?.user {
        Section {
          ListRow(Text(verbatim: user.preferredName)) {
            RowSymbol("person")
          } trailing: {
            if let username = user.username {
              Text(verbatim: "@\(username)")
            }
          }

          ListRow(Text(verbatim: user.email)) {
            RowSymbol("envelope")
          }

          ListRow(
            Text(
              "Your questions here", tableName: "Brands",
              comment: "What a company sees about someone who learns with it")
          ) {
            RowSymbol("bubble.left")
          }

          ListRow(
            Text(
              "Your progress here", tableName: "Brands",
              comment: "What a company sees about someone who learns with it")
          ) {
            RowSymbol("chart.bar")
          }
        } header: {
          SectionTitle(Text("What \(company.name) sees", tableName: "Brands"))
        }
      }

      Section {
        Text("\(company.name) can email you. Adults only.", tableName: "Brands")
          .typeStyle(.body)
          .listRowSeparator(.hidden)
      }
    }
    .lonePage()
    .barName(Text(title))
    .bottomBar(note: error.map { BarNote($0.message, reports: $0.isFailure ? .change : nil) }) {
      Button(action: cancel) {
        Text("Cancel", tableName: "Brands")
      }
      .quietAction()

      BusyButton(isBusy: isStarting, action: agree) {
        Text("Continue", tableName: "Brands")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private var title: LocalizedStringResource {
    let user = session.account?.user
    let name = user?.preferredName ?? ""
    let first = name.split(separator: " ").first.map(String.init) ?? name

    return LocalizedStringResource(
      "Continue to \(company.name) as \(first)", table: "Brands",
      comment:
        "Asked once, before someone first learns with a company. The first value is the company's name, the second the person's first name."
    )
  }
}

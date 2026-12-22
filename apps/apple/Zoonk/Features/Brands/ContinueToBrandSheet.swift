import SwiftUI

/// Main's `/continue`: asked once per company, before someone first learns with one that sees who
/// its learners are.
struct ContinueToBrandSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.openURL) private var openURL
  @Environment(SessionStore.self) private var session

  /// The person's picture is wider than a symbol, so every row's words start after its width.
  @ScaledMetric(relativeTo: .body) private var markWidth = 24.0

  let company: Brand
  let isStarting: Bool
  let error: GoalError?
  let agree: () -> Void

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 24) {
          CompanyMark(company, size: 56)
          PageHeader(title)
        }
        .listRowSeparator(.hidden)
        .listBlock()
        .rowInsets(.top, 32)
      }

      if let user = session.account?.user {
        Section {
          ListRow(Text(verbatim: user.preferredName)) {
            AccountAvatar(user: user, size: markWidth)
              .accessibilityHidden(true)
          } trailing: {
            if let username = user.username {
              Text(verbatim: "@\(username)")
            }
          }

          ListRow(Text(verbatim: user.email)) {
            symbol("envelope")
          }

          ListRow(
            Text(
              "What you ask \(company.name) for", tableName: "Brands",
              comment:
                "In the list of what a company sees about someone: what they asked for help with on its page."
            )
          ) {
            symbol("bubble.left")
          }

          ListRow(Text("Your progress here", tableName: "Brands")) {
            symbol("chart.bar")
          }
        } header: {
          SectionTitle(Text("What \(company.name) sees", tableName: "Brands"))
        }
      }

      Section {
        SentenceWithAction(
          AttributedString(
            localized: LocalizedStringResource(
              "\(company.name) can email you. Adults only.", table: "Brands")),
          action: String(localized: LocalizedStringResource("Privacy", table: "Brands"))
        ) {
          openURL(AccountLinks.privacyWithCompanies)
        }
        .typeStyle(.body)
        .listRowSeparator(.hidden)
      }
    }
    .bottomBar(note: error.map { BarNote($0.message, reports: $0.isFailure ? .change : nil) }) {
      Button {
        dismiss()
      } label: {
        Text("Cancel", tableName: "Brands")
      }
      .quietAction()

      BusyButton(isBusy: isStarting, action: agree) {
        Text("Continue", tableName: "Brands")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
    .interactiveDismissDisabled(isStarting)
    .zoonkSheet()
  }

  private func symbol(_ name: String) -> some View {
    RowSymbol(name)
      .frame(width: markWidth)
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

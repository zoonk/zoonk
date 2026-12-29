import SwiftUI

/// Main's `/continue`: asked once per company, before someone first learns with one that sees who
/// its learners are.
struct ContinueToBrandSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.openURL) private var openURL
  @Environment(BrandsStore.self) private var brands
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
          PageHeader(title, supporting: company.domain.map { Text(verbatim: $0) })
        }
        .listRowSeparator(.hidden)
        .listBlock()
        .rowInsets(.top, 32)
      }

      if let user = session.account?.user {
        Section {
          let username = user.username.map { "@\($0)" }
          let identity = name ?? username

          // The company sees all of it, so without a name the username stands in, and a picture
          // alone sits beside the email.
          if let identity {
            ListRow(Text(verbatim: identity)) {
              picture(of: user)
            } trailing: {
              if name != nil, let username {
                Text(verbatim: username)
              }
            }
          }

          ListRow(Text(verbatim: user.email)) {
            if identity == nil, user.image != nil {
              picture(of: user)
            } else {
              symbol("envelope")
            }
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

          // Whoever opens the sheet has loaded the profile, so the row doesn't arrive late.
          if brands.profile(slug: company.slug).value?.hasJobs == true {
            ListRow(
              Text(
                "The jobs you prepare for", tableName: "Brands",
                comment:
                  "In the list of what a company sees about someone: which of its jobs they're getting ready for."
              )
            ) {
              symbol("briefcase")
            }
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
              "\(company.name) can email you.", table: "Brands")),
          action: String(
            localized: LocalizedStringResource(
              "Privacy", table: "Brands",
              comment: "[policy-link] A link to what Zoonk’s privacy policy says about companies."))
        ) {
          openURL(AccountLinks.privacyWithCompanies)
        }
        .typeStyle(.body)
        .listRowSeparator(.hidden)
      }
    }
    .bottomBar(note: error?.companyNote) {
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

  private func picture(of user: AccountUser) -> some View {
    AccountAvatar(user: user, size: markWidth)
      .accessibilityHidden(true)
  }

  private func symbol(_ name: String) -> some View {
    RowSymbol(name)
      .frame(width: markWidth)
  }

  /// Nil for someone who signed up with an emailed code and hasn't said it yet.
  private var name: String? {
    let name = session.account?.user.name.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    return name.isEmpty ? nil : name
  }

  private var title: LocalizedStringResource {
    guard let first = name?.split(separator: " ").first else {
      return LocalizedStringResource(
        "Continue to \(company.name)", table: "Brands",
        comment:
          "Asked once, before someone who hasn't said their name first learns with a company. The value is the company's name."
      )
    }

    return LocalizedStringResource(
      "Continue to \(company.name) as \(String(first))", table: "Brands",
      comment:
        "Asked once, before someone first learns with a company. The first value is the company's name, the second the person's first name."
    )
  }
}

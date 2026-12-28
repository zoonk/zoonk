import SwiftUI

struct UsernameAddresses: View {
  @Environment(LearnerSummaryStore.self) private var learner
  let name: String
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Label {
        Text(verbatim: "zoonk.com/@" + name)
      } icon: {
        Image(systemName: "at")
      }
      Label {
        if name.hasPrefix("_") || name.hasSuffix("_") || name.hasPrefix("xn__") {
          Text(
            "This username can’t be a web address", tableName: "People",
            comment: "Unavailable address under a username.")
        } else {
          AccessibilityStack(spacing: 8) {
            Text(verbatim: name.replacing("_", with: "-") + ".zoonk.me")
            if learner.summary.value?.tier != .plus {
              Text(
                "With a subscription", tableName: "People",
                comment: "The second address requires a subscription."
              )
              .typeStyle(.small)
            }
          }
        }
      } icon: {
        Image(systemName: "globe")
      }
    }.typeStyle(.meta).foregroundStyle(.mutedForeground)
  }
}

struct PagePublication: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(PeopleStore.self) private var store
  @Environment(SessionStore.self) private var session
  @State private var request = PageSave()
  @State private var month = 0
  @State private var year = ""
  @State private var monthRequested = false
  private var asksMonth: Bool { page.ageNeeded == .birthMonth || monthRequested }
  @State private var username = ""
  @State private var check: UsernameCheck?
  @State private var adultOn: String?
  @State private var feedback = false
  @State private var fixDetails = false
  let page: OwnPage
  let published: () -> Void

  private var blockedUntil: String? {
    if let adultOn { return adultOn }
    if let date = page.adultOn, date > PlanDate.today(in: .gmt) { return date }
    return nil
  }

  var body: some View {
    Group {
      if let date = blockedUntil {
        notYet(date)
      } else {
        NavigationStack {
          Group {
            if page.username == nil { address } else { review }
          }
          .toolbarTitleDisplayMode(.inline)
          .sheetClose(isDisabled: request.busy) { dismiss() }
        }
      }
    }
    .interactiveDismissDisabled(request.busy)
    .presentsSheet(
      isPresented: $fixDetails, onDismiss: { request.visit.outcome = nil },
      content: {
        PageDetailsEditor(page: page, issue: request.issue)
      }
    )
    .onVisitEnd { request.visit.leave() }
  }

  private var address: some View {
    let candidate = username.pageWords.lowercased()
    let status = UsernameStatus.of(candidate, current: "", check: check)
    return Form {
      Section {
        TextField(text: $username) { Text("Username", tableName: "Account") }
          .textInputAutocapitalization(.never).autocorrectionDisabled().textContentType(.username)
      } footer: {
        UsernameHint(normalizedUsername: candidate, usernameStatus: status)
        if UsernameStatus.isWellFormed(candidate), status != .taken {
          UsernameAddresses(name: candidate)
        }
      }
      if let issue = request.issue { PageIssueNote(issue: issue) }
    }
    .navigationTitle(
      Text(
        "Choose your address", tableName: "People", comment: "Pick a username before publishing.")
    )
    .task {
      if let suggested = await session.usernameSuggestion(), !Task.isCancelled, username.isEmpty {
        username = suggested
        check = UsernameCheck(username: suggested, status: .available)
      }
    }
    .task(id: candidate) {
      if status == .checking, let answer = await session.checkAddress(candidate) { check = answer }
    }
    .bottomBar {
      BusyButton(isBusy: request.busy) {
        request.run {
          let result = await session.updateProfile(name: page.name, username: candidate)
          guard !Task.isCancelled else { return .failed }
          if result == .failed(.usernameTaken) {
            check = UsernameCheck(username: candidate, status: .taken)
            return nil
          }
          guard result == .saved else { return .failed }
          await store.own.refresh()
          return store.own.value?.username == nil ? .failed : nil
        }
      } label: {
        Text("Continue", tableName: "People", comment: "Save your username and review the page.")
      }.buttonStyle(.mainAction).disabled(
        !UsernameStatus.isWellFormed(candidate) || !status.canSave)
    }
  }

  private func notYet(_ date: String) -> some View {
    DetailsSheet(title: Text(verbatim: "")) {
      StateMessage {
        Label {
          Text(
            "Just for you, for now", tableName: "People",
            comment: "Your page stays private until you turn 18.")
        } icon: {
          Image(systemName: "lock")
        }
      } description: {
        AccessibilityStack(spacing: 16) {
          if !date.isEmpty { DateLeaf(isoDate: date, size: .page, today: "0000-01-01") }
          Text(
            "Public pages are for people 18 and over. You can publish yours from this day.",
            tableName: "People", comment: "The date is shown beside this message.")
        }
      } actions: {
        Button {
          feedback = true
        } label: {
          Text("Wrong year?", tableName: "People", comment: "Ask for help correcting a birth year.")
            .softLink()
        }.buttonStyle(.plain)
      }.listBlock().listRowSeparator(.hidden)
    } footer: {
      Button {
        dismiss()
      } label: {
        Text("Got it", tableName: "People", comment: "Close the age notice.")
      }.buttonStyle(.mainAction)
    }.feedbackSheet(
      isPresented: $feedback,
      context: FeedbackContext(screen: "page-publish", reportType: .birthYear), isReport: true)
  }

  private var review: some View {
    Form {
      ForEach(PersonTab.allCases, id: \.self) { tab in
        let rows = page.rows(tab)
        if !rows.isEmpty {
          Section {
            ForEach(rows) { row in PageSwitch(row: row, request: request) }
          } header: {
            tab.title
          }
        }
      }
      if !page.links.isEmpty {
        Section {
          ForEach(page.links, id: \.id) { link in
            PageSwitch(
              row: .init(id: link.id, title: link.url, shown: link.isShown, section: .links),
              request: request)
          }
        } header: {
          Text("Links", tableName: "People")
        }
      }
      personal
      Section {
        Toggle(isOn: toggle(page.isSearchable) { .init(isSearchable: $0) }) {
          Text(
            "On Google and other searches", tableName: "People",
            comment: "Allow search engines to find your page.")
        }
      } header: {
        Text("Who can find it", tableName: "People", comment: "Search visibility.")
      }
    }.disabled(request.busy)
      .navigationTitle(
        page.state == ._public
          ? Text(
            "What people see", tableName: "People",
            comment: "Choose what's visible on a published page.")
          : Text(
            "What people will see", tableName: "People",
            comment: "Review the items you are about to publish.")
      )
      .bottomBar {
        if page.state == ._public {
          if let issue = request.issue { PageIssueNote(issue: issue) }
        } else {
          publication
        }
      }
  }

  private var publication: some View {
    VStack(spacing: 12) {
      if page.ageNeeded != nil || asksMonth {
        AccessibilityStack(spacing: 12) {
          VStack(alignment: .leading) {
            if asksMonth {
              Text(
                "What month were you born?", tableName: "People",
                comment: "Month of birth if the year alone cannot establish eligibility.")
            } else {
              Text(
                "What year were you born?", tableName: "People",
                comment: "Year of birth for publishing.")
            }
            Text("Never shown", tableName: "People", comment: "Your answer stays private.")
              .typeStyle(.meta).foregroundStyle(.mutedForeground)
          }
          Spacer()
          if asksMonth {
            MonthChoice(month: $month)
          } else {
            TextField(text: $year) {
              Text("YYYY", tableName: "People", comment: "Four digits of your birth year.")
            }.keyboardType(.numberPad).textFieldStyle(.roundedBorder).frame(maxWidth: 106)
          }
        }
      }
      if let issue = request.issue, issue != .month { PageIssueNote(issue: issue) }
      BusyButton(isBusy: request.busy, action: publish) { Text("Publish", tableName: "People") }
        .buttonStyle(.mainAction)
        .disabled(
          asksMonth
            ? month == 0 : page.ageNeeded == .birthYear && (year.count != 4 || Int(year) == nil)
        )
    }
  }

  private func toggle(
    _ value: Bool, id: String? = nil, change: @escaping (Bool) -> PeopleSchema.PageDetailsInput
  )
    -> Binding<Bool>
  {
    Binding(
      get: { value }, set: { on in request.toggle(id) { await store.save(.details(change(on))) } })
  }

  @ViewBuilder private var personal: some View {
    if page.belt != nil || page.photoState != .needsUpload || page.place != nil {
      Section {
        if page.photoState != .needsUpload {
          Toggle(isOn: toggle(page.photoState == .shown) { .init(showsPhoto: $0) }) {
            Text("Your photo", tableName: "People")
          }
        }
        if let belt = page.belt?.value1, let color = ProgressBelt(rawValue: belt.color.rawValue) {
          Toggle(isOn: toggle(page.showsBelt) { .init(showsBelt: $0) }) {
            Text("Your belt", tableName: "People", comment: "Show your level on your page.")
            Text(verbatim: "\(String(localized: color.shortTitle)) \(belt.level)")
          }
        }
        if let place = page.place {
          Toggle(isOn: toggle(page.showsPlace, id: "place") { .init(showsPlace: $0) }) {
            Text("Where you live", tableName: "People")
            Text(verbatim: place)
            if request.refusedRows.contains("place") {
              PageIssueNote(issue: .refused(ids: ["place"], texts: []))
            }
          }
        }
      } header: {
        Text("Beside your name", tableName: "People", comment: "Details in your public heading.")
      }
    }
  }

  private func publish() {
    let input = PeopleSchema.PagePublicationInput(
      birthMonth: asksMonth ? month : nil,
      birthYear: !asksMonth && page.ageNeeded == .birthYear ? Int(year) : nil,
      language: .init(rawValue: OnboardingAPI.language) ?? .en)
    request.visit.run {
      await store.save(.publish(input))
    } then: { issue in
      if case .refused(let ids, _) = issue { request.refusedRows = Set(ids) }
      switch issue {
      case .month: monthRequested = true
      case .refused(let ids, _) where ids.contains("line") || ids.contains("contact"):
        fixDetails = true
      case .tooYoung(let date):
        adultOn = date
        year = ""
        month = 0
      case nil:
        published()
        dismiss()
      default: break
      }
    }
  }
}

struct RemovedPage: View {
  let page: OwnPage

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      Image(systemName: "eye.slash").typeStyle(.sheetTitle).foregroundStyle(.warning)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 4) {
        Text("We took your page down", tableName: "People", comment: "Staff removed this page.")
          .typeStyle(.sheetTitle)
        reason.typeStyle(.body)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(16)
    .background(Color.warning.opacity(0.1), in: .rect(cornerRadius: Radius.xl))
    .listBlock().rowInsets(.bottom, 4).listRowSeparator(.hidden)
  }

  @ViewBuilder private var reason: some View {
    switch page.removedReason {
    case .impersonation:
      Text(
        "It looks like it’s about someone else.", tableName: "People",
        comment: "Reason for a review.")
    case .offensive:
      Text("Something on it is offensive.", tableName: "People", comment: "Reason for a review.")
    case .spam: Text("It looks like spam.", tableName: "People", comment: "Reason for a review.")
    case .other, nil:
      Text(
        "Something on it breaks our rules.", tableName: "People", comment: "Reason for a review.")
    default: EmptyView()
    }
  }
}

struct ReviewButton: View {
  @Environment(PeopleStore.self) private var store
  let request: VisitRequest<Bool>
  let asked: Bool

  var body: some View {
    VStack(spacing: 8) {
      if request.outcome == false { PageIssueNote(issue: .failed) }
      BusyButton(isBusy: request.isRunning) {
        request.run {
          await store.changePeople([.myPage]) { client in
            _ = try await client.requestPageReview(body: .json(.init())).noContent
          }
        }
      } label: {
        if asked {
          Text("Asked for a review", tableName: "People", comment: "A review is pending.")
        } else {
          Text(
            "Ask for a review", tableName: "People",
            comment: "Ask staff to reconsider removing your page.")
        }
      }.buttonStyle(.mainAction).disabled(asked)
    }
  }
}

import SwiftUI

struct UsernameAddresses: View {
  let name: String
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Label {
        Text(verbatim: "zoonk.com/@" + name)
      } icon: {
        Image(systemName: "at")
      }
      if !name.hasPrefix("_"), !name.hasSuffix("_"), !name.hasPrefix("xn__") {
        Label {
          Text(verbatim: name.replacing("_", with: "-") + ".zoonk.me")
        } icon: {
          Image(systemName: "globe")
        }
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
  @State private var asksMonth = false
  @State private var username = ""
  @State private var check: UsernameCheck?
  @State private var adultOn: String?
  @State private var feedback = false
  @State private var fixDetails = false
  @State private var keptPlace: String?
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
      } else if page.username == nil {
        address
      } else {
        review
      }
    }.sheetClose(isDisabled: request.busy) { dismiss() }
      .interactiveDismissDisabled(request.busy)
      .presentsSheet(
        isPresented: $fixDetails, onDismiss: { request.visit.outcome = nil },
        content: {
          NavigationStack {
            PageDetailsEditor(page: page, issue: request.issue).toolbarTitleDisplayMode(.inline)
          }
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
        if UsernameStatus.isWellFormed(candidate) { UsernameAddresses(name: candidate) }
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
    ZoonkList {
      AccessibilityStack(spacing: 16) {
        if !date.isEmpty { DateLeaf(isoDate: date, size: .page, today: "0000-01-01") }
        Text(
          "Public pages are for people 18 and over. You can publish yours from this day.",
          tableName: "People", comment: "The date is shown beside this message.")
      }.listRowSeparator(.hidden)
      Button {
        feedback = true
      } label: {
        Text("Wrong year?", tableName: "People", comment: "Ask for help correcting a birth year.")
      }
      .feedbackSheet(
        isPresented: $feedback,
        context: FeedbackContext(screen: "page-publish", reportType: .birthYear), isReport: true)
    }.navigationTitle(
      Text(
        "Just for you, for now", tableName: "People",
        comment: "Your page stays private until you turn 18.")
    )
    .bottomBar {
      Button {
        dismiss()
      } label: {
        Text("Got it", tableName: "People", comment: "Close the age notice.")
      }.buttonStyle(.mainAction)
    }
  }

  private var review: some View {
    Form {
      ForEach(PersonTab.allCases, id: \.self) { tab in
        let rows = page.rows(tab)
        if !rows.isEmpty {
          Section {
            ForEach(rows) { row in choice(row) }
          } header: {
            tab.title
          }
        }
      }
      if !page.links.isEmpty {
        Section {
          ForEach(page.links, id: \.id) { link in
            choice(.init(id: link.id, title: link.url, shown: link.isShown, section: .links))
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
        Text(
          "What people will see", tableName: "People",
          comment: "Review the items you are about to publish.")
      )
      .bottomBar {
        VStack(spacing: 12) {
          if page.adultOn == nil {
            AccessibilityStack(spacing: 12) {
              VStack(alignment: .leading) {
                if asksMonth {
                  Text(
                    "And which month?", tableName: "People",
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
              page.adultOn == nil
                && (year.count != 4 || Int(year) == nil || (asksMonth && month == 0)))
        }
      }
  }

  @ViewBuilder private func choice(_ row: PageRow) -> some View {
    PageSwitch(row: row, request: request)
    if case .refused(let ids, _) = request.issue, ids.contains(row.id), row.shown {
      PageIssueNote(issue: .refused(ids: ids, texts: []))
    }
  }

  private func toggle(_ value: Bool, change: @escaping (Bool) -> PeopleSchema.PageDetailsInput)
    -> Binding<Bool>
  {
    Binding(get: { value }, set: { on in request.run { await store.save(.details(change(on))) } })
  }

  @ViewBuilder private var personal: some View {
    if page.belt != nil || page.photoState != .needsUpload || page.place != nil || keptPlace != nil
    {
      Section {
        if page.photoState != .needsUpload {
          Toggle(isOn: toggle(page.photoState == .shown) { .init(showsPhoto: $0) }) {
            Text("Your photo", tableName: "People")
          }
        }
        if page.belt != nil {
          Toggle(isOn: toggle(page.showsBelt) { .init(showsBelt: $0) }) {
            Text("Your belt", tableName: "People", comment: "Show your level on your page.")
          }
        }
        if let place = page.place ?? keptPlace {
          Toggle(
            isOn: toggle(page.place != nil) { on in
              keptPlace = place
              return .init(place: on ? place : "")
            }
          ) {
            Text("Where you live", tableName: "People")
            Text(verbatim: place)
          }
        }
      } header: {
        Text("Beside your name", tableName: "People", comment: "Details in your public heading.")
      }
    }
  }

  private func publish() {
    let input = PeopleSchema.PagePublicationInput(
      birthMonth: asksMonth ? month : nil, birthYear: page.adultOn == nil ? Int(year) : nil,
      language: .init(rawValue: OnboardingAPI.language) ?? .en)
    request.visit.run {
      await store.save(.publish(input))
    } then: { issue in
      switch issue {
      case .month: asksMonth = true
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
  @Environment(PeopleStore.self) private var store
  let request: VisitRequest<Bool>
  let page: OwnPage
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Label {
        Text("We took your page down", tableName: "People", comment: "Staff removed this page.")
          .typeStyle(.rowTitle)
      } icon: {
        Image(systemName: "eye.slash")
      }
      switch page.removedReason {
      case .impersonation:
        Text(
          "It looks like it’s about someone else.", tableName: "People",
          comment: "Reason for a review.")
      case .offensive:
        Text("Something on it is offensive.", tableName: "People", comment: "Reason for a review.")
      case .spam: Text("It looks like spam.", tableName: "People", comment: "Reason for a review.")
      case .other:
        Text(
          "Something on it breaks our rules.", tableName: "People", comment: "Reason for a review.")
      default: EmptyView()
      }
      if page.isReviewAsked || request.outcome == true {
        Text("Asked for a review", tableName: "People", comment: "A review is pending.")
      } else {
        BusyButton(isBusy: request.isRunning) {
          request.run {
            await store.changePeople([.myPage]) { client in
              _ = try await client.requestPageReview(body: .json(.init())).noContent
            }
          }
        } label: {
          Text(
            "Ask for a review", tableName: "People",
            comment: "Ask staff to reconsider removing your page.")
        }.buttonStyle(.outline)
        if request.outcome == false { PageIssueNote(issue: .failed) }
      }
    }
  }
}

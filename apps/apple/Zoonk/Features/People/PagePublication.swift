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
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(PeopleStore.self) private var store
  @Environment(SessionStore.self) private var session
  @State private var request = PageSave()
  @State private var month = 0
  @State private var year = ""
  @ScaledMetric(relativeTo: .body) private var yearWidth = 106
  @FocusState private var writesYear: Bool
  @State private var monthRequested = false
  @State private var refused: String?
  private var asksMonth: Bool { page.ageNeeded == .birthMonth || monthRequested }
  @State private var name = ""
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
            if page.isSignedUp { review } else { address }
          }
          .toolbarTitleDisplayMode(.inline)
          .sheetClose(isDisabled: request.busy && !store.isMoving) {
            request.leave()
            dismiss()
          }
        }
      }
    }
    .interactiveDismissDisabled(request.busy)
    .presentsSheet(
      isPresented: $fixDetails,
      onDismiss: { if refusal != nil { request.visit.outcome = nil } },
      content: {
        PageDetailsEditor(page: page, issue: refusal)
      }
    )
    .onVisitEnd { request.leave() }
  }

  /// What the words of a refused publication were, for the fields that hold them.
  private var refusal: PageIssue? {
    if case .refused = request.issue { request.issue } else { nil }
  }

  private var address: some View {
    let candidate = username.pageWords.lowercased()
    let status = UsernameStatus.of(
      candidate, current: (page.username ?? "").lowercased(), check: check)
    return Form {
      if !page.hasName {
        PageField(
          title: Text(
            "Name", tableName: "Account",
            comment: "[profile-or-buddy-name] Profile name field label"),
          value: $name, limit: ProfileName.maxLength
        ).textContentType(.name)
      }
      Section {
        TextField(text: $username) { Text("Username", tableName: "Account") }
          .textInputAutocapitalization(.never).autocorrectionDisabled().textContentType(.username)
      } header: {
        Text("Username", tableName: "Account")
      } footer: {
        VStack(alignment: .leading, spacing: 8) {
          UsernameHint(normalizedUsername: candidate, usernameStatus: status)
          if UsernameStatus.isWellFormed(candidate), status != .taken {
            UsernameAddresses(name: candidate)
          }
        }
      }
      if let issue = request.issue { PageIssueNote(issue: issue) }
    }
    .formRowEdges()
    .navigationTitle(
      Text(
        "Choose your address", tableName: "People", comment: "Pick a username before publishing.")
    )
    .task {
      if let saved = page.username {
        username = saved
      } else if let suggested = await session.usernameSuggestion(), !Task.isCancelled,
        username.isEmpty
      {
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
          let result = await session.updateProfile(
            name: page.hasName ? page.name : name.pageWords, username: candidate)
          guard !Task.isCancelled else { return .failed }
          if result == .failed(.usernameTaken) {
            check = UsernameCheck(username: candidate, status: .taken)
            return nil
          }
          guard result == .saved else { return .failed }
          await store.own.refresh()
          return store.own.value?.isSignedUp == true ? nil : .failed
        }
      } label: {
        Text("Continue", tableName: "People", comment: "Save your username and review the page.")
      }.buttonStyle(.mainAction).disabled(
        !UsernameStatus.isWellFormed(candidate) || !status.canSave
          || !page.hasName
            && (name.pageWords.isEmpty || ProfileName.isChangeTooLong(name, saved: page.name))
      )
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
    ScrollViewReader { scroll in
      Form {
        if asksAge && asksInList { Section { age } }
        // What's private leads: whoever publishes may never scroll to the end.
        Section {
          toggle("searchable", page.isSearchable, change: { .init(isSearchable: $0) }) {
            Text(
              "On Google and other searches", tableName: "People",
              comment: "Allow search engines to find your page.")
          }
        } header: {
          Text("Who can find it", tableName: "People", comment: "Search visibility.")
        }
        personal
        let schools = Set(
          page.experience.filter { $0.kind == .school }.flatMap(\.roles).map(\.id))
        ForEach(PersonTab.allCases, id: \.self) { tab in
          shown(page.rows(tab).filter { !schools.contains($0.id) }, title: tab.title)
          if tab == .experience {
            shown(
              page.rows(tab).filter { schools.contains($0.id) }, title: EducationTitle.name)
          }
        }
        if !page.links.isEmpty {
          Section {
            ForEach(page.links, id: \.id) { link in
              PageSwitch(
                row: linkRow(link),
                switches: request.switches)
            }
          } header: {
            Text("Links", tableName: "People")
          }
        }
      }.formRowEdges().onChange(of: unsaved) { if let unsaved { refused = unsaved } }
        .onChange(of: refused) {
          if let refused { withAnimation { scroll.scrollTo(refused, anchor: .center) } }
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
        if page.state != ._public { publication }
      }
  }

  @ViewBuilder private func shown(_ rows: [PageRow], title: Text) -> some View {
    if !rows.isEmpty {
      Section {
        ForEach(rows) { row in PageSwitch(row: row, switches: request.switches) }
      } header: {
        title
      }
    }
  }

  private var switchIDs: [String] {
    ["searchable", "photo", "belt", "place"] + PersonTab.allCases.flatMap(page.rows).map(\.id)
      + page.links.map(\.id)
  }

  /// Two accounts on one site differ only in their address.
  private func linkRow(_ link: PeopleSchema.OwnLink) -> PageRow {
    let address = link.url.webAddress
    let network = URL(string: link.url).flatMap(SocialLinks.network)
    return PageRow(
      id: link.id, title: network ?? address, detail: network == nil ? nil : address,
      shown: link.isShown, section: .links)
  }

  private var unsaved: String? {
    request.issue == .switchNotSaved
      ? switchIDs.first { request.switches.issue($0) != nil } : nil
  }

  private var asksAge: Bool {
    page.state != ._public && (page.ageNeeded != nil || asksMonth)
  }

  /// In the bar at these sizes it wouldn't fit over the keyboard, which iOS then closes.
  private var asksInList: Bool { typeSize.isAccessibilitySize }

  private var age: some View {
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
        }.keyboardType(.numberPad).textFieldStyle(.roundedBorder).frame(maxWidth: yearWidth)
          .focused($writesYear)
      }
    }.frame(maxWidth: .infinity, alignment: .leading)
  }

  private var publication: some View {
    VStack(spacing: 12) {
      if asksAge && !asksInList { age }
      if let issue = request.issue, issue != .month, refused == nil || issue == .switchNotSaved {
        PageIssueNote(issue: issue).frame(maxWidth: .infinity, alignment: .leading)
      }
      BusyButton(isBusy: request.busy, action: publish) { Text("Publish", tableName: "People") }
        .buttonStyle(.mainAction)
        .disabled(
          asksMonth
            ? month == 0 : page.ageNeeded == .birthYear && (year.count != 4 || Int(year) == nil)
        )
    }
  }

  private func toggle(
    _ id: String, _ isOn: Bool, change: @escaping (Bool) -> PeopleSchema.PageDetailsInput,
    @ViewBuilder label: () -> some View
  ) -> some View {
    PageToggle(
      id: id, isOn: isOn, switches: request.switches, edit: { .details(change($0)) }, label: label
    ).id(id)
  }

  @ViewBuilder private var personal: some View {
    // Nobody sees it anywhere but on their own address.
    let contact = page.addresses?.siteState == .ready ? page.contact : nil
    if page.belt != nil || page.photoState != .needsUpload || page.place != nil || contact != nil {
      Section {
        if page.photoState != .needsUpload {
          toggle("photo", page.photoState == .shown, change: { .init(showsPhoto: $0) }) {
            Text("Your photo", tableName: "People")
          }
        }
        if let belt = page.belt?.value1, let color = ProgressBelt(rawValue: belt.color.rawValue) {
          toggle("belt", page.showsBelt, change: { .init(showsBelt: $0) }) {
            Text("Your belt", tableName: "People", comment: "Show your level on your page.")
            detail("\(String(localized: color.shortTitle)) \(belt.level)")
          }
        }
        if let place = page.place {
          toggle("place", page.showsPlace, change: { .init(showsPlace: $0) }) {
            Text("Where you live", tableName: "People")
            detail(place)
          }
        }
        if let contact {
          Button {
            fixDetails = true
          } label: {
            VStack(alignment: .leading, spacing: 4) {
              if contact.isEmailAddress {
                Text(
                  "Contact email", tableName: "People",
                  comment:
                    "Over the email people write to from somebody's own site. It opens where they change it."
                )
              } else {
                Text("Contact", tableName: "People", comment: "Your email or website.")
              }
              detail(contact.webAddress)
            }.frame(maxWidth: .infinity, alignment: .leading).disclosureChevron()
          }.tint(.primary)
        }
      } header: {
        Text("Beside your name", tableName: "People", comment: "Details in your public heading.")
      }
    }
  }

  private func detail(_ words: String) -> some View {
    Text(verbatim: words).typeStyle(.meta).foregroundStyle(.mutedForeground)
  }

  private func publish() {
    let input = PeopleSchema.PagePublicationInput(
      birthMonth: asksMonth ? month : nil,
      birthYear: !asksMonth && page.ageNeeded == .birthYear ? Int(year) : nil,
      language: .init(rawValue: OnboardingAPI.language) ?? .en)
    writesYear = false
    refused = nil
    request.visit.run {
      await store.publish(input)
    } then: { issue in
      if case .refused(let ids, _) = issue {
        request.switches.refuse(ids)
        refused = switchIDs.first(where: ids.contains)
      }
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

  private var rules: AttributedString {
    let sentence = String(
      localized: "Something on it breaks <rules>our rules</rules>.", table: "People",
      comment:
        "Why Zoonk took somebody's page down. <rules></rules> links to what a page can't have.")
    guard let open = sentence.range(of: "<rules>"), let close = sentence.range(of: "</rules>"),
      open.upperBound <= close.lowerBound
    else { return AttributedString(sentence) }
    var link = AttributedString(sentence[open.upperBound..<close.lowerBound])
    link.link = AccountLinks.pageRules
    link.underlineStyle = .softLink
    link.foregroundColor = Color(.foreground)
    return AttributedString(sentence[..<open.lowerBound]) + link
      + AttributedString(sentence[close.upperBound...])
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
      Text(rules)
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

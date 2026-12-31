import SwiftUI

struct PersonScreen: View {
  @Environment(PeopleStore.self) private var store
  @Environment(SessionStore.self) private var session
  let name: String
  let tab: PersonTab?
  var body: some View {
    if session.account?.user.username?.lowercased() == name.lowercased() {
      OwnPageScreen(tab: tab ?? .experience, step: nil)
    } else {
      let page = store.person(name)
      Group {
        switch page.state {
        case .loaded(let person):
          if session.account?.user.username?.lowercased() == person.username.lowercased() {
            OwnPageScreen(tab: tab ?? .experience, step: nil)
          } else {
            VisitorPage(person: person, tab: tab)
          }
        case .failed(.notFound), .empty: MissingPerson(name: name)
        case .failed: BrandPageFailure { await page.refresh() }
        default: PageLoading()
        }
      }.loads(page).barTitleAfterHero(page.value?.name ?? "").id(session.authenticatedSession)
    }
  }
}

private struct VisitorPage: View {
  @Environment(AppRouter.self) private var router
  @Environment(PeopleStore.self) private var store
  @Environment(SessionStore.self) private var session
  @State private var selected: PersonTab
  @State private var following = VisitRequest<Bool>()
  @State private var blocking = VisitRequest<Bool>()
  @State private var confirms = false
  @State private var reporting = false
  @State private var skill: PeopleStore.Item?
  let person: Person
  init(person: Person, tab: PersonTab?) {
    self.person = person
    _selected = State(initialValue: tab ?? .experience)
  }
  private var tabs: [PersonTab] {
    PersonTab.allCases.filter { item in
      switch item {
      case .experience: !person.experience.isEmpty
      case .skills: !person.skills.isEmpty
      case .projects: !person.projects.isEmpty
      case .interests: !person.interests.isEmpty
      }
    }
  }
  private var tab: PersonTab { tabs.contains(selected) ? selected : tabs.first ?? .experience }
  private var name: String { person.username }
  private var tie: Resource<PeopleSchema.PersonTie> { store.tie(name) }
  var body: some View {
    ProfileColumns(canSplit: !tabs.isEmpty) {
      Section {
        PersonHeader(
          name: person.name, verified: person.isVerified, photo: person.photoUrl,
          headline: person.now?.value1,
          line: person.line, place: person.place, belt: person.belt?.value1,
          links: person.links.map(\.url), site: person.addresses.site?.value1)
        if tabs.count > 1 {
          ProfileTabs(name: person.name, tab: Binding(get: { tab }, set: { selected = $0 })) {
            ForEach(tabs, id: \.self) { item in item.title.tag(item) }
          }
        }
        if blocking.outcome == false || following.outcome == false { PageIssueNote(issue: .failed) }
        if tie.lastReadFailed { MoreFailure { await tie.refresh() } }
      }.sectionSpacing(tabs.count > 1 ? 20 : 0)
    } details: {
      Section { rows }
    }
    .loads(tie, refreshable: false)
    .toolbar { actions }
    .presentsSheet(isPresented: $reporting) { PersonReport(name: person.name, username: name) }
    .presentsSheet(item: $skill) { item in
      NavigationStack { PersonSkillScreen(item: item, asSheet: true) }
    }
    .alert(
      Text("Block \(person.name)?", tableName: "People", comment: "Confirm blocking this person."),
      isPresented: $confirms
    ) {
      Button(role: .destructive) {
        blocking.run { await store.block(name, on: true) }
      } label: {
        Text("Block", tableName: "People", comment: "Hide each person from the other.")
      }
      Button(role: .cancel) {}
    } message: {
      Text(
        "You won’t see each other on Zoonk. We don’t tell them.", tableName: "People",
        comment: "What blocking someone does.")
    }
    .onVisitEnd {
      following.leave()
      blocking.leave()
    }
  }

  @ToolbarContentBuilder private var actions: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      if session.state.isSignedOut || tie.value?.isOwn == false {
        let on = tie.value?.following == true
        Button {
          if session.state.isSignedOut {
            router.present(.signIn)
          } else {
            following.run { await store.follow(name, on: !on) }
          }
        } label: {
          Label {
            if on {
              Text("Following", tableName: "People", comment: "Stop following this person.")
            } else {
              Text("Follow", tableName: "People", comment: "Follow this person.")
            }
          } icon: {
            Image(systemName: on ? "checkmark" : "plus")
          }
        }.disabled(following.isRunning)
      }
    }
    ToolbarItem(placement: .topBarTrailing) {
      Menu {
        if let url = URL(string: person.addresses.page.value1.url) {
          ShareLink(item: url, subject: Text(verbatim: person.name))
        }
        Button {
          reporting = true
        } label: {
          Text("Report", tableName: "People", comment: "Report a page to staff.")
        }
        if !session.state.isSignedOut {
          Button(role: .destructive) {
            confirms = true
          } label: {
            Text("Block", tableName: "People")
          }
        }
      } label: {
        Label {
          Text("More", tableName: "People")
        } icon: {
          Image(systemName: "ellipsis")
        }
      }
    }
  }

  private func places(_ places: [PeopleSchema.ProfilePlace]) -> some View {
    ForEach(places, id: \.roles.first?.id) { place in
      PlaceRows(name: place.name, brand: place.brand?.value1, school: place.kind == .school) {
        ForEach(place.roles, id: \.id) { role in
          PersonRole(role, start: role.started?.value1.year, end: role.ended?.value1.year) {
            picture in
            if let picture { router.open(.personProject(.init(name: name, id: picture))) }
          }
        }
      }
    }
  }

  @ViewBuilder private var rows: some View {
    switch tab {
    case .experience:
      let schools = person.experience.filter { $0.kind == .school }
      places(person.experience.filter { $0.kind != .school })
      if !schools.isEmpty { EducationTitle() }
      places(schools)
    case .projects:
      ForEach(person.projects, id: \.id) { project in
        PageLink(route: .personProject(.init(name: name, id: project.id))) {
          ProjectTile(title: project.title, line: project.line, url: project.imageUrl)
        }.listRowSeparator(.hidden)
      }
    case .skills:
      ForEach(person.skills, id: \.id) { value in
        Button {
          skill = .init(name: name, id: value.id)
        } label: {
          HStack {
            PersonSkillLabel(value)
            SkillWork(pictures: value.pictures, brands: value.brands)
          }.disclosureChevron()
        }.tint(.primary)
      }
    case .interests:
      ForEach(person.interests, id: \.id) { item in
        let label = InterestLabel(verb: item.verb.rawValue, title: item.title, line: item.line)
        if let product = item.product {
          PageLink(route: .product(slug: product.slug, brandSlug: product.brandSlug)) { label }
        } else {
          label
        }
      }
    }
  }
}

private struct MissingPerson: View {
  @Environment(PeopleStore.self) private var store
  @Environment(SessionStore.self) private var session
  @State private var request = VisitRequest<Bool>()
  let name: String
  var body: some View {
    Group {
      if let person = store.blocked.value?.people.first(where: { $0.username == name }) {
        StateMessage {
          Label {
            Text(
              "You blocked \(person.name)", tableName: "People", comment: "You blocked this person."
            )
          } icon: {
            Image(systemName: "person.slash")
          }
        } description: {
          if request.outcome == false { PageIssueNote(issue: .failed) }
        }
        .bottomBar {
          BusyButton(isBusy: request.isRunning) {
            request.run { await store.block(name, on: false) }
          } label: {
            Text("Undo", tableName: "People", comment: "Unblock this person.")
          }.buttonStyle(.mainAction)
        }
      } else if !session.state.isSignedOut && store.blocked.state == .loading {
        PageLoading()
      } else {
        NotFoundView()
      }
    }.loads(store.blocked).onVisitEnd { request.leave() }
  }
}

struct BlockedPeopleSection: View {
  @Environment(PeopleStore.self) private var store
  @State private var request = VisitRequest<Bool>()
  var body: some View {
    Section {
      if let blocked = store.blocked.value?.people, !blocked.isEmpty {
        ForEach(blocked, id: \.username) { person in
          HStack {
            AccountAvatar(name: person.name, image: person.photoUrl, size: 36).accessibilityHidden(
              true)
            Text(verbatim: person.name)
            Spacer()
            Button {
              request.run { await store.block(person.username, on: false) }
            } label: {
              Text("Unblock", tableName: "People", comment: "Remove from the blocked list.")
            }.buttonStyle(.outline).disabled(request.isRunning)
          }
        }
        if request.outcome == false { PageIssueNote(issue: .failed) }
      }
      if store.blocked.lastReadFailed { MoreFailure { await store.blocked.refresh() } }
    } header: {
      if store.blocked.value?.people.isEmpty == false {
        SectionTitle(
          Text("Blocked people", tableName: "People", comment: "People you have blocked."))
      }
    }.loads(store.blocked, refreshable: false).onVisitEnd { request.leave() }
  }
}

struct PersonReport: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(PeopleStore.self) private var store
  @State private var request = VisitRequest<Bool>()
  @State private var reason: PeopleSchema.ReportInput.ReasonPayload?
  @State private var words = ""
  let name: String
  let username: String
  var project: String?
  var body: some View {
    NavigationStack {
      Form {
        Picker(selection: $reason) {
          Text("Pretending to be someone", tableName: "People", comment: "Report impersonation.")
            .tag(Optional(PeopleSchema.ReportInput.ReasonPayload.impersonation))
          Text("Offensive", tableName: "People", comment: "Report something offensive.").tag(
            Optional(PeopleSchema.ReportInput.ReasonPayload.offensive))
          Text("Spam", tableName: "People", comment: "Report spam.").tag(
            Optional(PeopleSchema.ReportInput.ReasonPayload.spam))
          Text(
            "Something else", tableName: "People", comment: "A different reason to report a page."
          ).tag(Optional(PeopleSchema.ReportInput.ReasonPayload.other))
        } label: {
          Text("Reason", tableName: "People", comment: "Why you are reporting this.")
        }.pickerStyle(.inline)
        if reason == .other {
          PageField(
            title: Text("What’s wrong", tableName: "People", comment: "What should staff check?"),
            value: $words, limit: 1000, long: true)
        }
        if request.outcome == false { PageIssueNote(issue: .failed) }
        if request.outcome == true {
          Text("Thanks. We’ll take a look.", tableName: "People", comment: "Your report arrived.")
        }
      }.disabled(request.isRunning || request.outcome == true)
        .navigationTitle(
          Text("Report \(name)", tableName: "People", comment: "Report a person or a project.")
        )
        .toolbarTitleDisplayMode(.inline).sheetClose { dismiss() }
        .bottomBar {
          if request.outcome != true {
            BusyButton(isBusy: request.isRunning) {
              guard let reason else { return }
              request.run {
                await store.report(
                  username, project: project,
                  body: .init(reason: reason, words: reason == .other ? words.pageWords : nil))
              }
            } label: {
              Text("Report", tableName: "People")
            }.buttonStyle(.mainAction).disabled(
              reason == nil
                || reason == .other && (words.pageWords.isEmpty || words.utf16.count > 1000))
          }
        }
    }.onVisitEnd { request.leave() }
  }
}

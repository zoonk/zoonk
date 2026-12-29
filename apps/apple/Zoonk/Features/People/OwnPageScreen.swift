import SwiftUI

struct OwnPageScreen: View {
  @Environment(PeopleStore.self) private var store
  @Environment(SessionStore.self) private var session
  let tab: PersonTab
  let step: PageStep?
  var skill: String?

  var body: some View {
    Group {
      if let page = store.page {
        OwnPageView(page: page, tab: tab, step: step, skill: skill)
      } else {
        switch store.own.state {
        case .failed, .empty: BrandPageFailure { await store.own.refresh() }
        default: PageLoading()
        }
      }
    }.loads(store.own).id(session.authenticatedSession).barTitleAfterHero(
      store.own.value?.name ?? "")
  }
}

extension OwnPage {
  var unbegun: Bool {
    state == ._private && contact == nil && line == nil && place == nil && links.isEmpty
      && experience.isEmpty && interests.isEmpty && projects.isEmpty && photoState != .shown
      && !skills.contains { $0.isTyped || $0.isShown }
  }
  var hasName: Bool { !name.pageWords.isEmpty }
  /// Somebody who left before the end of signing up has no name or no username.
  var isSignedUp: Bool { username != nil && hasName }
  var roles: [PeopleSchema.OwnRole] { experience.flatMap(\.roles) }

  /// `now` without a job they hid, for what they hold up to somebody else.
  var shownNow: PeopleSchema.ProfileHeadline? {
    let current = experience.flatMap { place in
      place.roles.filter { $0.isCurrent && $0.isShown }.map { (place: place, role: $0) }
    }
    return (current.first { $0.place.kind == .work } ?? current.first).map { place, role in
      .init(
        brand: place.brand.map { .init(value1: $0.value1) }, placeName: place.name,
        title: role.title)
    }
  }

  func rolePlace(_ id: String) -> PeopleSchema.OwnPlace? {
    experience.first { place in place.roles.contains { $0.id == id } }
  }

  func rows(_ tab: PersonTab) -> [PageRow] {
    switch tab {
    case .experience:
      roles.map {
        PageRow(
          id: $0.id, title: $0.title, detail: rolePlace($0.id)?.name, shown: $0.isShown,
          section: .roles)
      }
    case .projects:
      projects.map { PageRow(id: $0.id, title: $0.title, shown: $0.isShown, section: .projects) }
    case .skills:
      skills.map {
        let facts = $0.skillFacts
        return PageRow(
          id: $0.id, title: personSkillName($0.name, $0.targetLanguage),
          detail: facts.isEmpty ? nil : facts.joinedFacts(),
          shown: $0.isShown, section: .skills)
      }
    case .interests:
      interests.map {
        PageRow(id: $0.id, title: $0.title, detail: $0.line, shown: $0.isShown, section: .interests)
      }
    }
  }
}

struct PageRow: Identifiable {
  let id: String
  let title: String
  var detail: String?
  let shown: Bool
  let section: VisibilitySection
}

private struct OwnPageView: View {
  @Environment(PeopleStore.self) private var store
  @Environment(AppRouter.self) private var router
  @State private var tab: PersonTab
  @State private var form: PageForm?
  @State private var confirmPrivate = false
  @State private var share = false
  @State private var justPublished = false
  @State private var review = VisitRequest<Bool>()
  @State private var reading = VisitRequest<Bool>()
  @State private var request = VisitRequest<PageIssue>()
  @State private var switches = PageSwitches()
  let page: OwnPage

  init(page: OwnPage, tab: PersonTab, step: PageStep?, skill: String?) {
    self.page = page
    _tab = State(initialValue: tab)
    let opened: PageForm? =
      switch step {
      case .photo: .photo
      case .line: .details
      case .work: .job(nil)
      case .publish where page.state == ._private: .publish
      default: nil
      }
    _form = State(
      initialValue: page.skills.first { $0.id == skill }.map { .skill($0.id) } ?? opened)
  }

  var body: some View {
    ProfileColumns {
      Section {
        if page.state == .removed { RemovedPage(page: page) }
        PersonHeader(
          name: page.name, photo: page.photoState == .needsUpload ? nil : page.photoUrl,
          headline: page.now?.value1, line: page.line, place: page.showsPlace ? page.place : nil,
          belt: page.showsBelt ? page.belt?.value1 : nil,
          links: page.links.filter(\.isShown).map(\.url), own: page
        ) { form = $0 }
        ProfileTabs(name: page.name, tab: $tab) {
          ForEach(PersonTab.allCases, id: \.self) { item in item.title.tag(item) }
        }.rowInsets(.top, 24)
      }.sectionSpacing(20)
    } details: {
      if page.cvGenerationId != nil && reading.outcome != false {
        Section {
          ProgressView {
            Text("Reading your CV…", tableName: "People", comment: "Your document is being read.")
          }
          .frame(maxWidth: .infinity).listRowSeparator(.hidden)
        }
      } else {
        if reading.outcome == false {
          Text(
            "We couldn’t find your jobs in that file. Try another one, or add them here.",
            tableName: "People", comment: "No jobs were found in the file."
          ).foregroundStyle(.destructiveText)
        }
        if let issue = request.outcome { PageIssueNote(issue: issue) }
        rows
      }
    }
    .toolbar { actions }
    .bottomBar {
      if page.state == .removed {
        ReviewButton(request: review, asked: page.isReviewAsked || review.outcome == true)
      } else if page.state == ._private && page.cvGenerationId == nil {
        Button {
          form = page.unbegun ? .cv : .publish
        } label: {
          if page.unbegun {
            Text("Add your CV", tableName: "People", comment: "Fill your page from a document.")
          } else {
            Text("Publish", tableName: "People", comment: "Review what will be public.")
          }
        }.buttonStyle(.mainAction).disabled(request.isRunning)
      }
    }
    .presentsSheet(
      item: $form,
      onDismiss: {
        if justPublished {
          justPublished = false
          share = true
        }
      }
    ) { selection in
      PageEditor(form: selection) { justPublished = true }
    }
    .presentsCover(isPresented: $share) {
      PageShare()
    }
    .alert(
      Text("Make your page private?", tableName: "People", comment: "Confirm unpublishing."),
      isPresented: $confirmPrivate
    ) {
      Button(role: .destructive) {
        save(.unpublish)
      } label: {
        Text("Make it private", tableName: "People", comment: "Stop sharing your page.")
      }
      Button(role: .cancel) {}
    } message: {
      Text(
        "Nobody else will see it. Everything on it stays here for you.", tableName: "People",
        comment: "Making a page private keeps all your work.")
    }
    .task(id: page.roles.contains(where: \.isFindingBrand)) {
      while store.own.value?.roles.contains(where: \.isFindingBrand) == true {
        do { try await Task.sleep(for: .seconds(4)) } catch { return }
        await store.own.refresh()
        if store.own.lastReadFailed { return }
      }
    }
    .onChange(of: page.cvGenerationId, initial: true) { _, id in
      if let id { reading.run { await store.followCV(id) } }
    }
    .onVisitEnd {
      reading.leave()
      review.leave()
      request.leave()
      switches.leave()
    }
  }

  @ToolbarContentBuilder private var actions: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      Button {
        form = .details
      } label: {
        Label {
          Text("Edit", tableName: "People", comment: "Edit your page.")
        } icon: {
          Image(systemName: "pencil")
        }
      }
    }
    if page.state == ._public {
      ToolbarItem(placement: .topBarTrailing) {
        Button {
          share = true
        } label: {
          Label {
            Text("Share", tableName: "People", comment: "Show your page code.")
          } icon: {
            Image(systemName: "square.and.arrow.up")
          }
        }
      }
    }
    ToolbarItem(placement: .topBarTrailing) {
      Menu {
        Button {
          form = .cv
        } label: {
          Text("Add your CV", tableName: "People")
        }.disabled(page.cvGenerationId != nil)
        if tab != .experience && page.rows(tab).count > 1 {
          Button {
            form = .order(tab)
          } label: {
            Text("Change the order", tableName: "People", comment: "Reorder this list.")
          }
        }
        Button {
          router.present(.account(.profile))
        } label: {
          Text(
            "Name and username", tableName: "People",
            comment: "Edit your account name and username.")
        }
        if page.state == ._public {
          Button {
            form = .publish
          } label: {
            Text(
              "What people see", tableName: "People",
              comment: "Choose what's visible on a published page.")
          }
          Button(role: .destructive) {
            confirmPrivate = true
          } label: {
            Text("Make it private", tableName: "People")
          }
        }
      } label: {
        Label {
          Text("More", tableName: "People", comment: "[other-options] More page actions.")
        } icon: {
          Image(systemName: "ellipsis")
        }
      }
    }
  }

  @ViewBuilder private var rows: some View {
    Section {
      switch tab {
      case .experience:
        ForEach(page.experience, id: \.roles.first?.id) { place in
          PlaceRows(name: place.name, brand: place.brand?.value1, school: place.kind == .school) {
            ForEach(place.roles, id: \.id) { role in
              PersonRole(
                role, start: role.started?.value1.year, end: role.ended?.value1.year,
                shown: role.isShown
              ) { picture in
                if let picture {
                  router.open(.ownProject(picture))
                } else {
                  form = place.kind == .school ? .school(role.id) : .job(role.id)
                }
              }
            }
          }
        }
        if page.experience.isEmpty {
          add(
            .job(nil), "briefcase",
            Text("Add your work", tableName: "People"))
          add(
            .school(nil), "graduationcap",
            Text("Add a school", tableName: "People", comment: "Add education."))
        } else {
          add(
            .job(nil), "plus",
            Text(
              "Add a job or school", tableName: "People",
              comment: "Add another place to your experience."))
        }
      case .projects:
        ForEach(page.projects, id: \.id) { project in
          VStack(alignment: .leading, spacing: 12) {
            if let image = project.imageUrl {
              Button {
                router.open(.ownProject(project.id))
              } label: {
                ProjectImage(url: image).aspectRatio(3 / 2, contentMode: .fit)
              }.buttonStyle(.plain).accessibilityLabel(Text(verbatim: project.title))
            }
            editable(.projects, project.id, project.isShown, project.title) {
              router.open(.ownProject(project.id))
            } label: {
              ProjectTile(title: project.title, line: project.line, url: nil)
            }
          }.listRowSeparator(.hidden)
        }
        let title = Text("Add a project", tableName: "People", comment: "Add something you made.")
        if page.projects.isEmpty {
          StateMessage {
            Label {
              Text(
                "Something you made or did", tableName: "People",
                comment: "A project on an empty page.")
            } icon: {
              Image(systemName: "photo")
            }
          } description: {
            Text(
              "A photo and a sentence are enough.", tableName: "People",
              comment: "How to describe a project.")
          } actions: {
            addButton(.project(nil), title)
          }.listRowSeparator(.hidden)
        } else {
          addButton(.project(nil), title).listRowSeparator(.hidden)
        }
      case .skills:
        ForEach(page.skills, id: \.id) { skill in
          let name = personSkillName(skill.name, skill.targetLanguage)
          editable(.skills, skill.id, skill.isShown, name) {
            form = .skill(skill.id)
          } label: {
            PersonSkillLabel(skill)
          }
        }
        add(
          .skill(nil), "plus",
          Text("Add a skill", tableName: "People", comment: "Add something you can do."))
      case .interests:
        ForEach(page.interests, id: \.id) { item in
          editable(.interests, item.id, item.isShown, item.title) {
            form = .interest(item.id)
          } label: {
            InterestLabel(verb: item.verb.rawValue, title: item.title, line: item.line)
          }
        }
        let title = Text("Add an interest", tableName: "People", comment: "Add something you like.")
        if page.interests.isEmpty {
          StateMessage {
            Label {
              Text(
                "What you like to read, watch and do", tableName: "People",
                comment: "An empty list of interests.")
            } icon: {
              Image(systemName: "heart")
            }
          } actions: {
            addButton(.interest(nil), title)
          }.listRowSeparator(.hidden)
        } else {
          add(.interest(nil), "plus", title)
        }
      }
    } header: {
      if (tab == .skills || tab == .interests) && !page.rows(tab).isEmpty {
        Text("On your page", tableName: "People", comment: "Items visitors will see.").frame(
          maxWidth: .infinity, alignment: .trailing)
      }
    }
  }

  private func save(_ edit: PageEdit) { request.run { await store.save(edit) } }

  private func editable<Content: View>(
    _ section: VisibilitySection, _ id: String, _ shown: Bool, _ name: String,
    action: @escaping () -> Void,
    @ViewBuilder label: () -> Content
  ) -> some View {
    let row = PageRow(id: id, title: name, shown: shown, section: section)
    return VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: section == .projects ? .top : .center, spacing: 12) {
        Button(action: action) {
          label().foregroundStyle(shown ? Color(.foreground) : Color.mutedForeground).contentShape(
            .rect)
        }.buttonStyle(.plain)
        Toggle(
          isOn: Binding(get: { shown }, set: { switches.move(id, row.showing($0), in: store) })
        ) { Text(verbatim: name) }.labelsHidden()
      }
      if let issue = switches.issue(id) { PageIssueNote(issue: issue) }
    }
  }

  private func addButton(_ next: PageForm, _ title: Text) -> some View {
    Button {
      form = next
    } label: {
      Label {
        title
      } icon: {
        Image(systemName: "plus")
      }
    }.buttonStyle(.outline)
  }

  private func add(_ next: PageForm, _ icon: String, _ title: Text) -> some View {
    Button {
      form = next
    } label: {
      HStack(spacing: 16) {
        if icon != "plus" {
          Image(systemName: icon)
            .typeStyle(.sheetTitle)
            .foregroundStyle(.mutedForeground)
            .frame(width: 48, height: 48)
            .overlay {
              RoundedRectangle(cornerRadius: Radius.lg)
                .strokeBorder(.input, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
            }.accessibilityHidden(true)
          title.typeStyle(.reading.weight(.semibold))
          Spacer()
          Image(systemName: "plus").foregroundStyle(.mutedForeground).accessibilityHidden(true)
        } else {
          Image(systemName: "plus").foregroundStyle(.mutedForeground).accessibilityHidden(true)
          title.typeStyle(.rowTitle)
          Spacer()
        }
      }.frame(minHeight: minimumRowHeight)
    }.foregroundStyle(.primary).listRowSeparator(.hidden)
  }
}

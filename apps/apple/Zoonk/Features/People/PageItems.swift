import PhotosUI
import SwiftUI

private struct Picks: View {
  let title: Text
  let rows: [PageRow]
  @Binding var selection: Set<String>
  var body: some View {
    if !rows.isEmpty {
      Section {
        ForEach(rows) { row in
          Toggle(
            isOn: Binding(
              get: { selection.contains(row.id) },
              set: { on in
                if on { selection.insert(row.id) } else { selection.remove(row.id) }
              })
          ) {
            Text(verbatim: row.title)
            if let detail = row.detail { Text(verbatim: detail) }
          }
        }
      } header: {
        title
      }
    }
  }
}

struct ProjectEditor: View {
  @Environment(PeopleStore.self) private var store
  @State private var request = PageSave()
  @State private var title: String
  @State private var line: String
  @State private var about: String
  @State private var url: String
  @State private var role: String?
  @State private var skills: Set<String>
  @State private var id: String
  @State private var photo: PhotosPickerItem?
  @State private var preview: Data?
  let page: OwnPage
  private var item: PeopleSchema.OwnProject? { page.projects.first { $0.id == id } }
  init(page: OwnPage, id: String?) {
    self.page = page
    let item = page.projects.first { $0.id == id }
    _id = State(initialValue: id ?? UUID().uuidString.lowercased())
    _title = State(initialValue: item?.title ?? "")
    _line = State(initialValue: item?.line ?? "")
    _about = State(initialValue: item?.about ?? "")
    _url = State(initialValue: item?.url ?? "")
    _role = State(initialValue: item?.roleId)
    _skills = State(initialValue: Set(item?.skillIds ?? []))
  }
  private var ready: Bool {
    !title.pageWords.isEmpty && title.utf16.count <= 100 && line.utf16.count <= 200
      && about.utf16.count <= 2000 && (url.pageWords.isEmpty || url.pageURL != nil)
      && (photo == nil || preview != nil)
  }
  var body: some View {
    PageFields(
      title: item == nil
        ? Text("Add a project", tableName: "People")
        : Text("Edit project", tableName: "People", comment: "Update a project."), request: request,
      ready: ready, removal: item.map { .removeProject($0.id) }, save: save
    ) {
      Section {
        if let preview, let image = UIImage(data: preview) {
          Image(uiImage: image).resizable().scaledToFit()
        } else if let image = item?.imageUrl {
          ProjectImage(url: image).aspectRatio(3 / 2, contentMode: .fit)
        }
        PhotosPicker(selection: $photo, matching: .images) {
          Text("Choose a picture", tableName: "People", comment: "A picture of the project.")
        }
        .task(id: photo) {
          preview = nil
          if let photo {
            let data = await photo.pagePicture()
            guard !Task.isCancelled else { return }
            if let data {
              preview = data
            } else {
              self.photo = nil
              request.visit.outcome = .picture
            }
          }
        }
        if photo != nil || item?.imageUrl != nil {
          Button(role: .destructive) {
            if photo != nil {
              photo = nil
              preview = nil
            } else {
              request.run { await store.save(.removePicture(id)) }
            }
          } label: {
            Text(
              "Remove picture", tableName: "People", comment: "Remove the picture from a project.")
          }
        }
      }
      PageField(
        title: Text("Title", tableName: "People"), value: $title, limit: 100, issue: request.issue)
      PageField(
        title: Text("In one line", tableName: "People", comment: "Short project summary."),
        value: $line, limit: 200, issue: request.issue)
      PageField(
        title: Text("More about it", tableName: "People"), value: $about, limit: 2000,
        issue: request.issue, long: true)
      PageField(
        title: Text("Link", tableName: "People"), value: $url, limit: 500, issue: request.issue
      ).keyboardType(.URL).autocorrectionDisabled().textInputAutocapitalization(.never)
      if !page.roles.isEmpty {
        Picker(selection: $role) {
          Text("On my own", tableName: "People", comment: "A project made independently.").tag(
            String?.none)
          ForEach(page.rows(.experience)) { row in
            Text(verbatim: [row.title, row.detail].compactMap { $0 }.joined(separator: ", ")).tag(
              Optional(row.id))
          }
        } label: {
          Text("Made at", tableName: "People", comment: "Job or school where the project was made.")
        }
      }
      Picks(
        title: Text("Skills in it", tableName: "People", comment: "Skills used on this project."),
        rows: page.rows(.skills), selection: $skills)
      if let item { PageSwitch(item.id, shown: item.isShown, section: .projects, request: request) }
    }
  }

  private func save() async -> PageIssue? {
    let ids = page.skills.map(\.id).filter(skills.contains)
    let edit: PageEdit =
      item == nil
      ? .addProject(
        .init(
          about: about.pageWords, line: line.pageWords, roleId: role, skillIds: ids,
          title: title.pageWords, url: url.pageURL, id: id))
      : .saveProject(
        id,
        .init(
          about: about.pageWords, line: line.pageWords, roleId: role, skillIds: ids,
          title: title.pageWords, url: url.pageURL))
    if let issue = await store.save(edit) { return issue }
    guard let preview, !Task.isCancelled else { return nil }
    let issue = await store.picture(preview, project: id)
    if issue == .picture { photo = nil }
    return issue
  }
}

struct SkillEditor: View {
  @Environment(PeopleStore.self) private var store
  @State private var request = PageSave()
  @State private var title: String
  @State private var projects: Set<String>
  @State private var roles: Set<String>
  @State private var rowID = UUID().uuidString.lowercased()
  let page: OwnPage
  let id: String?
  private var skill: PeopleSchema.OwnSkill? { page.skills.first { $0.id == id } }
  private var typed: Bool { skill?.isTyped ?? true }
  init(page: OwnPage, id: String?) {
    self.page = page
    self.id = id
    let skill = page.skills.first { $0.id == id }
    _title = State(initialValue: personSkillName(skill?.name, skill?.targetLanguage))
    _projects = State(initialValue: Set(skill?.projectIds ?? []))
    _roles = State(initialValue: Set(skill?.roleIds ?? []))
  }
  var body: some View {
    PageFields(
      title: heading, request: request,
      ready: !typed || (!title.pageWords.isEmpty && title.utf16.count <= 80),
      removal: typed ? id.map(PageEdit.removeSkill) : nil, save: save
    ) {
      if typed {
        PageField(
          title: Text("What you can do", tableName: "People", comment: "The skill you’re adding."),
          value: $title, limit: 80, issue: request.issue)
      }
      Picks(
        title: Text(
          "Projects you used it in", tableName: "People", comment: "Projects that show a skill."),
        rows: page.rows(.projects), selection: $projects)
      Picks(
        title: Text(
          "Where you used it", tableName: "People", comment: "Jobs and schools that show a skill."),
        rows: page.rows(.experience), selection: $roles)
      if let skill {
        PageSwitch(skill.id, shown: skill.isShown, section: .skills, request: request)
      }
    }
  }
  private var heading: Text {
    if !typed { return Text(verbatim: title) }
    return id == nil
      ? Text("Add a skill", tableName: "People")
      : Text("Edit skill", tableName: "People", comment: "Update a skill.")
  }
  private func save() async -> PageIssue? {
    let projectIDs = page.projects.map(\.id).filter(projects.contains)
    let roleIDs = page.roles.map(\.id).filter(roles.contains)
    if let id {
      return await store.save(
        .saveSkill(
          id, .init(projectIds: projectIDs, roleIds: roleIDs, name: typed ? title.pageWords : nil)))
    }
    return await store.save(
      .addSkill(.init(projectIds: projectIDs, roleIds: roleIDs, id: rowID, name: title.pageWords)))
  }
}

struct InterestEditor: View {
  @Environment(PeopleStore.self) private var store
  @Environment(CourseCatalogStore.self) private var catalog
  @State private var request = PageSave()
  @State private var title: String
  @State private var line: String
  @State private var verb: InterestKind
  @State private var productID: String?
  @State private var rowID = UUID().uuidString.lowercased()
  let page: OwnPage
  let id: String?
  private var item: PeopleSchema.OwnInterest? { page.interests.first { $0.id == id } }
  init(page: OwnPage, id: String?) {
    self.page = page
    self.id = id
    let item = page.interests.first { $0.id == id }
    _title = State(initialValue: item?.title ?? "")
    _line = State(initialValue: item?.line ?? "")
    _verb = State(initialValue: item.flatMap { InterestKind(rawValue: $0.verb.rawValue) } ?? .read)
    _productID = State(initialValue: item?.productId)
  }

  var body: some View {
    PageFields(
      title: id == nil
        ? Text("Add an interest", tableName: "People")
        : Text("Edit interest", tableName: "People", comment: "Update an interest."),
      request: request,
      ready: !title.pageWords.isEmpty && title.utf16.count <= 100 && line.utf16.count <= 100,
      removal: id.map(PageEdit.removeInterest), save: save
    ) {
      Picker(selection: $verb) {
        ForEach(InterestKind.allCases, id: \.self) { kind in
          Label {
            kind.title
          } icon: {
            Image(systemName: kind.icon)
          }.tag(kind)
        }
      } label: {
        Text("Interest", tableName: "People", comment: "What you do with it.")
      }
      PageField(
        title: Text("Name", tableName: "People", comment: "[item-name] Name of an interest."),
        value: Binding(
          get: { title },
          set: {
            title = $0
            productID = nil
          }), limit: 100, issue: request.issue)
      if verb == .use, productID == nil, let matches = catalog.search(query: title.pageWords) {
        Section {
          ForEach(matches.value?.companies.filter { $0.productSlug != nil } ?? []) { match in
            Button {
              title = match.name
              line = match.brandName ?? ""
              productID = match.itemID
            } label: {
              LabeledContent {
                Text(verbatim: match.brandName ?? "")
              } label: {
                Text(verbatim: match.name)
              }
            }
          }
        }.task(id: title.pageWords) {
          do { try await Task.sleep(for: .milliseconds(250)) } catch { return }
          await matches.load()
        }
      }
      PageField(
        title: Text(
          "Who it’s by", tableName: "People", comment: "The creator of something you like."),
        value: $line, limit: 100, issue: request.issue)
      if let item {
        PageSwitch(item.id, shown: item.isShown, section: .interests, request: request)
        if let product = item.product, item.isShown {
          Toggle(
            isOn: Binding(
              get: { item.isOnProductPage },
              set: { value in
                request.run {
                  await store.save(
                    .visibility(
                      .init(id: item.id, isOnProductPage: value, isShown: true, section: .interests)
                    ))
                }
              })
          ) {
            Text(
              "On \(product.name)’s page", tableName: "People",
              comment: "Show that you use a product.")
          }
        }
      } else if let suggestions = store.suggestions.value, !suggestions.isEmpty {
        Section {
          ForEach(suggestions, id: \.self) { item in
            Button {
              title = item.title
              verb = InterestKind(rawValue: item.verb.rawValue) ?? verb
              productID = nil
              line = ""
            } label: {
              HStack {
                InterestLabel(verb: item.verb.rawValue, title: item.title, line: nil)
                if item.isOnPage { Image(systemName: "checkmark") }
              }
            }.disabled(item.isOnPage)
          }
        } header: {
          Text(
            "From what you told Zoonk", tableName: "People",
            comment: "Personal suggestions for interests.")
        }
      }
    }.loads(id == nil ? [store.suggestions] : [], refreshable: false)
  }
  private func save() async -> PageIssue? {
    let product = verb == .use ? productID : nil
    if let id, let value = PeopleSchema.PageInterestInput.VerbPayload(rawValue: verb.rawValue) {
      return await store.save(
        .saveInterest(
          id, .init(line: line.pageWords, productId: product, title: title.pageWords, verb: value)))
    }
    guard let value = PeopleSchema.NewPageInterest.VerbPayload(rawValue: verb.rawValue) else {
      return .failed
    }
    return await store.save(
      .addInterest(
        .init(
          line: line.pageWords, productId: product, title: title.pageWords, verb: value, id: rowID))
    )
  }
}

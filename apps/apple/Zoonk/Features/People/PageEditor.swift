import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct PageIssueNote: View {
  let issue: PageIssue
  var body: some View {
    message.typeStyle(.body).foregroundStyle(.destructiveText).fixedSize(
      horizontal: false, vertical: true)
  }
  @ViewBuilder private var message: some View {
    switch issue {
    case .refused:
      Text(
        "Those words can’t go on a public page. Try different ones.", tableName: "People",
        comment: "Some words in this edit can’t be public.")
    case .limited:
      Text("Try again later.", tableName: "People", comment: "Too many requests for now.")
    case .full:
      Text("There’s no room for another one.", tableName: "People", comment: "This list is full.")
    case .picture:
      Text("Try a different picture.", tableName: "People", comment: "This image couldn’t be used.")
    case .expired:
      Text(
        "That code expired. Send a new one.", tableName: "People",
        comment: "Expired work email code.")
    case .wrongCode:
      Text("That code isn’t right.", tableName: "People", comment: "Incorrect work email code.")
    case .email:
      Text(
        "Use your work email.", tableName: "People",
        comment: "This email must belong to your workplace.")
    default: Text("Couldn’t save. Try again.", tableName: "People", comment: "An edit didn’t save.")
    }
  }
}

struct PageEditor: View {
  @State private var editing = false
  @Environment(PeopleStore.self) private var store
  let form: PageForm
  let published: () -> Void
  var body: some View {
    if let page = store.own.value {
      switch form {
      case .details: PageDetailsEditor(page: page)
      case .photo: PagePhoto(page: page)
      case .cv: PageFile()
      case .publish: PagePublication(page: page, published: published)
      case .job(let id): RoleEditor(page: page, school: false, id: id)
      case .school(let id): RoleEditor(page: page, school: true, id: id)
      case .skill(let id):
        if !editing, let skill = page.skills.first(where: { $0.id == id }), skill.test == nil {
          SkillTestOffer(skill: skill) { editing = true }
        } else {
          SkillEditor(page: page, id: id)
        }
      case .project(let id): ProjectEditor(page: page, id: id)
      case .interest(let id): InterestEditor(page: page, id: id)
      case .order(let tab): PageOrder(page: page, tab: tab)
      }
    }
  }
}

@Observable @MainActor final class PageSave {
  let visit = VisitRequest<PageIssue>()
  var issue: PageIssue? { visit.outcome }
  var busy: Bool { visit.isRunning }
  var refusedRows = Set<String>()

  func toggle(_ id: String?, work: @escaping @MainActor () async -> PageIssue?) {
    guard !busy else { return }
    if let id { refusedRows.remove(id) }
    visit.run(work) { issue in
      if let id, case .refused = issue {
        self.refusedRows.insert(id)
        self.visit.outcome = nil
      }
    }
  }

  func run(
    _ work: @escaping @MainActor () async -> PageIssue?, then: @escaping @MainActor () -> Void = {}
  ) {
    guard !busy else { return }
    visit.run(work) { issue in if issue == nil { then() } }
  }
}

struct PageFields<Content: View>: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(PeopleStore.self) private var store
  let title: Text
  let request: PageSave
  var ready = true
  var removal: PageEdit?
  let save: @MainActor () async -> PageIssue?
  @ViewBuilder let content: Content
  @State private var asksRemoval = false

  var body: some View {
    NavigationStack {
      ScrollViewReader { scroll in
        Form {
          content
          if let issue = request.issue { PageIssueNote(issue: issue).id("pageIssue") }
        }
        .onChange(of: request.issue) { _, issue in
          if issue != nil { scroll.scrollTo("pageIssue", anchor: .bottom) }
        }
      }.disabled(request.busy)
        .navigationTitle(title).toolbarTitleDisplayMode(.inline)
        .sheetClose(isDisabled: request.busy) { dismiss() }
        .interactiveDismissDisabled(request.busy)
        .toolbar {
          if removal != nil {
            ToolbarItem(placement: .topBarTrailing) {
              Menu {
                Button(role: .destructive) {
                  asksRemoval = true
                } label: {
                  Text(
                    "Remove", tableName: "People",
                    comment: "[page-content] Remove a row from your page.")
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
        }
        .confirmationDialog(Text("Remove", tableName: "People"), isPresented: $asksRemoval) {
          if let removal {
            Button(role: .destructive) {
              request.run({ await store.save(removal) }) { dismiss() }
            } label: {
              Text("Remove", tableName: "People")
            }
          }
        }
        .bottomBar {
          BusyButton(isBusy: request.busy) {
            request.run(save) { dismiss() }
          } label: {
            Text("Save", tableName: "People", comment: "Save changes to your page.")
          }
          .buttonStyle(.mainAction).disabled(!ready)
        }.onVisitEnd { request.visit.leave() }
    }
  }
}

struct PageField: View {
  let title: Text
  @Binding var value: String
  let limit: Int
  var issue: PageIssue?
  var long = false
  var visibility: Binding<Bool>?
  var body: some View {
    Section {
      LabeledTextField(
        text: $value, prompt: Text(verbatim: ""), axis: long ? .vertical : .horizontal
      ) { title }
      .lineLimit(long ? 3...10 : 1...1)
      if let visibility, !value.pageWords.isEmpty {
        Toggle(isOn: visibility) { Text("On your page", tableName: "People") }
      }
      if case .refused(_, let texts) = issue, texts.contains(value.pageWords),
        !value.pageWords.isEmpty
      {
        PageIssueNote(issue: .refused(ids: [], texts: texts))
      }
    } header: {
      title
    } footer: {
      if value.utf16.count > limit {
        Text(verbatim: "\(value.utf16.count)/\(limit)").foregroundStyle(.destructiveText)
      }
    }
  }
}

extension String {
  var pageWords: String { trimmingCharacters(in: .whitespacesAndNewlines) }
  var pageURL: String? {
    let words = pageWords.replacing(#/^(?i:https?):\/\//#, with: "")
    guard !words.contains(where: \.isWhitespace), let url = URL(string: "https://" + words),
      url.host()?.contains(".") == true, url.user() == nil, url.password() == nil,
      url.absoluteString.utf16.count <= 500
    else { return nil }
    return url.absoluteString
  }

  var pageContact: String? {
    let words = pageWords
    if words.isEmpty || words.wholeMatch(of: /[^\s@]+@[^\s@]+\.[^\s@]+/) != nil { return words }
    return pageURL
  }
}

struct PageSwitch: View {
  @Environment(PeopleStore.self) private var store
  let row: PageRow
  let request: PageSave
  var body: some View {
    Toggle(
      isOn: Binding(
        get: { row.shown },
        set: { on in
          request.toggle(row.id) {
            await store.save(.visibility(.init(id: row.id, isShown: on, section: row.section)))
          }
        })
    ) {
      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: row.title).typeStyle(.rowTitle)
          .foregroundStyle(row.shown ? Color.primary : Color.mutedForeground)
        if let detail = row.detail {
          Text(verbatim: detail).typeStyle(.meta).foregroundStyle(.mutedForeground)
        }
        if request.refusedRows.contains(row.id) {
          PageIssueNote(issue: .refused(ids: [row.id], texts: []))
        }
      }.fixedSize(horizontal: false, vertical: true)
    }.disabled(request.busy)
  }

  init(row: PageRow, request: PageSave) {
    self.row = row
    self.request = request
  }

  init(_ id: String, shown: Bool, section: VisibilitySection, request: PageSave) {
    self.init(
      row: PageRow(
        id: id, title: String(localized: "On your page", table: "People"), shown: shown,
        section: section), request: request)
  }
}

struct PageDetailsEditor: View {
  @Environment(PeopleStore.self) private var store
  @State private var request: PageSave
  @State private var line: String
  @State private var place: String
  @State private var showsPlace: Bool
  @State private var contact: String
  @State private var link = ""
  @State private var linkID = UUID().uuidString.lowercased()
  let page: OwnPage
  init(page: OwnPage, issue: PageIssue? = nil) {
    self.page = page
    let saved = PageSave()
    saved.visit.outcome = issue
    _request = State(initialValue: saved)
    _line = State(initialValue: page.line ?? "")
    _place = State(initialValue: page.place ?? "")
    _showsPlace = State(initialValue: page.showsPlace)
    _contact = State(initialValue: page.contact ?? "")
  }

  var body: some View {
    PageFields(
      title: Text("Edit your page", tableName: "People", comment: "Edit your details and links."),
      request: request,
      ready: line.utf16.count <= 160 && place.utf16.count <= 80
        && (contact.pageContact?.utf16.count ?? 321) <= 320
        && (link.pageWords.isEmpty || link.pageURL != nil),
      save: save
    ) {
      PhotoControls(page: page, request: request)
      PageField(
        title: Text("A line about you", tableName: "People", comment: "Short introduction."),
        value: $line, limit: 160, issue: request.issue, long: true)
      PageField(
        title: Text("Where you live", tableName: "People", comment: "Your city or country."),
        value: $place, limit: 80, issue: request.issue, visibility: $showsPlace)
      Section {
        ForEach(page.links, id: \.id) { item in
          HStack {
            PageSwitch(
              row: PageRow(
                id: item.id, title: item.url.replacing(#/^https?:\/\//#, with: ""),
                shown: item.isShown, section: .links), request: request)
            Button(role: .destructive) {
              request.run { await store.save(.removeLink(item.id)) }
            } label: {
              Label {
                Text("Remove \(item.url)", tableName: "People", comment: "Remove this web address.")
              } icon: {
                Image(systemName: "xmark")
              }
            }.labelStyle(.iconOnly).buttonStyle(.borderless)
          }
        }
        HStack {
          TextField(text: $link, prompt: Text(verbatim: "linkedin.com/in/…")) {
            Text("Link", tableName: "People", comment: "Web address.")
          }
          .keyboardType(.URL).autocorrectionDisabled().textInputAutocapitalization(.never)
          Button {
            request.run { await addLink() }
          } label: {
            Text("Add", tableName: "People", comment: "Add a link.")
          }.disabled(link.pageURL == nil).buttonStyle(.borderless)
        }
      } header: {
        Text("Links", tableName: "People", comment: "Web addresses on a page.")
      }
      PageField(
        title: Text("Contact", tableName: "People", comment: "Your email or website."),
        value: $contact, limit: 320, issue: request.issue
      ).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
    }
  }

  private func save() async -> PageIssue? {
    guard let contact = contact.pageContact else { return .failed }
    if !link.pageWords.isEmpty, let issue = await addLink() { return issue }
    return await store.save(
      .details(
        .init(
          contact: contact, line: line.pageWords, place: place.pageWords, showsPlace: showsPlace)))
  }

  private func addLink() async -> PageIssue? {
    guard let url = link.pageURL else { return .failed }
    let issue = await store.save(.addLink(.init(url: url, id: linkID)))
    if issue == nil {
      link = ""
      linkID = UUID().uuidString.lowercased()
    }
    return issue
  }
}

private struct PagePhoto: View {
  @State private var request = PageSave()
  let page: OwnPage
  var body: some View {
    DetailsSheet(title: Text("Your photo", tableName: "People")) {
      PhotoControls(page: page, request: request)
      if let issue = request.issue { PageIssueNote(issue: issue) }
    }.onVisitEnd { request.visit.leave() }
  }
}

private struct PhotoControls: View {
  @Environment(PeopleStore.self) private var store
  @State private var photo: PhotosPickerItem?
  let page: OwnPage
  let request: PageSave
  var body: some View {
    HStack {
      AccountAvatar(
        name: page.name, image: page.photoState == .needsUpload ? nil : page.photoUrl, size: 62)
      PhotosPicker(selection: $photo, matching: .images) { [busy = request.busy] in
        if busy {
          ProgressView()
        } else if page.photoState == .needsUpload {
          Text("Choose a photo", tableName: "People", comment: "Pick a photo from this device.")
        } else {
          Text("Change photo", tableName: "People", comment: "Pick a different photo.")
        }
      }.onChange(of: photo) { _, picked in
        guard let picked else { return }
        request.run {
          defer { photo = nil }
          guard let data = await picked.pagePicture() else { return .picture }
          return await store.picture(data, project: nil)
        }
      }
    }.disabled(request.busy)
    if page.photoState != .needsUpload {
      Toggle(
        isOn: Binding(
          get: { page.photoState == .shown },
          set: { value in request.run { await store.save(.details(.init(showsPhoto: value))) } })
      ) { Text("On your page", tableName: "People") }
      Button(role: .destructive) {
        request.run { await store.save(.removePhoto) }
      } label: {
        Text("Remove photo", tableName: "People", comment: "Take your picture off your page.")
      }
    }
  }
}

extension PhotosPickerItem {
  @concurrent func pagePicture() async -> Data? {
    guard let data = try? await loadTransferable(type: Data.self), let image = UIImage(data: data)
    else { return nil }
    let scaled =
      await image.byPreparingThumbnail(ofSize: CGSize(width: 2048, height: 2048)) ?? image
    return scaled.jpegData(compressionQuality: 0.92)
  }
}

private struct PageFile: View {
  @Environment(PeopleStore.self) private var store
  @Environment(\.dismiss) private var dismiss
  @State private var request = PageSave()
  @State private var choosing = false
  var body: some View {
    DetailsSheet(title: Text("Add your CV", tableName: "People")) {
      BusyButton(isBusy: request.busy) {
        choosing = true
      } label: {
        VStack(spacing: 8) {
          Image(systemName: "doc.text").typeStyle(.section).foregroundStyle(.mutedForeground)
          Text("Choose a file", tableName: "People", comment: "Open the system’s document picker.")
            .typeStyle(.reading.weight(.semibold))
          Text(
            "Your CV, or your LinkedIn page saved as a PDF", tableName: "People",
            comment: "Files you can use to fill your page."
          )
          .typeStyle(.body).foregroundStyle(.mutedForeground)
        }
        .multilineTextAlignment(.center).padding(.horizontal, 16).padding(.vertical, 40)
        .frame(maxWidth: .infinity)
        .overlay {
          RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(
            .input, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
        }.contentShape(.rect)
      }.buttonStyle(.plain).listRowSeparator(.hidden)
      if let issue = request.issue { PageIssueNote(issue: issue) }
    }.fileImporter(
      isPresented: $choosing,
      allowedContentTypes: [.pdf, UTType(filenameExtension: "docx")].compactMap { $0 }
    ) { result in
      guard case .success(let url) = result else {
        request.visit.outcome = .failed
        return
      }
      request.run({ await store.importCV(url) }) { dismiss() }
    }.onVisitEnd { request.visit.leave() }
  }
}

private struct PageOrder: View {
  @State private var rows: [PageRow]
  @State private var request = PageSave()
  @Environment(PeopleStore.self) private var store
  let tab: PersonTab
  init(page: OwnPage, tab: PersonTab) {
    self.tab = tab
    _rows = State(initialValue: page.rows(tab))
  }
  var body: some View {
    PageFields(
      title: Text("Change the order", tableName: "People"), request: request,
      save: {
        guard let section = PeopleSchema.PageOrderInput.SectionPayload(rawValue: tab.rawValue)
        else { return .failed }
        return await store.save(.order(.init(ids: rows.map(\.id), section: section)))
      }
    ) {
      ForEach(rows) { row in Text(verbatim: row.title) }.onMove { from, to in
        rows.move(fromOffsets: from, toOffset: to)
      }
    }.environment(\.editMode, .constant(.active))
  }
}

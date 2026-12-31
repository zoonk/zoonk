import SwiftUI

struct PersonCard: View {
  let name: String
  let image: String?
  let line: String?
  let isVerified: Bool
  var isNew = false
  var body: some View {
    HStack(spacing: 14) {
      AccountAvatar(name: name, image: image, size: 48).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 4) {
        HStack(spacing: 6) {
          Text(verbatim: name).typeStyle(.rowTitle)
          if isVerified { VerifiedMark() }
          if isNew { NewMark() }
        }
        if let line { Text(verbatim: line).typeStyle(.meta).foregroundStyle(.mutedForeground) }
      }
      Spacer()
    }.contentShape(.rect).accessibilityElement(children: .combine)
  }
}

struct PersonRows: View {
  let rows: [PeopleSchema.PersonSummary]
  /// Search leaves the check to the page, for people as for companies.
  var showsVerified = true
  var body: some View {
    ForEach(rows, id: \.username) { person in
      PageLink(route: .person(person.username)) {
        PersonCard(
          name: person.name, image: person.photoUrl,
          line: person.now?.value1.title ?? person.line,
          isVerified: showsVerified && person.isVerified)
      }.listRowSeparator(.hidden)
    }
  }
}

@MainActor @Observable final class CompanyPeopleVisit {
  var query = ""
  var requested = ""
  let next = VisitRequest<Bool>()
}

struct CompanyPeople: View {
  @Environment(PeopleStore.self) private var store
  @Bindable var visit: CompanyPeopleVisit
  let brand: Brand
  var product: ProductSummary?
  private var key: PeopleList {
    if let product { return .product(brand.slug, product.slug) }
    return .company(brand.slug, query: visit.requested)
  }
  var body: some View {
    let read = store.list(key)
    Group {
      if product == nil, (store.list(.company(brand.slug, query: "")).value?.people.count ?? 0) >= 9
      {
        Section {
          TextField(text: $visit.query) {
            Text("Name or job", tableName: "People", comment: "Find someone at a company.")
          }.autocorrectionDisabled()
        }
      }
      if read.lastReadFailed { MoreFailure { await read.refresh() } }
      if let value = read.value {
        if value.people.isEmpty {
          if visit.requested.isEmpty {
            NoPeople(brand: brand, product: product)
          } else {
            Text(
              "Nobody by that name or job.", tableName: "People",
              comment: "No matching people here.")
          }
        } else {
          Section {
            PersonRows(rows: value.people)
            if value.cursor != nil {
              BusyButton(isBusy: visit.next.isRunning) {
                let opening = key
                visit.next.run { await store.more(opening) }
              } label: {
                Text("Show more", tableName: "People", comment: "Show more people.")
              }
              if visit.next.outcome == false { PageIssueNote(issue: .failed) }
            }
          }
        }
      } else if !read.lastReadFailed {
        MoreLoading()
      }
    }.loads(read, refreshable: false)
      .task(id: visit.query) {
        do { try await Task.sleep(for: .milliseconds(250)) } catch { return }
        if visit.requested != visit.query.pageWords {
          visit.next.leave()
          visit.requested = visit.query.pageWords
        }
      }
  }
}

struct OpeningPeople: View {
  @Environment(PeopleStore.self) private var store
  let brand: String
  let job: String
  var body: some View {
    let read = store.list(.job(brand, job))
    Section {
      if let rows = read.value?.people, !rows.isEmpty { PersonRows(rows: rows) }
    } header: {
      if read.value?.people.isEmpty == false {
        SectionTitle(
          Text("People who do it", tableName: "People", comment: "People already doing this job."))
      }
    }.loads(read, refreshable: false)
  }
}

struct FollowedPeopleSection: View {
  @Environment(PeopleStore.self) private var store
  @Environment(AppRouter.self) private var router
  let query: String
  var body: some View {
    if let people = store.following.value {
      let shown = people.filter {
        query.isEmpty || $0.name.localizedStandardContains(query)
          || $0.username.localizedStandardContains(query)
      }
      if !shown.isEmpty {
        Section {
          ForEach(shown, id: \.username) { person in
            Button {
              if person.isNew { store.sawNews(person.username) }
              router.open(.person(person.username))
            } label: {
              PersonCard(
                name: person.name, image: person.photoUrl, line: news(person),
                isVerified: person.isVerified, isNew: person.isNew
              ).disclosureChevron()
            }.tint(.primary).listRowSeparator(.hidden)
          }
        } header: {
          SectionTitle(
            Text("People", tableName: "People", comment: "[on-zoonk] People you follow."))
        }
      }
    } else if store.following.lastReadFailed {
      MoreFailure { await store.following.refresh() }
    }
  }

  private func news(_ person: PeopleSchema.FollowedPerson) -> String? {
    if let news = person.news?.value1 {
      if news.kind == .test {
        let skill = personSkillName(news.title, news.targetLanguage)
        let passed = String(
          localized: "Passed the \(skill) test", table: "People",
          comment: "Someone you follow passed a test.")
        return [passed, personSkillLevel(news.level?.rawValue, news.courseLevel?.rawValue)]
          .compactMap { $0 }.joined(separator: " · ")
      }
      if let title = news.title { return title }
    }
    return person.now?.value1.title ?? person.line
  }
}

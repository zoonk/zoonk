import SwiftUI

/// Main's page of one of a company's jobs: apply, or get ready for it.
struct JobScreen: View {
  @Environment(BrandsStore.self) private var store
  @State private var start = CompanyPlanStart()

  let slug: String
  let brandSlug: String

  var body: some View {
    let job = store.job(slug: slug, brandSlug: brandSlug)
    let profile = store.profile(slug: brandSlug)
    let company = store.known(slug: brandSlug)
    let isClosed = job.value?.isOpen == false || start.stop == .closed

    Group {
      if job.state == .failed(.notFound) || profile.state == .failed(.notFound) {
        NotFoundView()
      } else if let job = job.value, let company {
        JobPage(job: job, company: company, isOpen: !isClosed, start: start)
      } else if job.lastReadFailed || profile.lastReadFailed {
        BrandPageFailure {
          await job.refresh()
          await profile.refresh()
        }
      } else {
        PageLoading()
      }
    }
    .loads(isClosed ? [job, profile, store.jobs(brandSlug: brandSlug)] : [job, profile])
    .companyPlanStart(start, at: company)
    .barTitleAfterHero(job.value?.title ?? company?.name ?? "")
    .offersLogIn()
  }
}

private struct JobPage: View {
  @Environment(BrandsStore.self) private var store
  let job: BrandJob
  let company: Brand
  let isOpen: Bool
  let start: CompanyPlanStart

  var body: some View {
    let learned = store.knownLines(openingID: job.id)
    let known = learned.value ?? []
    let first = job.sections.first { section in
      section.kind.requirements && section.lines.contains { known.contains($0.id) }
    }
    let intro = job.sections.prefix { $0.kind == .about || $0.kind == .does }
    let rest = job.sections.dropFirst(intro.count)
    ProfileColumns(canSplit: !rest.isEmpty) {
      Section {
        ProfileHeading(name: job.title) {
          CompanyMark(company, size: $0 ? 56 : 44)
        } facts: {
          JobFacts(job: job)
        }
      }
      lines(Array(intro), known: known, first: first)
    } details: {
      lines(Array(rest), known: known, first: first)
      OpeningPeople(brand: company.slug, job: job.slug)
      if !isOpen { ClosedJobNote() }
    }
    .loads(learned, refreshable: false)
    .toolbar {
      CatalogShareItem(
        title: job.title,
        url: URL(string: "https://www.zoonk.com")?.appending(
          path: "b/\(company.slug)/jobs/\(job.slug)"))
    }
    .bottomBar(note: isOpen ? start.note(for: job, at: company) : nil) {
      if isOpen {
        JobActions(job: job, company: company, start: start)
      } else {
        OpenJobsButton(job: job, company: company)
      }
    }
  }
  private func lines(_ sections: [JobSection], known: Set<String>, first: JobSection?) -> some View
  {
    ForEach(sections) { section in
      Section {
        JobLines(section: section, known: known)
      } header: {
        SectionTitle(section.kind.title, role: .section) {
          if section.id == first?.id {
            HStack(spacing: 4) {
              StatusMark(status: .done)
              learnedHere
            }.accessibilityHidden(true)
          }
        }
      }
    }
  }
}

private struct JobActions: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandRequestsStore.self) private var store
  @Environment(\.openURL) private var openURL
  let job: BrandJob
  let company: Brand
  let start: CompanyPlanStart

  var body: some View {
    let apply = Text(
      "Apply", tableName: "Brands",
      comment: "[job] The button that opens a company's own page to apply for a job.")
    let ready = Text(
      "Get ready", tableName: "Brands", comment: "Starts a plan to prepare for this job.")
    if job.places.count > 1 {
      Menu {
        ForEach(job.places) { place in
          if let url = place.applyURL, let name = place.place {
            Link(destination: url) { Text(verbatim: name) }
          }
        }
      } label: {
        apply
      }
      .menuStyle(.button).buttonStyle(.outline)
    } else if let url = job.places.first?.applyURL ?? job.applyURL {
      Button {
        openURL(url)
      } label: {
        apply
      }.buttonStyle(.outline)
    }
    if job.places.count > 1 && !start.isStarting && start.stop != .subscribe
      && start.error?.needsAccount != true
    {
      Menu {
        ForEach(job.places) { place in
          if let name = place.place {
            Button {
              start.start(.job(slug: place.slug), at: company, store: store, router: router)
            } label: {
              Text(verbatim: name)
            }
          }
        }
      } label: {
        ready
      }
      .menuStyle(.button).buttonStyle(.mainAction)
    } else {
      CompanyPlanButton(
        start: start, plan: .job(slug: job.places.first?.slug ?? job.slug), company: company,
        title: ready)
    }
  }
}

private var learnedHere: Text {
  Text(
    "Learned here", tableName: "Brands",
    comment: "Beside a check marking what the person learned on Zoonk.")
}

private struct JobLines: View {
  let section: JobSection
  let known: Set<String>

  private var dot: some View {
    Text(verbatim: "•").foregroundStyle(.mutedForeground).markColumn().accessibilityHidden(true)
  }

  var body: some View {
    ForEach(Array(section.lines.enumerated()), id: \.element.id) { index, line in
      switch section.kind {
      case .about, .company, .does, .offers:
        if !line.isListItem {
          Text(verbatim: line.text).typeStyle(.reading).listRowSeparator(.hidden)
        } else {
          HStack(alignment: .firstTextBaseline, spacing: 12) {
            dot
            Text(verbatim: line.text)
          }.typeStyle(.body).listRowSeparator(.hidden)
        }
      case .steps:
        NumberedRow(number: index + 1, title: line.text, titleStyle: .body).listRowSeparator(
          .hidden)
      case .asks, .plus:
        let done = known.contains(line.id)
        ListRow(line.text, titleStyle: .body) {
          if done { StatusMark(status: .done) } else { dot }
        } trailing: {
          if !done && line.lessons > 0 { Text(verbatim: planLessonCount(line.lessons)) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(done ? learnedHere : Text(verbatim: ""))
      }
    }
  }
}

extension JobSection.Kind {
  fileprivate var requirements: Bool { self == .asks || self == .plus }
  fileprivate var title: Text {
    switch self {
    case .company:
      Text(
        "About the company", tableName: "Brands",
        comment: "What the company says about itself at the end of a job listing.")
    case .about: Text("About the job", tableName: "Brands", comment: "Introduction to the job.")
    case .asks:
      Text(
        "They ask for", tableName: "Brands",
        comment: "Over the main things a company's job asks someone to do or know.")
    case .does: Text("What you’ll do", tableName: "Brands", comment: "Job responsibilities.")
    case .offers: Text("What you get", tableName: "Brands", comment: "Job benefits.")
    case .plus: Text("Nice to have", tableName: "Brands", comment: "Optional job qualifications.")
    case .steps:
      Text("How hiring works", tableName: "Brands", comment: "Over the steps in a hiring process.")
    }
  }
}

/// A goal that names a job a company lists here: that job, with the plan everyone gets for it.
struct JobUnderstood: View {
  @Environment(BrandsStore.self) private var store
  @State private var start = CompanyPlanStart()

  let named: NamedJob
  /// Brings back the goal as we understood it.
  let onChange: () -> Void

  private var isClosed: Bool { start.stop == .closed }

  var body: some View {
    ZoonkList {
      StepHeader(title: Text("Here’s what we understood", tableName: "Onboarding"))

      Section {
        FactRow(
          label: Text("Job", tableName: "Brands", comment: "Over the title of a job."),
          value: Text(verbatim: named.job.title))

        VStack(alignment: .leading, spacing: 4) {
          Text("Company", tableName: "Brands", comment: "Over the name of a company.")
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)

          HStack(spacing: 10) {
            CompanyMark(named.company, size: 28)

            VStack(alignment: .leading, spacing: 1) {
              Text(verbatim: named.company.name)
                .typeStyle(.reading.weight(.medium))
                .foregroundStyle(Color(.foreground))

              if let domain = named.company.domain {
                Text(verbatim: domain)
                  .typeStyle(.meta)
                  .foregroundStyle(.mutedForeground)
              }
            }
          }
        }
        .accessibilityElement(children: .combine)
      }

      JobAsks(
        asks: named.job.sections.first(where: { $0.kind == .asks })?.lines.prefix(5).map(\.text)
          ?? [],
        title: Text(
          "They ask for", tableName: "Brands",
          comment: "Over the main things a company's job asks someone to do or know."))

      if isClosed {
        ClosedJobNote()
      }
    }
    .bottomBar(note: start.note(for: named.job, at: named.company)) {
      Button(action: onChange) {
        Text(
          "Fix something", tableName: "Brands",
          comment:
            "The button beside “Build my plan”, for a person to correct what we understood of what they want."
        )
      }
      .quietAction()
      .disabled(start.isStarting)

      if isClosed {
        OpenJobsButton(job: named.job, company: named.company)
      } else {
        CompanyPlanButton(
          start: start, plan: .job(slug: named.job.slug), company: named.company,
          title: Text("Build my plan", tableName: "Brands"))
      }
    }
    .loads(isClosed ? [store.jobs(brandSlug: named.company.slug)] : [], refreshable: false)
    .companyPlanStart(start, at: named.company)
  }
}

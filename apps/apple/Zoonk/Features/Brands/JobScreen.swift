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
    .companyPlanStart(start, .job(slug: slug), at: company)
    .barTitleAfterHero(job.value?.title ?? company?.name ?? "")
    .visitorLogIn()
  }
}

private struct JobPage: View {
  @Environment(\.openURL) private var openURL

  let job: BrandJob
  let company: Brand
  let isOpen: Bool
  let start: CompanyPlanStart

  var body: some View {
    CompanyStepList(title: job.title, company: company) { content }
      .lonePage()
      .bottomBar(note: isOpen ? start.note(for: job, at: company) : nil) {
        if isOpen {
          if let url = job.applyURL {
            Button {
              openURL(url)
            } label: {
              Text(
                "Apply", tableName: "Brands",
                comment: "[job] The button that opens a company's own page to apply for a job.")
            }
            .buttonStyle(.outline)
          }

          CompanyPlanButton(
            start: start, plan: .job(slug: job.slug), company: company,
            title: Text(
              "Prepare for it", tableName: "Brands",
              comment:
                "The button on a company's job that makes a short plan to get ready for it."))
        } else {
          OpenJobsButton(job: job, company: company)
        }
      }
  }

  @ViewBuilder
  private var content: some View {
    if job.place != nil || job.team != nil {
      Section {
        if let place = job.place {
          FactRow(
            label: Text("Where", tableName: "Brands", comment: "Over the place a job is in."),
            value: Text(verbatim: place))
        }

        if let team = job.team {
          FactRow(
            label: Text(
              "Team", tableName: "Brands",
              comment: "Over the team of a company that a job is in, such as “Support”."),
            value: Text(verbatim: team))
        }
      }
    }

    JobAsks(
      asks: job.asks,
      title: Text(
        "What you’d do", tableName: "Brands",
        comment: "Over the main things someone would do in a company's job."))

    if !isOpen {
      ClosedJobNote()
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
        asks: named.job.asks,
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
    .companyPlanStart(start, .job(slug: named.job.slug), at: named.company)
  }
}

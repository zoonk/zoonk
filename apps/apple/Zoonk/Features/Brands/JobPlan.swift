import SwiftUI

extension CompanyPlanStart {
  /// What a job's bar says over its actions: what stopped the plan, or who pays and what the company
  /// learns if someone prepares.
  func note(for job: BrandJob, at company: Brand) -> BarNote? {
    switch stop {
    case .subscribe:
      BarNote(
        LocalizedStringResource(
          "Subscribe to prepare for this job.", table: "Brands",
          comment:
            "Under a company's job, when preparing for it takes the person's own subscription. Never name the plan: only the verb subscribe."
        ), tone: .status, reports: nil)
    case .error(let error):
      error.companyNote
    case .closed, .gone:
      nil
    case nil where !job.isSharedWithCompany:
      nil
    case nil where job.isPaidByCompany:
      BarNote(
        LocalizedStringResource(
          "\(company.name) pays for your lessons and will see that you’re preparing.",
          table: "Brands",
          comment:
            "Over the button that makes a plan to get ready for a company's job, when the company pays for the lessons. The value is its name. The company sees nothing until they press it: keep the future."
        ), tone: .status, reports: nil)
    case nil:
      BarNote(
        LocalizedStringResource(
          "\(company.name) will see that you’re preparing.", table: "Brands",
          comment:
            "Over the button that makes a plan to get ready for a company's job. The value is its name. The company sees nothing until they press it: keep the future."
        ), tone: .status, reports: nil)
    }
  }
}

/// What the job asks for, under the words that fit where it shows.
struct JobAsks: View {
  let asks: [String]
  let title: Text

  var body: some View {
    if !asks.isEmpty {
      Section {
        ForEach(asks, id: \.self) { ask in
          ListRow(Text(verbatim: ask))
        }
      } header: {
        SectionTitle(title)
      }
    }
  }
}

struct ClosedJobNote: View {
  var body: some View {
    Section {
      Text(
        "This job is closed.", tableName: "Brands",
        comment: "In a company's job that no longer takes applications."
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .listRowSeparator(.hidden)
    }
  }
}

/// A closed job's way on, in the place of its plan, when the company has other jobs. Its screen
/// loads them once the job is closed.
struct OpenJobsButton: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store

  let job: BrandJob
  let company: Brand

  var body: some View {
    if store.jobs(brandSlug: company.slug).value?.contains(where: { $0.slug != job.slug }) == true {
      Button {
        router.open(.brand(slug: company.slug, tab: .jobs))
      } label: {
        Text(
          "See open jobs", tableName: "Brands",
          comment: "The button on a closed job that shows the company's other jobs.")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }
}

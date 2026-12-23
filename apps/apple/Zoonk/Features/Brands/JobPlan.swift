import SwiftUI

/// Starting the plan that prepares someone for a job, and what stopped it. The page that offers the
/// job keeps it in `@State` (`jobPlanStart(_:named:)`).
@MainActor
@Observable
final class JobPlanStart {
  enum Stop: Equatable {
    /// The company closed the job meanwhile.
    case closed
    case error(GoalError)
    /// The company doesn't pay for this, so it takes the person's own subscription.
    case subscribe
  }

  fileprivate(set) var stop: Stop?
  /// The company sees who prepares for its jobs, and the person hasn't accepted that yet.
  fileprivate var asksConsent = false
  private(set) var isStarting = false
  @ObservationIgnored private var task: Task<Void, Never>?

  fileprivate var error: GoalError? {
    if case .error(let error) = stop { error } else { nil }
  }

  func start(
    _ job: BrandJob, at company: Brand, agreed: Bool = false, store: BrandRequestsStore,
    router: AppRouter
  ) {
    guard !isStarting else { return }

    isStarting = true
    stop = nil
    task = Task {
      let ended: Result<BrandPlanStart, any Error>

      do {
        ended = .success(
          try await store.prepare(for: job.slug, at: company.slug, agreed: agreed))
      } catch {
        ended = .failure(error)
      }

      guard !Task.isCancelled else { return }

      isStarting = false

      switch ended {
      case .success(.started):
        asksConsent = false
        router.showRoot(of: .today)
      case .success(.consentNeeded) where !agreed:
        asksConsent = true
      // An answer that still asks after the person agreed can't be accepted here.
      case .success(.consentNeeded):
        stop = .error(.planFailed)
      case .success(.jobClosed):
        asksConsent = false
        stop = .closed
      case .success(.subscriptionNeeded):
        asksConsent = false
        stop = .subscribe
      case .failure(is CancellationError):
        break
      case .failure(let error):
        let refusal = GoalError.creating(error)
        stop = .error(refusal.isFailure ? .planFailed : refusal)
      }
    }
  }

  func leave() {
    task?.cancel()
    task = nil
    isStarting = false
    asksConsent = false
    stop = nil
  }
}

extension View {
  func jobPlanStart(_ start: JobPlanStart, _ job: BrandJob?, at company: Brand?) -> some View {
    modifier(JobPlanStarting(start: start, job: job, company: company))
  }
}

private struct JobPlanStarting: ViewModifier {
  @Environment(AppRouter.self) private var router
  @Environment(BrandRequestsStore.self) private var store
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Bindable var start: JobPlanStart

  let job: BrandJob?
  let company: Brand?

  func body(content: Content) -> some View {
    content
      .sheet(isPresented: $start.asksConsent) {
        if let job, let company {
          ContinueToBrandSheet(
            company: company, isStarting: start.isStarting, error: start.error
          ) {
            start.start(job, at: company, agreed: true, store: store, router: router)
          }
        }
      }
      // An account or a subscription they got meanwhile may be what stopped them.
      .onChange(of: session.authenticatedSession) { start.stop = nil }
      .onChange(of: learner.summary.value?.tier) { start.stop = nil }
      .onVisitEnd { start.leave() }
  }
}

/// The bar's main action: prepare, or the one thing that has to come first.
struct PrepareButton: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandRequestsStore.self) private var store

  let start: JobPlanStart
  let job: BrandJob
  let company: Brand
  let title: Text

  var body: some View {
    if start.stop == .subscribe {
      SubscribeButton()
        .buttonStyle(.mainAction)
    } else if start.error?.needsAccount == true {
      CreateAccountButton()
    } else {
      BusyButton(isBusy: start.isStarting) {
        start.start(job, at: company, store: store, router: router)
      } label: {
        title
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }
}

extension JobPlanStart {
  /// What the bar says over its actions: what starting does, or what stopped it.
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
    case .closed:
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
        router.open(.brand(slug: company.slug))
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

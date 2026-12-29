import SwiftUI

/// What a company offers a plan for on its page: one of its courses, or getting ready for a job.
enum CompanyPlan: Hashable, Identifiable {
  var id: Self { self }
  case course(BrandCourse.ID)
  case job(slug: String)
}

/// Starting a plan with a company, and what stopped it. The page that offers it keeps it in `@State`
/// (`companyPlanStart(_:at:)`).
@MainActor
@Observable
final class CompanyPlanStart {
  enum Stop: Equatable {
    /// The company closed the job meanwhile.
    case closed
    case error(GoalError)
    /// The company took the course off its page meanwhile.
    case gone
    /// The company doesn't pay for this, so it takes the person's own subscription.
    case subscribe
  }

  fileprivate(set) var stop: Stop?
  /// The company sees who learns with it, and the person hasn't accepted that yet.
  fileprivate var consent: CompanyPlan?
  private(set) var isStarting = false
  @ObservationIgnored private var task: Task<Void, Never>?

  var error: GoalError? {
    if case .error(let error) = stop { error } else { nil }
  }

  func start(
    _ plan: CompanyPlan, at company: Brand, agreed: Bool = false, store: BrandRequestsStore,
    router: AppRouter
  ) {
    guard !isStarting else { return }

    isStarting = true
    stop = nil
    task = Task {
      let ended: Result<BrandPlanStart, any Error>

      do {
        ended = .success(try await store.start(plan, at: company.slug, agreed: agreed))
      } catch {
        ended = .failure(error)
      }

      guard !Task.isCancelled else { return }

      isStarting = false

      switch ended {
      case .success(.started):
        consent = nil
        router.showRoot(of: .today)
      case .success(.consentNeeded) where !agreed:
        consent = plan
      // An answer that still asks after the person agreed can't be accepted here.
      case .success(.consentNeeded):
        stop = .error(.planFailed)
      case .success(.courseGone):
        consent = nil
        stop = .gone
      case .success(.jobClosed):
        consent = nil
        stop = .closed
      case .success(.subscriptionNeeded):
        consent = nil
        stop = .subscribe
      case .failure(is CancellationError):
        break
      case .failure(let error):
        let refusal = GoalError.creating(error)
        stop = .error(refusal.isFailure ? .planFailed : refusal)
      }
    }
  }

  /// What a course's bar says over Start: only what stopped it. A course that's gone leaves the page
  /// with it, so that one shows only where the page couldn't be read again.
  var courseNote: BarNote? { stop == .gone ? GoalError.planFailed.companyNote : error?.companyNote }

  func leave() {
    task?.cancel()
    task = nil
    isStarting = false
    consent = nil
    stop = nil
  }
}

extension View {
  func companyPlanStart(
    _ start: CompanyPlanStart, at company: Brand?
  ) -> some View {
    modifier(CompanyPlanStarting(start: start, company: company))
  }
}

private struct CompanyPlanStarting: ViewModifier {
  @Environment(AppRouter.self) private var router
  @Environment(BrandRequestsStore.self) private var store
  @Environment(BrandsStore.self) private var brands
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Bindable var start: CompanyPlanStart

  let company: Brand?

  func body(content: Content) -> some View {
    content
      .loads(company.map { [brands.profile(slug: $0.slug)] } ?? [], refreshable: false)
      .presentsSheet(item: $start.consent) { plan in
        if let company {
          ContinueToBrandSheet(
            company: company, isStarting: start.isStarting, error: start.error
          ) {
            start.start(plan, at: company, agreed: true, store: store, router: router)
          }
        }
      }
      // An account or a subscription they got meanwhile may be what stopped them.
      .onChange(of: session.authenticatedSession) { start.stop = nil }
      .onChange(of: learner.summary.value?.tier) { start.stop = nil }
      .onVisitEnd { start.leave() }
  }
}

/// The bar's main action: start the plan, or the one thing that has to come first.
struct CompanyPlanButton: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandRequestsStore.self) private var store

  let start: CompanyPlanStart
  let plan: CompanyPlan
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
        start.start(plan, at: company, store: store, router: router)
      } label: {
        title
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }
}

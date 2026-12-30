import SwiftUI

/// Starting the plan that gets someone ready for a company's job, and what stopped it. The page that
/// offers it keeps it in `@State` (`jobPlanStart(_:at:)`).
@MainActor
@Observable
final class JobPlanStart {
  struct Job: Identifiable {
    let slug: String
    var id: String { slug }
  }

  enum Stop: Equatable {
    /// The company closed the job meanwhile.
    case closed
    case error(GoalError)
    /// The company doesn't pay for this, so it takes the person's own subscription.
    case subscribe
  }

  fileprivate(set) var stop: Stop?
  /// The job whose company sees who prepares for it, which the person hasn't accepted yet.
  fileprivate var consent: Job?
  private(set) var isStarting = false
  @ObservationIgnored private var task: Task<Void, Never>?

  var error: GoalError? {
    if case .error(let error) = stop { error } else { nil }
  }

  func start(
    _ job: String, at company: Brand, agreed: Bool = false, store: JobPlansStore,
    router: AppRouter
  ) {
    guard !isStarting else { return }

    isStarting = true
    stop = nil
    task = Task {
      let ended: Result<JobPlanAnswer, any Error>

      do {
        ended = .success(try await store.prepare(for: job, at: company.slug, agreed: agreed))
      } catch {
        ended = .failure(error)
      }

      guard !Task.isCancelled else { return }

      isStarting = false

      switch ended {
      case .success(.started):
        consent = nil
        router.showRoot(of: .learn)
      case .success(.consentNeeded) where !agreed:
        consent = Job(slug: job)
      // An answer that still asks after the person agreed can't be accepted here.
      case .success(.consentNeeded):
        stop = .error(.planFailed)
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

  func leave() {
    task?.cancel()
    task = nil
    isStarting = false
    consent = nil
    stop = nil
  }
}

extension View {
  func jobPlanStart(
    _ start: JobPlanStart, at company: Brand?
  ) -> some View {
    modifier(JobPlanStarting(start: start, company: company))
  }
}

private struct JobPlanStarting: ViewModifier {
  @Environment(AppRouter.self) private var router
  @Environment(JobPlansStore.self) private var store
  @Environment(BrandsStore.self) private var brands
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Bindable var start: JobPlanStart

  let company: Brand?

  func body(content: Content) -> some View {
    content
      .loads(company.map { [brands.profile(slug: $0.slug)] } ?? [], refreshable: false)
      .presentsSheet(item: $start.consent) { job in
        if let company {
          ContinueToBrandSheet(
            company: company, isStarting: start.isStarting, error: start.error
          ) {
            start.start(job.slug, at: company, agreed: true, store: store, router: router)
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
struct JobPlanButton: View {
  @Environment(AppRouter.self) private var router
  @Environment(JobPlansStore.self) private var store

  let start: JobPlanStart
  let job: String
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

extension GoalError {
  /// What a company's bar says. An account the person doesn't have yet is their next step, which the
  /// button beside it takes, so it isn't drawn as a failure.
  @MainActor var companyNote: BarNote {
    BarNote(
      message, tone: needsAccount ? .status : .failure, reports: isFailure ? .change : nil)
  }

  static let planFailed = GoalError(
    message: LocalizedStringResource("We couldn’t start your plan. Try again.", table: "Brands"),
    isFailure: true)
}

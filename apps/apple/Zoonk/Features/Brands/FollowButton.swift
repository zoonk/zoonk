import SwiftUI

/// The follows one visit to a page asked for, and what they left to say. The page keeps it in
/// `@State` and leaves it as it goes away: a follow still on its way is saved by the store, but
/// asks and says nothing here.
@MainActor
@Observable
final class FollowVisit {
  /// The brand whose first follow waits for the person to accept what it sees.
  var asking: Brand.ID?
  var failed = false
  private(set) var saving: Set<Brand.ID> = []
  @ObservationIgnored private var tasks: [Brand.ID: Task<Void, Never>] = [:]

  /// Follows, or stops; a company that will see who the person is asks them first.
  func press(_ id: Brand.ID, in store: BrandsStore) {
    let follow = store.follow(of: id)

    if follow?.isFollowing == true {
      run(id) { await store.unfollow(id).map { _ in .saved } }
    } else if follow?.needsAgreement == true {
      asking = id
    } else {
      run(id) { await store.setFollow(id, agreed: false) }
    }
  }

  func agree(_ id: Brand.ID, in store: BrandsStore) {
    run(id) {
      let result = await store.setFollow(id, agreed: true)
      // An answer that still asks after the person agreed can't be accepted here.
      if case .done(.agreementNeeded) = result { return .failed(.unavailable) }
      return result
    }
  }

  func leave() {
    for task in tasks.values {
      task.cancel()
    }

    tasks = [:]
    saving = []
    asking = nil
    failed = false
  }

  private func run(
    _ id: Brand.ID, _ write: @escaping @MainActor () async -> MutationResult<FollowAnswer>
  ) {
    saving.insert(id)
    tasks[id] = Task {
      let result = await write()

      guard !Task.isCancelled else {
        return
      }

      tasks[id] = nil
      saving.remove(id)

      switch result {
      case .done(.agreementNeeded): asking = id
      case .failed: failed = true
      case .done(.saved), .obsolete: break
      }
    }
  }
}

extension MutationResult {
  fileprivate func map<Other: Sendable>(_ transform: (Value) -> Other) -> MutationResult<Other> {
    switch self {
    case .done(let value): .done(transform(value))
    case .failed(let error): .failed(error)
    case .obsolete: .obsolete
    }
  }
}

extension View {
  /// The page's visit for follows, above any part a resize draws again.
  func followVisit(_ visit: FollowVisit) -> some View {
    @Bindable var visit = visit

    return
      environment(visit)
      .saveFailedAlert(isPresented: $visit.failed)
      .onVisitEnd { visit.leave() }
  }
}

/// Main's `FollowButton`: follows a brand and says so in place; pressed again, it stops. Someone
/// without a session logs in first.
struct FollowButton: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @Environment(FollowVisit.self) private var visit
  @Environment(SessionStore.self) private var session

  let brand: Brand

  var body: some View {
    let isFollowing = store.follow(of: brand.id)?.isFollowing == true

    BusyButton(
      isBusy: visit.saving.contains(brand.id), icon: isFollowing ? .check : .create
    ) {
      if session.state.isSignedOut {
        router.present(.signIn)
      } else {
        visit.press(brand.id, in: store)
      }
    } label: {
      if isFollowing {
        Text(
          "Following", tableName: "Brands",
          comment:
            "On a button beside one brand, once the person follows it: the same words as “Following (brand)”, without the name."
        )
      } else {
        Text("Follow", tableName: "Brands", comment: "The button that follows a brand.")
      }
    }
    .buttonStyle(.outline)
    .accessibilityLabel(
      isFollowing
        ? Text("Following \(brand.name)", tableName: "Brands")
        : Text("Follow \(brand.name)", tableName: "Brands")
    )
    .accessibilityAddTraits(isFollowing ? .isSelected : [])
    .sensoryFeedback(.selection, trigger: isFollowing)
    .confirmationDialog(
      Text("Follow \(brand.name)?", tableName: "Brands"), isPresented: isAsking,
      titleVisibility: .visible
    ) {
      Button {
        visit.agree(brand.id, in: store)
      } label: {
        Text("Follow", tableName: "Brands", comment: "The button that follows a brand.")
      }
    } message: {
      if let domain = brand.domain {
        Text("\(Text(verbatim: domain))\n\n\(agreement)")
      } else {
        agreement
      }
    }
  }

  private var agreement: Text {
    Text(
      "\(brand.name) sees your name and email. Adults only.", tableName: "Brands",
      comment:
        "Asked once, before someone first follows a company: what the company will see about them.")
  }

  private var isAsking: Binding<Bool> {
    Binding(
      get: { visit.asking == brand.id },
      set: { if !$0, visit.asking == brand.id { visit.asking = nil } })
  }
}

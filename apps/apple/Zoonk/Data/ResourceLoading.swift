import SwiftUI

extension View {
  /// Frame data that isn't a screen's content passes `refreshable: false`, so pull to refresh stays
  /// with the screens.
  /// `retriesAFailure` is for a screen whose failure shows nothing to retry: each visit asks again
  /// after a failed read instead of waiting for the foreground or an invalidation.
  func loads(
    _ resources: any CachedResource..., refreshable: Bool = true, retriesAFailure: Bool = false
  ) -> some View {
    loads(resources, refreshable: refreshable, retriesAFailure: retriesAFailure)
  }

  /// For resources a screen learns about while it shows, such as a deck its run names: the list
  /// changes without changing the view.
  func loads(
    _ resources: [any CachedResource], refreshable: Bool = true, retriesAFailure: Bool = false
  ) -> some View {
    modifier(
      ResourceLoading(
        resources: resources, refreshable: refreshable, retriesAFailure: retriesAFailure))
  }
}

extension EnvironmentValues {
  /// A covered screen doesn't count as showing its resources: a mutation made in the task marks
  /// them stale instead of refetching them behind it, and they revalidate once the task closes.
  @Entry var isCoveredByTask = false
}

private struct ResourceLoading: ViewModifier {
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.shownFailures) private var shownFailures
  @Environment(SessionStore.self) private var session

  let resources: [any CachedResource]
  let refreshable: Bool
  let retriesAFailure: Bool

  @ViewBuilder
  func body(content: Content) -> some View {
    if refreshable {
      loading(content).refreshable {
        await reportingFailures { await $0.refresh() }
      }
    } else {
      loading(content)
    }
  }

  private func loading(_ content: Content) -> some View {
    content
      .task(
        id: ResourceLoadingID(
          resources: resources, session: session.authenticatedSession, isCovered: isCovered)
      ) {
        guard !isCovered else {
          await reportingFailures { await $0.prepare() }
          return
        }

        for resource in resources {
          resource.beginViewing()
        }

        defer {
          for resource in resources {
            resource.endViewing()
          }
        }

        await reportingFailures { [retriesAFailure] in
          retriesAFailure ? await $0.load() : await $0.show()
        }
        await untilCancelled()
      }
      .onChange(of: scenePhase) { _, scenePhase in
        guard scenePhase == .active, !isCovered else {
          return
        }

        Task {
          await reportingFailures { await $0.load() }
        }
      }
  }

  /// A read that fails with nothing to show is a page that didn't load, reported once for the
  /// screen it was read for.
  private func reportingFailures(
    _ operation: @escaping @MainActor @Sendable (any CachedResource) async -> Void
  ) async {
    let failed = resources.map(\.failedReads).reduce(0, +)
    await forEach(resources, operation)

    if resources.map(\.failedReads).reduce(0, +) > failed {
      shownFailures.report(.page)
    }
  }
}

private struct ResourceLoadingID: Equatable {
  let resources: [ObjectIdentifier]
  let session: AuthenticatedSession?
  let isCovered: Bool

  init(resources: [any CachedResource], session: AuthenticatedSession?, isCovered: Bool) {
    self.resources = resources.map { ObjectIdentifier($0) }
    self.session = session
    self.isCovered = isCovered
  }
}

@MainActor
private func forEach(
  _ resources: [any CachedResource],
  _ operation: @escaping @MainActor @Sendable (any CachedResource) async -> Void
) async {
  await withTaskGroup(of: Void.self) { group in
    for resource in resources {
      group.addTask { await operation(resource) }
    }
  }
}

/// Holds the resources' viewing count until SwiftUI cancels the view's task.
private func untilCancelled() async {
  try? await Task.sleep(for: .seconds(60 * 60 * 24 * 365))
}

import SwiftUI

struct StatsPage<Content: View>: View {
  @ViewBuilder let content: Content

  @Environment(\.statsSection) private var section

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 28) {
        if let section {
          PageHeader(section.title)
        }

        content
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      // A list's first row sits this far under the bar, so the title is where every page's is.
      .padding(.top, 12)
      .scenePadding(.bottom)
    }
    .pageColumn()
    .background(Color(.systemBackground))
    .inspectsCharts()
  }
}

struct StatsContent<Value: Equatable & Sendable, Content: View>: View {
  let state: LoadState<Value>
  var hasNumbers: (Value) -> Bool = { _ in true }
  let retry: @MainActor () async -> Void
  @ViewBuilder let content: (Value) -> Content

  var body: some View {
    switch state {
    case .idle, .loading:
      StatsLoading()
    case .loaded(let value) where hasNumbers(value):
      StatsPage {
        content(value)
      }
    case .loaded, .empty:
      StatsEmpty()
    case .failed(let failure):
      StatsFailure(failure: failure, retry: retry)
    }
  }
}

struct StatsEmpty: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.statsSection) private var section

  var body: some View {
    EmptyPage(title: section?.title ?? AppTab.statistics.title) {
      EmptyMessage(
        title: Text("No statistics yet", tableName: "Progress"), systemImage: "chart.bar"
      ) {
        Text("They show up after your first lesson.", tableName: "Progress")
      }
    }
    .bottomBar {
      Button {
        router.showRoot(of: .today)
      } label: {
        Text(
          "Today", tableName: "Progress"
        )
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
    .background(Color(.systemBackground))
  }
}

/// A spinner, never a skeleton.
struct StatsLoading: View {
  var body: some View {
    ProgressView()
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.systemBackground))
      .accessibilityLabel(
        Text(
          "Loading statistics", tableName: "Progress",
          comment: "Spoken while a Statistics page loads"))
  }
}

struct StatsFailure: View {
  let failure: APIError
  let retry: @MainActor () async -> Void

  var body: some View {
    PageLoadFailure {
      Label {
        Text(
          "This page didn’t load", tableName: "Progress")
      } icon: {
        Image(systemName: failure == .network ? "wifi.exclamationmark" : "exclamationmark.triangle")
      }
    } description: {
      Text(
        "Check your connection and try again.", tableName: "Progress")
    } retry: {
      await retry()
    }
    .background(Color(.systemBackground))
  }
}

struct StatsColumns<Content: View>: View {
  @ScaledMetric private var minimumWidth: Double
  @State private var width = 0.0
  @ViewBuilder let content: Content

  init(minimumWidth: Double, @ViewBuilder content: () -> Content) {
    _minimumWidth = ScaledMetric(wrappedValue: minimumWidth, relativeTo: .body)
    self.content = content()
  }

  var body: some View {
    let layout =
      width >= minimumWidth
      ? AnyLayout(HStackLayout(alignment: .top, spacing: 40))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: 28))

    layout {
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: Double.self) {
      $0.size.width
    } action: {
      width = $0
    }
  }
}

struct StatsBlock<Trailing: View, Content: View>: View {
  let title: Text
  let trailing: Trailing
  let content: Content

  init(title: Text, trailing: Trailing, @ViewBuilder content: () -> Content) {
    self.title = title
    self.trailing = trailing
    self.content = content()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .firstTextBaseline) {
          heading

          Spacer(minLength: 12)

          trailing
        }

        VStack(alignment: .leading, spacing: 4) {
          heading
          trailing
        }
      }

      content
    }
  }

  private var heading: some View {
    title
      .typeStyle(.body.weight(.semibold))
      .accessibilityAddTraits(.isHeader)
  }
}

extension StatsBlock where Trailing == EmptyView {
  init(title: Text, @ViewBuilder content: () -> Content) {
    self.init(title: title, trailing: EmptyView(), content: content)
  }
}

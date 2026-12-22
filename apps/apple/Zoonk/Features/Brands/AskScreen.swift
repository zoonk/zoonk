import SwiftUI

/// Main's `/ask`: what a person brought to a company, from the moment it's sent: their own words
/// while they're read, then what we understood and what helps, or an honest way on when nothing the
/// company makes does.
struct AskScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandRequestsStore.self) private var store
  @Environment(BrandsStore.self) private var brands

  let ask: BrandAsk

  @State private var requestID: String?
  @State private var words: String
  @State private var isChanging = false
  @State private var asksConsent = false
  /// Sending the words, reading them again or starting the plan: one at a time.
  @State private var work = VisitRequest<GoalError>()

  init(ask: BrandAsk) {
    self.ask = ask

    switch ask {
    case .request(let id):
      _requestID = State(initialValue: id)
      _words = State(initialValue: "")
    case .send(_, let words):
      _words = State(initialValue: words)
    }
  }

  private var request: BrandRequest? {
    requestID.flatMap { store.request(id: $0).value }
  }

  private var company: Brand? {
    if let request { return request.company }
    if case .send(let slug, _) = ask { return brands.known(slug: slug) }
    return nil
  }

  var body: some View {
    NavigationStack {
      content
        .lonePage()
        .closesTask()
        .barName(Text(verbatim: company?.name ?? ""))
        .navigationDestination(isPresented: $asksConsent) {
          if let company {
            ContinueToBrandScreen(
              company: company, isStarting: work.isRunning, error: work.outcome,
              agree: { start(agreed: true) }, cancel: { asksConsent = false })
          }
        }
    }
    .onAppear(perform: sendIfNew)
    .onVisitEnd { work.leave() }
  }

  @ViewBuilder
  private var content: some View {
    if let requestID {
      let resource = store.request(id: requestID)

      Group {
        switch resource.state {
        case .loaded(let request):
          understood(request)
        case .failed(.notFound), .empty:
          NotFoundView()
        case .failed:
          PageLoadFailure {
            Label {
              Text(
                "This page didn’t load", tableName: "Brands",
                comment: "One brand's page didn't load")
            } icon: {
              Image(systemName: "wifi.exclamationmark")
            }
          } description: {
            Text("Check your connection and try again.", tableName: "Brands")
          } retry: {
            await resource.refresh()
          }
        case .idle, .loading:
          PageLoading()
        }
      }
      .loads(resource, refreshable: false)
    } else if work.outcome != nil {
      // It didn't go, so the words are back in the box.
      box(replacing: nil)
    } else {
      reading(words: words, files: [])
    }
  }

  @ViewBuilder
  private func understood(_ request: BrandRequest) -> some View {
    if isChanging || request.status == .unclear {
      box(replacing: request)
    } else if request.status == .reading {
      GenerationFollower(
        generationID: request.generationID, kind: .understanding,
        restart: { try await store.readAgain(id: request.id).generationID },
        readResult: { await readResult(request.id) },
        content: { reading(words: request.words, files: request.files, run: $0) })
    } else {
      RequestList(title: title(of: request), company: request.company) {
        if request.status != .unsafe {
          RequestFacts(request: request)
        }

        RequestProducts(products: request.products)
      }
      .bottomBar(note: note) { actions(request) }
    }
  }

  private func reading(
    words: String, files: [BrandRequest.File], run: FollowedRun? = nil
  ) -> some View {
    RequestList(
      title: files.first?.isPhoto == true
        ? LocalizedStringResource(
          "Looking at your photo", table: "Brands",
          comment: "Title while we look at the photo a person sent a company.")
        : LocalizedStringResource(
          "Finding what will help", table: "Brands",
          comment:
            "Title while we work out which of a company's products help with what a person wants."),
      company: company
    ) {
      if let failure = run?.failure {
        GenerationFailureSection(
          failure: failure, isActing: run?.isRestarting == true, act: run?.retry)
      }

      Section {
        FactRow(label: Self.goalLabel, value: Text(verbatim: words.labelCased()))
      }

      RequestProducts(products: nil)
    }
  }

  private func box(replacing request: BrandRequest?) -> some View {
    let title =
      request?.status == .unclear
      ? LocalizedStringResource(
        "What do you want to be able to do?", table: "Brands",
        comment:
          "Title over the box when what a person wrote or sent doesn't say what they want to do.")
      : LocalizedStringResource(
        "What should we change?", table: "Brands",
        comment:
          "Title over the box that puts back what a person wrote to a company, for them to change it."
      )

    return RequestList(title: title, company: company) {
      GoalEntrySections(
        words: $words, showsLessons: false, error: work.outcome,
        example: company.flatMap { brands.profile(slug: $0.slug).value?.example }.map {
          LocalizedStringResource(String.LocalizationValue($0))
        },
        onSubmit: { send($0, replacing: request) })
    }
  }

  @ViewBuilder
  private func actions(_ request: BrandRequest) -> some View {
    switch request.status {
    case .helps:
      Button {
        change(request)
      } label: {
        Text(
          "Fix something", tableName: "Brands",
          comment:
            "The button beside “Build my plan”, for a person to correct what we understood of what they want."
        )
      }
      .buttonStyle(.outline)

      if work.outcome?.needsAccount == true {
        CreateAccountButton()
      } else {
        BusyButton(isBusy: work.isRunning) {
          start(agreed: false)
        } label: {
          Text("Build my plan", tableName: "Brands")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    case .beyond:
      changeButton(request)

      Button {
        learnOnZoonk(request)
      } label: {
        Text("Learn it on Zoonk", tableName: "Brands")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    case .failed:
      changeButton(request)

      BusyButton(isBusy: work.isRunning) {
        readAgain(request)
      } label: {
        Text("Try again", tableName: "Brands")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    case .unsafe:
      changeButton(request)
    case .reading, .unclear:
      EmptyView()
    }
  }

  private func changeButton(_ request: BrandRequest) -> some View {
    Button {
      change(request)
    } label: {
      Text("Change it", tableName: "Brands")
    }
    .buttonStyle(.outline)
  }

  private var note: BarNote? {
    work.outcome.map { BarNote($0.message, reports: $0.isFailure ? .change : nil) }
  }

  private func title(of request: BrandRequest) -> LocalizedStringResource {
    switch request.status {
    case .helps, .reading, .unclear:
      LocalizedStringResource(
        "Here’s what we understood", table: "Brands",
        comment:
          "Title over what we understood from what a person wrote or sent to a company: their goal, what we saw in their file and the products that help."
      )
    case .beyond:
      LocalizedStringResource(
        "This one goes beyond \(request.company.name)", table: "Brands",
        comment:
          "Title when nothing a company makes helps with what a person wants. The value is its name, like “Halden Bikes”."
      )
    case .unsafe:
      LocalizedStringResource("We can’t help with this one", table: "Brands")
    case .failed:
      LocalizedStringResource("We couldn’t read this", table: "Brands")
    }
  }

  fileprivate static let goalLabel = Text(
    "Your goal", tableName: "Brands",
    comment: "The name of a line with what a person wants to get done, on a company's page.")

  private func sendIfNew() {
    guard requestID == nil, !work.isRunning, case .send(_, let words) = ask else { return }
    send(words, replacing: nil)
  }

  private func send(_ words: String, replacing: BrandRequest?) {
    let slug: String? =
      if let replacing { replacing.company.slug } else if case .send(let slug, _) = ask {
        slug
      } else { nil }

    guard let slug else { return }

    self.words = words
    work.run { [store] in
      do {
        let sent = try await store.send(words, to: slug, replacing: replacing)
        try Task.checkCancellation()
        requestID = sent.id
        isChanging = false
        await store.request(id: sent.id).load()
        return nil
      } catch is CancellationError {
        return nil
      } catch {
        return .starting(error)
      }
    }
  }

  private func readAgain(_ request: BrandRequest) {
    work.run { [store] in
      do {
        _ = try await store.readAgain(id: request.id)
        return nil
      } catch is CancellationError {
        return nil
      } catch {
        return .starting(error)
      }
    }
  }

  private func change(_ request: BrandRequest) {
    work.leave()
    words = request.words
    isChanging = true
  }

  private func learnOnZoonk(_ request: BrandRequest) {
    router.dismissTask()
    router.open(.startGoal(goal: request.words.isEmpty ? request.need : request.words))
  }

  private func start(agreed: Bool) {
    guard let requestID else { return }

    work.run { [store] in
      do {
        switch try await store.start(id: requestID, agreed: agreed) {
        case .consentNeeded:
          // An answer that still asks after the person agreed can't be accepted here.
          if agreed { return .planFailed }
          asksConsent = true
        case .started:
          router.showRoot(of: .today)
        }
        return nil
      } catch is CancellationError {
        return nil
      } catch {
        let refusal = GoalError.creating(error)
        return refusal.isFailure ? .planFailed : refusal
      }
    }
  }

  /// A run that ended before its answer was saved reads it again a moment later.
  private func readResult(_ id: String) async -> Bool {
    let resource = store.request(id: id)

    for attempt in 0..<5 {
      await resource.refresh()

      if let status = resource.value?.status, status != .reading {
        return true
      }

      guard (try? await Task.sleep(for: .seconds(attempt + 1))) != nil else {
        return true
      }
    }

    return false
  }
}

extension GoalError {
  fileprivate static let planFailed = GoalError(
    message: LocalizedStringResource("We couldn’t start your plan. Try again.", table: "Brands"),
    isFailure: true)
}

/// One step on a company's page: the company at the top, one title, then what the step says.
private struct RequestList<Content: View>: View {
  let title: LocalizedStringResource
  let company: Brand?
  @ViewBuilder let content: Content

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 20) {
          if let company {
            CompanyLine(company: company)
          }

          PageHeader(title)
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      content
    }
  }
}

/// A company's mark and name, over a step about it.
struct CompanyLine: View {
  let company: Brand

  var body: some View {
    HStack(spacing: 10) {
      CompanyMark(company, size: 28)

      Text(verbatim: company.name)
        .typeStyle(.rowTitle.weight(.semibold))
        .foregroundStyle(Color(.foreground))
    }
  }
}

private struct RequestFacts: View {
  let request: BrandRequest

  var body: some View {
    Section {
      FactRow(
        label: AskScreen.goalLabel,
        value: Text(verbatim: (request.need ?? request.words).labelCased()))

      if let line = request.fileLine {
        FactRow(label: fileLabel, value: Text(verbatim: line))
      }
    }
  }

  private var fileLabel: Text {
    if request.files.count > 1 {
      Text("Your files", tableName: "Brands")
    } else if request.files.first?.isPhoto == true {
      Text(
        "Your photo", tableName: "Brands",
        comment: "The name of a line saying what we saw in the photo a person sent.")
    } else {
      Text("Your file", tableName: "Brands")
    }
  }
}

/// Main's `Fact`: a quiet name over what it is.
private struct FactRow: View {
  let label: Text
  let value: Text

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      label
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)

      value
        .typeStyle(.reading.weight(.medium))
        .foregroundStyle(Color(.foreground))
    }
    .accessibilityElement(children: .combine)
  }
}

/// What the company makes that helps, each with why; nil while it's worked out.
private struct RequestProducts: View {
  let products: [BrandRequest.Product]?

  var body: some View {
    if products?.isEmpty != true {
      Section {
        if let products {
          ForEach(products) { product in
            ListRow(Text(verbatim: product.name), description: Text(verbatim: product.line)) {
              ProductMark(product: product)
            }
          }
        } else {
          ForEach(0..<3) { row in
            ListRow(
              Text(verbatim: ["Product", "A longer product", "Item"][row]),
              description: Text(verbatim: "What it does for the person")
            ) {
              RoundedRectangle(cornerRadius: 9, style: .continuous)
                .fill(.muted)
                .frame(width: 40, height: 40)
            }
            .redacted(reason: .placeholder)
            .accessibilityElement(children: .ignore)
            .accessibilityHidden(true)
          }
        }
      } header: {
        SectionTitle(
          Text(
            "What will help", tableName: "Brands",
            comment:
              "The title over a company's products that help with what a person wants to get done.")
        )
      }
    }
  }
}

/// What a company makes, by its own picture, or by the first letter of its name.
private struct ProductMark: View {
  @Environment(\.imageLoader) private var images
  @ScaledMetric(relativeTo: .body) private var size = 40.0

  let product: BrandRequest.Product

  var body: some View {
    Group {
      if let url = product.imageURL, let images {
        ArtworkImage(loader: images, token: nil, url: url) { phase in
          if case .loaded(let image) = phase {
            image.resizable().scaledToFill()
          } else {
            letter
          }
        }
      } else {
        letter
      }
    }
    .frame(width: size, height: size)
    .clipShape(RoundedRectangle(cornerRadius: size * 0.22, style: .continuous))
    .accessibilityHidden(true)
  }

  private var letter: some View {
    Text(verbatim: product.name.prefix(1).uppercased())
      .typeStyle(TypeStyle(size: size * 0.42, relativeTo: .body, weight: .semibold))
      .dynamicTypeSize(.large)
      .foregroundStyle(Color(.foreground))
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(.muted)
  }
}

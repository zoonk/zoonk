import SwiftUI

/// Main's `/ask`: what a person brought to a company, from the moment it's sent: their own words
/// while they're read, then what we understood and what helps, or an honest way on when nothing the
/// company makes does.
struct AskScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandRequestsStore.self) private var store
  @Environment(BrandsStore.self) private var brands
  @Environment(SessionStore.self) private var session

  let ask: BrandAsk

  @State private var requestID: String?
  @State private var words: String
  /// What was last sent with them.
  @State private var files: [BrandRequest.File]
  /// The box's material, what was sent back in it to change.
  @State private var composer: MaterialComposer
  @State private var isChanging = false
  @State private var asksConsent = false
  /// The first send ended without a request, so what was sent is back in the box.
  @State private var isReturned = false
  /// Sending the words, reading them again or starting the plan: one at a time.
  @State private var work = VisitRequest<GoalError>()

  init(ask: BrandAsk) {
    self.ask = ask

    switch ask {
    case .request(let id):
      _requestID = State(initialValue: id)
      _words = State(initialValue: "")
      _files = State(initialValue: [])
      _composer = State(initialValue: MaterialComposer(sent: []))
    case .send(_, let words, let files):
      _words = State(initialValue: words)
      _files = State(initialValue: files)
      _composer = State(initialValue: MaterialComposer(sent: files))
    }
  }

  private var request: BrandRequest? {
    requestID.flatMap { store.request(id: $0).value }
  }

  private var company: Brand? {
    if let request { return request.company }
    if case .send(let slug, _, _) = ask { return brands.known(slug: slug) }
    return nil
  }

  var body: some View {
    NavigationStack {
      content
        .lonePage()
        .closesTask()
        .barName(Text(verbatim: company?.name ?? ""))
    }
    .loads(company.map { [brands.profile(slug: $0.slug)] } ?? [], refreshable: false)
    .presentsSheet(isPresented: $asksConsent) {
      if let company {
        ContinueToBrandSheet(
          company: company, isStarting: work.isRunning, error: work.outcome,
          agree: { start(agreed: true) })
      }
    }
    .onAppear(perform: sendIfNew)
    // An account or a plan they got meanwhile may be what stopped them.
    .onChange(of: session.authenticatedSession) { work.outcome = nil }
    .onChange(of: request?.id, initial: true) {
      if let request, case .request = ask { putBack(request) }
    }
    .onVisitEnd {
      work.leave()
      composer.leave()
    }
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
          BrandPageFailure { await resource.refresh() }
        case .idle, .loading:
          PageLoading()
        }
      }
      .loads(resource, refreshable: false)
    } else if !isReturned || work.isRunning {
      reading(words: words, files: files)
    } else {
      box(replacing: nil)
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
        readResult: { await store.request(id: request.id).reread { $0.status != .reading } },
        content: { reading(words: request.words, files: request.files, run: $0) })
    } else {
      CompanyStepList(title: String(localized: title(of: request)), company: request.company) {
        if request.status != .unsafe {
          RequestFacts(request: request)
        }

        RequestProducts(products: request.products)

        // Last, since it holds its room before the App Store answers.
        if request.status == .unrecognized {
          Section {
            UpdateOffer()
              .buttonStyle(.outline)
              .listRowSeparator(.hidden)
          }
        }
      }
      .bottomBar(note: note) { actions(request) }
    }
  }

  private func reading(
    words: String, files: [BrandRequest.File], run: FollowedRun? = nil
  ) -> some View {
    CompanyStepList(
      title: files.first?.isPhoto == true
        ? String(
          localized: "Looking at your photo", table: "Brands",
          comment: "Title while we look at the photo a person sent a company.")
        : String(
          localized: "Finding what will help", table: "Brands",
          comment:
            "Title while we work out which of a company's products help with what a person wants."),
      company: company
    ) {
      if let failure = run?.failure {
        GenerationFailureSection(
          failure: failure, isActing: run?.isRestarting == true, act: run?.retry)
      }

      Section {
        if !words.isEmpty {
          FactRow(label: Self.goalLabel, value: Text(verbatim: words.labelCased()))
        }

        if !files.isEmpty {
          FactRow(label: Text(files.label), value: nil)
        }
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

    return CompanyStepList(title: String(localized: title), company: company) {
      Section {
        CompanyBox(
          words: $words, composer: composer,
          example: company.map {
            String(
              localized: "get started with \($0.name)", table: "Brands",
              comment:
                "The gray example after “I want to” in the box on a brand's page. The value is something it makes, like “Lumen One”."
            )
          } ?? ""
        ) { words, files in
          send(words, files: files, replacing: request)
        }
      }

      if let error = work.outcome {
        GoalErrorSection(error: error)
      }
    }
  }

  @ViewBuilder
  private func actions(_ request: BrandRequest) -> some View {
    switch request.status {
    case .helps:
      if work.outcome?.needsAccount == true {
        LogInButton()
          .quietAction()

        CreateAccountButton()
      } else {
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
    case .unrecognized, .unsafe:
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
    work.outcome?.companyNote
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
    case .unrecognized:
      .cantShowYet
    }
  }

  fileprivate static let goalLabel = Text(
    "Your goal", tableName: "Brands",
    comment: "The name of a line with what a person wants to get done, on a company's page.")

  private func sendIfNew() {
    guard requestID == nil, !isReturned, !work.isRunning, case .send(_, let words, let files) = ask
    else { return }
    send(words, files: files, replacing: nil)
  }

  private func send(
    _ words: String, files: [BrandRequest.File], replacing: BrandRequest?
  ) {
    let slug: String? =
      if let replacing { replacing.company.slug } else if case .send(let slug, _, _) = ask {
        slug
      } else { nil }

    guard let slug else { return }

    self.words = words
    self.files = files
    work.run { [store] in
      do {
        let sent = try await store.send(
          words, files: files, to: slug, replacing: replacing)
        try Task.checkCancellation()
        requestID = sent.id
        isChanging = false
        // Read even when it's known: the same words sent again answer with the request they made.
        await store.request(id: sent.id).refresh()
        return nil
      } catch is CancellationError {
        return nil
      } catch OnboardingError.materialUnavailable(let ids) {
        // The box's own notes name what's gone.
        composer.items = composer.items.marking(unavailable: ids)
        return nil
      } catch {
        return .starting(error)
      }
    } then: { _ in
      isReturned = requestID == nil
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
    putBack(request)
    isChanging = true
  }

  private func putBack(_ request: BrandRequest) {
    words = request.words
    composer.items = request.files.map { BoxMaterial(sent: $0) }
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
          asksConsent = false
          router.showRoot(of: .learn)
        case .courseGone, .jobClosed, .subscriptionNeeded:
          return .planFailed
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
}

extension GoalError {
  static let planFailed = GoalError(
    message: LocalizedStringResource("We couldn’t start your plan. Try again.", table: "Brands"),
    isFailure: true)
}

private struct RequestFacts: View {
  let request: BrandRequest

  var body: some View {
    Section {
      FactRow(
        label: AskScreen.goalLabel,
        value: Text(verbatim: (request.need ?? request.words).labelCased()))

      if let line = request.fileLine {
        FactRow(label: Text(request.files.label), value: Text(verbatim: line))
      }
    }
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
  @Environment(\.displayScale) private var displayScale
  @ScaledMetric(relativeTo: .body) private var size = 40.0

  let product: BrandRequest.Product

  var body: some View {
    Group {
      if let url = product.imageURL, let images {
        ArtworkImage(loader: images, token: nil, url: url) { phase in
          if case .loaded(let image) = phase {
            image.resizable().scaledToFill()
              .frame(width: size, height: size)
              .background(.white)
              .overlay {
                // So a picture on white still has the tile's shape on a white page.
                RoundedRectangle(cornerRadius: size * 0.22, style: .continuous)
                  .strokeBorder(Color(.foreground).opacity(0.1), lineWidth: 1 / displayScale)
              }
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

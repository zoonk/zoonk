import StoreKit
import SwiftUI

struct SubscriptionScreen: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(SessionStore.self) private var session

  var body: some View {
    NavigationStack {
      Group {
        if session.state == .unavailable {
          AccountUnavailable()
        } else if session.state == .restoring {
          ProgressView()
        } else {
          SubscriptionView(restorePlacement: .topBarLeading)
        }
      }
      .subscriptionPageTitle()
      .sheetClose { dismiss() }
    }
  }
}

extension View {
  /// Settings' name for the page, the same in every state and from every entry, over its
  /// `SubscriptionHeader`; "Plus" heads its first section.
  func subscriptionPageTitle() -> some View {
    barTitleAfterHero(String(localized: "Subscription", table: "Subscriptions"))
  }
}

private struct SubscriptionHeader: View {
  var body: some View {
    PageHeader(LocalizedStringResource("Subscription", table: "Subscriptions"))
  }
}

struct SubscriptionView: View {
  @Environment(\.openURL) private var openURL
  @Environment(\.purchase) private var purchase
  @Environment(AppStoreSubscriptionStore.self) private var subscriptions
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Environment(SettingsStore.self) private var settings
  @State private var openedPlan: AccountSubscription?
  @State private var boughtHere = false
  @State private var pickedPlan = AppStoreSubscriptionProduct.plusMonthly
  @State private var isPaymentPending = false
  @State private var isSigningIn = false

  let restorePlacement: ToolbarItemPlacement

  var body: some View {
    Group {
      switch page {
      case .offer:
        if let unpaid {
          UnpaidPlusView(web: unpaid)
        } else if session.account != nil, settings.allowance.value == nil {
          allowanceWait
        } else if let company = settings.allowance.value?.coveredBy {
          CoveredPlusView(company: company)
        } else {
          offer
        }
      case .plan(let plan, let refusesPurchase):
        PlusStatusView(subscription: plan, refusesPurchase: refusesPurchase)
      }
    }
    // Plus bought elsewhere since the account was read must show as the plan, not as an offer to
    // pay twice.
    .loads(settings.webPlus, settings.allowance, refreshable: false)
    .onChange(of: session.account?.user.id) {
      isPaymentPending = false
    }
    .task(id: session.account?.user.id) {
      await session.reconcileSynchronizedCredential()
      openedPlan = session.account?.account.subscription
    }
    .alert(isPresented: alertIsPresented) {
      let dismissButton = Alert.Button.default(
        Text(
          "OK",
          tableName: "Subscriptions",
          comment: "Dismisses a subscription status message")
      ) {
        subscriptions.clearAlert()
      }

      // Android offers the same help beside the same message.
      return if subscriptions.alert == .synchronizationFailed {
        Alert(
          title: alertTitle,
          message: alertMessage,
          primaryButton: .default(
            Text(
              "Get help",
              tableName: "Subscriptions",
              comment: "Opens Zoonk's Help page when a purchase couldn't be confirmed yet")
          ) {
            subscriptions.clearAlert()
            openURL(AccountLinks.support)
          },
          secondaryButton: dismissButton)
      } else {
        Alert(title: alertTitle, message: alertMessage, dismissButton: dismissButton)
      }
    }
    .reportsShownFailure(.change, when: subscriptions.alert?.isFailure == true)
  }

  /// Their company may pay for Plus already, so the offer waits until that's known.
  @ViewBuilder private var allowanceWait: some View {
    if case .failed = settings.allowance.state {
      PageLoadFailure {
        Label {
          Text(
            "This page didn’t load", tableName: "Subscriptions",
            comment: "The subscription page didn't load")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await settings.allowance.refresh()
      }
    } else {
      PageLoading()
    }
  }

  /// Without Plus, a website renewal that couldn't be charged replaces the offer, as on main.
  private var unpaid: WebPlus? {
    guard session.account?.account.subscription == nil, let web = settings.webPlus.value,
      web.state == .unpaid
    else {
      return nil
    }

    return web
  }

  private var page: SubscriptionPage {
    SubscriptionPage(
      current: session.account?.account.subscription, openedPlan: openedPlan,
      boughtHere: boughtHere)
  }

  private var viewer: PlusViewer {
    guard session.account != nil else {
      return .visitor
    }

    if learner.summary.value?.identity.isAnonymous == true {
      return .guest
    }

    return settings.allowance.value?.tier == .free ? .free : .subscribed
  }

  private var offer: some View {
    PlusOfferPage(
      plans: settings.plusPlans, picked: $pickedPlan, canPick: !isPaymentPending,
      freePlan: settings.freePlan, viewer: viewer, allowance: settings.allowance.value,
      signIn: { isSigningIn = true }
    )
    .disabled(subscriptions.isPurchasing)
    .bottomBar {
      if !settings.plusPlans.state.hasNoPlans {
        subscribeAction
      }
    }
    // Over the offer, so signing in leads back to it with the plan still picked.
    .sheet(isPresented: $isSigningIn) {
      AccountSheet(signsIn: true)
        .zoonkSheet()
    }
    .loads(settings.freePlan, settings.plusPlans, refreshable: false)
    .toolbar {
      if viewer == .free || viewer == .subscribed {
        ToolbarItem(placement: restorePlacement) {
          restorePurchasesButton
        }
      }
    }
  }

  private var pendingLine: String? {
    isPaymentPending
      ? String(
        localized: "Your payment is pending. Plus starts once the App Store confirms it.",
        table: "Subscriptions",
        comment:
          "Over the Subscribe button, after buying Plus when the payment waits for a parent's or a bank's approval"
      ) : nil
  }

  /// What a tap buys stays over the button wherever the page is scrolled. The button fills the bar
  /// on every width, under the price centered over it.
  private var subscribeAction: some View {
    let plan = settings.plusPlans.value?.plan(pickedPlan)

    return VStack(spacing: 8) {
      if let pendingLine {
        Text(pendingLine)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.center)
      } else {
        PlanPrice(plan: plan)
      }

      BusyButton(isBusy: subscriptions.isPurchasing) {
        if let plan { subscribe(to: plan) }
      } label: {
        Text("Subscribe", tableName: "Subscriptions")
      }
      .buttonStyle(.mainAction)
      .environment(\.mainActionFillsRow, true)
      .disabled(plan == nil || isPaymentPending)
    }
    .announcesStatus(pendingLine)
  }

  private func subscribe(to plan: Product) {
    guard let buyer = session.account?.user.id, viewer != .guest else {
      isSigningIn = true
      return
    }

    boughtHere = true

    Task {
      boughtHere = await subscriptions.purchase(
        { await buy(plan, for: buyer) },
        owner: { session.subscriptionOwner },
        synchronize: { signedTransaction, expectedAccountID in
          await session.synchronizeAppleSubscription(
            signedTransaction: signedTransaction,
            expectedAccountID: expectedAccountID)
        })
    }
  }

  /// Reads the account again first: it can be a guest's, which no purchase could be restored to, or
  /// have got Plus elsewhere, which the page then shows instead of the App Store's sheet. The account
  /// is read last, so another window can't switch it between the answer and the purchase.
  private func buy(
    _ plan: Product, for buyer: String
  ) async -> AppStoreSubscriptionPurchaseOutcome {
    await learner.summary.load()

    guard let account = await session.refreshAccount(), account.user.id == buyer,
      let appAccountToken = UUID(uuidString: buyer),
      let isGuest = learner.summary.value?.identity.isAnonymous
    else {
      return .failed
    }

    if isGuest {
      isSigningIn = true
      return .cancelled
    }

    guard account.account.subscription == nil else {
      return .cancelled
    }

    UsageAnalytics.track(.subscriptionCheckoutStarted(.init(productID: plan.id)))

    let outcome = await StoreKitSubscriptionClient.purchaseOutcome {
      try await purchase(plan, options: [.appAccountToken(appAccountToken)])
    }

    if case .pending = outcome {
      isPaymentPending = true
    }

    return outcome
  }

  private var alertIsPresented: Binding<Bool> {
    Binding(
      get: { subscriptions.alert != nil },
      set: { isPresented in
        if !isPresented {
          subscriptions.clearAlert()
        }
      })
  }

  private var restorePurchasesButton: some View {
    BusyButton(isBusy: subscriptions.isRestoring, icon: .retry) {
      Task {
        await subscriptions.restorePurchases(
          owner: { session.subscriptionOwner },
          synchronize: { signedTransaction, expectedAccountID in
            await session.synchronizeAppleSubscription(
              signedTransaction: signedTransaction,
              expectedAccountID: expectedAccountID)
          })
      }
    } label: {
      Text(
        "Restore Purchases",
        tableName: "Subscriptions",
        comment: "Restores App Store purchases and synchronizes them with the Zoonk account")
    }
  }

  private var alertTitle: Text {
    switch subscriptions.alert {
    case .accountMismatch:
      Text(
        "Purchase linked to another account",
        tableName: "Subscriptions",
        comment: "Title shown when an App Store purchase belongs to another Zoonk account")
    case .authenticationRequired:
      Text(
        "Log in again",
        tableName: "Subscriptions")
    case .invalidPurchase:
      Text(
        "Purchase couldn’t be linked",
        tableName: "Subscriptions",
        comment: "Title shown when Zoonk cannot accept a verified App Store purchase")
    case .noActiveSubscriptionFound:
      Text(
        "No active subscription found",
        tableName: "Subscriptions",
        comment: "Title shown when restored App Store purchases do not currently provide Plus")
    case .noPurchasesFound:
      Text(
        "No purchases found",
        tableName: "Subscriptions",
        comment: "Title shown when restore finds no eligible App Store purchases")
    case .purchaseFailed:
      Text(
        "Purchase not completed",
        tableName: "Subscriptions",
        comment: "Title shown when an App Store purchase fails")
    case .purchasesRestored:
      Text(
        "Purchases restored",
        tableName: "Subscriptions",
        comment: "Title shown when App Store purchases were restored")
    case .restoreFailed:
      Text(
        "Couldn’t restore purchases",
        tableName: "Subscriptions",
        comment: "Title shown when restoring App Store purchases fails")
    case .synchronizationFailed:
      Text(
        "Your purchase went through",
        tableName: "Subscriptions",
        comment: "Title shown when Zoonk couldn't record a verified App Store purchase yet")
    case .verificationFailed:
      Text(
        "Purchase couldn’t be verified",
        tableName: "Subscriptions",
        comment: "Title shown when StoreKit cannot verify a purchase")
    case nil:
      Text(verbatim: "")
    }
  }

  private var alertMessage: Text? {
    switch subscriptions.alert {
    case .accountMismatch:
      Text(
        "Log in to the Zoonk account that bought it, or write to us at hello@zoonk.com.",
        tableName: "Subscriptions",
        comment: "Recovery guidance when an App Store purchase belongs to another Zoonk account")
    case .authenticationRequired:
      Text(
        "Your purchase is safe. Log in, then restore purchases.",
        tableName: "Subscriptions",
        comment: "Explains how to recover a purchase after the Zoonk session expires")
    case .invalidPurchase:
      Text(
        "Write to us at hello@zoonk.com and we’ll look into it.",
        tableName: "Subscriptions",
        comment: "Recovery guidance when Zoonk cannot accept a verified App Store purchase")
    case .noActiveSubscriptionFound:
      Text(
        "None of your App Store purchases include Plus right now.",
        tableName: "Subscriptions",
        comment: "Explains that restored App Store purchases do not grant an active subscription")
    case .noPurchasesFound:
      Text(
        "Make sure you’re signed in with the Apple Account used for the purchase, then try again.",
        tableName: "Subscriptions",
        comment: "Recovery guidance when restore finds no eligible App Store purchases")
    case .purchaseFailed:
      Text(
        "The App Store couldn’t complete the purchase. Try again.",
        tableName: "Subscriptions",
        comment: "Recovery guidance after an App Store purchase fails")
    case .purchasesRestored:
      Text(
        "Plus is on this account now.",
        tableName: "Subscriptions",
        comment: "Confirms restored purchases were synchronized with Zoonk")
    case .restoreFailed:
      Text(
        "Try restoring again in a moment.",
        tableName: "Subscriptions",
        comment:
          "Under “Couldn’t restore purchases”: the App Store or Zoonk couldn't finish restoring, whatever the cause"
      )
    case .synchronizationFailed:
      Text(
        "Plus isn’t on yet. We’ll try again when you come back.",
        tableName: "Subscriptions",
        comment:
          "Under “Your purchase went through”: Zoonk couldn't record the purchase yet, whether the connection or Zoonk failed, and retries when the app is opened again"
      )
    case .verificationFailed:
      Text(
        "Write to us at hello@zoonk.com and we’ll look into it.",
        tableName: "Subscriptions",
        comment: "Recovery guidance after StoreKit transaction verification fails")
    case nil:
      nil
    }
  }
}

private struct PlanPrice: View {
  let plan: Product?

  var body: some View {
    FactSegments(facts: [
      FactSegments.Fact(
        text: price, unit: per, spoken: per.map { "\(price) \($0)" })
    ])
    .typeStyle(.body.weight(.medium))
    .multilineTextAlignment(.center)
    .redacted(reason: plan == nil ? .placeholder : [])
    .accessibilityHidden(plan == nil)
  }

  private var price: String {
    plan?.displayPrice ?? PlusPlans.placeholderPrice
  }

  private var per: String? {
    switch plan?.id {
    case AppStoreSubscriptionProduct.plusMonthly:
      String(
        localized: "per month", table: "Subscriptions",
        comment: "After a plan's price, such as “$19.00 per month”")
    case AppStoreSubscriptionProduct.plusYearly:
      String(
        localized: "per year", table: "Subscriptions",
        comment: "After a plan's price, such as “$119.00 per year”")
    default: nil
    }
  }
}

/// A learner with Plus from any store or the web gets their plan instead of the App Store's offer,
/// so nobody pays twice.
enum SubscriptionPage: Equatable {
  case offer
  /// `refusesPurchase`: they came to buy Plus they already have.
  case plan(AccountSubscription, refusesPurchase: Bool)

  /// `openedPlan`, Plus as the account read when the screen opened, keeps its plan on screen when
  /// that Plus ends there, as a refund does, so the result shows. Plus that a purchase started here
  /// brings is no second purchase to refuse.
  init(current: AccountSubscription?, openedPlan: AccountSubscription?, boughtHere: Bool) {
    if let plan = current ?? openedPlan {
      self = .plan(plan, refusesPurchase: !boughtHere)
    } else {
      self = .offer
    }
  }
}

/// Who decides on Plus, as main's `PlusViewerState`: a guest has a session but no account.
private enum PlusViewer {
  case visitor
  case guest
  case free
  case subscribed
}

/// Plus leads with its plans, over what the learner has for free: Subscribe is always in the bar, so
/// the plans it buys are on the first screen at every text size.
private struct PlusOfferPage: View {
  let plans: Resource<PlusPlans>
  @Binding var picked: Product.ID
  let canPick: Bool
  let freePlan: Resource<FreePlan>
  let viewer: PlusViewer
  let allowance: PlanAllowance?
  let signIn: () -> Void

  var body: some View {
    let current = viewer == .free ? allowance.flatMap(FreeAllowanceCard.init) : nil

    ZoonkList {
      Section {
        SubscriptionHeader()
      }

      card {
        PlusCard(plans: plans, picked: $picked, canPick: canPick)
      }

      if let current {
        card { current }
      }

      switch freePlan.state {
      case .loaded(let limits):
        if viewer != .subscribed, current == nil {
          card {
            FreePlanCard(limits: limits, viewer: viewer, signIn: signIn)
          }
        }

        PlusQuestions(limits: limits, viewer: viewer)
      case .failed, .empty:
        card {
          LoadRetry(
            message: Text(
              "We couldn’t load what the free plan includes.", tableName: "Subscriptions",
              comment: "The free plan's limits failed to load on the Plus screen")
          ) {
            await freePlan.refresh()
          }
        }
      case .idle, .loading:
        EmptyView()
      }

      Section {
        PolicyLinks()
      }
    }
    // The price in the bar stays readable over the page scrolling under it.
    .scrollEdgeEffectStyle(.hard, for: .bottom)
  }

  /// A list row's buttons act as one; in a card each acts on its own.
  private func card(@ViewBuilder _ content: () -> some View) -> some View {
    Section {
      content()
        .buttonStyle(.borderless)
        .listRowSeparator(.hidden)
        .rowInsets(.all, 0)
    }
  }
}

private struct LoadRetry: View {
  let message: Text
  let retry: () async -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      message
        .foregroundStyle(.mutedForeground)

      Button {
        Task { await retry() }
      } label: {
        Text(
          "Try again", tableName: "Subscriptions",
          comment: "Loads the prices or the free plan's limits again")
      }
      .buttonStyle(.outline)
    }
  }
}

/// The links App Review asks for beside a subscription.
private struct PolicyLinks: View {
  var body: some View {
    AccessibilityStack(spacing: 20, stackedSpacing: 12) {
      Link(destination: AccountLinks.terms) {
        Text(
          "Terms of Service", tableName: "Account", comment: "Link to the terms of service"
        )
        .softLink()
      }

      Link(destination: AccountLinks.privacy) {
        Text("Privacy Policy", tableName: "Account", comment: "Link to the privacy policy")
          .softLink()
      }
    }
    .typeStyle(.note)
    .buttonStyle(.borderless)
    .foregroundStyle(.mutedForeground)
  }
}

/// Main's Plus card: the plans to pick from, both prices and what a year saves in sight, over what
/// Plus includes.
private struct PlusCard: View {
  let plans: Resource<PlusPlans>
  @Binding var picked: Product.ID
  /// False while a payment waits for approval, which the pick has to keep matching.
  let canPick: Bool

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 16) {
        switch plans.state {
        case .loaded(let plans):
          choice(plans)
        case .idle, .loading:
          choice(nil)
        case .failed, .empty:
          LoadRetry(
            message: Text(
              "We couldn’t load the prices.", tableName: "Subscriptions",
              comment: "On the Plus card, when the App Store didn't answer with the plans' prices")
          ) {
            await plans.refresh()
          }
        }

        Divider()

        Text(
          "Every goal\u{00A0}· every lesson", tableName: "Subscriptions",
          comment: "What Zoonk Plus includes, in one line"
        )
        .typeStyle(.body.weight(.medium))

        PlusBenefits()
      }
      .padding(.top, 8)
    } label: {
      Text(
        "Plus", tableName: "Subscriptions",
        comment:
          "The plan's name beside Subscription in a menu, shown only to subscribers: the plan they have."
      )
      .typeStyle(.section)
      .accessibilityAddTraits(.isHeader)
    }
  }

  private func choice(_ plans: PlusPlans?) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      DividedRows {
        ForEach(plans?.products.map(\.id) ?? AppStoreSubscriptionProduct.productIDs, id: \.self) {
          row($0, plans: plans)
        }
      }
      .disabled(plans == nil || !canPick)
      .accessibilityElement(children: .contain)
      .accessibilityHidden(plans == nil)
      .accessibilityLabel(
        Text(
          "Billing period", tableName: "Subscriptions",
          comment: "VoiceOver: names the choice between paying for Plus monthly and yearly"))

      Text("Cancel anytime.", tableName: "Subscriptions")
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }

  @ViewBuilder
  private func row(_ id: Product.ID, plans: PlusPlans?) -> some View {
    let words = PlanWords(id: id, plans: plans)

    if plans?.products.count == 1 {
      words
    } else {
      ChoiceRow(isPicked: picked == id) {
        picked = id
      } words: {
        words
      }
    }
  }
}

/// A plan's name and what a year saves, with its price at the row's end. Stacked, the price follows
/// the name, so the saving is never in sight without it.
private struct PlanWords: View {
  let id: Product.ID
  let plans: PlusPlans?

  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    Group {
      if isStacked {
        VStack(alignment: .leading, spacing: 2) {
          ChoiceWords(title: title)
          price
          saving?
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
      } else {
        HStack(spacing: 12) {
          ChoiceWords(title: title, detail: saving)
            .frame(maxWidth: .infinity, alignment: .leading)
          price
        }
      }
    }
    .redacted(reason: plans == nil ? .placeholder : [])
  }

  private var isYearly: Bool { id == AppStoreSubscriptionProduct.plusYearly }

  private var title: Text {
    isYearly
      ? Text("Yearly", tableName: "Subscriptions")
      : Text(
        "Monthly", tableName: "Subscriptions",
        comment: "[billing-period] Paying every month, beside “Yearly”.")
  }

  private var price: some View {
    Text(verbatim: plans?.plan(id)?.displayPrice ?? PlusPlans.placeholderPrice)
      .typeStyle(.section)
      .foregroundStyle(Color(.foreground))
  }

  private var saving: Text? {
    guard isYearly, let amount = plans == nil ? PlusPlans.placeholderPrice : plans?.yearlySavings
    else {
      return nil
    }

    return Text(
      "save \(amount)", tableName: "Subscriptions",
      comment: "Beside the yearly plan: how much less a year costs than twelve months")
  }
}

/// What Zoonk Plus includes, as main's `PlusBenefits` lists it.
struct PlusBenefits: View {
  static let count = 5

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      benefit(
        Text(
          "Your whole study plan, with no monthly limit on lessons", tableName: "Subscriptions"))
      benefit(
        Text(
          "Mock exams, timed like the real one", tableName: "Subscriptions",
          comment: "[benefit] A benefit of Plus."))
      benefit(
        Text(
          "An AI study buddy whenever you’re stuck", tableName: "Subscriptions"))
      benefit(
        Text(
          "More speaking practice calls", tableName: "Subscriptions"))
      benefit(
        Text(
          "A certificate for every course and level you finish", tableName: "Subscriptions"))
    }
  }

  private func benefit(_ title: Text) -> some View {
    CheckItem(title: title)
  }
}

private struct PlusNameRow: View {
  let state: PlanStatus.State

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Text("Plus", tableName: "Subscriptions", comment: "Zoonk Plus, the plan's name")
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)

      Spacer(minLength: 0)

      PlanStatus(state: state)
    }
  }
}

private struct PlusIncludedRow: View {
  @Binding var isOpen: Bool

  var body: some View {
    Button {
      isOpen = true
    } label: {
      ListRow(Text("What’s included", tableName: "Subscriptions")) {
        RowSymbol("checklist")
      } trailing: {
        Text(verbatim: "\(PlusBenefits.count)")
          .typeStyle(.data)
      }
      .disclosureChevron()
    }
    .foregroundStyle(.primary)
  }
}

extension View {
  fileprivate func plusIncludedSheet(isPresented: Binding<Bool>) -> some View {
    sheet(isPresented: isPresented) {
      DetailsSheet(title: Text("What’s included", tableName: "Subscriptions")) {
        Section {
          PlusBenefits()
            .listRowSeparator(.hidden)
        }
      }
    }
  }
}

/// Main's `CoveredPlan`: Plus somebody's company pays for, which isn't theirs to buy, change or
/// cancel.
private struct CoveredPlusView: View {
  let company: String

  @State private var isShowingIncluded = false

  var body: some View {
    ZoonkList {
      Section {
        SubscriptionHeader()
      }

      Section {
        VStack(alignment: .leading, spacing: 20) {
          PlusNameRow(state: .active)
          PaidByNote(company: company)
        }
        .padding(.vertical, 8)
        .layoutBlock(.readout)
      }

      Section {
        PlusIncludedRow(isOpen: $isShowingIncluded)
      }
    }
    .plusIncludedSheet(isPresented: $isShowingIncluded)
  }
}

/// Main's current plan. A website plan shows its own state: under a store purchase it's a section
/// of its own, since the store's controls can't change it.
struct PlusStatusView: View {
  @Environment(SessionStore.self) private var session
  @Environment(SettingsStore.self) private var settings
  @Environment(AppStoreSubscriptionStore.self) private var subscriptions
  @State private var isAppStoreManagementPresented = false
  @State private var isShowingIncluded = false

  /// As it was when the screen opened, until the account says otherwise.
  let opened: AccountSubscription

  let refusesPurchase: Bool

  init(subscription: AccountSubscription, refusesPurchase: Bool = false) {
    opened = subscription
    self.refusesPurchase = refusesPurchase
  }

  private var subscription: AccountSubscription {
    session.account?.account.subscription ?? opened
  }

  private var isWebsite: Bool {
    subscription.provider == "stripe"
  }

  private var web: WebPlus? {
    settings.webPlus.value
  }

  var body: some View {
    ZoonkList {
      Section {
        SubscriptionHeader()
      }

      Section {
        VStack(alignment: .leading, spacing: 20) {
          PlusNameRow(state: state)

          if refusesPurchase, let alreadyHasPlus {
            alreadyHasPlus
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }

          if let planDate {
            PlanDateReadout(date: planDate)
          }
        }
        .padding(.vertical, 8)
        .layoutBlock(.readout)
      }

      Section {
        if !isWebsite {
          managedRow
        }

        if let web {
          WebsiteRow(web: web, besideStore: !isWebsite)
        }

        PlusIncludedRow(isOpen: $isShowingIncluded)
      }
    }
    .plusIncludedSheet(isPresented: $isShowingIncluded)
    .loads(settings.webPlus, refreshable: false)
    .refreshable {
      await reloadPlan()
    }
    .manageSubscriptionsSheet(isPresented: $isAppStoreManagementPresented)
    .onChange(of: isAppStoreManagementPresented) { _, isPresented in
      if !isPresented {
        Task { await reloadPlan() }
      }
    }
  }

  /// Apple's own settings change a renewal without a purchase, so its entitlement goes through the
  /// sync a purchase does, which reads the renewal from Apple.
  private func reloadPlan() async {
    async let web: Void = settings.webPlus.refresh()

    await subscriptions.reconcileCurrentEntitlements(
      synchronizationScope: session.account?.user.id
    ) { signedTransaction, expectedAccountID in
      await session.synchronizeAppleSubscription(
        signedTransaction: signedTransaction, expectedAccountID: expectedAccountID)
    }

    await session.reconcileSynchronizedCredential()
    await web
  }

  /// Main and Android say the same. Plus that Zoonk added says nothing here when its date line,
  /// "You have Plus until…", already says it.
  private var alreadyHasPlus: Text? {
    switch subscription.provider {
    case "apple":
      Text(
        "You already have Plus through the App Store.", tableName: "Subscriptions"
      )
    case "google":
      Text(
        "You already have Plus through Google Play.", tableName: "Subscriptions"
      )
    case "stripe":
      Text(
        "You already have Plus through the Zoonk website.", tableName: "Subscriptions"
      )
    default:
      planDate == nil ? Text("You already have Plus.", tableName: "Subscriptions") : nil
    }
  }

  private var state: PlanStatus.State {
    if isWebsite {
      switch web?.state {
      case .ending: return .ending
      case .unpaid: return .unpaid
      default: return .active
      }
    }

    return subscription.endsAt == nil ? .active : .ending
  }

  private var planDate: PlanDateReadout.PlanDay? {
    guard !isWebsite else {
      guard let web, web.state != .unpaid, let end = web.periodEnd else {
        return nil
      }

      return PlanDateReadout.PlanDay(kind: web.state == .ending ? .ends : .renews, moment: end)
    }

    if let endsAt = subscription.endsAt {
      return PlanDateReadout.PlanDay(kind: .ends, moment: endsAt)
    }

    // Nobody pays for a Plus that Zoonk added, so it has an end, not a renewal.
    return subscription.periodEnd.map {
      PlanDateReadout.PlanDay(
        kind: StoreSubscriptionProvider(rawValue: subscription.provider) == nil ? .until : .renews,
        moment: $0)
    }
  }

  /// Main's `ManagedSourceRow`: where the purchase was made, and the way to change it.
  @ViewBuilder
  private var managedRow: some View {
    switch StoreSubscriptionProvider(rawValue: subscription.provider) {
    case .apple:
      Button {
        isAppStoreManagementPresented = true
      } label: {
        SourceRow(
          title: Text(
            "Through the App Store", tableName: "Subscriptions",
            comment:
              "On the subscription page, labels Plus bought in the App Store, where it's managed."),
          systemImage: "iphone"
        ) {
          Image(systemName: "arrow.up.right.square")
            .foregroundStyle(.mutedForeground)
        }
      }
      .foregroundStyle(.primary)
    case .google:
      Link(destination: URL(string: "https://play.google.com/store/account/subscriptions")!) {
        SourceRow(
          title: Text(
            "Through Google Play", tableName: "Subscriptions",
            comment:
              "On the subscription page, labels Plus bought in Google Play, where it's managed."),
          systemImage: "iphone"
        ) {
          Image(systemName: "arrow.up.right.square")
            .foregroundStyle(.mutedForeground)
        }
      }
      .foregroundStyle(.primary)
    case nil:
      SourceRow(
        title: Text(
          "Added by Zoonk", tableName: "Subscriptions",
          comment:
            "On the subscription page, labels Plus that Zoonk added to the learner's account for free."
        ),
        systemImage: "gift"
      ) {
        Link(destination: AccountLinks.support) {
          Label {
            Text("Write to us", tableName: "Subscriptions")
          } icon: {
            Image(systemName: "envelope")
          }
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      }
    }
  }
}

/// Main's `PlanStatus`: active quietly in ink; ending or unpaid in amber, which asks for a look.
private struct PlanStatus: View {
  enum State {
    case active
    case ending
    case unpaid
  }

  let state: State

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      Image(
        systemName: state == .active
          ? "checkmark.circle" : state == .ending ? "pause.circle" : "exclamationmark.circle"
      )
      .accessibilityHidden(true)

      switch state {
      case .active:
        Text("Active", tableName: "Subscriptions", comment: "Status for an active subscription")
      case .ending:
        Text("Ending", tableName: "Subscriptions", comment: "A subscription set to end")
      case .unpaid:
        Text(
          "Payment failed", tableName: "Subscriptions",
          comment:
            "Beside Plus on the subscription page when the last renewal payment didn't go through.")
      }
    }
    .typeStyle(.meta.weight(.medium))
    .foregroundStyle(state == .active ? Color(.foreground) : Color.warningText)
  }
}

/// Main's `PlanDateReadout`: the day Plus renews or ends, large, with a countdown only to an end.
/// VoiceOver hears the plan's sentence instead.
private struct PlanDateReadout: View {
  struct PlanDay {
    enum Kind {
      case ends
      case renews
      case until
    }

    let kind: Kind
    let moment: Date
  }

  let date: PlanDay

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    let unitFont = BigQuantity.unitFont(
      dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight, beside: .momentReadout)
    let daysLeft = max(0, Int((date.moment.timeIntervalSinceNow / 86_400).rounded(.up)))

    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 16) {
        bigDay(unitFont: unitFont)
        Spacer(minLength: 0)
        left(daysLeft)
      }

      VStack(alignment: .leading, spacing: 4) {
        bigDay(unitFont: unitFont)
        left(daysLeft)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(sentence)
  }

  private func bigDay(unitFont: Font) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Group {
        if date.kind == .renews {
          Text(
            "renews", tableName: "Subscriptions",
            comment:
              "Small word before the big date on the Plus card of the subscription page: the day Plus renews, as in “renews Nov 27 2027”."
          )
        } else {
          Text(
            "until", tableName: "Subscriptions",
            comment:
              "Small word before the big date on the Plus card of the subscription page: the last day of Plus, as in “until Nov 27 2027”."
          )
        }
      }
      .font(unitFont)
      .foregroundStyle(.mutedForeground)

      Text(verbatim: PlanDate.moment(date.moment, .row, year: .never))
        .typeStyle(.momentReadout)
        .foregroundStyle(Color(.foreground))

      Text(verbatim: PlanDate.year(date.moment))
        .typeStyle(TypeStyle(size: 20, relativeTo: .title3, weight: .medium, isTabular: true))
        .foregroundStyle(.mutedForeground)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
  }

  @ViewBuilder private func left(_ days: Int) -> some View {
    if date.kind != .renews {
      Text(
        "\(days) days left", tableName: "Subscriptions",
        comment:
          "On the Plus card of the subscription page, beside the big date: how many days are left until it."
      )
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
    }
  }

  private var sentence: Text {
    switch date.kind {
    case .ends: plusEnds(on: date.moment)
    case .renews: renews(on: date.moment)
    case .until:
      Text(
        "You have Plus until \(day(date.moment)).", tableName: "Subscriptions",
        comment: "When Plus that Zoonk added to the account ends")
    }
  }
}

/// A row naming where Plus came from, with what changes it at its end.
private struct SourceRow<Trailing: View>: View {
  let title: Text
  let systemImage: String
  var status: PlanStatus.State?
  @ViewBuilder let trailing: Trailing

  var body: some View {
    RowLayout(valuePart: .declared) {
      RowSymbol(systemImage)
        .foregroundStyle(.mutedForeground)
    } words: {
      title
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
        .layoutPart(.label, text: title)
      if let status {
        PlanStatus(state: status)
          .layoutPart(.note)
      }
    } value: {
      trailing
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
        .layoutPart(.end, words: false)
    }
  }
}

/// Plus bought on the website, which only the website changes.
private struct WebsiteRow: View {
  let web: WebPlus
  let besideStore: Bool

  var body: some View {
    SourceRow(
      title: Text(
        "Through the website", tableName: "Subscriptions",
        comment:
          "On the subscription page, labels Plus bought on the Zoonk website, where it's managed."),
      systemImage: "creditcard", status: besideStore && web.state == .unpaid ? .unpaid : nil
    ) {
      Link(destination: AccountLinks.subscription) {
        if web.state == .unpaid {
          Text(
            "Update payment", tableName: "Subscriptions",
            comment:
              "At the end of the “Through the website” row when the last renewal payment failed: opens the website to fix it."
          )
        } else {
          Text(
            "Manage", tableName: "Subscriptions",
            comment:
              "At the end of the “Through the website” row: opens the website, where Plus bought there is changed."
          )
        }
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
  }
}

/// Main's page for a website renewal that couldn't be charged, in place of the offer.
private struct UnpaidPlusView: View {
  let web: WebPlus

  var body: some View {
    ZoonkList {
      Section {
        SubscriptionHeader()
      }

      Section {
        VStack(alignment: .leading, spacing: 6) {
          Text("Plus", tableName: "Subscriptions", comment: "Zoonk Plus, the plan's name")
            .typeStyle(.section)
            .accessibilityAddTraits(.isHeader)

          if let dateLine = web.dateLine {
            dateLine
              .foregroundStyle(.mutedForeground)
          }
        }
      }

      WebPlusSection(web: web, beside: false)
    }
  }
}

private struct WebPlusSection: View {
  let web: WebPlus
  let beside: Bool

  var body: some View {
    Section {
      if beside, let dateLine = web.dateLine {
        dateLine.foregroundStyle(.mutedForeground)
      }
      Link(destination: AccountLinks.subscription) {
        if web.state == .unpaid {
          Text(
            "Update your payment on the website, where you subscribed.", tableName: "Subscriptions",
            comment:
              "Follows \"Your last renewal payment failed.\" for a subscription bought on the website, which the app can't update."
          )
        } else {
          Text("Manage on the website", tableName: "Subscriptions")
        }
      }
      .buttonStyle(.ghost)
    } header: {
      SectionTitle(
        Text(
          "Through the website", tableName: "Subscriptions",
          comment:
            "On the subscription page, labels Plus bought on the Zoonk website, where it's managed."
        ))
    }
  }
}

extension WebPlus {
  /// Main's `getWebDateLine`.
  fileprivate var dateLine: Text? {
    if state == .unpaid {
      let failed = Text("Your last renewal payment failed.", tableName: "Subscriptions")

      return failed
    }

    return periodEnd.map { state == .ending ? plusEnds(on: $0) : renews(on: $0) }
  }
}

/// A subscription's day always names its year, as main's.
private func day(_ date: Date) -> String {
  PlanDate.moment(date, .row, year: .always)
}

private func plusEnds(on date: Date) -> Text {
  Text(
    "Plus ends on \(day(date)).", tableName: "Subscriptions", comment: "When Plus set to end ends")
}

private func renews(on date: Date) -> Text {
  Text("Renews on \(day(date)).", tableName: "Subscriptions", comment: "When Plus renews")
}

/// Main's Free card: what the free plan includes, against Plus above it.
private struct FreePlanCard: View {
  let limits: FreePlan
  let viewer: PlusViewer
  let signIn: () -> Void

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 12) {
        switch viewer {
        case .guest:
          VStack(alignment: .leading, spacing: 8) {
            Button(action: signIn) {
              Text(
                "Create a free account", tableName: "Subscriptions"
              )
              .frame(maxWidth: .infinity)
            }
            .buttonStyle(.outline)
            .controlSize(.large)

            note(
              Text(
                "No card needed.", tableName: "Subscriptions"
              ))
          }

          Divider()
        case .visitor, .free, .subscribed:
          EmptyView()
        }

        if let goals = limits.activeGoals, let lessons = limits.lessonsPer30Days {
          FactSegments(
            [
              String(
                localized: "\(goals) goals", table: "Subscriptions",
                locale: .appLanguage, comment: "How many goals the free plan has at a time"),
              String(
                localized: "\(lessons) lessons a month", table: "Subscriptions",
                locale: .appLanguage, comment: "Free plan: lessons a month"),
            ]
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }

        item(
          Text(
            "A study plan for your goal", tableName: "Subscriptions"))

        if let buddy = limits.buddyLine {
          item(Text(buddy))
        }

        item(
          Text(
            "Speaking practice calls", tableName: "Subscriptions"))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    } label: {
      Text("Free", tableName: "Subscriptions", comment: "The free plan's name")
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)
    }
  }

  private func note(_ text: Text) -> some View {
    text
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
  }

  private func item(_ title: Text) -> some View {
    CheckItem(title: title)
  }
}

/// Main's `FreeAllowance`: the Free plan a learner is on, leading in the Free card's place, each
/// allowance drawn as cells with what's left of it.
private struct FreeAllowanceCard: View {
  private struct Line: Identifiable {
    let id: String
    let title: Text
    let allowance: Allowance
  }

  private let lines: [Line]

  init?(_ plan: PlanAllowance) {
    let items = plan.items?.items ?? []

    func item(_ kind: LearnerAllowance.Item.Kind, total: (LearnerAllowance.Item) -> Int?)
      -> Allowance?
    {
      guard let item = items.first(where: { $0.kind == kind }), let left = item.remaining,
        let total = total(item)
      else {
        return nil
      }

      return Allowance(left: left, total: total)
    }

    let goals = plan.activeGoals.limit.map { limit in
      Allowance(left: max(0, limit - plan.activeGoals.used), total: limit)
    }

    lines = [
      item(.lessonStart, total: \.rollingLimit).map {
        Line(
          id: "lessons",
          title: Text(
            "Lessons", tableName: "Subscriptions",
            comment:
              "On the Free card of the subscription page, names the lessons a learner can start in 30 days."
          ), allowance: $0)
      },
      goals.map {
        Line(
          id: "goals",
          title: Text(
            "Goals at once", tableName: "Subscriptions",
            comment:
              "On the Free card of the subscription page, names how many goals a learner can follow at the same time."
          ), allowance: $0)
      },
      item(.upload, total: \.dailyLimit).map {
        Line(
          id: "uploads",
          title: Text(
            "Uploads today", tableName: "Subscriptions",
            comment:
              "On the Free card of the subscription page, names the files a learner can upload today."
          ), allowance: $0)
      },
    ].compactMap(\.self)

    if lines.isEmpty {
      return nil
    }
  }

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 20) {
        ForEach(lines) { line in
          VStack(alignment: .leading, spacing: 10) {
            AccessibilityStack(alignment: .firstTextBaseline, spacing: 12, stackedSpacing: 2) {
              line.title
                .typeStyle(.body.weight(.medium))

              Spacer(minLength: 0)

              Text(
                "\(line.allowance.left) of \(line.allowance.total) left",
                tableName: "Subscriptions",
                comment:
                  "On the Free card of the subscription page, how much of an allowance is left, such as “6 of 20 left”."
              )
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
            }
            .accessibilityElement(children: .combine)

            AllowanceCells(allowance: line.allowance, size: .screen)
              .accessibilityHidden(true)
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.top, 8)
    } label: {
      AccessibilityStack(alignment: .firstTextBaseline, spacing: 12, stackedSpacing: 4) {
        Text("Free", tableName: "Subscriptions", comment: "The free plan's name")
          .typeStyle(.section)
          .accessibilityAddTraits(.isHeader)

        Spacer(minLength: 0)

        HStack(spacing: 6) {
          Image(systemName: "checkmark.circle")
            .accessibilityHidden(true)

          Text(
            "What you have now", tableName: "Subscriptions",
            comment:
              "On the Free card, for a learner who doesn't have Plus: it tells them this card is what they have today. Don't call it a “plan” or use your language's word for the learner's study plan."
          )
        }
        .typeStyle(.note.weight(.medium))
      }
    }
  }
}

/// Main's pricing questions.
private struct PlusQuestions: View {
  let limits: FreePlan
  let viewer: PlusViewer

  var body: some View {
    Section {
      DisclosureGroup {
        freePlanAnswer
      } label: {
        question(
          Text("What’s free?", tableName: "Subscriptions", comment: "A pricing question"))
      }

      DisclosureGroup {
        answer(
          Text(
            "For normal study, yes. Lessons, goals and the AI study buddy only have limits that stop bots and automated tools. Speaking practice calls have daily and monthly limits, higher than on Free.",
            tableName: "Subscriptions",
            comment: "Answers whether Plus is unlimited, never in minutes"))

        Link(destination: AccountLinks.fairUse) {
          Text(
            "Read our fair use policy", tableName: "Subscriptions",
            comment: "Opens the fair use policy"
          )
          .softLink()
        }
      } label: {
        question(
          Text(
            "Is Plus really unlimited?", tableName: "Subscriptions"))
      }

      DisclosureGroup {
        answer(
          Text(
            "You keep Plus until the end of the period you already paid for. Then you’re back to free, and your goals and progress stay with you.",
            tableName: "Subscriptions",
            comment:
              "“Back to free” means using Zoonk without paying again. Don't call it a “free plan” or use your language's word for the learner's study plan."
          ))
      } label: {
        question(
          Text(
            "What happens if I cancel?", tableName: "Subscriptions"))
      }

      DisclosureGroup {
        answer(
          Text(
            "\(AttributedString.writeToUs) and we’ll look into it. Purchases in the App Store or Google Play follow Apple’s or Google’s refund rules.",
            tableName: "Subscriptions",
            comment: "Answers whether Plus can be refunded; the argument is the link “Write to us”"
          ))
      } label: {
        question(
          Text("Can I get a refund?", tableName: "Subscriptions"))
      }
    } header: {
      VStack(alignment: .leading, spacing: 4) {
        SectionTitle(
          Text(
            "Common questions", tableName: "Subscriptions",
            comment: "Title of the pricing questions"))

        Text(
          "Still unsure? \(AttributedString.askUs).", tableName: "Subscriptions",
          comment: "Under the pricing questions' title; the argument is the link “Ask us”"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
    }
  }

  @ViewBuilder
  private var freePlanAnswer: some View {
    if viewer == .visitor || viewer == .guest, let guestLessons = limits.guestLessons {
      answer(
        Text(
          "You can try \(guestLessons) lessons with no account. With a free account, you get:",
          tableName: "Subscriptions", comment: "Leads the free list for someone without an account"
        ))
    } else {
      answer(
        Text(
          "Without Plus, you get:", tableName: "Subscriptions"))
    }

    VStack(alignment: .leading, spacing: 6) {
      if let goals = limits.activeGoals {
        bullet(
          Text(
            "\(goals) goals at a time", tableName: "Subscriptions",
            comment: "Free plan: goals at a time"))
      }

      if let month = limits.lessonsPer30Days {
        bullet(
          Text(
            "\(month) lessons a month, across all your goals, exams included",
            tableName: "Subscriptions", comment: "Free plan: lessons a month"))
      }

      if let buddy = limits.buddyLine {
        bullet(Text(buddy))
      }

      if let uploads = limits.uploadsPerDay {
        bullet(
          Text(
            "Your own study material: \(uploads) files a day", tableName: "Subscriptions",
            comment:
              "Without Plus, a learner can add files of their own (notes, a syllabus) for a goal to study from; the argument is how many a day"
          ))
      }

      bullet(
        Text(
          "Speaking practice calls, fewer than with Plus", tableName: "Subscriptions"))
    }
  }

  /// A disclosure's label is a button, which centers a wrapped line.
  private func question(_ text: Text) -> some View {
    text.multilineTextAlignment(.leading)
  }

  private func answer(_ text: Text) -> some View {
    text
      .foregroundStyle(.mutedForeground)
      .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func bullet(_ text: Text) -> some View {
    Label {
      text
    } icon: {
      Image(systemName: "circle.fill")
        .imageScale(.small)
        .typeStyle(.small)
        .accessibilityHidden(true)
    }
    .foregroundStyle(.mutedForeground)
  }
}

extension AttributedString {
  fileprivate static var askUs: AttributedString {
    helpLink(
      String(localized: "Ask us", table: "Subscriptions", comment: "Opens Zoonk's Help page"))
  }

  fileprivate static var writeToUs: AttributedString {
    helpLink(
      String(localized: "Write to us", table: "Subscriptions", comment: "Opens Zoonk's Help page"))
  }

  private static func helpLink(_ words: String) -> AttributedString {
    var link = AttributedString(words)
    link.link = AccountLinks.support
    link.underlineStyle = .softLink
    return link
  }
}

extension SessionStore {
  var subscriptionOwner: AppStoreSubscriptionOwner? {
    guard let account, let authenticatedSession else {
      return nil
    }

    return AppStoreSubscriptionOwner(accountID: account.user.id, session: authenticatedSession)
  }
}

/// Main's `CheckItem`: a gray check, not blue, since blue means a right answer in the app, drawn
/// at the weight of the words beside it.
private struct CheckItem: View {
  let title: Text

  var body: some View {
    // Not a `Label`, which a list centers on both lines of a wrapped title.
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Image(systemName: "checkmark")
        .imageScale(.small)
        .fontWeight(.semibold)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      title
    }
  }
}

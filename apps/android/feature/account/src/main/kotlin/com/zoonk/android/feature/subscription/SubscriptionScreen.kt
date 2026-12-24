package com.zoonk.android.feature.subscription

import android.app.Activity
import android.content.Context
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.AlignmentLine
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AccountUnavailable
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.OnVisitEnd
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OnFirstLine
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphInk
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.FreePlan
import com.zoonk.api.models.MeSubscription
import com.zoonk.api.models.StripeSubscriptionCancellation
import com.zoonk.api.models.StripeSubscriptionCancellation.State
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Currency
import java.util.Locale

/**
 * Main's subscription page: a subscriber sees their plan and where to manage it; anyone else sees
 * Plus with Play's prices beside Free. Only an account subscribes; a guest or visitor logs in first.
 */
@Composable
fun SubscriptionScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val isAccount = (session as? SessionState.SignedIn)?.isGuest == false
    val plusChange = if (isAccount) rememberPlusChange(app.subscriptions) else null

    SubscriptionPage(onBack = { navigator.back() }, bottomBar = keepPlusBar(app.subscriptions, plusChange)) {
        when (val state = session) {
            is SessionState.SignedIn -> {
                if (state.isGuest) Offer(app, navigator, PlanViewer.Guest) else Account(app, navigator, plusChange)
            }

            is SessionState.SignedOut -> {
                Offer(app, navigator, PlanViewer.Visitor)
            }

            SessionState.Restoring -> {
                PageLoading()
            }

            SessionState.Unavailable -> {
                AccountUnavailable(app)
            }
        }
    }
}

/** One column for every state: the plans side by side take its whole width, the rest keep a narrower measure from its start. */
@Composable
internal fun SubscriptionPage(
    onBack: () -> Unit,
    bottomBar: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    PageScaffold(
        onBack = onBack,
        title = { Text(stringResource(R.string.account_menu_subscription)) },
        bottomBar = bottomBar,
        barWidth = PAGE_WIDTH,
        columnWidth = TWO_PLANS_WIDTH,
    ) { padding ->
        Box(
            Modifier
                .fillMaxSize()
                .padding(padding)
                .centeredColumn(TWO_PLANS_WIDTH),
        ) { content() }
    }
}

/** Who reads Plus's offer, as main's viewer states; a subscriber sees their plan instead. */
internal enum class PlanViewer { Visitor, Guest, Free }

@Composable
private fun Account(
    app: AppContainer,
    navigator: AppNavigator,
    plusChange: PlusChangeControl?,
) {
    val account by app.subscriptions.account.collectShown()
    val purchase by app.subscriptions.purchase.collectAsStateWithLifecycle()
    val website by app.subscriptions.websiteSubscription.collectShown()
    val allowance by app.subscriptions.allowance.collectShown()
    val scope = rememberCoroutineScope()
    when (val state = account) {
        is LoadState.Loaded -> {
            AccountPlans(
                subscription = state.value.account.subscription,
                alreadyPlus = purchase == PurchaseState.AlreadyPlus,
                website = website,
                navigator = navigator,
                plusChange = plusChange,
                onRetryWebsite = { scope.launch { app.subscriptions.websiteSubscription.refresh() } },
                offer = {
                    CoveredOr(allowance, onRetry = { scope.launch { app.subscriptions.allowance.refresh() } }) {
                        Offer(app, navigator, PlanViewer.Free)
                    }
                },
            )
        }

        is LoadState.Failed -> {
            PageColumn { LoadFailedMessage(onRetry = { scope.launch { app.subscriptions.account.refresh() } }) }
        }

        LoadState.Idle, LoadState.Loading, LoadState.Empty -> {
            PageLoading()
        }
    }
}

/** Main's `CoveredPlan` for somebody whose company pays for Plus, who has nothing to buy, change or cancel; else [offer]. */
@Composable
internal fun CoveredOr(
    allowance: LoadState<AllowanceResponse>,
    onRetry: () -> Unit,
    offer: @Composable () -> Unit,
) {
    when (allowance) {
        is LoadState.Loaded -> {
            val company = allowance.value.coveredBy
            if (company == null) {
                offer()
            } else {
                PageColumn {
                    PlusCard(PlusState.Active, date = null, paidBy = company)
                    Column(Modifier.bleed(LIST_ITEM_INSET)) { PlusIncludedRow() }
                }
            }
        }

        // What they'd buy may be theirs already.
        is LoadState.Failed -> {
            PageColumn { LoadFailedMessage(onRetry = onRetry) }
        }

        LoadState.Idle, LoadState.Loading, LoadState.Empty -> {
            PageLoading()
        }
    }
}

@Composable
internal fun AccountPlans(
    subscription: MeSubscription?,
    website: LoadState<StripeSubscriptionCancellation>,
    navigator: AppNavigator,
    onRetryWebsite: () -> Unit,
    offer: @Composable () -> Unit,
    alreadyPlus: Boolean = false,
    plusChange: PlusChangeControl? = null,
) {
    val storePlan = subscription?.takeUnless { it.provider == STRIPE }
    if (storePlan != null) {
        PageColumn {
            if (alreadyPlus) AlreadyPlusMessage(storePlan.provider)
            CurrentPlan(storePlan, navigator, plusChange, website.value)
            when (website) {
                is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = onRetryWebsite, inBar = false)
                }

                LoadState.Idle, LoadState.Loading -> {
                    PageLoading(color = MaterialTheme.colorScheme.tertiary)
                }

                LoadState.Empty, is LoadState.Loaded -> {}
            }
        }
        return
    }
    when (website) {
        is LoadState.Loaded -> {
            PageColumn {
                if (alreadyPlus) AlreadyPlusMessage(STRIPE)
                WebPlusPlan(website.value)
            }
        }

        is LoadState.Failed -> {
            PageColumn { LoadFailedMessage(onRetry = onRetryWebsite) }
        }

        LoadState.Idle, LoadState.Loading -> {
            PageLoading(color = MaterialTheme.colorScheme.tertiary)
        }

        LoadState.Empty -> {
            offer()
        }
    }
}

@Composable
internal fun WebPlusPlan(subscription: StripeSubscriptionCancellation) {
    val state = subscription.plusState()
    PlusCard(state, subscription.planDate())
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        WebsiteRow()
        if (state != PlusState.Unpaid) {
            ListDivider()
            PlusIncludedRow()
        }
    }
}

private fun StripeSubscriptionCancellation.plusState() =
    when (state) {
        State.UNPAID -> PlusState.Unpaid
        State.ENDING -> PlusState.Ending
        else -> PlusState.Active
    }

private fun StripeSubscriptionCancellation.planDate() =
    periodEnd?.takeIf { state != State.UNPAID }?.let {
        PlanDate(if (state == State.ENDING) PlanDateKind.Ends else PlanDateKind.Renews, it)
    }

@Composable
private fun WebsiteRow(besideStore: StripeSubscriptionCancellation? = null) {
    val context = LocalContext.current
    val locale = currentLocale()
    val title = if (besideStore == null) R.string.subscription_manage_website else R.string.subscription_through_website
    ListRow(
        headline = { Text(stringResource(title)) },
        onClick = { openWebPage(context, AppLink.webUrl("/subscription", locale.language)) },
        leading = { MarkIcon(R.drawable.ic_credit_card) },
        supporting =
            besideStore?.let { web ->
                {
                    val date = web.planDate()
                    if (date == null) {
                        PlanStatus(web.plusState())
                    } else {
                        Text(
                            stringResource(
                                if (date.kind == PlanDateKind.Ends) R.string.subscription_ends_on else R.string.subscription_renews_on,
                                formatMomentDay(date.moment, locale, style = DateStyle.Short),
                            ),
                        )
                    }
                }
            },
        trailing = { MarkIcon(R.drawable.ic_open_in_new, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
    )
}

@Composable
private fun PageColumn(
    maxWidth: Dp = PAGE_WIDTH,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        Modifier
            .verticalScroll(rememberBarScrollState())
            .padding(pagePadding())
            .widthIn(max = maxWidth)
            .fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        PageTitleRow(stringResource(R.string.account_menu_subscription))
        content()
    }
}

@Composable
internal fun CurrentPlan(
    subscription: MeSubscription,
    navigator: AppNavigator,
    plusChange: PlusChangeControl? = null,
    website: StripeSubscriptionCancellation? = null,
) {
    val context = LocalContext.current
    val isEnding = subscription.cancelAt != null || subscription.cancelAtPeriodEnd == true
    val provider = subscription.provider
    val isStore = provider == GOOGLE || provider == APPLE
    val endingAt = subscription.cancelAt ?: subscription.periodEnd.takeIf { subscription.cancelAtPeriodEnd == true }
    val date =
        when {
            endingAt != null -> PlanDate(PlanDateKind.Ends, endingAt)
            subscription.periodEnd == null -> null
            isStore -> PlanDate(PlanDateKind.Renews, subscription.periodEnd!!)
            else -> PlanDate(PlanDateKind.Until, subscription.periodEnd!!)
        }

    // Play changes Plus in its own dialog, placed as Main places website Plus's: Cancel Plus is the row's
    // small action, and Keep Plus, once all of Plus is ending, the page's main action in its bottom bar.
    val change = plusChange?.takeIf { provider == GOOGLE }
    val cancel = change?.takeIf { it.change.kind == PlusChangeKind.Cancel }
    PlusCard(if (isEnding) PlusState.Ending else PlusState.Active, date)
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        if (isStore) {
            ListRow(
                headline = {
                    Text(
                        stringResource(
                            if (provider ==
                                GOOGLE
                            ) {
                                R.string.subscription_through_google
                            } else {
                                R.string.subscription_through_apple
                            },
                        ),
                    )
                },
                leading = { MarkIcon(R.drawable.ic_mobile) },
                meta =
                    cancel?.let {
                        {
                            OutlinedButton(
                                onClick = { it.onChange(it.change) },
                                busy = it.isChanging,
                            ) { Text(stringResource(R.string.subscription_cancel_plus)) }
                        }
                    },
            )
        } else {
            ListRow(
                headline = { Text(stringResource(R.string.subscription_added_by_zoonk)) },
                leading = { MarkIcon(R.drawable.ic_redeem) },
                meta = {
                    OutlinedButton(
                        onClick = { navigator.open(AppRoute.Help) },
                        leadingIcon = { ButtonIcon(R.drawable.ic_mail) },
                    ) { Text(stringResource(R.string.subscription_write_to_us)) }
                },
            )
        }
        if (website != null) {
            ListDivider()
            WebsiteRow(website)
        }
        ListDivider()
        PlusIncludedRow()
    }

    if (isStore) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (provider == GOOGLE) {
                val manage = { openPlaySubscription(context) }
                val label = @Composable { Text(stringResource(R.string.subscription_manage_google)) }
                // Beside Play's own dialog, its page is for everything else, such as the card it charges.
                if (change == null) Button(onClick = manage) { label() } else OutlinedButton(onClick = manage) { label() }
            } else {
                OutlinedButton(onClick = { openWebPage(context, "https://apps.apple.com/account/subscriptions") }) {
                    Text(stringResource(R.string.subscription_manage_apple))
                }
            }
            OutlinedButton(
                onClick = { navigator.open(AppRoute.Help) },
            ) { Text(stringResource(R.string.subscription_contact_support)) }
        }
    }
}

@Composable
private fun AlreadyPlusMessage(provider: String) {
    Text(
        text =
            stringResource(
                when (provider) {
                    APPLE -> R.string.subscription_already_plus_apple
                    GOOGLE -> R.string.subscription_already_plus_google
                    STRIPE -> R.string.subscription_already_plus_website
                    else -> R.string.subscription_already_plus
                },
            ),
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        style = MaterialTheme.typography.bodyLarge,
    )
}

@Composable
private fun Offer(
    app: AppContainer,
    navigator: AppNavigator,
    viewer: PlanViewer,
) {
    val offers by app.subscriptions.offers.collectShown()
    val freePlan by app.subscriptions.freePlan.collectShown()
    val allowance =
        if (viewer == PlanViewer.Free) {
            app.subscriptions.allowance
                .collectShown()
                .value
                .takeIf { it.value?.tier == AllowanceResponse.Tier.FREE }
        } else {
            null
        }
    val purchase by app.subscriptions.purchase.collectAsStateWithLifecycle()
    val analytics = LocalEventTracker.current
    val scope = rememberCoroutineScope()
    val checkout = rememberCheckout(app.subscriptions)
    val onSubscribe: ((PlusOffer) -> Unit)? =
        checkout?.let { buy ->
            { offer ->
                analytics.track(AnalyticsEvent.SubscriptionCheckoutStarted(offer.period))
                buy(offer.period)
            }
        }

    PlanOffer(
        viewer = viewer,
        offers = offers,
        freePlan = freePlan,
        purchase = purchase,
        navigator = navigator,
        onSubscribe = onSubscribe,
        onRetryOffers = { scope.launch { app.subscriptions.offers.refresh() } },
        onRetryFreePlan = { scope.launch { app.subscriptions.freePlan.refresh() } },
        allowance = allowance,
        onRetryAllowance = { scope.launch { app.subscriptions.allowance.refresh() } },
    )
}

/**
 * Plus beside Free when both fit at [PLAN_MIN_WIDTH], so their prices compare at a glance, with the
 * questions' heading beside them; one above the other otherwise.
 */
@Composable
internal fun PlanOffer(
    viewer: PlanViewer,
    offers: LoadState<PlusOffers>,
    freePlan: LoadState<FreePlan>,
    purchase: PurchaseState,
    navigator: AppNavigator,
    onSubscribe: ((PlusOffer) -> Unit)?,
    onRetryOffers: () -> Unit,
    onRetryFreePlan: () -> Unit,
    allowance: LoadState<AllowanceResponse>? = null,
    onRetryAllowance: () -> Unit = {},
) {
    val limits = freePlan.value
    val hasAccount = viewer == PlanViewer.Free

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val available = minOf(maxWidth, TWO_PLANS_WIDTH) - pageMargin() * 2
        val sideBySide = available >= PLAN_MIN_WIDTH * LocalDensity.current.fontScale * 2 + PLAN_GAP

        PageColumn(maxWidth = if (sideBySide) TWO_PLANS_WIDTH else PAGE_WIDTH) {
            val plus = plusPlanRows(offers, purchase, hasAccount, navigator, onSubscribe, onRetryOffers)
            if (allowance != null) {
                PlanColumns(sideBySide, STACKED_PLAN_GAP) {
                    FreeAllowance(allowance, onRetryAllowance)
                    PlanCards(sideBySide = false, cards = listOf(plus))
                }
            } else {
                PlanCards(
                    sideBySide,
                    cards =
                        listOf(
                            plus,
                            freePlanRows(
                                freePlan,
                                currency = offers.value?.let { plans -> (plans.monthly ?: plans.yearly)?.currency },
                                viewer,
                                navigator,
                            ),
                        ),
                )
                if (freePlan is LoadState.Failed) LoadFailedMessage(onRetry = onRetryFreePlan, inBar = false)
            }

            CommonQuestions(limits, hasAccount, navigator, sideBySide)
        }
    }
}

/** A plan card's rows, top to bottom: its name, its price, how to get it and what it includes. */
internal typealias PlanRows = List<@Composable ColumnScope.() -> Unit>

/**
 * Main's plan cards: side by side, each row lines up with the same row of the card beside it and the cards
 * are as tall as each other, as main's subgrid lays them out; one above the other otherwise. One layout
 * either way, so what the cards hold survives a resize. TalkBack reads a card's rows before the next card's.
 */
@Composable
internal fun PlanCards(
    sideBySide: Boolean,
    cards: List<PlanRows>,
) {
    Layout(
        content = {
            cards.forEachIndexed { card, rows ->
                OutlinedCard(Modifier) {}
                rows.forEach { row ->
                    Column(
                        Modifier.fillMaxWidth().semantics {
                            isTraversalGroup = true
                            traversalIndex = card.toFloat()
                        },
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        content = row,
                    )
                }
            }
        },
        modifier = Modifier.semantics { isTraversalGroup = true },
    ) { measurables, constraints ->
        val width = constraints.maxWidth
        val padding = CARD_PADDING.roundToPx()
        val rowGap = CARD_ROW_GAP.roundToPx()
        val cardGap = (if (sideBySide) PLAN_GAP else STACKED_PLAN_GAP).roundToPx()
        val cardWidth = if (sideBySide) (width - cardGap * (cards.size - 1)) / cards.size else width
        val inner = Constraints(maxWidth = (cardWidth - padding * 2).coerceAtLeast(0))

        var next = 0
        val frames = mutableListOf<Measurable>()
        val rows =
            cards.map { card ->
                frames += measurables[next]
                measurables.subList(next + 1, next + 1 + card.size).map { it.measure(inner) }.also { next += 1 + card.size }
            }
        val shared = (0 until (cards.maxOfOrNull { it.size } ?: 0)).map { row -> rows.maxOf { it.getOrNull(row)?.height ?: 0 } }

        fun heightsOf(card: Int) = if (sideBySide) shared else rows[card].map { it.height }

        fun cardHeight(card: Int) =
            heightsOf(card).filter { it > 0 }.let { it.sum() + rowGap * (it.size - 1).coerceAtLeast(0) } + padding * 2

        val heights = cards.indices.map(::cardHeight)
        val total = if (sideBySide) heights.maxOrNull() ?: 0 else heights.sum() + cardGap * (cards.size - 1).coerceAtLeast(0)

        layout(width, total) {
            var x = 0
            var y = 0
            cards.indices.forEach { card ->
                val height = if (sideBySide) total else heights[card]
                frames[card].measure(Constraints.fixed(cardWidth, height)).placeRelative(x, y)
                var top = y + padding
                rows[card].forEachIndexed { index, row ->
                    val rowHeight = heightsOf(card)[index]
                    row.placeRelative(x + padding, top)
                    if (rowHeight > 0) top += rowHeight + rowGap
                }
                if (sideBySide) x += cardWidth + cardGap else y += height + cardGap
            }
        }
    }
}

/**
 * Two columns, the first beside the second with their first lines on one baseline as main's, or one
 * above the other; one layout either way, so their state survives a resize.
 */
@Composable
internal fun PlanColumns(
    sideBySide: Boolean,
    verticalSpacing: Dp,
    content: @Composable () -> Unit,
) {
    Layout(content) { items, constraints ->
        val width = constraints.maxWidth
        if (sideBySide) {
            val gap = PLAN_GAP.roundToPx()
            val column = (width - gap * (items.size - 1)) / items.size
            val placed = items.map { it.measure(Constraints(maxWidth = column)) }
            val baselines = placed.map { it[FirstBaseline].takeIf { line -> line != AlignmentLine.Unspecified } ?: 0 }
            val tops = baselines.map { baselines.max() - it }
            val height = placed.indices.maxOf { tops[it] + placed[it].height }
            layout(width, height) { placed.forEachIndexed { index, item -> item.placeRelative(index * (column + gap), tops[index]) } }
        } else {
            val spacing = verticalSpacing.roundToPx()
            val placed = items.map { it.measure(constraints.copy(minWidth = width, minHeight = 0)) }
            layout(width, placed.sumOf { it.height } + spacing * (placed.size - 1)) {
                var y = 0
                placed.forEach { item ->
                    item.placeRelative(0, y)
                    y += item.height + spacing
                }
            }
        }
    }
}

/** Main's PlusPlan: Play's price for each billing period and the way to buy it. */
@Composable
private fun plusPlanRows(
    offers: LoadState<PlusOffers>,
    purchase: PurchaseState,
    hasAccount: Boolean,
    navigator: AppNavigator,
    onSubscribe: ((PlusOffer) -> Unit)?,
    onRetryOffers: () -> Unit,
): PlanRows {
    var period by rememberSaveable { mutableStateOf(BillingPeriod.Monthly) }
    val plans = offers.value
    // Play can sell one base plan and not the other in a region: show the one it sells.
    val offer = plans?.let { it.offerFor(period) ?: it.monthly ?: it.yearly }
    val isWorking = purchase == PurchaseState.Buying || purchase == PurchaseState.Confirming
    val canBuy = offer != null || offers is LoadState.Loading

    return listOf(
        {
            PlanNameRow(stringResource(R.string.subscription_plus)) {
                if (plans?.monthly != null && plans.yearly != null) {
                    val billingPeriod = stringResource(R.string.subscription_billing_period)
                    SingleChoiceSegmentedButtonRow(
                        Modifier.fillMaxWidth().semantics {
                            isTraversalGroup = true
                            contentDescription = billingPeriod
                        },
                    ) {
                        BillingPeriod.entries.forEachIndexed { index, choice ->
                            SegmentedButton(
                                selected = period == choice,
                                onClick = { period = choice },
                                shape = SegmentedButtonDefaults.itemShape(index, BillingPeriod.entries.size),
                            ) {
                                if (choice == BillingPeriod.Monthly) {
                                    Text(stringResource(R.string.subscription_monthly))
                                } else {
                                    YearlyLabel(plans.yearlySavings())
                                }
                            }
                        }
                    }
                }
            }
        },
        {
            when {
                offer != null -> {
                    Price(offer)
                }

                offers is LoadState.Loading -> {
                    CircularProgressIndicator(Modifier.size(24.dp))
                }

                else -> {
                    Text(stringResource(R.string.subscription_unavailable), style = MaterialTheme.typography.bodyMedium)
                }
            }
        },
        {
            if (canBuy) {
                if (hasAccount) {
                    Button(
                        busy = isWorking,
                        onClick = { offer?.let { onSubscribe?.invoke(it) } },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = offer != null && onSubscribe != null,
                    ) { Text(stringResource(R.string.subscription_subscribe)) }
                } else {
                    Button(onClick = { navigator.open(AppRoute.Login) }, modifier = Modifier.fillMaxWidth()) {
                        Text(stringResource(R.string.subscription_subscribe))
                    }
                }
                Note(stringResource(R.string.subscription_cancel_anytime), Modifier.align(Alignment.CenterHorizontally))
            } else {
                LoadFailureRetry(onRetry = onRetryOffers, inBar = false)
            }
            PurchaseMessage(purchase)
            if (purchase == PurchaseState.ConfirmFailed) {
                OutlinedButton(
                    onClick = { navigator.open(AppRoute.Help) },
                ) { Text(stringResource(R.string.subscription_contact_support)) }
            }
        },
        { PlanIncludesRow { PlusBenefits() } },
    )
}

/** A plan's name, with what the plan lets the learner choose (Plus's billing period) under it. */
@Composable
internal fun PlanNameRow(
    name: String,
    choice: @Composable () -> Unit = {},
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(name, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        choice()
    }
}

/** What a plan includes, under a line that sets it apart from the price and the button. */
@Composable
internal fun PlanIncludesRow(content: @Composable () -> Unit) {
    Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        HorizontalDivider()
        content()
    }
}

@Composable
private fun Price(offer: PlusOffer) {
    val locale = currentLocale()
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(offer.formattedPrice, Modifier.alignByBaseline(), style = MaterialTheme.typography.headlineMedium)
            Text(
                modifier = Modifier.alignByBaseline(),
                text =
                    stringResource(
                        if (offer.period ==
                            BillingPeriod.Monthly
                        ) {
                            R.string.subscription_per_month
                        } else {
                            R.string.subscription_per_year
                        },
                    ),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        // "per month" already says how a monthly plan bills; a yearly one says what a month comes to.
        if (offer.period == BillingPeriod.Yearly) {
            Note(stringResource(R.string.subscription_yearly_per_month, money(offer.priceMicros / 12, offer.currency, locale)))
        }
    }
}

/** Main's Yearly segment, which names the savings before the learner switches to it. */
@Composable
private fun YearlyLabel(savings: PlusOffer?) {
    val yearly = stringResource(R.string.subscription_yearly)
    if (savings == null) return Text(yearly)
    val save = stringResource(R.string.subscription_save, money(savings.priceMicros, savings.currency, currentLocale()))
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Text(
        buildAnnotatedString {
            append(yearly)
            append(" ")
            withStyle(SpanStyle(color = muted)) { append(save) }
        },
    )
}

/** What a year costs less than twelve months, as an offer in the yearly plan's currency; null when it doesn't. */
private fun PlusOffers.yearlySavings(): PlusOffer? {
    val monthly = monthly ?: return null
    val yearly = yearly ?: return null
    val savings = monthly.priceMicros * 12 - yearly.priceMicros
    return yearly.takeIf { monthly.currency == it.currency && savings > 0 }?.copy(priceMicros = savings)
}

@Composable
private fun PurchaseMessage(purchase: PurchaseState) {
    val message =
        when (purchase) {
            PurchaseState.Pending -> R.string.subscription_purchase_pending
            PurchaseState.Confirming -> R.string.subscription_purchase_confirming
            PurchaseState.OtherAccount -> R.string.subscription_purchase_other_account
            PurchaseState.PlayFailed -> R.string.subscription_purchase_play_failed
            PurchaseState.ConfirmFailed -> R.string.subscription_purchase_confirm_failed
            PurchaseState.PlanCheckFailed -> R.string.account_failure_network
            PurchaseState.Idle, PurchaseState.Buying, PurchaseState.Done, PurchaseState.AlreadyPlus -> return
        }
    val isProblem = purchase != PurchaseState.Pending && purchase != PurchaseState.Confirming
    Text(
        text = stringResource(message),
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = if (isProblem) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** Main's PlusBenefits. */
@Composable
fun PlusBenefits(modifier: Modifier = Modifier) {
    PlanIncludes(
        summary = stringResource(R.string.subscription_benefits_summary),
        items = PLUS_BENEFITS.map { stringResource(it) },
        modifier = modifier,
    )
}

internal val PLUS_BENEFITS =
    listOf(
        R.string.subscription_benefit_plan,
        R.string.subscription_benefit_mocks,
        R.string.subscription_benefit_buddy,
        R.string.subscription_benefit_calls,
        R.string.subscription_benefit_certificates,
    )

/** Main's PlanIncludes: a plan's lead line, then what it includes. */
@Composable
internal fun PlanIncludes(
    summary: String,
    items: List<String>,
    modifier: Modifier = Modifier,
) {
    val style = MaterialTheme.typography.bodyMedium
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(summary, style = style)
        items.forEach { item ->
            // The check's ink starts on the column's edge and sits on its line's middle at every text size.
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                OnFirstLine(style) {
                    Icon(
                        painterResource(R.drawable.ic_check),
                        contentDescription = null,
                        modifier = Modifier.glyphInk(R.drawable.ic_check).size(20.dp * glyphScale()),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Text(item, style = style)
            }
        }
    }
}

@Composable
internal fun Note(
    text: String,
    modifier: Modifier = Modifier,
) {
    Text(text, modifier, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
}

internal fun money(
    micros: Long,
    currency: String,
    locale: Locale,
): String =
    NumberFormat
        .getCurrencyInstance(locale)
        .apply {
            this.currency = Currency.getInstance(currency)
            // Main's formatPrice: a whole amount reads "$60", not "$60.00".
            if (micros % 1_000_000 == 0L) maximumFractionDigits = 0
        }.format(micros / 1_000_000.0)

private const val GOOGLE = "google"
private const val APPLE = "apple"
internal const val STRIPE = "stripe"

private val PAGE_WIDTH = 640.dp

/** Main's 64rem plans row. */
private val TWO_PLANS_WIDTH = 1024.dp

/** The narrowest a plan card keeps Plus's billing switch readable, at 100% text. */
private val PLAN_MIN_WIDTH = 360.dp
private val PLAN_GAP = 16.dp
private val STACKED_PLAN_GAP = 24.dp
private val CARD_PADDING = 16.dp
private val CARD_ROW_GAP = 16.dp

/** Starts a Plus checkout for [period] on Play's sheet; null where no activity can host it. */
@Composable
internal fun rememberCheckout(subscriptions: SubscriptionStore): ((BillingPeriod) -> Unit)? {
    val activity = LocalActivity.current ?: return null
    val checkout = viewModel { Checkout(subscriptions) }
    DisposableEffect(checkout, activity) { onDispose(checkout.show(activity)) }
    OnVisitEnd(checkout, onEnd = checkout::endVisit)
    return checkout::buy
}

/** Play's sheets open on the window shown when they open: a width change, a fold or a rotation replaces the one shown before. */
internal open class PlayWindow : ViewModel() {
    private val host = MutableStateFlow<Activity?>(null)

    /** [activity] hosts Play's sheet until the returned call, when its screen goes. */
    fun show(activity: Activity): () -> Unit {
        host.value = activity
        return { host.compareAndSet(activity, null) }
    }

    protected suspend fun shown(): Activity = host.filterNotNull().first()
}

/**
 * A Plus checkout belongs to the visit that started it: a width change, a fold or a rotation while it reads fresh
 * offers is the same visit, and Play's sheet opens on the window shown then; leaving ends the checkout and its outcome.
 */
internal class Checkout(
    private val subscriptions: SubscriptionStore,
) : PlayWindow() {
    private var buying: Job? = null

    fun buy(period: BillingPeriod) {
        buying = viewModelScope.launch { subscriptions.buy(::shown, period) }
    }

    /** The learner left: a checkout not yet on Play's sheet ends, and what it led to is gone on their return. */
    fun endVisit() {
        buying?.cancel()
        buying = null
        subscriptions.forgetCheckout()
    }
}

/** The change Play offers for this account's Plus, and the call that opens Play's dialog for it. */
internal class PlusChangeControl(
    val change: PlusChange,
    val isChanging: Boolean,
    val onChange: (PlusChange) -> Unit,
)

@Composable
internal fun rememberPlusChange(subscriptions: SubscriptionStore): PlusChangeControl? {
    val activity = LocalActivity.current ?: return null
    val changes = viewModel { PlusChanges(subscriptions) }
    DisposableEffect(changes, activity) { onDispose(changes.show(activity)) }
    VisitOf(changes.visit)
    ActOn(changes.playPage) { openPlaySubscription(activity) }
    val change by subscriptions.plusChange.collectShown()
    val isChanging by changes.isChanging.collectAsStateWithLifecycle()
    return change.value?.let { PlusChangeControl(it, isChanging, changes::change) }
}

/** Opens Play's dialog for a change; where Play can't make it here, the visit that asked opens Play's page for Plus instead. */
internal class PlusChanges(
    private val subscriptions: SubscriptionStore,
) : PlayWindow() {
    private var changingJob: Job? = null

    /** Leaving ends a change that hasn't reached Play's dialog; one already open answers through Play's purchase update. */
    val visit = Visit(onEnd = { changingJob?.cancel() })
    val playPage = visit.outcome<PlayPage>()

    private val changing = MutableStateFlow(false)
    val isChanging: StateFlow<Boolean> = changing

    fun change(change: PlusChange) {
        if (!changing.compareAndSet(expect = false, update = true)) return
        val started = visit.number
        changingJob =
            viewModelScope.launch {
                try {
                    if (subscriptions.change(::shown, change) == PlusChangeOutcome.Unavailable) playPage.send(started, PlayPage)
                } finally {
                    changing.value = false
                }
            }
    }
}

/** Play's page for Plus, owed to the visit whose change Play couldn't make in its dialog. */
internal data object PlayPage

/** Plus's own page in Play's subscriptions, where every change to it is made. */
private fun openPlaySubscription(context: Context) =
    openWebPage(context, "https://play.google.com/store/account/subscriptions?sku=$PLUS_PRODUCT_ID&package=${context.packageName}")

/** Keep Plus in the page's bottom bar, its main action, while Plus bought in Google Play runs to its end. */
@Composable
private fun keepPlusBar(
    subscriptions: SubscriptionStore,
    plusChange: PlusChangeControl?,
): (@Composable ColumnScope.() -> Unit)? {
    val account by subscriptions.account.collectShown()
    val provider =
        account.value
            ?.account
            ?.subscription
            ?.provider
    return plusChange?.takeIf { provider == GOOGLE }?.let { keepPlusBar(it) }
}

internal fun keepPlusBar(control: PlusChangeControl): (@Composable ColumnScope.() -> Unit)? =
    if (control.change.kind != PlusChangeKind.Keep) {
        null
    } else {
        {
            TaskActions { main ->
                Button(
                    onClick = { control.onChange(control.change) },
                    modifier = main,
                    busy = control.isChanging,
                    leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
                ) { Text(stringResource(R.string.subscription_keep_plus)) }
            }
        }
    }

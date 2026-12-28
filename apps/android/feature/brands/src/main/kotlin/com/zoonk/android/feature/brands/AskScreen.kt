package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.GenerationFailureNotice
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.ProductMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.UpdateButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.DETAIL_GAP
import com.zoonk.android.ui.scaffold.LocalBarNoteRoom
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.BrandRequestProductsInner
import kotlinx.coroutines.launch

/**
 * Main's `/ask`: what the learner brought to a company, from the moment it's sent: their own words while they're read,
 * then what we understood and what helps, or an honest way on when nothing the company makes does.
 */
@Composable
fun AskScreen(
    requestId: String,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = app.brandRequests.requests[requestId]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    when (val shown = state) {
        is LoadState.Loaded -> {
            Ask(shown.value, app, navigator)
        }

        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = navigator::closeTask) { PageLoading(Modifier.padding(it)) }
        }

        LoadState.Empty -> {
            TaskNotFound(navigator)
        }

        is LoadState.Failed -> {
            if (shown.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                TaskScaffold(onClose = navigator::closeTask) {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, Modifier.padding(it))
                }
            }
        }
    }
}

@Composable
private fun Ask(
    request: BrandRequest,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val id = request.id.toString()
    val ask = viewModel { AskViewModel(id, app.brandRequests, app.onboarding.generations, createSavedStateHandle()) }
    val plan = viewModel { CompanyPlanViewModel(createSavedStateHandle()) { agreed -> app.brandRequests.start(id, agreed) } }
    val run by ask.run.collectAsStateWithLifecycle()
    LaunchedEffect(request.status, request.generationId) { ask.follow(request) }
    VisitOf(ask.visit)
    CompanyPlanVisit(plan, request.company.mark, app, navigator)

    val status = ask.status(request, run)
    if (ask.changing || status == BrandRequest.Status.UNCLEAR) {
        AskPage(
            title = stringResource(if (ask.changing) R.string.brands_change_title else R.string.brands_unclear),
            company = request.company.mark,
            onClose = navigator::closeTask,
        ) {
            CompanyBox(
                request.company.slug,
                stringResource(R.string.brands_example, request.company.name),
                app,
                navigator,
                sent = request,
            ) { sent ->
                navigator.closeTask()
                navigator.open(AppRoute.Ask(sent))
            }
        }
        return
    }

    UnderstoodAsk(
        request = request,
        status = status,
        run = run,
        plan = plan,
        restart = AskRestart(ask::readAgain, ask.isRestarting, ask.error),
        onReconnect = ask::reconnect,
        onChange = { ask.change(true) },
        onLearnOnZoonk = {
            navigator.closeTask()
            navigator.open(AppRoute.StartGoal(goal = request.words.ifEmpty { request.need }))
        },
        navigate = navigator::open,
        onClose = navigator::closeTask,
    )
}

/** Reading a request again, and why the last try didn't start. */
internal class AskRestart(
    val start: () -> Unit,
    val busy: Boolean,
    val error: GoalError?,
)

/** A request as it's read, or what it came to: [status] is the screen's own, which knows of a reading that stopped. */
@Composable
internal fun UnderstoodAsk(
    request: BrandRequest,
    status: BrandRequest.Status,
    run: GenerationRun,
    plan: CompanyPlanViewModel,
    restart: AskRestart,
    onReconnect: () -> Unit,
    onChange: () -> Unit,
    onLearnOnZoonk: () -> Unit,
    navigate: (AppRoute) -> Unit,
    onClose: () -> Unit,
) {
    val reading = status == BrandRequest.Status.READING
    val stop = restart.error?.let(CompanyPlanStop::Refused) ?: plan.stop.takeIf { !plan.asksConsent }

    AskPage(
        title = askTitle(request, status),
        company = request.company.mark,
        onClose = onClose,
        note = companyPlanNote(stop),
        bottomBar =
            if (reading) {
                null
            } else {
                { AskActions(status, plan, restart, onChange, onLearnOnZoonk, navigate) }
            },
    ) {
        if (reading && run.failure == GenerationFailure.Connection) {
            GenerationFailureNotice(GenerationFailure.Connection, onRetry = onReconnect)
        }
        if (status != BrandRequest.Status.UNSAFE) RequestFacts(request, reading)
        if (reading) PendingProducts() else Products(request.products)
        // Last, since it holds its room before the store has a newer build.
        if (status == BrandRequest.Status.UNKNOWN_DEFAULT_OPEN_API) UpdateButton()
    }
}

@Composable
private fun askTitle(
    request: BrandRequest,
    status: BrandRequest.Status,
): String =
    when (status) {
        BrandRequest.Status.READING -> {
            stringResource(if (request.files.firstOrNull()?.isPhoto == true) R.string.brands_reading_photo else R.string.brands_reading)
        }

        BrandRequest.Status.HELPS -> {
            stringResource(R.string.onboarding_understood_title)
        }

        BrandRequest.Status.BEYOND -> {
            stringResource(R.string.brands_beyond, request.company.name)
        }

        BrandRequest.Status.UNCLEAR -> {
            stringResource(R.string.brands_unclear)
        }

        BrandRequest.Status.UNSAFE -> {
            stringResource(R.string.brands_unsafe)
        }

        BrandRequest.Status.FAILED -> {
            stringResource(R.string.brands_unread)
        }

        BrandRequest.Status.UNKNOWN_DEFAULT_OPEN_API -> {
            stringResource(R.string.cannot_show_yet)
        }
    }

/** What to do next: correct it, or go on with whoever can teach it. */
@Composable
private fun AskActions(
    status: BrandRequest.Status,
    plan: CompanyPlanViewModel,
    restart: AskRestart,
    onChange: () -> Unit,
    onLearnOnZoonk: () -> Unit,
    navigate: (AppRoute) -> Unit,
) {
    val idle = !plan.isStarting && !restart.busy
    TaskActions { main ->
        if (status == BrandRequest.Status.HELPS && plan.stop.needsAccount) {
            LogInAction(onClick = { navigate(AppRoute.Login) })
        } else {
            OutlinedButton(onClick = onChange, enabled = idle) {
                Text(stringResource(if (status == BrandRequest.Status.HELPS) R.string.onboarding_fix_something else R.string.brands_change))
            }
        }
        when (status) {
            BrandRequest.Status.HELPS -> {
                CompanyPlanAction(plan, stringResource(R.string.goal_box_submit), navigate, main)
            }

            BrandRequest.Status.BEYOND -> {
                Button(onClick = onLearnOnZoonk, modifier = main) { Text(stringResource(R.string.brands_learn_on_zoonk)) }
            }

            BrandRequest.Status.FAILED -> {
                Button(
                    onClick = restart.start,
                    modifier = main,
                    busy = restart.busy,
                ) { Text(stringResource(R.string.load_failed_try_again)) }
            }

            else -> {}
        }
    }
}

/** One step on a company's page: the company at the top, one title, then what the step says. */
@Composable
internal fun AskPage(
    title: String,
    company: BrandMark,
    onClose: () -> Unit,
    note: (@Composable () -> Unit)? = null,
    bottomBar: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    TaskScaffold(onClose = onClose, bottomBar = bottomBar, note = note, lonePage = true) { padding ->
        val room = LocalBarNoteRoom.current
        Box(
            Modifier
                .fillMaxSize()
                .barNoteViewport(room)
                .padding(padding)
                .consumeWindowInsets(padding)
                .imePadding()
                .verticalScroll(rememberBarScrollState()),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                Modifier.taskColumn().padding(top = 8.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(DETAIL_GAP),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    CompanyLine(company)
                    // Each step swaps the whole screen: naming it as a pane makes TalkBack say which one arrived.
                    StepTitle(title, Modifier.pageTitle().semantics { paneTitle = title })
                }
                content()
                BarNoteInPage(room)
            }
        }
    }
}

/**
 * What a request came to, filled in as it's understood: the learner's own words first, then the need in general words,
 * and the one line that matters from what they sent.
 */
@Composable
private fun RequestFacts(
    request: BrandRequest,
    reading: Boolean,
) {
    val goal = (request.need ?: request.words).labelCased(currentLocale())
    val files = request.files
    FactList(
        buildList<@Composable () -> Unit> {
            if (goal.isNotEmpty() || reading) {
                add {
                    val label = stringResource(R.string.brands_your_goal)
                    if (goal.isEmpty()) Fact(label) { PendingLine(192.dp) } else Fact(label, goal)
                }
            }
            val line = request.fileLine
            if (line != null || (reading && files.isNotEmpty())) {
                add {
                    val label =
                        stringResource(
                            when {
                                files.size > 1 -> R.string.brands_your_files
                                files.firstOrNull()?.isPhoto == true -> R.string.brands_your_photo
                                else -> R.string.brands_your_file
                            },
                        )
                    if (line == null) Fact(label) { PendingLine(224.dp) } else Fact(label, line)
                }
            }
        },
    )
}

/** What the company makes that helps, each with why in one line. */
@Composable
private fun Products(products: List<BrandRequestProductsInner>) {
    if (products.isEmpty()) return
    ProductList(products) { product ->
        ListRow(
            headline = { Text(product.name) },
            leading = { ProductMark(product.name, product.imageUrl) },
            leadingIsGlyph = false,
            supporting = listRowDescription(product.line),
        )
    }
}

@Composable
private fun PendingProducts() =
    ProductList(listOf(96.dp, 128.dp, 80.dp), Modifier.clearAndSetSemantics {}) { width ->
        ListRow(
            headline = { PendingLine(width) },
            leading = { Skeleton(Modifier.size(companyMarkSize()), RoundedCornerShape(9.dp)) },
            leadingIsGlyph = false,
            supporting = { PendingLine(176.dp) },
        )
    }

@Composable
private fun <T> ProductList(
    items: List<T>,
    modifier: Modifier = Modifier,
    row: @Composable (T) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(stringResource(R.string.brands_products))
        Column(modifier.bleed(LIST_ITEM_INSET)) {
            items.forEachIndexed { index, item ->
                if (index > 0) ListDivider()
                row(item)
            }
        }
    }
}

/** A line of words still being worked out, as tall as the words that come. */
@Composable
private fun PendingLine(width: Dp) =
    Box(Modifier.fillMaxWidth().clearAndSetSemantics {}, contentAlignment = Alignment.CenterStart) {
        Text("")
        Skeleton(Modifier.size(width, 12.dp), RoundedCornerShape(4.dp))
    }

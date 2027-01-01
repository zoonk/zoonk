package com.zoonk.android.feature.wait

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.ReadyLessonStore
import com.zoonk.android.feature.catalog.ReadyLessonsKey
import com.zoonk.android.feature.subscription.AllowanceLeft
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.feature.subscription.shownAllowance
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.ListRowPlay
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadMoreFooter
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.liveLimit
import com.zoonk.android.ui.components.needsAccount
import com.zoonk.android.ui.components.rememberResultsListState
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.scaffold.CloseButton
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.AllowanceResponseUnfinishedLesson
import com.zoonk.api.models.LessonOneHold
import com.zoonk.api.models.ReadyLesson
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch

/**
 * The ready lessons a screen offers, with what the learner's [allowance] has left to start them; [open] shows them. A
 * goal's wait passes its goal in [from], so its own course is left out.
 */
@Stable
class TryLessons(
    val store: ReadyLessonStore,
    val allowance: Resource<AllowanceResponse>,
    val from: AppRoute.Lesson.Tried = AppRoute.Lesson.Tried(),
    val navigate: (AppRoute) -> Unit = {},
    val open: () -> Unit = {},
)

/** What the learner can still play of the ready lessons (main's `useReadyLessons`). */
private class LessonsLeft(
    val allowance: ShownAllowance?,
    val limit: Limit?,
    val unfinished: AllowanceResponseUnfinishedLesson?,
) {
    val playsAny get() = limit == null || unfinished != null
}

@Composable
private fun Resource<AllowanceResponse>.lessonsLeft(): LessonsLeft {
    val read by collectShown()
    val shown = read.value.shownAllowance(AllowanceItem.Kind.LESSON_START, guests = true)
    val limit = liveLimit(shown?.limit)
    return LessonsLeft(shown.takeIf { it?.limit == null }, limit, read.value?.unfinishedLesson)
}

@Composable
fun TryLessons.playsReady(hold: LessonOneHold?): Boolean = hold?.playsReady == true || allowance.lessonsLeft().unfinished != null

val LocalTryLessons = compositionLocalOf<TryLessons?> { null }

private class ReadyLessonsWindow(
    val navigate: (AppRoute) -> Unit = {},
    val show: (AppRoute.Lesson.Tried) -> Unit = {},
)

private val LocalReadyLessonsWindow = staticCompositionLocalOf { ReadyLessonsWindow() }

private val TriedSaver =
    listSaver<AppRoute.Lesson.Tried?, String?>(
        save = { tried -> if (tried == null) emptyList() else listOf(tried.goalId) },
        restore = { saved -> if (saved.isEmpty()) null else AppRoute.Lesson.Tried(saved.first()) },
    )

/**
 * The window's one sheet of ready lessons, over whichever screen offered them, so it stays open when that screen's wait
 * ends and takes its button away. It closes as the window goes anywhere, or shows another goal ([activeGoalId]).
 */
@Composable
fun ReadyLessonsHost(
    store: ReadyLessonStore,
    allowance: Resource<AllowanceResponse>,
    navigator: AppNavigator,
    activeGoalId: String?,
    content: @Composable () -> Unit,
) {
    val goal by rememberUpdatedState(activeGoalId)
    var tried by rememberSaveable(stateSaver = TriedSaver) { mutableStateOf<AppRoute.Lesson.Tried?>(null) }
    val window = remember(navigator) { ReadyLessonsWindow(navigator::open) { tried = it } }
    CompositionLocalProvider(LocalReadyLessonsWindow provides window, content)
    LaunchedEffect(navigator) { snapshotFlow { navigator.currentRoute to goal }.drop(1).collect { tried = null } }
    tried?.let { from ->
        val hasNoneLeft = allowance.lessonsLeft().limit != null
        // It can open before the page has read what's left.
        LaunchedEffect(hasNoneLeft) { if (hasNoneLeft) tried = null }
        ReadyLessonsSheet(
            store,
            from.goalId,
            play = { navigator.open(AppRoute.Lesson(it.lesson.id.toString(), tried = from)) },
            onDismiss = { tried = null },
        )
    }
}

/** The ready lessons under a goal box: a row plays its lesson with no goal and no account, and its end says where it fits. */
@Composable
fun rememberEntryTries(app: AppContainer): TryLessons =
    rememberTries(app.readyLessons, app.subscriptions.allowance, AppRoute.Lesson.Tried())

/** The ready lessons while [goalId] waits: one counts for that goal, and its end leads back. */
@Composable
fun rememberGoalTries(
    app: AppContainer,
    goalId: String,
): TryLessons = rememberTries(app.readyLessons, app.subscriptions.allowance, AppRoute.Lesson.Tried(goalId))

@Composable
fun rememberTries(
    store: ReadyLessonStore,
    allowance: Resource<AllowanceResponse>,
    from: AppRoute.Lesson.Tried,
): TryLessons {
    val window = LocalReadyLessonsWindow.current
    return remember(store, allowance, from, window) { TryLessons(store, allowance, from, window.navigate) { window.show(from) } }
}

/**
 * The way to play before any goal, where a goal is typed: the lesson they left, then "Try a lesson", which opens the ready
 * lessons, or at the learner's limit what gets them more. Hidden while the app's language has no lesson ready.
 */
@Composable
fun TryLessonEntry(
    lessons: TryLessons,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val first by lessons.store[ReadyLessonsKey(currentLocale().language, goalId = lessons.from.goalId)].collectShown()
    if (first.value?.lessons.isNullOrEmpty()) return
    val left = lessons.allowance.lessonsLeft()
    val limit = left.limit
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        left.unfinished?.let { TryLessonRow(it.title, { lessons.goOn(it) }, enabled, share = it.share) }
        if (limit == null) {
            TryLessonRow(stringResource(R.string.wait_try_lesson), lessons.open, enabled, left = left.allowance)
        } else {
            LimitNotice(
                limit,
                if (limit.needsAccount) LimitSubject.Help else LimitSubject.Lessons,
                onCreateAccount = { lessons.navigate(AppRoute.Login) },
                onSubscribe = { lessons.navigate(AppRoute.Subscription) },
            )
        }
    }
}

private fun TryLessons.goOn(lesson: AllowanceResponseUnfinishedLesson) = navigate(AppRoute.Lesson(lesson.id.toString(), tried = from))

@Composable
private fun TryLessonRow(
    title: String,
    onClick: () -> Unit,
    enabled: Boolean,
    left: ShownAllowance? = null,
    /** How much of a lesson they left is done, from 0 to 1. */
    share: Double? = null,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val size = 32.dp * glyphScale()
    val play = @Composable { Icon(painterResource(R.drawable.ic_play_arrow), contentDescription = null, Modifier.size(size / 2)) }
    val done = share?.let { stringResource(R.string.plan_readout_done, formatProgressShare(it, currentLocale())) }
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .semantics { done?.let { stateDescription = it } }
            .heightIn(min = 56.dp)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (share == null) {
            Box(Modifier.size(size).border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape), Alignment.Center) { play() }
        } else {
            GoalRing(share.toFloat(), size = size) { play() }
        }
        FlowRow(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Text(title, Modifier.weight(1f).width(IntrinsicSize.Max), style = MaterialTheme.typography.titleSmall)
            left?.let { AllowanceLeft(it) }
        }
        ListRowChevron()
    }
}

/**
 * A wait's one way out: "Play a lesson now", opening the ready lessons. Back from one returns to the wait. At the
 * learner's limit it opens the lesson they left. Gone once there's nothing to play. [quiet] beside a limit's way on.
 */
@Composable
fun PlayLessonNow(
    lessons: TryLessons,
    modifier: Modifier = Modifier,
    quiet: Boolean = false,
) {
    val first by lessons.store[ReadyLessonsKey(currentLocale().language, goalId = lessons.from.goalId)].collectShown()
    val left = lessons.allowance.lessonsLeft()
    if (first.value?.lessons?.isEmpty() == true || !left.playsAny) return
    val play = left.unfinished?.takeIf { left.limit != null }?.let { { lessons.goOn(it) } } ?: lessons.open
    val icon = @Composable { ButtonIcon(R.drawable.ic_play_arrow) }
    val label = @Composable { Text(stringResource(R.string.wait_play_lesson_now)) }
    if (quiet) {
        QuietAction(onClick = play, modifier = modifier, leadingIcon = icon) { label() }
    } else {
        OutlinedButton(onClick = play, modifier = modifier, leadingIcon = icon) { label() }
    }
}

internal val ReadyLesson.Kind.icon: Int
    get() =
        when (this) {
            ReadyLesson.Kind.LANGUAGE -> R.drawable.ic_translate
            ReadyLesson.Kind.EXAM -> R.drawable.ic_school
            ReadyLesson.Kind.LEARN, ReadyLesson.Kind.UNKNOWN_DEFAULT_OPEN_API -> R.drawable.ic_menu_book
        }

/**
 * Main's ready-lessons sheet: "Try a lesson", one line saying they start at once, a search, then the rows (the kind's
 * mark, the course with its lesson under it, a play mark) page by page. No times: a time reads as something to prepare.
 */
@OptIn(FlowPreview::class, ExperimentalMaterial3Api::class)
@Composable
private fun ReadyLessonsSheet(
    store: ReadyLessonStore,
    goalId: String?,
    play: (ReadyLesson) -> Unit,
    onDismiss: () -> Unit,
) {
    val language = currentLocale().language
    val search = rememberTextFieldState()
    var query by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(search) {
        snapshotFlow { search.text.toString().trim() }.distinctUntilChanged().debounce(SEARCH_DELAY_MILLIS).collect { query = it }
    }
    val key = ReadyLessonsKey(language, query, goalId)
    val resource = store[key]
    val state by resource.collectShown()
    val page = state.value
    val scope = rememberCoroutineScope()
    val listState = rememberResultsListState(query)
    var loadingMore by remember(key) { mutableStateOf(false) }
    var moreFailed by remember(key) { mutableStateOf(false) }
    val more = {
        if (!loadingMore) {
            loadingMore = true
            moreFailed = false
            scope.launch {
                moreFailed = !store.more(key)
                loadingMore = false
            }
        }
    }
    val nextCursor = page?.nextCursor
    LaunchedEffect(listState, key, nextCursor) {
        snapshotFlow {
            listState.layoutInfo.visibleItemsInfo
                .lastOrNull()
                ?.index ?: 0
        }.distinctUntilChanged()
            .filter { last -> nextCursor != null && last >= listState.layoutInfo.totalItemsCount - 1 }
            .collect { if (!moreFailed) more() }
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        // As tall as the window allows, so a search that finds fewer lessons never moves the sheet.
        Column(Modifier.fillMaxHeight().navigationBarsPadding().imePadding()) {
            Row(Modifier.fillMaxWidth().padding(start = SHEET_MARGIN, end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                WholeWordsText(
                    stringResource(R.string.wait_try_lesson),
                    MaterialTheme.zoonkType.sheetTitle,
                    Modifier.weight(1f).semantics { heading() },
                )
                CloseButton(onClick = onDismiss, label = stringResource(R.string.close_sheet))
            }
            Text(
                stringResource(R.string.wait_ready_lessons_line),
                Modifier.padding(horizontal = SHEET_MARGIN),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            OutlinedTextField(
                search,
                Modifier.fillMaxWidth().padding(horizontal = SHEET_MARGIN).padding(top = 16.dp, bottom = 8.dp),
                placeholder = { Text(stringResource(R.string.wait_ready_lessons_search)) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_search), contentDescription = null) },
                trailingIcon = {
                    if (search.text.isNotEmpty()) {
                        IconButton(onClick = { search.clearText() }) {
                            Icon(painterResource(R.drawable.ic_close), contentDescription = stringResource(R.string.search_clear))
                        }
                    }
                },
                lineLimits = TextFieldLineLimits.SingleLine,
            )
            LazyColumn(Modifier.fillMaxWidth().weight(1f), listState) {
                when {
                    page == null && state is LoadState.Failed -> {
                        item("failed") { LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }) }
                    }

                    page == null -> {
                        item("loading") { PageLoading(Modifier.heightIn(min = 160.dp)) }
                    }

                    page.lessons.isEmpty() -> {
                        item("none") {
                            Text(
                                stringResource(R.string.wait_ready_lessons_none),
                                Modifier.padding(horizontal = SHEET_MARGIN, vertical = 24.dp),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    else -> {
                        itemsIndexed(page.lessons, key = {
                            _,
                            it,
                            ->
                            it.lesson.id.toString()
                        }, contentType = { _, _ -> "lesson" }) { index, item ->
                            Column(Modifier.padding(horizontal = SHEET_MARGIN - LIST_ITEM_INSET)) {
                                if (index > 0) ListDivider()
                                ListRow(
                                    headline = { Text(item.course.title) },
                                    onClick = { play(item) },
                                    leading = { MarkIcon(item.kind.icon) },
                                    supporting = listRowDescription(item.lesson.title),
                                    trailing = { ListRowPlay() },
                                )
                            }
                        }
                    }
                }
                if (nextCursor != null) {
                    item("more") {
                        LoadMoreFooter(
                            isLoading = loadingMore,
                            failed = moreFailed,
                            loadingLabel = stringResource(R.string.wait_ready_lessons_loading_more),
                            failedText = stringResource(R.string.wait_ready_lessons_more_failed),
                            onRetry = more,
                        )
                    }
                }
                item("end") { Box(Modifier.padding(bottom = 16.dp)) }
            }
        }
    }
}

private val SHEET_MARGIN = 24.dp
private const val SEARCH_DELAY_MILLIS = 300L

/**
 * Main's `listFirstLessonReadyLessons`: the ready lessons only while the goal's own lesson 1 ([lessonId]) is written. A
 * tried one counts for that goal, and its end leads back. None where no lesson is ready in the learner's language.
 */
@Composable
fun rememberFirstLessonTries(
    app: AppContainer,
    goalId: String?,
    lessonId: String?,
): TryLessons? {
    val setup =
        goalId?.let {
            app.onboarding.onboardings[it]
                .collectShown()
                .value.value
        }
    if (goalId == null || lessonId == null || setup?.firstLesson?.id?.toString() != lessonId) return null
    val first by app.readyLessons[ReadyLessonsKey(currentLocale().language, goalId = goalId)].collectShown()
    val tries = rememberGoalTries(app, goalId)
    return tries.takeIf { first.value?.lessons?.isEmpty() != true && tries.allowance.lessonsLeft().playsAny }
}

package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openProduct
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.player.LessonStepActions
import com.zoonk.android.feature.player.PreloadPictures
import com.zoonk.android.feature.player.Verdict
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.pictureUrls
import com.zoonk.android.feature.player.steps.ActivityExplainParts
import com.zoonk.android.feature.player.steps.CompanyVideo
import com.zoonk.android.feature.player.steps.PictureVideo
import com.zoonk.android.feature.player.steps.SortBoard
import com.zoonk.android.feature.player.steps.VideoScreen
import com.zoonk.android.feature.player.steps.boardExplains
import com.zoonk.android.feature.player.turnsScreens
import com.zoonk.android.feature.questions.LocalScreenIsSaid
import com.zoonk.android.feature.wait.PressGuard
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictExplainRow
import com.zoonk.android.ui.components.VerdictExplainSheet
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.focusReadingAction
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.layoutPageMargin
import com.zoonk.android.ui.components.pickIndex
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.components.windowHeight
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.isUnfoldedBook
import com.zoonk.android.ui.scaffold.leadingPage
import com.zoonk.android.ui.scaffold.leadingPageScroll
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.api.models.CompanyCourseLesson
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
fun CompanyLessonScreen(
    route: AppRoute.CompanyLesson,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val address = PageLessonAddress(route.brandSlug, route.courseSlug, route.lessonSlug, currentLocale().language)
    val resource = app.brands.lesson[address]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    when (val shown = state) {
        is LoadState.Loaded -> {
            val model =
                viewModel(key = address.toString()) {
                    CompanyLessonViewModel(shown.value, address, createSavedStateHandle(), app.brands, app.finishedLessons, app.leftLessons)
                }
            val finished by app.finishedLessons.ids.collectAsStateWithLifecycle()
            CompositionLocalProvider(LocalScreenIsSaid provides true) {
                CompanyLessonPlayer(
                    model,
                    finished,
                    onClose = navigator::closeTask,
                    onOpen = {
                        navigator.closeTask()
                        navigator.open(it)
                    },
                )
            }
        }

        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = navigator::closeTask) { PageLoading(Modifier.padding(it)) }
        }

        LoadState.Empty, LoadState.Failed(ApiError.NotFound) -> {
            // A lesson that left opens its course, or what the company has instead, since its address may be on a poster.
            LaunchedEffect(Unit) {
                navigator.closeTask()
                navigator.open(AppRoute.CompanyCourse(route.brandSlug, route.courseSlug))
            }
        }

        is LoadState.Failed -> {
            TaskScaffold(onClose = navigator::closeTask) {
                LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, Modifier.padding(it))
            }
        }
    }
}

@Composable
internal fun CompanyLessonPlayer(
    model: CompanyLessonViewModel,
    finished: Set<UUID>,
    onClose: () -> Unit,
    onOpen: (AppRoute) -> Unit,
) {
    val context = LocalContext.current
    val step = model.step
    val goToProduct: () -> Unit = {
        (model.action ?: model.link)?.let {
            model.openProduct()
            openProduct(context, it.url.toString())
        }
    }
    // What the end has where Continue was leaves the lesson.
    val guard = rememberPressGuard(model.move == LessonMove.OpenProduct || model.move == LessonMove.Leave)
    val company = model.lesson.companySlug
    val goNext = {
        onOpen(model.lesson.next?.let { AppRoute.CompanyLesson(company, it.courseSlug, it.lessonSlug) } ?: AppRoute.Brand(company))
    }
    val isWordsFirst = remember(step) { step?.isWordsFirst == true }
    var numberKeys by remember { mutableStateOf<((Int) -> Boolean)?>(null) }
    val takeNumberKeys = remember { { press: ((Int) -> Boolean)? -> numberKeys = press } }

    LifecycleStartEffect(model) { onStopOrDispose { model.leave() } }
    Preload(model)

    var video by rememberSaveable { mutableStateOf<CompanyVideo?>(null) }
    video?.let { VideoScreen(it, onClose = { video = null }) }
    val onWatch = { watched: CompanyVideo -> video = watched }

    var showsWhole by rememberSaveable { mutableStateOf(false) }
    if (showsWhole) {
        WholeLesson(model.lesson, onWatch, onClose = { showsWhole = false })
        return
    }
    val showWhole = { showsWhole = true }

    SpreadScreen(
        result = model.isOver,
        spreads = step?.image != null || isWordsFirst,
        fillsPage = isWordsFirst,
        leadingShare = if (isWordsFirst) WORDS_SHARE else 0.5f,
    ) {
        TaskScaffold(
            onClose = onClose,
            modifier =
                Modifier
                    .semantics { paneTitle = model.lesson.title }
                    .screenKeys { event ->
                        when (event.key) {
                            Key.Enter, Key.NumPadEnter -> {
                                when (model.move) {
                                    LessonMove.OpenProduct -> goToProduct()
                                    LessonMove.Leave -> goNext()
                                    else -> model.goOn()
                                }
                                true
                            }

                            Key.DirectionLeft -> {
                                model.goBack()
                                true
                            }

                            Key.DirectionRight -> {
                                if (model.turnsForward) model.goOn()
                                true
                            }

                            Key.Escape -> {
                                onClose()
                                true
                            }

                            else -> {
                                val index = event.key.pickIndex()
                                numberKeys?.let { press -> index != null && press(index) } ?: model.pickAt(index)
                            }
                        }
                    },
            title = { LessonProgress(model) },
            actions = {
                IconButton(showWhole) {
                    Icon(
                        painterResource(R.drawable.ic_article),
                        stringResource(R.string.brands_lesson_whole),
                        Modifier.size(24.dp * glyphScale()),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            },
            bottomBar = {
                TaskActionBar {
                    if (model.isOver) {
                        TaskActions { main -> LessonActions(model, goToProduct, goNext, guard, main) }
                    } else {
                        LessonStepActions(onBack = model::goBack, backEnabled = model.position > 0) { main ->
                            LessonActions(model, goToProduct, goNext, guard, main)
                        }
                    }
                }
            },
            barBand = guessBand(model),
            barTone = guessVerdict(model)?.tone,
            barArrives = true,
        ) { padding ->
            LessonPages(model, finished, goToProduct, onOpen, onWatch, showWhole, takeNumberKeys, Modifier.padding(padding))
        }
    }
    ScreenSaid(model.position, saidWords(model))
}

@Composable
private fun saidWords(model: CompanyLessonViewModel): AnnotatedString {
    val step = model.step ?: return AnnotatedString(stringResource(R.string.brands_lesson_finished))
    val voice = SpanStyle(localeList = LocaleList(model.lesson.language))
    return buildAnnotatedString { withStyle(voice) { append(step.saidFirst) } }
}

/** A swipe goes on only past a screen with nothing left to do on it. */
private val CompanyLessonViewModel.turnsForward get() = move == LessonMove.Continue

private fun CompanyLessonViewModel.pickAt(index: Int?): Boolean {
    val guess = (step?.content as? StepContent.Guess)?.content ?: return false
    val option = index?.let(guess.options::getOrNull) ?: return false
    pick(option.id.takeIf { it != pick })
    return true
}

@Composable
private fun LessonActions(
    model: CompanyLessonViewModel,
    goToProduct: () -> Unit,
    goNext: () -> Unit,
    guard: PressGuard,
    modifier: Modifier,
) {
    val end = modifier.pressGuard(guard)

    when (model.move) {
        LessonMove.OpenProduct -> {
            NextLessonButton(model.lesson, goNext)
            Button(onClick = goToProduct, modifier = end, trailingIcon = enterHint()) { Text(model.action?.label.orEmpty()) }
        }

        LessonMove.Leave -> {
            if (model.lesson.course.isCourse && model.lesson.next != null) {
                model.action?.let { OutlinedButton(goToProduct) { Text(it.label) } }
                Button(goNext, end, trailingIcon = enterHint()) {
                    Text(nextLessonWords(model.lesson), textAlign = TextAlign.Center)
                }
            } else {
                NextLessonButton(model.lesson, goNext, end)
            }
        }

        LessonMove.SeeAnswer -> {
            Button(onClick = model::goOn, modifier = modifier, trailingIcon = enterHint()) {
                Text(stringResource(R.string.player_action_see_answer))
            }
        }

        LessonMove.Check -> {
            Button(onClick = model::goOn, modifier = modifier, enabled = model.sorting != null, trailingIcon = enterHint()) {
                Text(stringResource(R.string.player_action_check))
            }
        }

        LessonMove.Continue -> {
            Button(onClick = model::goOn, modifier = modifier, trailingIcon = enterHint()) {
                Text(stringResource(R.string.player_action_continue))
            }
        }
    }
}

@Composable
private fun NextLessonButton(
    lesson: PageLesson,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) = OutlinedButton(onClick, modifier) { Text(nextLessonWords(lesson), textAlign = TextAlign.Center) }

@Composable
private fun nextLessonWords(lesson: PageLesson): String =
    lesson.next?.let { stringResource(R.string.brands_lesson_next, it.title) }
        ?: stringResource(R.string.brands_lesson_more_from, lesson.company.name)

@Composable
private fun Preload(model: CompanyLessonViewModel) {
    val next =
        model.next
            ?.state
            ?.collectAsStateWithLifecycle()
            ?.value
            ?.value
    val ahead =
        model.lesson.steps
            .drop(model.position + 1)
            .take(SCREENS_AHEAD) + listOfNotNull(next?.steps?.firstOrNull())
    PreloadPictures(ahead.flatMap { it.pictureUrls })
}

private const val SCREENS_AHEAD = 2

@Composable
private fun LessonProgress(model: CompanyLessonViewModel) {
    if (model.isOver) return
    val done = model.position + if (model.showsAnswer) 1 else 0
    TaskSegments(
        model.lesson.steps.indices.map { index ->
            when {
                index < done -> TaskSegment.Done
                index == model.position -> TaskSegment.Current
                else -> TaskSegment.Ahead
            }
        },
        Modifier.widthIn(max = PROGRESS_WIDTH),
        contentDescription = stringResource(R.string.player_progress),
        done = done,
    )
}

private val PROGRESS_WIDTH = 352.dp

/** Every answer here is a guess, so a miss is never called wrong. */
private fun guessVerdict(model: CompanyLessonViewModel): Verdict? {
    model.sortResult?.let { return if (it.isCorrect) Verdict.Correct else Verdict.Guess }
    val guess = (model.step?.content as? StepContent.Guess)?.content?.takeIf { model.showsAnswer } ?: return null
    return if (guess.options.find { it.id == model.pick }?.isCorrect == true) Verdict.GuessRight else Verdict.Guess
}

private fun guessBand(model: CompanyLessonViewModel): (@Composable () -> Unit)? {
    val verdict = guessVerdict(model) ?: return null
    val step = model.step ?: return null
    val sort = model.sortResult
    val reveal = if (sort == null) (step.content as? StepContent.Guess)?.content?.reveal else sort.feedback
    val answer = model.sorting?.let(LessonAnswer::Activity)
    return {
        var explaining by rememberSaveable(step.id) { mutableStateOf(false) }
        VerdictBar(verdict.tone) {
            VerdictHeader(stringResource(verdict.label))
            reveal?.let { VerdictReason(it) }
            if (sort != null && step.boardExplains(answer, sort)) VerdictExplainRow(onClick = { explaining = true })
        }
        if (explaining && sort != null) {
            SortExplain(
                step,
                answer,
                sort,
                onBack = { explaining = false },
                onContinue = {
                    explaining = false
                    model.goOn()
                },
            )
        }
    }
}

/** Why each case someone missed goes where it does. */
@Composable
private fun SortExplain(
    step: LessonStep,
    answer: LessonAnswer?,
    result: StepResult,
    onBack: () -> Unit,
    onContinue: () -> Unit,
) = VerdictExplainSheet(
    onDismiss = onBack,
    actions = {
        LessonStepActions(onBack, backEnabled = true) { main ->
            Button(onContinue, main) { Text(stringResource(R.string.player_action_continue)) }
        }
    },
) { ActivityExplainParts(step, answer, result) }

@Composable
private fun LessonPages(
    model: CompanyLessonViewModel,
    finished: Set<UUID>,
    goToProduct: () -> Unit,
    onOpen: (AppRoute) -> Unit,
    onWatch: (CompanyVideo) -> Unit,
    showWhole: () -> Unit,
    takeNumberKeys: (((Int) -> Boolean)?) -> Unit,
    modifier: Modifier,
) {
    var span by remember { mutableStateOf<PageSpan?>(null) }
    BoxWithConstraints(
        modifier
            .fillMaxSize()
            .onPageSpan { span = it }
            .turnsScreens(
                onBack = model::goBack.takeIf { model.position > 0 },
                onForward = model::goOn.takeIf { model.turnsForward },
            ),
    ) {
        val step = model.step
        if (step == null) {
            LessonOver(model.lesson, finished, onOpen)
            return@BoxWithConstraints
        }
        val fold = spreadFold(maxWidth, span)
        val isTall = windowHeight() >= TALL_WINDOW
        val isWide = maxWidth >= CARDS_FROM
        val view =
            CompanyStepView(
                room = maxHeight - PAGE_PADDING * 2,
                isWide,
                isLarge = isWide && isTall && !isUnfoldedBook(),
                opening = model.lesson.opening(onOpen).takeIf { model.position == 0 },
                video = model.lesson.videoOn(step, onWatch),
            )
        val content: @Composable (CompanyStepPart) -> Unit = { part ->
            CompanyStep(
                step,
                part,
                view,
                model.pick,
                model.showsAnswer,
                model::pick,
                model::goOn,
                sort = { SortBoard(step, model.sorting, model.sortResult, model::sort, takeNumberKeys) },
                link = {
                    model.link?.let { ProductLink(it.label, goToProduct) }
                    if (model.position == 0) WholeLessonButton(showWhole)
                },
            )
        }

        key(step.id) {
            val isWordsFirst = remember(step) { step.isWordsFirst }
            val isSaid = remember(step) { step.isSaid }
            // A screen someone only reads keeps the focus on Continue, or Enter would open the first link in it.
            val isRead = step.content is StepContent.Explanation
            val answersFocus = if (isRead) Modifier else Modifier.focusReadingAction(step.id)
            val scroll = rememberScrollState()
            val turnScroll = rememberScrollState()
            TrackBarEdge(column = scroll, turn = turnScroll)

            if (fold == null) {
                Box(
                    Modifier.fillMaxSize().verticalScroll(scroll).then(answersFocus),
                    contentAlignment = if (isRead) Alignment.Center else Alignment.TopCenter,
                ) {
                    Box(Modifier.taskColumn().padding(vertical = PAGE_PADDING)) {
                        content(CompanyStepPart.Whole)
                    }
                }
            } else {
                val row = remember { PagesRow() }
                val stands =
                    remember(step, isTall) {
                        when {
                            !isTall -> null
                            step.hasLongFigures -> StandsIn.Row
                            isSaid || step.image != null -> StandsIn.Middle
                            else -> null
                        }
                    }
                Box(
                    Modifier
                        .width(fold.start)
                        .leadingPage()
                        .leadingPageScroll(scroll)
                        .then(answersFocus)
                        .wrapContentWidth(Alignment.End)
                        .taskColumn()
                        .standsIn(row, stands, isLeading = true)
                        .padding(vertical = PAGE_PADDING),
                ) {
                    content(CompanyStepPart.First)
                }
                Box(
                    Modifier
                        .fillMaxSize()
                        .padding(start = fold.end)
                        .semantics { isTraversalGroup = true }
                        .verticalScroll(turnScroll)
                        .wrapContentWidth(Alignment.Start)
                        .then(if (isWordsFirst) Modifier.figuresColumn() else Modifier.taskColumn())
                        .standsIn(row, stands, isLeading = false)
                        .padding(vertical = PAGE_PADDING),
                ) {
                    content(CompanyStepPart.Second)
                }
            }
        }
    }
}

private val PAGE_PADDING = 16.dp

/** Under this a window is a phone on its side, where everything starts at the top. */
internal val TALL_WINDOW = 480.dp

/** Where two pages shorter than their room stand: both from one line, in the middle together, or each in its own middle. */
private enum class StandsIn { Row, Middle }

/** How tall what's on each page is, which each page's place depends on. */
private class PagesRow {
    var leading by mutableIntStateOf(0)
    var trailing by mutableIntStateOf(0)

    /** The trailing page's. The leading one runs down beside the bar. */
    var room by mutableIntStateOf(0)
}

private fun Modifier.standsIn(
    row: PagesRow,
    stands: StandsIn?,
    isLeading: Boolean,
): Modifier {
    if (stands == null) return this
    return layout { measurable, constraints ->
        val page = measurable.measure(constraints.copy(minHeight = 0))
        if (isLeading) {
            row.leading = page.height
        } else {
            row.trailing = page.height
            row.room = constraints.minHeight
        }
        layout(page.width, maxOf(page.height, constraints.minHeight)) {
            val tallest = if (stands == StandsIn.Row) maxOf(row.leading, row.trailing) else page.height
            page.place(0, ((row.room - tallest) / 2).coerceAtLeast(0))
        }
    }
}

/** At a desk someone reads what to do on one side and copies it from the other, which has room for about 90 characters. */
private const val WORDS_SHARE = 0.36f
private val FIGURES_WIDTH = 896.dp

@Composable
private fun Modifier.figuresColumn(): Modifier {
    val margin = pageMargin()
    return widthIn(max = FIGURES_WIDTH).fillMaxWidth().layoutPageMargin(margin).padding(horizontal = margin)
}

/** The way to all of it, said in words once, since people missed the icon alone. */
@Composable
private fun WholeLessonButton(onClick: () -> Unit) =
    TextButton(
        onClick,
        leadingIcon = { ButtonIcon(R.drawable.ic_article) },
        edge = ButtonEdge.Start,
        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
    ) { Text(stringResource(R.string.brands_lesson_whole)) }

/** The place a screen is about, on the company's own site. */
@Composable
internal fun ProductLink(
    label: String,
    onClick: () -> Unit,
) = OutlinedButton(onClick, trailingIcon = { ButtonIcon(R.drawable.ic_north_east) }) { Text(label) }

private fun PageLesson.opening(onOpen: (AppRoute) -> Unit) =
    LessonOpening(title, course.title.takeIf { course.isCourse }) { onOpen(AppRoute.CompanyCourse(companySlug, course.slug)) }

internal fun PageLesson.videoOn(
    step: LessonStep,
    onWatch: (CompanyVideo) -> Unit,
): PictureVideo? {
    val video = (step.content as? StepContent.Explanation)?.content?.video ?: return null
    return PictureVideo(title, isWhole = step.id == steps.first().id) { onWatch(CompanyVideo(video.url.toString(), title, companySlug)) }
}

/** What someone finished: a lesson by its name, one of a course by its place in it, and with the last one the whole course. */
@Composable
private fun LessonOver(
    lesson: PageLesson,
    finished: Set<UUID>,
    onOpen: (AppRoute) -> Unit,
) = Column(
    Modifier
        .fillMaxSize()
        .verticalScroll(rememberScrollState())
        .wrapContentWidth()
        .taskColumn()
        .padding(vertical = PAGE_PADDING),
    verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    val course = lesson.course
    val goesOn = course.isCourse && lesson.next != null
    FinishedMark(Modifier.size(48.dp))
    if (goesOn) {
        PlaceInCourse(course.lessons, lesson.id, finished) { onOpen(AppRoute.CompanyLesson(lesson.companySlug, course.slug, it.slug)) }
    } else {
        StepTitle(if (course.isCourse) course.title else lesson.title, Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
    }
}

private const val LESSONS_BEFORE = 1
private const val LESSONS_AFTER = 2

@Composable
private fun PlaceInCourse(
    lessons: List<CompanyCourseLesson>,
    lessonId: UUID,
    finished: Set<UUID>,
    onOpen: (CompanyCourseLesson) -> Unit,
) = Column(Modifier.padding(top = 8.dp).widthIn(max = 384.dp)) {
    val at = lessons.indexOfFirst { it.id == lessonId }
    lessons.withIndex().filter { (index) -> index in at - LESSONS_BEFORE..at + LESSONS_AFTER }.forEach { (index, lesson) ->
        CourseLessonRow(lesson.title, index, isFinished = lesson.id in finished, isNext = index == at + 1) { onOpen(lesson) }
    }
}

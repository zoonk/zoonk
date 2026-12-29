package com.zoonk.android.feature.skilltest

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.WritingWaits
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.audio.MicrophoneOffNote
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.speaking.CallsPaused
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.MeterTick
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.liveLimit
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatWholeMinutes
import com.zoonk.api.models.SkillTestOption
import com.zoonk.api.models.SkillTestOptions
import com.zoonk.api.models.SkillTestPassRules
import com.zoonk.api.models.SkillTestStart
import com.zoonk.api.models.SkillTestTarget
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.util.UUID

internal val SkillTestTarget.levelValue: String?
    get() =
        when (this) {
            is SkillTestTarget.SkillTestTargetCourseValue -> value.courseLevel.value
            is SkillTestTarget.SkillTestTargetLanguageLevelValue -> value.level.value
            is SkillTestTarget.SkillTestTargetUnknownValue -> null
        }

/** The learner's press: opens the sitting, or waits while its questions are written. */
internal class SkillTestStartViewModel(
    private val store: SkillTestStore,
    waits: WritingWaits,
) : ViewModel() {
    val writing: ContentWritingWait = waits.create(GenerationKind.SkillTestQuestions, viewModelScope)

    var isStarting by mutableStateOf(false)
        private set
    var refusal by mutableStateOf<SkillTestRefusal?>(null)
        private set
    var opened by mutableStateOf<UUID?>(null)
        private set

    fun start(input: SkillTestStart) {
        if (isStarting) return
        isStarting = true
        refusal = null
        viewModelScope.launch {
            when (val opening = store.start(input)) {
                is SkillTestOpening.Started -> opened = opening.id
                is SkillTestOpening.Writing -> follow(opening.generationId, input)
                is SkillTestOpening.Refused -> refuse(opening.refusal)
                SkillTestOpening.Later, SkillTestOpening.Obsolete -> writing.clear()
            }
            isStarting = false
        }
    }

    private fun refuse(why: SkillTestRefusal) {
        writing.clear()
        refusal = why
    }

    /** Start comes back once they're written: the clock never starts by itself. A run that failed is asked for again. */
    fun follow(
        generationId: String,
        input: SkillTestStart,
    ) {
        writing.answered(generationId) { if (writing.run.value.failure == null) writing.clear() else start(input) }
    }
}

/** Before the clock starts: how long, how much, and the one thing worth choosing first. */
@Composable
internal fun SkillTestStart(
    route: AppRoute.SkillTest,
    app: AppContainer,
    navigator: AppNavigator,
    onStarted: (UUID) -> Unit,
) {
    val language = currentLocale().language
    val courseId = remember(route.courseId) { route.courseId?.toUuidOrNull() }
    if (courseId == null && route.targetLanguage == null) {
        TaskNotFound(navigator)
        return
    }
    val query = remember(route, language) { SkillTestQuery(language, courseId, route.targetLanguage.takeIf { courseId == null }) }
    val options = app.skillTests.options[query]
    val state by options.collectShown()
    val scope = rememberCoroutineScope()
    val start = viewModel(key = "skill-test-start:$query:${route.level}") { SkillTestStartViewModel(app.skillTests, app.writingWaits) }
    start.opened?.let { opened -> LaunchedEffect(opened) { onStarted(opened) } }

    when (val loaded = state) {
        is LoadState.Loaded -> {
            val tests = loaded.value
            val option = tests.options.firstOrNull { it.target.levelValue == route.level }
            val sittingId = option?.let { it.openId ?: it.failedId }
            val passed = option?.testedAt
            when {
                option == null -> {
                    TaskNotFound(navigator)
                }

                // One whose clock is running has nothing left to choose, and one to try again later has what to learn first.
                sittingId != null -> {
                    LaunchedEffect(sittingId) { onStarted(sittingId) }
                    RunLoading(navigator::closeTask)
                }

                passed != null -> {
                    AlreadyPassed(option, passed.localDay(), navigator)
                }

                else -> {
                    var moreTime by rememberSaveable { mutableStateOf(tests.moreTime) }
                    val input =
                        SkillTestStart(
                            language = language,
                            moreTime = moreTime,
                            target = option.target,
                            profileSkillId = route.profileSkillId?.toUuidOrNull(),
                        )
                    route.run?.let { run -> LaunchedEffect(run) { start.follow(run, input) } }
                    Ready(
                        option,
                        isOpen = tests.access == SkillTestOptions.Access.OPEN,
                        tests.passRules,
                        moreTime,
                        onMoreTime = { moreTime = it },
                        start,
                        navigator,
                    ) { start.start(input) }
                }
            }
        }

        is LoadState.Failed -> {
            RunLoadFailed(navigator::closeTask, onRetry = { scope.launch { options.refresh() } })
        }

        LoadState.Empty -> {
            TaskNotFound(navigator)
        }

        LoadState.Idle, LoadState.Loading -> {
            RunLoading(navigator::closeTask)
        }
    }
}

@Composable
internal fun TestTitle(
    name: SkillTestName,
    detail: String? = null,
) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    val muted =
        MaterialTheme.typography.headlineMedium
            .toSpanStyle()
            .copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(
        buildAnnotatedString {
            append(name.title)
            if (name.level.isNotEmpty()) {
                append(" ")
                withStyle(muted) { append(name.level) }
            }
        },
        Modifier.semantics { heading() },
        style = MaterialTheme.typography.headlineMedium,
    )
    detail?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge) }
}

/** The date, and nothing to start. */
@Composable
private fun AlreadyPassed(
    option: SkillTestOption,
    passedOn: LocalDate,
    navigator: AppNavigator,
) = StillPage(
    navigator::closeTask,
    bottomBar = {
        TaskActions { width -> Button(onClick = navigator::closeTask, modifier = width) { Text(stringResource(R.string.skilltest_back)) } }
    },
) {
    TestTitle(skillTestName(option.target, option.title))
    DayRow(passedOn, stringResource(R.string.skilltest_passed))
}

@Composable
private fun Ready(
    option: SkillTestOption,
    isOpen: Boolean,
    rules: SkillTestPassRules,
    moreTime: Boolean,
    onMoreTime: (Boolean) -> Unit,
    start: SkillTestStartViewModel,
    navigator: AppNavigator,
    onStart: () -> Unit,
) {
    val locale = currentLocale()
    val generationId by start.writing.generationId.collectAsStateWithLifecycle()
    val run by start.writing.run.collectAsStateWithLifecycle()
    val isWriting = generationId != null
    val words = option.writingWords
    val needsMicrophone = isOpen && option.target is SkillTestTarget.SkillTestTargetLanguageLevelValue

    StillPage(
        navigator::closeTask,
        // Writing them failed: what's left to do is to try that again.
        bottomBar =
            if (isWriting && run.status == GenerationRun.Status.Failed) {
                null
            } else {
                { StartBar(start, navigator, isOpen, isWriting, needsMicrophone, onStart) }
            },
    ) {
        TestTitle(skillTestName(option.target, option.title), stringResource(R.string.skilltest_rule))
        Readout(
            formatWholeMinutes((if (moreTime) rules.extendedMinutes else rules.minutes).toInt(), locale),
            style = bigNumber(),
        )
        if (words == null) CourseSize(rules.courseQuestions.toInt(), rules.course.toInt())
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            if (words == null) {
                ListDivider()
            } else {
                val questions = rules.questionsPerSkill.toInt() * 2
                PartRow(
                    R.drawable.ic_menu_book,
                    stringResource(R.string.skilltest_read_listen),
                    pluralStringResource(R.plurals.skilltest_questions, questions, questions),
                )
                ListDivider()
                PartRow(
                    R.drawable.ic_edit,
                    stringResource(R.string.skilltest_write),
                    pluralStringResource(R.plurals.skilltest_words_at_least, words.toInt(), words.toInt()),
                )
                ListDivider()
                PartRow(R.drawable.ic_mic, stringResource(R.string.skilltest_talk), formatMinutes(rules.callSeconds / 60.0, locale))
                ListDivider()
            }
            PartRow(
                R.drawable.ic_timer.takeIf { words != null },
                stringResource(R.string.skilltest_more_time),
                formatWholeMinutes(rules.extendedMinutes.toInt(), locale),
                Modifier.toggleable(value = moreTime, role = Role.Switch, enabled = !isWriting, onValueChange = onMoreTime),
            ) { Switch(checked = moreTime, onCheckedChange = null, enabled = !isWriting) }
        }
        if (isWriting) GenerationWait(GenerationKind.SkillTestQuestions, run, onRetry = start.writing::retry)
    }
}

/** A part for every question, blue for each one [right], and a notch where a pass is. Before the test nothing is done yet. */
@Composable
internal fun QuestionMeter(
    questions: Int,
    toPass: Int,
    right: Int? = null,
) {
    val locale = currentLocale()
    val done = MaterialTheme.colorScheme.tertiary
    val said =
        right?.let {
            stringResource(R.string.skilltest_right, formatNumber(it.toDouble(), locale), formatNumber(questions.toDouble(), locale))
        }
    Box {
        MeterParts(
            List(questions) { MeterPart(if (it < (right ?: 0)) MeterPart.Fill.Solid(done) else MeterPart.Fill.Track) },
            height = 12.dp,
            radius = 3.dp,
            contentDescription = said,
        )
        MeterTick(toPass.toFloat() / questions, Modifier.fillMaxWidth().height(12.dp))
    }
}

@Composable
private fun CourseSize(
    questions: Int,
    toPass: Int,
) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    QuestionMeter(questions, toPass)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(pluralStringResource(R.plurals.skilltest_questions, questions, questions), style = MaterialTheme.typography.titleMedium)
        Text(
            stringResource(R.string.skilltest_to_pass, formatNumber(toPass.toDouble(), currentLocale())),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
    }
}

@Composable
private fun PartRow(
    icon: Int?,
    title: String,
    size: String,
    modifier: Modifier = Modifier,
    trailing: (@Composable () -> Unit)? = null,
) = ListRow(
    headline = { Text(title) },
    modifier = modifier,
    leading = icon?.let { { MarkIcon(it) } },
    headlineStyle = MaterialTheme.typography.titleMedium,
    meta = { Text(size, style = MaterialTheme.typography.bodyMedium) },
    trailing = trailing,
)

/** Start, or what stands between the learner and it. A language's test ends with a call, so its Start asks for the microphone first. */
@Composable
private fun StartBar(
    start: SkillTestStartViewModel,
    navigator: AppNavigator,
    isOpen: Boolean,
    isWriting: Boolean,
    needsMicrophone: Boolean,
    onStart: () -> Unit,
) {
    val refusal = start.refusal
    val limited = refusal as? SkillTestRefusal.Limited
    val limit = liveLimit(limited?.limit)
    if (limited != null && limit != null) {
        LimitNotice(
            limit,
            if (limited.isCalls) LimitSubject.Calls else LimitSubject.Help,
            onCreateAccount = { navigator.open(AppRoute.Login) },
            onSubscribe = { navigator.open(AppRoute.Subscription) },
        )
        return
    }
    // A subscription bought meanwhile brings Start back.
    if (refusal == SkillTestRefusal.PlusRequired && !isOpen) {
        TrackShown(AnalyticsEvent.SubscriptionGateShown)
        GateWords(stringResource(R.string.skilltest_gate), line = null, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        TaskActions { width ->
            Button(onClick = { navigator.open(AppRoute.Subscription) }, modifier = width) {
                Text(stringResource(R.string.subscription_subscribe))
            }
        }
        return
    }

    val context = LocalContext.current
    var isRefused by rememberSaveable { mutableStateOf(false) }
    val allowed = { ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED }
    val microphone =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            isRefused = !granted
            if (granted) onStart()
        }
    LifecycleResumeEffect(Unit) {
        if (allowed()) isRefused = false
        onPauseOrDispose {}
    }

    if (isRefused) MicrophoneOffNote(stringResource(R.string.skilltest_microphone_off))
    val shown = refusal.takeUnless { isRefused || start.isStarting || it == SkillTestRefusal.PlusRequired }
    when (shown) {
        SkillTestRefusal.CallsPaused -> {
            CallsPaused(Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        }

        SkillTestRefusal.Failed -> {
            Text(
                stringResource(R.string.skilltest_start_failed),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        // A limit whose day has come.
        is SkillTestRefusal.Limited, SkillTestRefusal.PlusRequired, null -> {}
    }
    TaskActions { width ->
        Button(
            onClick = { if (!needsMicrophone || allowed()) onStart() else microphone.launch(Manifest.permission.RECORD_AUDIO) },
            modifier = width,
            enabled = !isWriting,
            busy = start.isStarting,
        ) { Text(stringResource(if (shown != null || isRefused) R.string.skilltest_try_again else R.string.skilltest_start)) }
    }
}

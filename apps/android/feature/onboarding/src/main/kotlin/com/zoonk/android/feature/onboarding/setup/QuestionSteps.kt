package com.zoonk.android.feature.onboarding.setup

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.DatePicker
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.feature.onboarding.CheckList
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.feature.onboarding.levelTitle
import com.zoonk.android.feature.onboarding.levelWords
import com.zoonk.android.feature.stages.ExamOptionChecks
import com.zoonk.android.feature.stages.ExamPickLimit
import com.zoonk.android.feature.stages.UnavailableChoice
import com.zoonk.android.feature.stages.examChoiceQuestion
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyPicker
import com.zoonk.android.ui.characters.customBuddyName
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.DateLeafSize
import com.zoonk.android.ui.components.DatePickerDialog
import com.zoonk.android.ui.components.GenerationFailureNotice
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.readOnlyFieldState
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.BuddyInput
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.ExamChoicePick
import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingAnswerInputBuddy
import com.zoonk.api.models.PathOnboardingAnswerInputExamChoice
import com.zoonk.api.models.PathOnboardingAnswerInputLevel
import com.zoonk.api.models.PathOnboardingAnswerInputTarget
import com.zoonk.api.models.PathOnboardingAnswerInputTargetDate
import com.zoonk.api.models.PathOnboardingDateProblem
import com.zoonk.api.models.PathOnboardingDateProblemNoSitting
import com.zoonk.api.models.PathOnboardingExamDays
import com.zoonk.api.models.PathOnboardingExamSubjectsInner
import kotlinx.datetime.toJavaLocalDate
import kotlinx.datetime.toKotlinLocalDate
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.TimeZone

/** Which of a step's buttons sent the answer being saved: only it spins, and the other waits. */
private enum class StepSender { Continue, Skip }

/** [content] gets the form's Continue, for a field whose keyboard action sends the answer as Continue does. */
@Composable
internal fun ColumnScope.StepForm(
    title: String,
    pending: Boolean,
    onContinue: () -> Unit,
    description: String? = null,
    canContinue: Boolean = true,
    onSkip: (() -> Unit)? = null,
    skipLabel: String? = null,
    @DrawableRes skipIcon: Int = R.drawable.ic_skip_next,
    /** Why the question matters, in the buddy's voice. */
    why: String? = null,
    /** Said beside the bar's buttons, such as why the answer couldn't be sent. */
    notice: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.(continueStep: () -> Unit) -> Unit = {},
) {
    // A question the plan can't be made without has no Skip.
    val skip = onSkip.takeUnless { LocalRequired.current }
    SetupContent {
        var sender by rememberSaveable { mutableStateOf<StepSender?>(null) }
        // A save something else starts (a pick, "Use this date") has no sender, and a press that saves nothing keeps none.
        LaunchedEffect(sender, pending) { if (!pending) sender = null }
        val send = { by: StepSender, action: () -> Unit ->
            sender = by
            action()
        }
        val continueStep = { send(StepSender.Continue, onContinue) }

        StepHeading(title, description, why = why)
        content(continueStep)
        PlanStartNotice()
        PageActions(note = notice) {
            StepActions(skip, skipLabel, skipIcon, pending, sender, canContinue, send, continueStep)
        }
    }
}

@Composable
private fun StepActions(
    onSkip: (() -> Unit)?,
    skipLabel: String?,
    @DrawableRes skipIcon: Int,
    pending: Boolean,
    sender: StepSender?,
    canContinue: Boolean,
    send: (StepSender, () -> Unit) -> Unit,
    continueStep: () -> Unit,
) {
    TaskActions { main ->
        if (onSkip != null) {
            val skip = { send(StepSender.Skip, onSkip) }
            val busy = pending && sender == StepSender.Skip
            QuietAction(
                onClick = skip,
                busy = busy,
                enabled = !pending,
                focusableWhenDisabled = pending,
                leadingIcon = skipLabel?.let { { ButtonIcon(skipIcon) } },
            ) {
                Text(skipLabel ?: stringResource(R.string.onboarding_skip))
            }
        }
        Button(
            busy = pending && sender == StepSender.Continue,
            onClick = continueStep,
            modifier = main,
            enabled = canContinue && !pending,
            focusableWhenDisabled = pending,
        ) {
            Text(stringResource(R.string.onboarding_continue))
        }
    }
}

/** The plan's run the questions stand on, so each question says when it stopped and offers its Try again. */
internal data class PlanStart(
    val run: GenerationRun,
    val onRetry: (() -> Unit)?,
)

internal val LocalPlanStart = compositionLocalOf<PlanStart?> { null }

@Composable
private fun PlanStartNotice() {
    val start = LocalPlanStart.current ?: return
    val failure =
        start.run.failure
            ?.takeIf { start.run.status == GenerationRun.Status.Failed && it != GenerationFailure.Connection }
            ?: return
    GenerationFailureNotice(
        failure = failure,
        onRetry = start.onRetry,
        title =
            stringResource(
                if (failure ==
                    GenerationFailure.NotStarted
                ) {
                    R.string.onboarding_plan_not_started
                } else {
                    R.string.onboarding_plan_stopped
                },
            ),
        description = stringResource(R.string.onboarding_plan_answers_saved),
    )
}

@Composable
internal fun ColumnScope.LevelStep(
    initial: LevelChoice?,
    testMinutes: Int,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
    instrument: InstrumentChoice? = null,
    isLanguage: Boolean = false,
) {
    var level by remember { mutableStateOf(initial) }
    val answer = { picked: LevelChoice ->
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputLevelValue(
                PathOnboardingAnswerInputLevel(
                    PathOnboardingAnswerInputLevel.Question.LEVEL,
                    level = (picked as? LevelChoice.Own)?.level,
                    // The learner asked for the test, so it starts without its offer.
                    requestPlacement = true.takeIf { picked == LevelChoice.QuickTest },
                ),
            ),
        )
    }
    StepForm(
        title = stringResource(instrument.levelTitle),
        why = stringResource(R.string.onboarding_why_level),
        canContinue = level != null,
        pending = pending,
        onContinue = { level?.let(answer) },
        onSkip = {
            onAnswer(
                PathOnboardingAnswerInput.PathOnboardingAnswerInputLevelValue(
                    PathOnboardingAnswerInputLevel(PathOnboardingAnswerInputLevel.Question.LEVEL, level = null),
                ),
            )
        },
    ) {
        LevelChoiceList(
            level,
            testMinutes,
            onChange = { level = it },
            readOnly = pending,
            instrument = instrument,
            isLanguage = isLanguage,
        )
    }
}

/** Main's level choices, shared by the setup's level question and a course's start. */
@Composable
internal fun LevelChoiceList(
    value: LevelChoice?,
    testMinutes: Int,
    onChange: (LevelChoice) -> Unit,
    readOnly: Boolean = false,
    /** What the learner will play, whose three answers take the place of what they know. */
    instrument: InstrumentChoice? = null,
    /** A language asks what the learner can do with it. */
    isLanguage: Boolean = false,
) {
    val label = stringResource(R.string.onboarding_level_label)

    if (instrument != null) {
        val played =
            PLAYED_LEVELS.mapNotNull { level ->
                instrument.levelWords(level.value)?.let { Choice<LevelChoice>(LevelChoice.Own(level), stringResource(it)) }
            }
        ChoiceList(played, value, label, onChange = onChange, readOnly = readOnly)
        return
    }

    val test =
        Choice<LevelChoice>(
            LevelChoice.QuickTest,
            stringResource(R.string.onboarding_level_test),
            stringResource(R.string.onboarding_level_test_description, formatMinutes(testMinutes, currentLocale())),
        )

    if (isLanguage) {
        val spoken = SPOKEN_LEVELS.map { (level, words) -> Choice<LevelChoice>(LevelChoice.Own(level), stringResource(words)) }
        ChoiceList(spoken + test, value, label, onChange = onChange, readOnly = readOnly)
        return
    }

    val choices: List<Choice<LevelChoice>> =
        listOf(
            Choice<LevelChoice>(
                LevelChoice.Own(PathOnboardingAnswerInputLevel.Level.NONE),
                stringResource(R.string.onboarding_level_none),
                stringResource(R.string.onboarding_level_none_description),
            ),
            Choice(
                LevelChoice.Own(PathOnboardingAnswerInputLevel.Level.BASIC),
                stringResource(R.string.onboarding_level_basic),
                stringResource(R.string.onboarding_level_basic_description),
            ),
            Choice(
                LevelChoice.Own(PathOnboardingAnswerInputLevel.Level.INTERMEDIATE),
                stringResource(R.string.onboarding_level_intermediate),
                stringResource(R.string.onboarding_level_intermediate_description),
            ),
            Choice(
                LevelChoice.Own(PathOnboardingAnswerInputLevel.Level.ADVANCED),
                stringResource(R.string.onboarding_level_advanced),
                stringResource(R.string.onboarding_level_advanced_description),
            ),
            test,
        )
    ChoiceList(choices, value, label, onChange = onChange, readOnly = readOnly)
}

private val SPOKEN_LEVELS =
    listOf(
        PathOnboardingAnswerInputLevel.Level.NONE to R.string.onboarding_level_none,
        PathOnboardingAnswerInputLevel.Level.BASIC to R.string.onboarding_level_spoken_words,
        PathOnboardingAnswerInputLevel.Level.CONVERSATIONAL to R.string.onboarding_level_spoken_simple,
        PathOnboardingAnswerInputLevel.Level.INTERMEDIATE to R.string.onboarding_level_spoken_most,
        PathOnboardingAnswerInputLevel.Level.ADVANCED to R.string.onboarding_level_spoken_well,
    )

private val PLAYED_LEVELS =
    listOf(
        PathOnboardingAnswerInputLevel.Level.NONE,
        PathOnboardingAnswerInputLevel.Level.BASIC,
        PathOnboardingAnswerInputLevel.Level.INTERMEDIATE,
    )

@Composable
internal fun ColumnScope.SubjectsLevelStep(
    subjects: List<PathOnboardingExamSubjectsInner>,
    initialKnown: List<String>,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    var known by rememberSaveable { mutableStateOf(initialKnown.filter { name -> subjects.any { it.name == name } }) }
    val label = stringResource(R.string.onboarding_subjects_label)

    StepForm(
        title = stringResource(R.string.onboarding_subjects_title),
        description = stringResource(R.string.onboarding_subjects_description),
        canContinue = known.isNotEmpty(),
        pending = pending,
        onContinue = {
            onAnswer(
                PathOnboardingAnswerInput.PathOnboardingAnswerInputLevelValue(
                    PathOnboardingAnswerInputLevel(PathOnboardingAnswerInputLevel.Question.LEVEL, knownSubjects = known, level = null),
                ),
            )
        },
        onSkip = {
            onAnswer(
                PathOnboardingAnswerInput.PathOnboardingAnswerInputLevelValue(
                    PathOnboardingAnswerInputLevel(PathOnboardingAnswerInputLevel.Question.LEVEL, level = null),
                ),
            )
        },
    ) {
        CheckList(
            choices =
                subjects.map { item ->
                    Choice(item.name, item.shortName ?: item.name)
                },
            value = known,
            label = label,
            onToggle = { name -> known = if (name in known) known - name else known + name },
            readOnly = pending,
        )
    }
}

/** The row that opens the box: no job is named so, since a name never starts with a line break. */
internal const val ANOTHER_JOB = "\nanother"

/** Main's `JobStep`: the jobs of the learner's selection that are known here, and a box for any other. */
@Composable
internal fun ColumnScope.JobStep(
    jobs: List<String>,
    pending: Boolean,
    words: UnsentWords,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    val picked = words.values[0]
    val typed = words.values[1]
    val isOther = picked == ANOTHER_JOB
    val job = (if (isOther) typed.trim() else picked).ifEmpty { null }
    val title = stringResource(R.string.onboarding_position_title)

    StepForm(
        title = title,
        canContinue = job != null,
        pending = pending,
        onContinue = {
            onAnswer(
                PathOnboardingAnswerInput.PathOnboardingAnswerInputTargetValue(
                    PathOnboardingAnswerInputTarget(PathOnboardingAnswerInputTarget.Question.TARGET, job),
                ),
            )
        },
        onSkip = null,
        why = stringResource(R.string.onboarding_why_position),
    ) { continueStep ->
        ChoiceList(
            choices = jobs.map { Choice(it, it) } + Choice(ANOTHER_JOB, stringResource(R.string.onboarding_position_another)),
            value = picked.ifEmpty { null },
            label = title,
            readOnly = pending,
            onChange = { words.fields[0].setTextAndPlaceCursorAtEnd(it) },
        )
        if (isOther) {
            AnswerField(
                title,
                placeholder = null,
                state = words.fields[1],
                enabled = !pending,
                hideLabel = true,
                onDone = { if (job != null && !pending) continueStep() },
            )
        }
    }
}

internal enum class TextQuestion { Admission, Position, Score }

private data class TextQuestionCopy(
    @StringRes val title: Int,
    @StringRes val placeholder: Int?,
    @StringRes val why: Int = R.string.onboarding_why_target,
    @StringRes val skipLabel: Int? = null,
)

@Composable
internal fun ColumnScope.TextStep(
    question: TextQuestion,
    pending: Boolean,
    words: UnsentWords,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    val value = words.values[0]
    val answer = { text: String? ->
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputTargetValue(
                PathOnboardingAnswerInputTarget(PathOnboardingAnswerInputTarget.Question.TARGET, text),
            ),
        )
    }
    val (title, placeholder, why, skipLabel) =
        when (question) {
            TextQuestion.Admission -> {
                TextQuestionCopy(
                    R.string.onboarding_admission_title,
                    R.string.onboarding_admission_placeholder,
                )
            }

            TextQuestion.Position -> {
                TextQuestionCopy(
                    R.string.onboarding_position_title,
                    placeholder = null,
                    why = R.string.onboarding_why_position,
                    skipLabel = R.string.onboarding_dont_know_yet,
                )
            }

            TextQuestion.Score -> {
                TextQuestionCopy(
                    R.string.onboarding_score_title,
                    R.string.onboarding_score_placeholder,
                )
            }
        }

    StepForm(
        title = stringResource(title),
        canContinue = value.isNotBlank(),
        pending = pending,
        onContinue = { answer(words.values[0].trim()) },
        onSkip = { answer(null) },
        skipLabel = skipLabel?.let { stringResource(it) },
        why = stringResource(why),
    ) { continueStep ->
        AnswerField(
            stringResource(title),
            placeholder?.let { stringResource(it) },
            words.fields[0],
            hideLabel = true,
            onDone = { if (words.values[0].isNotBlank() && !pending) continueStep() },
        )
    }
}

/** Main's `SittingChoiceStep`: an exam held on several dates a year, the learner picks theirs. */
@Composable
private fun ColumnScope.SittingChoice(
    choices: List<LocalDate>,
    initial: LocalDate,
    estimated: Boolean,
    pending: Boolean,
    onPick: (LocalDate) -> Unit,
    onOtherDate: () -> Unit,
) {
    var picked by rememberSaveable { mutableStateOf(initial.toString()) }
    val locale = currentLocale()

    StepForm(
        title = stringResource(R.string.onboarding_exam_date_pick),
        description =
            stringResource(
                if (estimated) R.string.onboarding_exam_date_pick_expected else R.string.onboarding_exam_date_pick_note,
            ),
        skipLabel = stringResource(R.string.onboarding_another_date),
        skipIcon = R.drawable.ic_calendar_month,
        pending = pending,
        onContinue = { onPick(LocalDate.parse(picked)) },
        onSkip = onOtherDate,
    ) {
        ChoiceList(
            choices = choices.map { Choice(it.toString(), formatDate(it, locale, DateStyle.Short)) },
            value = picked,
            label = stringResource(R.string.onboarding_exam_date_label),
            onChange = { picked = it },
            readOnly = pending,
        )
    }
}

@Composable
internal fun ColumnScope.DateStep(
    booked: Boolean,
    exam: PathOnboardingExamDays?,
    initialDate: LocalDate?,
    problem: PathOnboardingDateProblem?,
    timeZone: String?,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    val examDay = exam?.days?.firstOrNull()?.toJavaLocalDate()
    val today = LocalDate.now(goalZone(timeZone))
    val choices = exam?.choices.orEmpty().map { it.toJavaLocalDate() }
    val keptChoice = initialDate?.takeIf { it in choices }
    var otherDate by rememberSaveable {
        mutableStateOf(examDay == null || (initialDate != null && initialDate != examDay && keptChoice == null))
    }
    val answer = { date: LocalDate? ->
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputTargetDateValue(
                PathOnboardingAnswerInputTargetDate(PathOnboardingAnswerInputTargetDate.Question.TARGET_DATE, date?.toKotlinLocalDate()),
            ),
        )
    }

    if (choices.size > 1 && !otherDate) {
        SittingChoice(
            choices,
            keptChoice ?: choices.first(),
            estimated = exam?.estimated == true,
            pending = pending,
            onPick = answer,
            onOtherDate = { otherDate = true },
        )
        return
    }

    if (exam != null && examDay != null && !otherDate) {
        StepForm(
            title =
                stringResource(
                    if (exam.days.size > 1) R.string.onboarding_exam_dates_confirm else R.string.onboarding_exam_date_confirm,
                ),
            description = exam.estimated.takeIf { it }?.let { stringResource(R.string.onboarding_exam_expected) },
            skipLabel = stringResource(R.string.onboarding_another_date),
            skipIcon = R.drawable.ic_calendar_month,
            pending = pending,
            onContinue = { answer(examDay) },
            onSkip = { otherDate = true },
        ) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                exam.days.forEach { DateLeaf(it.toJavaLocalDate(), size = DateLeafSize.Page, today = today) }
            }
        }
        return
    }

    var date by rememberSaveable { mutableStateOf(initialDate?.toString()) }
    var picking by rememberSaveable { mutableStateOf(false) }
    val picked = date?.let(LocalDate::parse)
    val passed = picked != null && picked <= today
    val noSitting =
        (problem as? PathOnboardingDateProblem.PathOnboardingDateProblemNoSittingValue)
            ?.value
            ?.takeIf { picked != null && YearMonth.from(picked) == YearMonth.from(it.month.toJavaLocalDate()) }

    StepForm(
        title = stringResource(R.string.onboarding_date_title_booked),
        pending = pending,
        onContinue = { answer(picked) },
        canContinue = !passed,
        onSkip = { answer(null) },
        skipLabel = stringResource(if (booked) R.string.onboarding_date_not_booked else R.string.onboarding_dont_know_yet),
    ) {
        val shown = picked?.let { formatDate(it, currentLocale(), DateStyle.LongYear) }.orEmpty()
        val label = stringResource(R.string.onboarding_date_label)
        val presses = remember { MutableInteractionSource() }
        LaunchedEffect(presses) {
            presses.interactions.collect { if (it is PressInteraction.Release) picking = true }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                state = readOnlyFieldState(shown),
                modifier =
                    Modifier.fillMaxWidth().clearAndSetSemantics {
                        contentDescription = listOf(label, shown).filter(String::isNotEmpty).joinToString(", ")
                        role = Role.Button
                        onClick {
                            picking = true
                            true
                        }
                    },
                readOnly = true,
                label = label,
                trailingIcon = { Icon(painterResource(R.drawable.ic_calendar_month), contentDescription = null) },
                interactionSource = presses,
            )
            if (passed) InlineFailure(stringResource(R.string.onboarding_date_passed))
        }
        if (picked != null) {
            TextButton(onClick = { date = null }, enabled = !pending, edge = ButtonEdge.Start) {
                Text(stringResource(R.string.onboarding_date_remove))
            }
        }
        noSitting?.let { NoSittingLine(it, pending, onUse = answer) }
    }

    if (picking) {
        TargetDatePicker(today, picked, onDismiss = { picking = false }, onPick = {
            date = it.toString()
        })
    }
}

@Composable
private fun NoSittingLine(
    noSitting: PathOnboardingDateProblemNoSitting,
    pending: Boolean,
    onUse: (LocalDate) -> Unit,
) {
    val locale = currentLocale()
    Column {
        Text(
            stringResource(R.string.onboarding_reveal_no_sitting, formatDate(noSitting.month.toJavaLocalDate(), locale, DateStyle.Month)),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        FlowRow {
            noSitting.closest.map { it.toJavaLocalDate() }.forEach { day ->
                TextButton(onClick = { onUse(day) }, enabled = !pending) {
                    Text(stringResource(R.string.exam_use_date, formatDate(day, locale, DateStyle.Long)))
                }
            }
        }
    }
}

/** Core counts a goal's or draft's days in its zone, UTC without one, so date pickers do too. */
internal fun goalZone(timeZone: String?): ZoneId = timeZone?.let { runCatching { ZoneId.of(it) }.getOrNull() } ?: ZoneOffset.UTC

/** From tomorrow to ten years ahead, the deadlines core accepts. */
internal fun targetDateBounds(today: LocalDate): ClosedRange<LocalDate> =
    today.plusDays(1)..today.plusDays(com.zoonk.android.feature.stages.MAX_PLAN_DAYS)

@Composable
internal fun TargetDatePicker(
    today: LocalDate,
    initial: LocalDate?,
    onDismiss: () -> Unit,
    onPick: (LocalDate) -> Unit,
) {
    val bounds = targetDateBounds(today)
    val state =
        rememberDatePickerState(
            initialSelectedDateMillis =
                initial
                    ?.takeIf { it in bounds }
                    ?.atStartOfDay(ZoneOffset.UTC)
                    ?.toInstant()
                    ?.toEpochMilli(),
            yearRange = bounds.start.year..bounds.endInclusive.year,
            selectableDates =
                object : SelectableDates {
                    override fun isSelectableDate(utcTimeMillis: Long) =
                        Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate() in bounds
                },
        )
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = {
                    state.selectedDateMillis?.let { onPick(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()) }
                    onDismiss()
                },
                enabled = state.selectedDateMillis != null,
            ) { Text(stringResource(R.string.onboarding_save)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.onboarding_cancel)) } },
    ) { DatePicker(state) }
}

@Composable
internal fun ColumnScope.ExamChoiceStep(
    offered: List<ExamChoice>,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    // The picks start over from the choices the server sends, which research can change while it's open.
    val saved = offered.filter { it.subjects.isNotEmpty() }.associate { it.group to it.subjects }
    var picks by rememberSaveable(offered) { mutableStateOf(saved) }
    // One choice that makes up the whole exam is the screen's question, with the buddy saying why.
    val asked = offered.firstOrNull()?.takeIf { it.replacesOthers == true || (offered.size == 1 && it.required) }
    // Once the learner picks another exam, the choices listed with the first one go with it.
    val replaced =
        offered.indexOfFirst { it.replacesOthers == true && picks[it.group]?.firstOrNull() != it.subjects.firstOrNull() }
    val choices = if (replaced == -1) offered else offered.take(replaced + 1)
    // Once their exam is settled, only the choices listed with it can be left for later.
    val left = if (choices.size > 1) choices.filter { it.replacesOthers != true } else choices
    val answer = { picked: Map<String, List<String>> ->
        val chosen =
            choices.mapNotNull { choice ->
                val names = picked[choice.group].orEmpty()
                choice.options
                    .map { it.name }
                    .filter { it in names }
                    .takeIf { it.isNotEmpty() }
                    ?.let { ExamChoicePick(choice.group, it) }
            }
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputExamChoiceValue(
                PathOnboardingAnswerInputExamChoice(
                    PathOnboardingAnswerInputExamChoice.Question.EXAM_CHOICE,
                    // A screen Back reopens after research left the exam no choice has nothing to pick.
                    choices = chosen.ifEmpty { null },
                    timeZone = TimeZone.getDefault().id,
                ),
            ),
        )
    }

    StepForm(
        title = asked?.let { examChoiceQuestion(it) } ?: stringResource(R.string.onboarding_row_subjects),
        why = asked?.let { stringResource(R.string.onboarding_why_exam_choice) },
        canContinue = choices.all { !picks[it.group].isNullOrEmpty() },
        skipLabel = stringResource(R.string.onboarding_decide_later),
        pending = pending,
        onContinue = { answer(picks) },
        // A choice whose options are the whole exam leaves nothing to study until it's made.
        onSkip =
            if (left.any { it.required }) {
                null
            } else {
                {
                    onAnswer(
                        PathOnboardingAnswerInput.PathOnboardingAnswerInputExamChoiceValue(
                            PathOnboardingAnswerInputExamChoice(PathOnboardingAnswerInputExamChoice.Question.EXAM_CHOICE, choices = null),
                        ),
                    )
                }
            },
    ) {
        choices.forEach { choice ->
            val picked = picks[choice.group].orEmpty()
            val options =
                choice.options.map { option ->
                    Choice(option.name, option.shortName ?: option.name)
                }
            PageSection(if (choice == asked) null else examChoiceQuestion(choice), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                UnavailableChoice(choice)
                if (choice.take > 1) {
                    ExamPickLimit(choice)
                    ExamOptionChecks(
                        choice,
                        picked,
                        onChange = { picks = picks + (choice.group to it) },
                        readOnly = pending,
                    )
                } else {
                    ChoiceList(
                        choices = options,
                        value = picked.firstOrNull(),
                        label = choice.group,
                        onChange = { picks = picks + (choice.group to listOf(it)) },
                        readOnly = pending,
                    )
                }
            }
        }
    }
}

/** The step shown is one the plan can't be made without: it has no Skip. */
internal val LocalRequired = staticCompositionLocalOf { false }

/** The learner's own buddy, once setup has saved it, as the buddy question's answer. */
internal val LocalOwnBuddy = staticCompositionLocalOf<BuddyInput?> { null }

@Composable
internal fun ColumnScope.BuddyStep(
    initial: BuddyInput?,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    BuddyChoice(initial, pending) { buddy ->
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputBuddyValue(
                PathOnboardingAnswerInputBuddy(buddy, PathOnboardingAnswerInputBuddy.Question.BUDDY),
            ),
        )
    }
}

/** Main's buddy screen: a first goal's four buddies, Zu chosen, its name a field in its card, and one Continue. */
@Composable
internal fun ColumnScope.BuddyChoice(
    initial: BuddyInput?,
    pending: Boolean,
    onChoose: (BuddyInput) -> Unit,
) {
    var kind by rememberSaveable { mutableStateOf(initial?.let { BuddyKind.of(it.kind.value) } ?: BuddyKind.Zu) }
    val name = rememberTextFieldState(initial?.name.orEmpty())
    val custom = customBuddyName(kind, name.text)

    StepForm(
        title = stringResource(R.string.onboarding_buddy_title),
        description = stringResource(R.string.onboarding_buddy_description),
        pending = pending,
        onContinue = { onChoose(BuddyInput(kind = BuddyInput.Kind.entries.first { it.value == kind.key }, name = custom)) },
    ) {
        BuddyPicker(kind = kind, name = name, onSelect = {
            kind = it
        })
    }
}

/** Only a screen's first field takes focus as it opens. */
@Composable
internal fun AnswerField(
    label: String,
    placeholder: String?,
    state: TextFieldState,
    focusFirst: Boolean = true,
    enabled: Boolean = true,
    hideLabel: Boolean = false,
    maxLength: Int = MAX_ANSWER_LENGTH,
    onDone: (() -> Unit)? = null,
) {
    val focus = remember { FocusRequester() }
    OutlinedTextField(
        state = state,
        enabled = enabled,
        maxLength = maxLength,
        modifier = Modifier.fillMaxWidth().focusRequester(focus).semantics { if (hideLabel) contentDescription = label },
        label = if (hideLabel) null else label,
        placeholder = placeholder?.let { { Text(it) } },
        lineLimits = TextFieldLineLimits.SingleLine,
        keyboardOptions =
            KeyboardOptions(
                capitalization = KeyboardCapitalization.Sentences,
                imeAction =
                    if (onDone !=
                        null
                    ) {
                        ImeAction.Done
                    } else {
                        ImeAction.Next
                    },
            ),
        onKeyboardAction = onDone?.let { submit -> { submit() } },
    )
    if (focusFirst) LaunchedEffect(Unit) { focus.requestFocus() }
}

internal const val MAX_ANSWER_LENGTH = 200

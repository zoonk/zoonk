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
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.DatePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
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
import com.zoonk.android.feature.plan.ExamOptionChecks
import com.zoonk.android.feature.plan.ExamPickLimit
import com.zoonk.android.feature.plan.UnavailableChoice
import com.zoonk.android.feature.plan.examChoiceQuestion
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyPicker
import com.zoonk.android.ui.characters.customBuddyName
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.DateLeafSize
import com.zoonk.android.ui.components.DatePickerDialog
import com.zoonk.android.ui.components.GenerationFailureNotice
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.SectionHeader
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
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingAnswerInputBuddy
import com.zoonk.api.models.PathOnboardingAnswerInputExamChoice
import com.zoonk.api.models.PathOnboardingAnswerInputFollowUps
import com.zoonk.api.models.PathOnboardingAnswerInputLevel
import com.zoonk.api.models.PathOnboardingAnswerInputPurpose
import com.zoonk.api.models.PathOnboardingAnswerInputRole
import com.zoonk.api.models.PathOnboardingAnswerInputTarget
import com.zoonk.api.models.PathOnboardingAnswerInputTargetDate
import com.zoonk.api.models.PathOnboardingDateProblem
import com.zoonk.api.models.PathOnboardingDateProblemNoSitting
import com.zoonk.api.models.PathOnboardingExamDays
import com.zoonk.api.models.PathOnboardingExamSubjectsInner
import kotlinx.coroutines.flow.drop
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
    subject: String? = null,
    canContinue: Boolean = true,
    continueLabel: String? = null,
    onSkip: (() -> Unit)? = null,
    skipLabel: String? = null,
    @DrawableRes skipIcon: Int = R.drawable.ic_skip_next,
    /** Why the question matters, in the buddy's voice. */
    why: String? = null,
    /** What comes before the question, such as the words it answers. */
    lead: (@Composable ColumnScope.() -> Unit)? = null,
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

        lead?.invoke(this)
        StepHeading(title, description, why = why)
        content(continueStep)
        PlanStartNotice()
        PageActions {
            StepActions(skip, skipLabel, skipIcon, pending, sender, canContinue, continueLabel, send, continueStep)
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
    continueLabel: String?,
    send: (StepSender, () -> Unit) -> Unit,
    continueStep: () -> Unit,
) {
    TaskActions { main ->
        if (onSkip != null) {
            val skip = { send(StepSender.Skip, onSkip) }
            val busy = pending && sender == StepSender.Skip
            if (skipLabel == null) {
                QuietAction(onClick = skip, busy = busy, enabled = !pending, focusableWhenDisabled = pending) {
                    Text(stringResource(R.string.onboarding_skip))
                }
            } else {
                OutlinedButton(
                    busy = busy,
                    onClick = skip,
                    enabled = !pending,
                    focusableWhenDisabled = pending,
                    leadingIcon = { ButtonIcon(skipIcon) },
                ) {
                    Text(skipLabel)
                }
            }
        }
        Button(
            busy = pending && sender == StepSender.Continue,
            onClick = continueStep,
            modifier = main,
            enabled = canContinue && !pending,
            focusableWhenDisabled = pending,
        ) {
            Text(continueLabel ?: stringResource(R.string.onboarding_continue))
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
internal fun ColumnScope.PurposeStep(
    subject: String,
    initial: PathOnboardingAnswerInputPurpose.Purpose?,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    var purpose by rememberSaveable { mutableStateOf(initial) }
    val answer = { picked: PathOnboardingAnswerInputPurpose.Purpose ->
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputPurposeValue(
                PathOnboardingAnswerInputPurpose(picked, PathOnboardingAnswerInputPurpose.Question.PURPOSE),
            ),
        )
    }
    val choices =
        listOf(
            Choice(
                PathOnboardingAnswerInputPurpose.Purpose.OVERVIEW,
                stringResource(R.string.onboarding_purpose_overview),
                stringResource(R.string.onboarding_purpose_overview_description),
            ),
            Choice(
                PathOnboardingAnswerInputPurpose.Purpose.DEEP,
                stringResource(R.string.onboarding_purpose_deep),
                stringResource(R.string.onboarding_purpose_deep_description),
            ),
            Choice(PathOnboardingAnswerInputPurpose.Purpose.WORK, stringResource(R.string.onboarding_purpose_work)),
            Choice(
                PathOnboardingAnswerInputPurpose.Purpose.CAREER_CHANGE,
                stringResource(R.string.onboarding_purpose_career_change),
                stringResource(R.string.onboarding_purpose_career_change_description),
            ),
            Choice(
                PathOnboardingAnswerInputPurpose.Purpose.REFRESH,
                stringResource(R.string.onboarding_purpose_refresh),
                stringResource(R.string.onboarding_purpose_refresh_description),
            ),
        )

    StepForm(
        title = stringResource(R.string.onboarding_purpose_title),
        why = stringResource(R.string.onboarding_why_purpose),
        subject = subject,
        canContinue = purpose != null,
        pending = pending,
        onContinue = { purpose?.let(answer) },
        onSkip = { answer(PathOnboardingAnswerInputPurpose.Purpose.OTHER) },
    ) {
        ChoiceList(
            choices = choices,
            value = purpose,
            label = stringResource(R.string.onboarding_purpose_label),
            onChange = { purpose = it },
            readOnly = pending,
        )
    }
}

@Composable
internal fun ColumnScope.LevelStep(
    subject: String,
    initial: LevelChoice?,
    testMinutes: Int,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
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
        title = stringResource(R.string.onboarding_level_title),
        why = stringResource(R.string.onboarding_why_level),
        subject = subject,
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
        LevelChoiceList(level, testMinutes, onChange = { level = it }, readOnly = pending)
    }
}

/** Main's level choices, shared by the setup's level question and a course's start. */
@Composable
internal fun LevelChoiceList(
    value: LevelChoice?,
    testMinutes: Int,
    onChange: (LevelChoice) -> Unit,
    readOnly: Boolean = false,
) {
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
            Choice(
                LevelChoice.QuickTest,
                stringResource(R.string.onboarding_level_test),
                stringResource(R.string.onboarding_level_test_description, formatMinutes(testMinutes, currentLocale())),
            ),
        )
    ChoiceList(choices, value, stringResource(R.string.onboarding_level_label), onChange = onChange, readOnly = readOnly)
}

@Composable
internal fun ColumnScope.SubjectsLevelStep(
    subject: String,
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
        subject = subject,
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

internal enum class TextQuestion { Admission, Position, Score }

private data class TextQuestionCopy(
    @StringRes val title: Int,
    @StringRes val label: Int,
    @StringRes val placeholder: Int?,
)

@Composable
internal fun ColumnScope.TextStep(
    question: TextQuestion,
    subject: String,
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
    val (title, label, placeholder) =
        when (question) {
            TextQuestion.Admission -> {
                TextQuestionCopy(
                    R.string.onboarding_admission_title,
                    R.string.onboarding_target_label,
                    R.string.onboarding_admission_placeholder,
                )
            }

            TextQuestion.Position -> {
                TextQuestionCopy(
                    R.string.onboarding_position_title,
                    R.string.onboarding_position_label,
                    placeholder = null,
                )
            }

            TextQuestion.Score -> {
                TextQuestionCopy(
                    R.string.onboarding_score_title,
                    R.string.onboarding_target_label,
                    R.string.onboarding_score_placeholder,
                )
            }
        }

    StepForm(
        title = stringResource(title),
        subject = subject,
        canContinue = value.isNotBlank(),
        pending = pending,
        onContinue = { answer(words.values[0].trim()) },
        onSkip = { answer(null) },
    ) { continueStep ->
        AnswerField(
            stringResource(label),
            placeholder?.let { stringResource(it) },
            words.fields[0],
            onDone = { if (words.values[0].isNotBlank() && !pending) continueStep() },
        )
    }
}

@Composable
internal fun ColumnScope.FollowUpsStep(
    subject: String,
    questions: List<String>,
    index: Int,
    pending: Boolean,
    words: UnsentWords,
    onNext: () -> Unit,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    val question = questions.getOrNull(index) ?: return
    val field = words.fields[index]

    fun advance(skip: Boolean) {
        if (index < questions.lastIndex) {
            if (skip) field.clearText()
            onNext()
            return
        }

        val answers =
            words.values.mapIndexed { position, value ->
                if (skip && position == index) null else value.trim().ifEmpty { null }
            }
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputFollowUpsValue(
                PathOnboardingAnswerInputFollowUps(answers, PathOnboardingAnswerInputFollowUps.Question.FOLLOW_UPS),
            ),
        )
    }

    key(index) {
        StepForm(
            title = question,
            subject = subject,
            canContinue = field.text.isNotBlank(),
            pending = pending,
            onContinue = { advance(skip = false) },
            onSkip = { advance(skip = true) },
        ) {
            AnswerField(
                label = question,
                hideLabel = true,
                placeholder = stringResource(R.string.onboarding_your_answer),
                state = field,
            )
        }
    }
}

@Composable
internal fun ColumnScope.RoleStep(
    subject: String,
    careerChange: Boolean,
    pending: Boolean,
    words: UnsentWords,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    val role = words.values[0]
    val second = words.values[1]
    val answer = { text: String -> text.trim().ifEmpty { null } }

    StepForm(
        title = stringResource(if (careerChange) R.string.onboarding_purpose_career_change else R.string.onboarding_role_work_title),
        subject = subject,
        canContinue = (if (careerChange) second else role).isNotBlank(),
        pending = pending,
        onContinue = {
            onAnswer(
                PathOnboardingAnswerInput.PathOnboardingAnswerInputRoleValue(
                    if (careerChange) {
                        PathOnboardingAnswerInputRole(
                            PathOnboardingAnswerInputRole.Question.ROLE,
                            role = answer(role),
                            targetPosition = answer(second),
                        )
                    } else {
                        PathOnboardingAnswerInputRole(
                            PathOnboardingAnswerInputRole.Question.ROLE,
                            role = answer(role),
                            tasks = answer(second),
                        )
                    },
                ),
            )
        },
        onSkip = {
            onAnswer(
                PathOnboardingAnswerInput.PathOnboardingAnswerInputRoleValue(
                    PathOnboardingAnswerInputRole(PathOnboardingAnswerInputRole.Question.ROLE),
                ),
            )
        },
    ) {
        if (careerChange) {
            AnswerField(
                stringResource(
                    R.string.onboarding_row_role_you_want,
                ),
                stringResource(R.string.onboarding_role_wanted_placeholder),
                words.fields[1],
            )
            AnswerField(
                stringResource(
                    R.string.onboarding_row_what_you_do,
                ),
                stringResource(R.string.onboarding_role_now_placeholder),
                words.fields[0],
                focusFirst = false,
            )
        } else {
            AnswerField(
                stringResource(R.string.onboarding_row_your_role),
                stringResource(R.string.onboarding_role_placeholder),
                words.fields[0],
            )
            AnswerField(
                stringResource(
                    R.string.onboarding_role_tasks,
                ),
                stringResource(R.string.onboarding_role_tasks_placeholder),
                words.fields[1],
                focusFirst = false,
            )
        }
    }
}

/** Main's `SittingChoiceStep`: an exam held on several dates a year, the learner picks theirs. */
@Composable
private fun ColumnScope.SittingChoice(
    subject: String,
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
        subject = subject,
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

/**
 * Main's `DateStep`, asked only for an exam: the day its calendar gives is offered first, to confirm; "Another date" picks
 * the learner's own, and not knowing it yet is the other answer. A date that passed
 * or is today ([problem]) starts the screen empty and says so; a month with no sitting offers the
 * closest ones. Days count in the goal's [timeZone], UTC without one, as core counts them. A
 * [booked] exam's day is the learner's own booking, so not having booked it yet is the other answer.
 */
@Composable
internal fun ColumnScope.DateStep(
    subject: String,
    booked: Boolean,
    exam: PathOnboardingExamDays?,
    initialDate: LocalDate?,
    problem: PathOnboardingDateProblem?,
    timeZone: String?,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    val examDay = exam?.days?.firstOrNull()?.toJavaLocalDate()
    val gone =
        problem is PathOnboardingDateProblem.PathOnboardingDateProblemPassedValue ||
            problem is PathOnboardingDateProblem.PathOnboardingDateProblemTodayValue
    val kept = initialDate.takeUnless { gone }
    val choices = exam?.choices.orEmpty().map { it.toJavaLocalDate() }
    val keptChoice = kept?.takeIf { it in choices }
    var otherDate by rememberSaveable {
        mutableStateOf(examDay == null || (kept != null && kept != examDay && keptChoice == null))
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
            subject,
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
        val today = LocalDate.now(goalZone(timeZone))
        StepForm(
            title =
                stringResource(
                    if (exam.days.size > 1) R.string.onboarding_exam_dates_confirm else R.string.onboarding_exam_date_confirm,
                ),
            description = exam.estimated.takeIf { it }?.let { stringResource(R.string.onboarding_exam_expected) },
            subject = subject,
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

    var date by rememberSaveable { mutableStateOf(kept?.toString()) }
    var picking by rememberSaveable { mutableStateOf(false) }
    val today = LocalDate.now(goalZone(timeZone))
    val picked = date?.let(LocalDate::parse)
    val noSitting =
        (problem as? PathOnboardingDateProblem.PathOnboardingDateProblemNoSittingValue)
            ?.value
            ?.takeIf { picked != null && YearMonth.from(picked) == YearMonth.from(it.month.toJavaLocalDate()) }

    StepForm(
        title = stringResource(R.string.onboarding_date_title_booked),
        subject = subject,
        pending = pending,
        onContinue = { answer(picked?.takeIf { it > today }) },
        onSkip = { answer(null) },
        skipLabel = stringResource(if (booked) R.string.onboarding_date_not_booked else R.string.onboarding_date_dont_know),
    ) {
        val shown = picked?.let { formatDate(it, currentLocale(), DateStyle.LongYear) }.orEmpty()
        val label = stringResource(R.string.onboarding_date_label)
        val presses = remember { MutableInteractionSource() }
        LaunchedEffect(presses) {
            presses.interactions.collect { if (it is PressInteraction.Release) picking = true }
        }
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
        if (picked != null) {
            TextButton(onClick = { date = null }, enabled = !pending) {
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
    today.plusDays(1)..today.plusDays(com.zoonk.android.feature.plan.MAX_PLAN_DAYS)

@OptIn(ExperimentalMaterial3Api::class)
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
    subject: String,
    choices: List<ExamChoice>,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    // The picks start over from the choices the server sends, which research can change while it's open.
    val saved = choices.filter { it.subjects.isNotEmpty() }.associate { it.group to it.subjects }
    var picks by rememberSaveable(choices) { mutableStateOf(saved) }
    // One choice that makes up the whole exam is the screen's question, with the buddy saying why.
    val asked = choices.singleOrNull()?.takeIf { it.required }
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
        subject = subject,
        canContinue = choices.all { !picks[it.group].isNullOrEmpty() },
        skipLabel = stringResource(R.string.onboarding_decide_later),
        pending = pending,
        onContinue = { answer(picks) },
        // A choice whose options are the whole exam leaves nothing to study until it's made.
        onSkip =
            if (choices.any { it.required }) {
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
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (asked == null) SectionHeader(examChoiceQuestion(choice))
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
    multiline: Boolean = false,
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
        lineLimits = if (multiline) TextFieldLineLimits.MultiLine() else TextFieldLineLimits.SingleLine,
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

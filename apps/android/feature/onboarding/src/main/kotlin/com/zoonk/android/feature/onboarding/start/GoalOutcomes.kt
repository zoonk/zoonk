package com.zoonk.android.feature.onboarding.start

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.shell.GoalSlots
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.InstrumentMark
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.goalLimitMessage
import com.zoonk.android.feature.onboarding.setup.AnswerField
import com.zoonk.android.feature.onboarding.setup.PageActions
import com.zoonk.android.feature.onboarding.setup.SetupColumn
import com.zoonk.android.feature.onboarding.setup.StepForm
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LinkButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.StackedTaskActions
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.LearnerSummaryGoal

/**
 * Main's `OnboardingSubject`: the chip over a test's title, with where the learner is ([position]) on its own line under
 * it, never in the chip, so a longer topic never moves the position or what follows.
 */
@Composable
internal fun OnboardingSubject(
    subject: String,
    position: String? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Eyebrow(subject)
        position?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data) }
    }
}

@Composable
internal fun TypedGoal(goal: String) {
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
        Surface(
            modifier = Modifier.widthIn(max = 480.dp),
            shape = RoundedCornerShape(topStart = ZoonkRadius.xl, topEnd = ZoonkRadius.xl, bottomStart = ZoonkRadius.xl, bottomEnd = 4.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
        ) {
            Text(
                text = goal,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

@Composable
internal fun OutcomeIcon(
    @DrawableRes icon: Int,
) {
    Icon(painterResource(icon), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
}

/** Main's `OnboardingActions`: a screen's actions in the page's bottom bar, stacked on a phone ([StackedTaskActions]), with [note] over it. */
@Composable
internal fun OnboardingActions(
    note: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    PageActions(note = note) {
        StackedTaskActions { Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp), content = content) }
    }
}

/** A goal that needs an account offers only that. */
@Composable
internal fun ColumnScope.GoalFooter(
    error: GoalError?,
    onCreateAccount: () -> Unit,
    onOpenPlan: () -> Unit,
    onSubscribe: () -> Unit,
    actions: @Composable ColumnScope.() -> Unit,
) {
    if (error?.needsAccount == true) {
        OnboardingActions { GoalErrorAlert(error, onCreateAccount, onOpenPlan, onSubscribe) }
        return
    }
    OnboardingActions(note = error?.let { { GoalErrorAlert(it, onCreateAccount, onOpenPlan, onSubscribe) } }, content = actions)
}

/** In place of confirming, when only subscribing makes room for the goal. */
@Composable
internal fun ColumnScope.GoalLimitWall(
    reason: GoalLimitReason,
    onSubscribe: () -> Unit,
    onOpenPlan: () -> Unit,
) {
    OnboardingActions(
        note = {
            Text(
                text = goalLimitMessage(reason),
                modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        },
    ) { GoalLimitButtons(reason, onSubscribe, onOpenPlan) }
}

/** Main's `GoalLimitScreen`: at the goals-at-once limit, starting a goal is only the gate, its words as the heading and [GoalLimitButtons] pinned under it. */
@Composable
internal fun GoalLimitScreen(
    heldGoals: List<LearnerSummaryGoal>?,
    onSubscribe: () -> Unit,
    onOpenPlan: () -> Unit,
) {
    OnboardingHeading(stringResource(R.string.onboarding_goals_at_once_title), stringResource(R.string.onboarding_goals_at_once_line))
    HeldGoalSlots(heldGoals, stringResource(R.string.onboarding_new_goal_slot), waitingName = null)
    OnboardingActions { GoalLimitButtons(GoalLimitReason.ActiveGoals, onSubscribe, onOpenPlan) }
}

/** The slots keep their row's room until the learner's goals are read, so nothing moves when they come. */
@Composable
internal fun HeldGoalSlots(
    heldGoals: List<LearnerSummaryGoal>?,
    waitingLabel: String,
    waitingName: String?,
) {
    Box(Modifier.heightIn(min = 104.dp)) {
        if (heldGoals != null) GoalSlots(heldGoals, waitingLabel, waitingName)
    }
}

/** Main's `GoalLimitBar`: the Plan, where a goal can be paused, before Subscribe, the main action. */
@Composable
internal fun GoalLimitButtons(
    reason: GoalLimitReason,
    onSubscribe: () -> Unit,
    onOpenPlan: () -> Unit,
) {
    TaskActions { main ->
        if (reason == GoalLimitReason.ActiveGoals) {
            QuietAction(onClick = onOpenPlan) { Text(stringResource(R.string.onboarding_go_to_plan)) }
        }
        Button(onClick = onSubscribe, modifier = main) { Text(stringResource(R.string.subscription_subscribe)) }
    }
}

/** Right after sending, it opens by itself; coming back later it waits for a tap, since writing it is new work. */
@Composable
internal fun ColumnScope.ExplainGoal(
    goal: String,
    question: String,
    isStarting: Boolean,
    error: GoalError?,
    onStart: () -> Unit,
    onCreateAccount: () -> Unit,
    onOpenPlan: () -> Unit,
    onSubscribe: () -> Unit,
) {
    TypedGoal(goal)
    OutcomeIcon(R.drawable.ic_lightbulb)
    OnboardingHeading(
        question,
        stringResource(R.string.onboarding_explain_description),
    )
    GoalFooter(error, onCreateAccount, onOpenPlan, onSubscribe) {
        TaskActions { main ->
            Button(busy = isStarting, onClick = onStart, modifier = main) { Text(stringResource(R.string.onboarding_explain_it)) }
        }
    }
}

/** Main's `DeclinedGoal` as a page of its own, for a question its explanation won't answer. */
@Composable
fun DeclinedGoalPage(
    goal: String,
    onRetry: () -> Unit,
) {
    SetupColumn { DeclinedGoal(goal, onRetry) }
}

@Composable
internal fun ColumnScope.DeclinedGoal(
    goal: String,
    onRetry: () -> Unit,
) {
    TypedGoal(goal)
    OutcomeIcon(R.drawable.ic_volunteer_activism)
    OnboardingHeading(stringResource(R.string.onboarding_declined_title), stringResource(R.string.onboarding_declined_description))
    OnboardingActions {
        TaskActions { main -> Button(onClick = onRetry, modifier = main) { Text(stringResource(R.string.onboarding_try_another_goal)) } }
    }
}

/**
 * Main's `ClarificationStep`: one question at a time, answered with a pick or, under "Something else", the learner's own
 * words. A question with no choices is answered in words alone. With no question (an older draft that couldn't be read),
 * it asks for the goal again, the learner's words in the field to finish rather than retype.
 */
@Composable
internal fun ColumnScope.ClarificationStep(
    question: String,
    choices: List<String>,
    initial: String,
    pending: Boolean,
    error: GoalError?,
    onCreateAccount: () -> Unit,
    onOpenPlan: () -> Unit,
    onSubscribe: () -> Unit,
    onAnswer: (String) -> Unit,
) {
    val title = question.ifEmpty { stringResource(R.string.onboarding_learn_title) }
    // `""` is "Something else": the words in the field answer.
    var picked by rememberSaveable { mutableStateOf(if (initial in choices) initial else initial.takeIf { it.isNotEmpty() }?.let { "" }) }
    val words = rememberTextFieldState(if (initial in choices) "" else initial)
    val answer = if (choices.isEmpty() || picked == "") words.text.toString().trim() else picked.orEmpty()
    val canContinue = answer.isNotEmpty() && (question.isNotEmpty() || answer != initial.trim())
    val label = if (choices.isEmpty()) title else stringResource(R.string.onboarding_reason_your_words)

    @Composable
    fun OwnWords(onDone: () -> Unit) =
        AnswerField(
            label = label,
            placeholder = null,
            state = words,
            enabled = !pending,
            hideLabel = choices.isEmpty(),
            maxLength = if (question.isEmpty()) MAX_GOAL_LENGTH else MAX_CLARIFICATION_ANSWER_LENGTH,
            onDone = { if (canContinue && !pending) onDone() },
        )

    StepForm(
        title = title,
        pending = pending,
        canContinue = canContinue,
        onContinue = { onAnswer(answer) },
        notice = error?.let { { GoalErrorAlert(it, onCreateAccount, onOpenPlan, onSubscribe) } },
    ) { continueStep ->
        if (choices.isEmpty()) {
            OwnWords(continueStep)
        } else {
            ChoiceList(
                choices = choices.map { Choice(it, it) } + Choice("", stringResource(R.string.onboarding_something_else)),
                value = picked,
                label = title,
                readOnly = pending,
                onChange = { picked = it },
            )
            if (picked == "") OwnWords(continueStep)
        }
    }
}

/** Core's `MAX_CLARIFICATION_ANSWER_LENGTH`. */
private const val MAX_CLARIFICATION_ANSWER_LENGTH = 500

@Composable
internal fun ColumnScope.InstrumentGoal(
    goal: String,
    instrument: String,
    isStarting: Boolean,
    error: GoalError?,
    waitlist: WaitlistOutcome?,
    isJoining: Boolean,
    choices: List<InstrumentChoice>,
    onPick: (InstrumentChoice) -> Unit,
    onStartMusicianship: () -> Unit,
    onJoinWaitlist: () -> Unit,
    onCreateAccount: () -> Unit,
    onOpenPlan: () -> Unit,
    onSubscribe: () -> Unit,
) {
    TypedGoal(goal)
    OutcomeIcon(R.drawable.ic_music_note)
    OnboardingHeading(
        stringResource(R.string.onboarding_instrument_title, instrument),
        stringResource(R.string.onboarding_instrument_description),
    )
    InstrumentPicks(choices.take(OFFERED_INSTRUMENTS), enabled = !isStarting, onPick)

    val status = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
    when (waitlist) {
        WaitlistOutcome.Joined -> {
            Text(
                stringResource(R.string.onboarding_waitlist_joined),
                modifier = status,
                color = MaterialTheme.colorScheme.onTertiaryContainer,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        WaitlistOutcome.SignInRequired -> {
            Column(status) {
                Text(
                    stringResource(R.string.onboarding_waitlist_sign_in),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                LinkButton(stringResource(R.string.onboarding_create_account), onClick = onCreateAccount)
            }
        }

        WaitlistOutcome.Failed -> {
            Text(
                stringResource(R.string.onboarding_save_failed),
                modifier = status,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        null -> {}
    }

    GoalFooter(error, onCreateAccount, onOpenPlan, onSubscribe) {
        TaskActions { main ->
            QuietAction(
                busy = isJoining,
                onClick = onJoinWaitlist,
                enabled = waitlist != WaitlistOutcome.Joined,
                leadingIcon = { ButtonIcon(R.drawable.ic_notifications) },
            ) { Text(stringResource(R.string.onboarding_join_waitlist)) }
            Button(busy = isStarting, onClick = onStartMusicianship, modifier = main) {
                Text(stringResource(R.string.onboarding_start_musicianship))
            }
        }
    }
}

@Composable
private fun InstrumentPicks(
    choices: List<InstrumentChoice>,
    enabled: Boolean,
    onPick: (InstrumentChoice) -> Unit,
) {
    val label = stringResource(R.string.onboarding_instruments)

    FlowRow(
        Modifier.semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        choices.forEach { choice ->
            @Suppress("LoudOtherAction") // Its buttons sit in the page, not the bar.
            OutlinedButton(
                onClick = { onPick(choice) },
                enabled = enabled,
                leadingIcon = { InstrumentMark(choice, Modifier.size(20.dp)) },
            ) {
                Text(choice.name)
            }
        }
    }
}

/** Enough to find a neighbor of what they asked for; any other is one they can type. */
private const val OFFERED_INSTRUMENTS = 8

@Composable
internal fun GuestGoalGate(
    onCreateAccount: () -> Unit,
    onBackToToday: () -> Unit,
) {
    OutcomeIcon(R.drawable.ic_person_add)
    OnboardingHeading(stringResource(R.string.onboarding_guest_gate_title), stringResource(R.string.onboarding_guest_gate_description))
    OnboardingActions { GuestGoalBar(onCreateAccount, onBackToToday) }
}

/** As main's: back to Today before the free account, the main action. */
@Composable
private fun GuestGoalBar(
    onCreateAccount: () -> Unit,
    onBackToToday: () -> Unit,
) {
    TaskActions { main ->
        QuietAction(onClick = onBackToToday) { Text(stringResource(R.string.onboarding_back_to_today)) }
        Button(onClick = onCreateAccount, modifier = main) { Text(stringResource(R.string.onboarding_create_account)) }
    }
}

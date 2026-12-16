package com.zoonk.android.feature.onboarding.start

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.goalLimitMessage
import com.zoonk.android.feature.onboarding.setup.AnswerField
import com.zoonk.android.feature.onboarding.setup.MAX_ANSWER_LENGTH
import com.zoonk.android.feature.onboarding.setup.PageActions
import com.zoonk.android.feature.onboarding.setup.SetupColumn
import com.zoonk.android.feature.onboarding.setup.StepForm
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LinkButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PathGoalUnderstandingStatus.UnclearReason

@Composable
internal fun OnboardingHeading(
    title: String,
    description: String? = null,
    announceDescription: Boolean = false,
    spokenTitle: String? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // Each step swaps the whole screen: naming it as a pane makes TalkBack say which one arrived.
        StepTitle(
            title,
            Modifier.pageTitle().semantics {
                paneTitle = spokenTitle ?: title
                spokenTitle?.let { contentDescription = it }
            },
        )
        if (description != null) {
            Text(
                text = description,
                modifier = if (announceDescription) Modifier.semantics { liveRegion = LiveRegionMode.Polite } else Modifier,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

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

/** Main's `OnboardingActions`: a screen's actions in the page's bottom bar, with [note] over it. */
@Composable
internal fun OnboardingActions(
    note: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    PageActions(note = note) { Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp), content = content) }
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

/** Main's `GoalLimitScreen`: at the goals-at-once limit, starting a goal is only the gate, its words as the heading and [GoalLimitBar] pinned under it. */
@Composable
internal fun GoalLimitScreen(
    onSubscribe: () -> Unit,
    onOpenPlan: () -> Unit,
) {
    OnboardingHeading(stringResource(R.string.onboarding_goals_at_once_title), stringResource(R.string.onboarding_goals_at_once_line))
    OnboardingActions { GoalLimitBar(onSubscribe, onOpenPlan) }
}

/** Main's `GoalLimitBar`: the Plan, where a goal can be paused, before Subscribe, the main action. */
@Composable
private fun GoalLimitBar(
    onSubscribe: () -> Unit,
    onOpenPlan: () -> Unit,
) {
    TaskActions { main ->
        OutlinedButton(onClick = onOpenPlan) { Text(stringResource(R.string.onboarding_go_to_plan)) }
        Button(onClick = onSubscribe, modifier = main) { Text(stringResource(R.string.subscription_subscribe)) }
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
            OutlinedButton(onClick = onOpenPlan) { Text(stringResource(R.string.onboarding_go_to_plan)) }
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

/** Main's `UnclearGoal`: the learner answers here, and the answer is read with their goal as one more line of it. */
@Composable
internal fun ColumnScope.UnclearGoal(
    goal: String,
    reason: UnclearReason?,
    onAnswer: (String) -> Unit,
) {
    val (title, description) =
        when (reason) {
            UnclearReason.EXAM -> R.string.onboarding_unclear_exam_title to R.string.onboarding_unclear_exam_description
            UnclearReason.TASK -> R.string.onboarding_unclear_task_title to R.string.onboarding_unclear_task_description
            else -> R.string.onboarding_unclear_title to R.string.onboarding_unclear_description
        }
    val editing = goal.length + 1 + MAX_ANSWER_LENGTH > MAX_GOAL_LENGTH
    val answer = rememberTextFieldState(if (editing) goal else "")
    val trimmed = answer.text.toString().trim()
    val canAnswer = trimmed.isNotEmpty() && (!editing || trimmed != goal)
    val send = { onAnswer(if (editing) trimmed else "$goal\n$trimmed") }

    StepForm(
        title = stringResource(title),
        description = stringResource(description),
        pending = false,
        canContinue = canAnswer,
        onContinue = send,
        lead = {
            if (!editing) TypedGoal(goal)
            OutcomeIcon(R.drawable.ic_contact_support)
        },
    ) {
        AnswerField(
            label = stringResource(title),
            placeholder = stringResource(R.string.onboarding_your_answer),
            state = answer,
            hideLabel = true,
            maxLength = if (editing) MAX_GOAL_LENGTH else MAX_ANSWER_LENGTH,
            multiline = editing,
            onDone = { if (canAnswer) send() },
        )
    }
}

@Composable
internal fun ColumnScope.InstrumentGoal(
    goal: String,
    instrument: String,
    isStarting: Boolean,
    error: GoalError?,
    waitlist: WaitlistOutcome?,
    isJoining: Boolean,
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
    OutlinedCard {
        Row(modifier = Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(painterResource(R.drawable.ic_music_note), contentDescription = null, modifier = Modifier.size(20.dp))
            Text(stringResource(R.string.onboarding_musicianship_card, instrument), style = MaterialTheme.typography.bodyMedium)
        }
    }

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
            OutlinedButton(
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
        OutlinedButton(onClick = onBackToToday) { Text(stringResource(R.string.onboarding_back_to_today)) }
        Button(onClick = onCreateAccount, modifier = main) { Text(stringResource(R.string.onboarding_create_account)) }
    }
}

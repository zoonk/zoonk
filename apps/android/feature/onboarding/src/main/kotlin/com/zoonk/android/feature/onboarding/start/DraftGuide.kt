package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.guide.GuideActions
import com.zoonk.android.feature.onboarding.guide.GuideChoice
import com.zoonk.android.feature.onboarding.guide.GuideOverview
import com.zoonk.android.feature.onboarding.guide.guideWhy
import com.zoonk.android.feature.onboarding.guide.requiredLeft
import com.zoonk.android.feature.onboarding.setup.BuddyChoice
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.components.Button
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.BuddyInput
import com.zoonk.api.models.PathGoalCreateInput
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathUnderstoodGoal
import com.zoonk.api.models.SourceReadStatus

/** Main's `offersChoice`: one goal read, with room to follow it; anything else keeps the card. */
internal fun PathOnboardingDraft.offersChoice(goals: List<PathUnderstoodGoal>): Boolean =
    status == PathOnboardingDraft.Status.UNDERSTOOD && goals.size == 1 && activeGoalsLeft != 0L

/** A goal whose material couldn't be read opens on its card, where that's said. */
internal fun PathOnboardingDraft.materialUnread(): Boolean = materialMissing || sources.any { it.readStatus == SourceReadStatus.UNREADABLE }

/** A first goal picks its buddy here; one saved before (or not read yet) is never asked again, and the setup asks one it doesn't know. */
internal fun PathOnboardingDraft.asksBuddy(
    buddy: Buddy?,
    chosen: Boolean,
): Boolean = guide?.firstGoal == true && buddy?.picked == false && !chosen

/** The learner's buddy as the onboarding draws it. */
internal fun lookOf(buddy: Buddy): BuddyLook =
    BuddyLook(kind = BuddyKind.of(buddy.kind.value), glasses = BuddyGlasses.of(buddy.glasses.value))

/**
 * Main's guided start, after one goal is read and before it's made: a first goal picks its buddy, then sees its first
 * mission ([GuideOverview]); a later goal sees its own steps. Nothing is made of the goal until a press. A first goal
 * whose required questions are left is made at the buddy's Continue, so its setup asks them with the buddy saying why.
 */
@Composable
internal fun ColumnScope.DraftGuide(
    vm: StartGoalViewModel,
    draft: PathOnboardingDraft,
    goal: PathUnderstoodGoal,
    input: PathGoalCreateInput,
    buddy: Buddy?,
    creating: Boolean,
    error: GoalError?,
    plusLimit: GoalLimitReason?,
    actions: StartActions,
) {
    val guide = draft.guide
    val title = goal.draft.displayName ?: goal.draft.title
    if (guide == null) {
        OnboardingHeading(title)
        GoalFooter(error, actions.createAccount, actions.openPlan, actions.subscribe) {
            Button(onClick = { vm.confirm(input) }, busy = vm.isCreating) {
                Text(stringResource(R.string.onboarding_continue))
            }
        }
        return
    }
    val waits = vm.isCreating || creating || plusLimit != null || error?.needsAccount == true
    if (buddy != null && draft.asksBuddy(buddy, vm.buddyChosen)) {
        BuddyChoice(
            initial = BuddyInput(kind = BuddyInput.Kind.entries.first { it.value == buddy.kind.value }, name = buddy.name),
            pending = vm.isSavingBuddy || vm.isCreating,
        ) { chosen -> if (!waits) vm.chooseBuddy(chosen, input.takeIf { guide.requiredLeft }) }
        if (vm.buddyFailed) {
            Text(
                stringResource(R.string.onboarding_save_failed),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
            )
        }
        return
    }
    val name = buddy?.let { buddyName(BuddyKind.of(it.kind.value), it.name) } ?: buddyName(BuddyKind.Zu, null)
    GuideOverview(title, guide, guideWhy(goal.draft.kind.value, name), goal.instrument)
    if (plusLimit != null) {
        GoalLimitWall(plusLimit, actions.subscribe, actions.openPlan)
        return
    }
    if (error?.needsAccount == true) {
        OnboardingActions { GoalErrorAlert(error, actions.createAccount, actions.openPlan, actions.subscribe) }
        return
    }
    val busy =
        when (vm.creatingStart.takeIf { vm.isCreating || creating }) {
            GoalOpens.LessonFirst -> GuideChoice.LessonFirst
            null, GoalOpens.Explanation -> null
            else -> GuideChoice.Personalize
        }
    GuideActions(
        guide,
        busy = busy,
        enabled = !waits,
        note = error?.let { { GoalErrorAlert(it, actions.createAccount, actions.openPlan, actions.subscribe) } },
    ) { choice ->
        when (choice) {
            GuideChoice.Personalize -> vm.confirm(input, if (guide.requiredLeft) GoalOpens.Setup else GoalOpens.Personalize)
            GuideChoice.LessonFirst -> vm.confirm(input.copy(questionsLater = true), GoalOpens.LessonFirst)
        }
    }
}

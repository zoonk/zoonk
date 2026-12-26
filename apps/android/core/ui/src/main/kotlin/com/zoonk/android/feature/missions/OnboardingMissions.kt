package com.zoonk.android.feature.missions

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.buddy.MissionsRing
import com.zoonk.android.feature.story.doneBeats
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.BusyContent
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.fadingVerticalScroll
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.scaffold.CloseButton
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OnboardingMission
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.OnboardingMissionsNext
import com.zoonk.api.models.OnboardingStep
import com.zoonk.api.models.OnboardingStepOpens
import java.util.UUID

/** The mission the learner is on: the one `next` is in, else the first still open. */
val OnboardingMissions.current: OnboardingMission?
    get() =
        next?.let { next -> missions.find { it.key.value == next.mission.value } }
            ?: missions.firstOrNull { it.state == OnboardingMission.State.OPEN }

/** Every mission is done or skipped: daily missions start the next local day. */
val OnboardingMissions.over: Boolean get() = missions.none { it.state == OnboardingMission.State.OPEN }

/** Without the missions and steps added after this build, which it has no name for. */
fun OnboardingMissions.known(): OnboardingMissions =
    copy(
        finished = finished.filterNot { it == OnboardingMissions.Finished.UNKNOWN_DEFAULT_OPEN_API },
        missions =
            missions
                .filterNot { it.key == OnboardingMission.Key.UNKNOWN_DEFAULT_OPEN_API }
                .map { mission ->
                    mission.copy(steps = mission.steps.filterNot { it.key == OnboardingStep.Key.UNKNOWN_DEFAULT_OPEN_API })
                },
        next =
            next?.takeUnless {
                it.mission == OnboardingMissionsNext.Mission.UNKNOWN_DEFAULT_OPEN_API ||
                    it.step == OnboardingMissionsNext.Step.UNKNOWN_DEFAULT_OPEN_API
            },
    )

@Composable
fun onboardingMissionName(key: String): String =
    stringResource(
        when (key) {
            "studyTools" -> R.string.missions_onboarding_study_tools
            "practice" -> R.string.missions_onboarding_practice
            "courses" -> R.string.missions_onboarding_courses
            "languages" -> R.string.missions_onboarding_languages
            "exams" -> R.string.missions_onboarding_exams
            else -> R.string.missions_onboarding_first_steps
        },
    )

@Composable
fun onboardingStepName(
    key: String,
    buddyName: String,
): String =
    when (key) {
        "askBuddy" -> {
            stringResource(R.string.missions_step_ask_buddy, buddyName)
        }

        else -> {
            stringResource(
                when (key) {
                    "goal" -> R.string.missions_step_goal
                    "personalize" -> R.string.missions_step_personalize
                    "lesson" -> R.string.missions_step_lesson
                    "plan" -> R.string.missions_step_plan
                    "explain" -> R.string.missions_step_explain
                    "mindMap" -> R.string.missions_step_mind_map
                    "saveLesson" -> R.string.missions_step_save_lesson
                    "upload" -> R.string.missions_step_upload
                    "editPlan" -> R.string.missions_step_edit_plan
                    "pathPractice" -> R.string.missions_step_practice
                    "review" -> R.string.missions_step_review
                    "mistakes" -> R.string.missions_step_mistakes
                    "challenge" -> R.string.missions_step_challenge
                    "courseGoal" -> R.string.missions_step_course_goal
                    "placement" -> R.string.missions_step_placement
                    "chapterTest" -> R.string.missions_step_chapter_test
                    "languageGoal" -> R.string.missions_step_language_goal
                    "call" -> R.string.missions_step_call
                    "pronunciation" -> R.string.missions_step_pronunciation
                    "levelTest" -> R.string.missions_step_level_test
                    "examGoal" -> R.string.missions_step_exam_goal
                    "focus" -> R.string.missions_step_focus
                    "mock" -> R.string.missions_step_mock
                    else -> R.string.missions_step_essay
                },
            )
        }
    }

@DrawableRes
private fun stepIcon(key: String): Int =
    when (key) {
        "goal" -> R.drawable.ic_target
        "personalize" -> R.drawable.ic_tune
        "lesson" -> R.drawable.ic_play_arrow
        "courseGoal" -> R.drawable.ic_neurology
        "plan" -> R.drawable.ic_map
        "askBuddy" -> R.drawable.ic_contact_support
        "explain" -> R.drawable.ic_bolt
        "mindMap" -> LearnKind.MindMap.icon
        "saveLesson" -> R.drawable.ic_bookmark
        "upload" -> R.drawable.ic_attach_file
        "editPlan" -> R.drawable.ic_pencil_line
        "pathPractice" -> LearnKind.Practice.icon
        "review" -> LearnKind.Review.icon
        "mistakes" -> LearnKind.Mistakes.icon
        "challenge" -> LearnKind.Challenge.icon
        "placement", "levelTest" -> R.drawable.ic_speed
        "chapterTest" -> LearnKind.Test.icon
        "languageGoal" -> R.drawable.ic_translate
        "call" -> LearnKind.Conversation.icon
        "pronunciation" -> R.drawable.ic_mic
        "examGoal" -> R.drawable.ic_school
        "focus" -> R.drawable.ic_my_location
        "mock" -> LearnKind.Mock.icon
        "essay" -> LearnKind.Essay.icon
        else -> R.drawable.ic_edit_square
    }

/** Why a step can't be done now, in a few words. */
@Composable
internal fun blockedLine(
    step: OnboardingStep,
    mission: String,
): String? =
    when (step.blockedBy) {
        OnboardingStep.BlockedBy.ACCOUNT -> {
            stringResource(R.string.missions_blocked_account)
        }

        OnboardingStep.BlockedBy.GOAL -> {
            stringResource(
                when (mission) {
                    "courses" -> R.string.missions_blocked_course
                    "languages" -> R.string.missions_blocked_language
                    "exams" -> R.string.missions_blocked_exam
                    else -> R.string.missions_blocked_goal
                },
            )
        }

        OnboardingStep.BlockedBy.NOT_YET -> {
            stringResource(R.string.missions_blocked_not_yet)
        }

        else -> {
            null
        }
    }

class MissionTarget(
    val route: AppRoute,
    val requiresActiveGoal: UUID? = null,
)

/** Where a step still to do leads; nowhere while something holds it, a reason newer than the build included. */
internal fun OnboardingStep.opensNow(): MissionTarget? = opens?.target()?.takeIf { state == OnboardingStep.State.OPEN && blockedBy == null }

internal fun OnboardingStepOpens.target(): MissionTarget? =
    when (this) {
        is OnboardingStepOpens.OnboardingStepOpensStopValue -> MissionTarget(AppRoute.Session(value.goalId.toString(), value.stopKey))
        is OnboardingStepOpens.OnboardingStepOpensSetupValue -> MissionTarget(AppRoute.GoalSetup(value.goalId.toString(), tailor = true))
        is OnboardingStepOpens.OnboardingStepOpensAboutYouValue -> MissionTarget(AppRoute.AboutYou)
        is OnboardingStepOpens.OnboardingStepOpensPlanValue -> MissionTarget(AppRoute.Plan(), value.goalId)
        is OnboardingStepOpens.OnboardingStepOpensGoalValue -> MissionTarget(AppRoute.Plan(), value.goalId)
        is OnboardingStepOpens.OnboardingStepOpensBuddyValue -> MissionTarget(AppRoute.Buddy())
        is OnboardingStepOpens.OnboardingStepOpensNewGoalValue -> MissionTarget(AppRoute.StartGoal())
        is OnboardingStepOpens.OnboardingStepOpensMindMapsValue -> MissionTarget(AppRoute.MindMaps())
        is OnboardingStepOpens.OnboardingStepOpensUploadValue -> MissionTarget(AppRoute.Plan(), value.goalId)
        is OnboardingStepOpens.OnboardingStepOpensMistakesValue -> MissionTarget(AppRoute.Mistakes)
        is OnboardingStepOpens.OnboardingStepOpensPlacementValue -> MissionTarget(AppRoute.PlacementTest(value.goalId.toString()))
        is OnboardingStepOpens.OnboardingStepOpensChapterTestValue -> MissionTarget(AppRoute.Plan(), value.goalId)
        is OnboardingStepOpens.OnboardingStepOpensPronunciationValue -> MissionTarget(AppRoute.Pronunciation(value.goalId.toString()))
        is OnboardingStepOpens.OnboardingStepOpensLevelTestValue -> MissionTarget(AppRoute.LevelTest(value.goalId.toString()))
        is OnboardingStepOpens.OnboardingStepOpensExamFocusValue -> MissionTarget(AppRoute.FocusTest(value.goalId.toString()))
        is OnboardingStepOpens.OnboardingStepOpensMockChooserValue -> MissionTarget(AppRoute.MockChooser, value.goalId)
        is OnboardingStepOpens.OnboardingStepOpensUnknownValue -> null
    }

/** What the missions sheet does: open a step, skip keys, bring one back. */
class OnboardingMissionActions(
    val open: (MissionTarget) -> Unit,
    val skip: (List<String>) -> Unit,
    val restore: (String) -> Unit,
    val busy: Boolean,
    /** The last skip or restore of this [visit] to the sheet didn't save. */
    val failed: Boolean,
    val visit: Visit,
)

/**
 * Main's onboarding Missions row on Today: the ring around the buddy's face with the current mission's arcs, "Next:" and
 * the step, and the mission's count. It opens the missions sheet on the current mission. Once every mission is done or
 * skipped, Today shows [DailyMissionsTomorrow] instead.
 */
@Composable
fun OnboardingMissionsRow(
    missions: OnboardingMissions,
    buddy: BuddyLook,
    buddyName: String,
    modifier: Modifier = Modifier,
    open: () -> Unit,
) {
    val title = stringResource(R.string.today_missions_row)
    val current = missions.current ?: return
    ListRow(
        headline = { Text(title) },
        modifier = modifier,
        onClick = open,
        leadingIsGlyph = false,
        leading = {
            val size = rowMarkSize()
            MissionsRing(current.done.toInt(), current.total.toInt(), Modifier.size(size)) {
                Buddy(buddy, Modifier.size(size * 0.75f), crop = BuddyCrop.Face)
            }
        },
        supporting =
            missions.next?.let { next ->
                { Text(stringResource(R.string.missions_next, onboardingStepName(next.step.value, buddyName))) }
            },
        meta = { DoneOfTotal(current.done.toInt(), current.total.toInt()) },
    )
}

/** The day the onboarding missions end: the row says when the daily ones begin. */
@Composable
fun DailyMissionsTomorrow(modifier: Modifier = Modifier) {
    ListRow(
        headline = { Text(stringResource(R.string.missions_daily_tomorrow), color = MaterialTheme.colorScheme.onSurfaceVariant) },
        modifier = modifier,
        leading = { PlaceMark(R.drawable.ic_event_available) },
    )
}

/**
 * Main's missions sheet: open on the current mission, its steps under its count and dashes, the next one tinted; the
 * other missions one row each with a count. "Skip this mission" at the open mission's foot; "Skip a step" of the open
 * mission, while it has steps to do, and "Skip all" in the ⋯ menu.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OnboardingMissionsSheet(
    missions: OnboardingMissions,
    buddyName: String,
    actions: OnboardingMissionActions,
    onDismiss: () -> Unit,
) {
    var expanded by rememberSaveable { mutableStateOf(missions.current?.key?.value) }
    var pickingStep by rememberSaveable { mutableStateOf(false) }
    var askingSkipAll by rememberSaveable { mutableStateOf(false) }
    val shownMission = missions.missions.firstOrNull { it.key.value == expanded }
    val open = { target: MissionTarget ->
        onDismiss()
        actions.open(target)
    }
    VisitOf(actions.visit)
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            Row(Modifier.fillMaxWidth().padding(start = SHEET_MARGIN, end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                WholeWordsText(title(), MaterialTheme.zoonkType.sheetTitle, Modifier.weight(1f).semantics { heading() })
                MissionsMenu(
                    enabled = !actions.busy,
                    onSkipStep = { pickingStep = true }.takeIf { shownMission?.state == OnboardingMission.State.OPEN },
                    onSkipAll = { askingSkipAll = true },
                )
                CloseButton(onClick = onDismiss, label = stringResource(R.string.close_sheet))
            }
            if (actions.failed) {
                InlineFailure(
                    stringResource(R.string.suggestion_save_failed),
                    Modifier.padding(horizontal = SHEET_MARGIN),
                    politeness = LiveRegionMode.Assertive,
                )
            }
            Column(Modifier.weight(1f, fill = false).fadingVerticalScroll(rememberScrollState()).padding(horizontal = SHEET_MARGIN)) {
                missions.missions.forEachIndexed { index, mission ->
                    if (index > 0) HorizontalDivider()
                    val shown = mission.key.value == expanded
                    MissionHeader(mission, shown, actions.busy) {
                        pickingStep = false
                        expanded = if (shown) null else mission.key.value
                    }
                    if (shown) {
                        MissionSteps(mission, missions, buddyName, actions, open, pickingStep) { pickingStep = false }
                    }
                }
            }
        }
    }
    if (askingSkipAll) {
        SkipAllDialog(
            onSkip = {
                askingSkipAll = false
                actions.skip(missions.missions.map { it.key.value })
            },
            onDismiss = { askingSkipAll = false },
        )
    }
}

@Composable
private fun SkipAllDialog(
    onSkip: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.missions_skip_all_title)) },
        text = { Text(stringResource(R.string.missions_skip_all_description)) },
        confirmButton = { TextButton(onClick = onSkip) { Text(stringResource(R.string.missions_skip_all)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.missions_skip_all_cancel)) } },
    )
}

@Composable
private fun title() = stringResource(R.string.today_missions_row)

@Composable
private fun MissionsMenu(
    enabled: Boolean,
    onSkipStep: (() -> Unit)?,
    onSkipAll: () -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.missions_more), enabled = enabled)
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (onSkipStep != null) {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.missions_skip_step)) },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_skip_next), contentDescription = null) },
                    onClick = {
                        open = false
                        onSkipStep()
                    },
                )
            }
            DropdownMenuItem(
                text = { Text(stringResource(R.string.missions_skip_all)) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_do_not_disturb_on), contentDescription = null) },
                onClick = {
                    open = false
                    onSkipAll()
                },
            )
        }
    }
}

@Composable
private fun MissionHeader(
    mission: OnboardingMission,
    expanded: Boolean,
    busy: Boolean,
    onToggle: () -> Unit,
) {
    val done = mission.state == OnboardingMission.State.DONE
    val skipped = mission.state == OnboardingMission.State.SKIPPED
    Column(
        Modifier
            .fillMaxWidth()
            .clickable(enabled = !busy, role = Role.Button, onClick = onToggle)
            .alpha(if (skipped) SKIPPED_ALPHA else 1f)
            .padding(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(onboardingMissionName(mission.key.value), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            when {
                done -> {
                    CheckDisc()
                }

                skipped -> {
                    Text(stringResource(R.string.missions_skipped), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                else -> {
                    DoneOfTotal(mission.done.toInt(), mission.total.toInt())
                }
            }
            if (!expanded) {
                Icon(
                    painterResource(R.drawable.ic_expand_more),
                    contentDescription = null,
                    Modifier.padding(start = 12.dp).size(20.dp * glyphScale()),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (expanded && !done && !skipped) MissionDashes(mission.done.toInt(), mission.total.toInt())
    }
}

@Composable
private fun MissionDashes(
    done: Int,
    total: Int,
) {
    val brain = MaterialTheme.zoonk.brain
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        repeat(total) { index ->
            Box(
                Modifier
                    .weight(1f)
                    .height(6.dp)
                    .clip(CircleShape)
                    .background(if (index < done) brain else track),
            )
        }
    }
}

@Composable
private fun CheckDisc() {
    Box(Modifier.size(24.dp * glyphScale()).clip(CircleShape).background(MaterialTheme.zoonk.brain), contentAlignment = Alignment.Center) {
        Icon(
            painterResource(R.drawable.ic_check),
            contentDescription = null,
            Modifier.size(14.dp * glyphScale()),
            tint = MaterialTheme.colorScheme.surface,
        )
    }
}

@Composable
private fun ColumnScope.MissionSteps(
    mission: OnboardingMission,
    missions: OnboardingMissions,
    buddyName: String,
    actions: OnboardingMissionActions,
    open: (MissionTarget) -> Unit,
    pickingStep: Boolean,
    onPicked: () -> Unit,
) {
    val next =
        missions.next
            ?.takeIf { it.mission.value == mission.key.value }
            ?.step
            ?.value
    val doneLabel = stringResource(R.string.today_step_done)
    mission.steps.forEach { step ->
        val key = step.key.value
        val done = step.state == OnboardingStep.State.DONE
        val skipped = step.state == OnboardingStep.State.SKIPPED
        val target = step.opensNow()
        val blocked = if (done || skipped) null else blockedLine(step, mission.key.value)
        val skippable = pickingStep && !done && !skipped
        val tinted = key == next && !pickingStep
        val shape = RoundedCornerShape(ZoonkRadius.xl)
        Row(
            Modifier
                .fillMaxWidth()
                .padding(vertical = 2.dp)
                .clip(shape)
                .then(if (tinted) Modifier.background(MaterialTheme.zoonk.brain.copy(alpha = TINT_ALPHA)) else Modifier)
                .then(
                    when {
                        skippable -> {
                            Modifier.clickable(enabled = !actions.busy, role = Role.Button) {
                                onPicked()
                                actions.skip(listOf(key))
                            }
                        }

                        target != null -> {
                            Modifier.clickable(enabled = !actions.busy, role = Role.Button) { open(target) }
                        }

                        else -> {
                            Modifier
                        }
                    },
                ).semantics { if (done) stateDescription = doneLabel }
                .heightIn(min = 52.dp)
                .padding(horizontal = 8.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.width(28.dp * glyphScale()), contentAlignment = Alignment.Center) {
                if (done) {
                    CheckDisc()
                } else {
                    Icon(
                        painterResource(if (skippable) R.drawable.ic_skip_next else stepIcon(key)),
                        contentDescription = null,
                        Modifier.size(22.dp * glyphScale()),
                        tint = if (tinted) MaterialTheme.zoonk.brainText else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            Text(
                onboardingStepName(key, buddyName),
                Modifier.weight(1f).alpha(if (skipped || blocked != null) SKIPPED_ALPHA else 1f),
                color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                style = if (tinted) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyLarge,
            )
            when {
                // A skipped mission comes back whole, from its foot; a step skipped alone comes back here.
                skipped && mission.state != OnboardingMission.State.SKIPPED -> {
                    TextButton(onClick = { actions.restore(key) }, enabled = !actions.busy, edge = ButtonEdge.End) {
                        Text(stringResource(R.string.missions_bring_back))
                    }
                }

                blocked != null && !skippable -> {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(blocked, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                        Icon(
                            painterResource(R.drawable.ic_lock),
                            contentDescription = null,
                            Modifier.size(16.dp * glyphScale()),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                target != null && !skippable -> {
                    BusyContent(actions.busy) { ListRowChevron() }
                }
            }
        }
    }
    if (mission.state == OnboardingMission.State.OPEN) {
        TextButton(
            onClick = { actions.skip(listOf(mission.key.value)) },
            enabled = !actions.busy,
            modifier = Modifier.padding(vertical = 8.dp),
            colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
            edge = ButtonEdge.Start,
        ) { Text(stringResource(R.string.missions_skip_mission)) }
    } else if (mission.state == OnboardingMission.State.SKIPPED) {
        TextButton(
            onClick = { actions.restore(mission.key.value) },
            enabled = !actions.busy,
            modifier = Modifier.padding(vertical = 8.dp),
            edge = ButtonEdge.Start,
        ) { Text(stringResource(R.string.missions_bring_mission_back)) }
    }
}

private val SHEET_MARGIN = 24.dp
private const val SKIPPED_ALPHA = 0.5f
private const val TINT_ALPHA = 0.1f

/**
 * Main's `usePlayMissionDone`: one screen for each onboarding mission a write finished, over the screen on top. Call it
 * after the press's own navigation, so Continue uncovers where the press went. Only a write's answer names finished
 * missions, so this never plays on a read.
 */
fun AppNavigator.celebrate(missions: OnboardingMissions?) = missions.doneRoutes().forEach(::open)

/** [celebrate]'s screens, for a piece that navigates through a callback. */
fun OnboardingMissions?.doneRoutes(): List<AppRoute> =
    doneBeats("route").map { AppRoute.MissionDone(it.mission, it.total, it.next, it.nextSteps) }

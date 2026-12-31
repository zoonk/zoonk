package com.zoonk.android.feature.stages

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import com.zoonk.android.R
import com.zoonk.android.feature.catalog.label
import com.zoonk.android.feature.feedback.FeedbackSheet
import com.zoonk.android.feature.feedback.ReportProblemItem
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.shareLink
import com.zoonk.api.models.LearnerSummaryGoal

/**
 * The goal's own actions (rename, pause or resume, archive), which the Plan offers before its plan
 * shows too: a goal still in setup holds one of the free plan's goals until it's paused or archived.
 * [planItems] come first; `closing` wraps an item's action so it closes the menu.
 */
@Composable
internal fun GoalMenu(
    goal: LearnerSummaryGoal,
    atGoalLimit: Boolean,
    isSaving: Boolean,
    onSetStatus: (LearnerSummaryGoal.Status) -> Unit,
    rename: GoalRename?,
    modifier: Modifier = Modifier,
    planItems: @Composable (closing: (() -> Unit) -> () -> Unit) -> Unit = {},
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    var archiving by rememberSaveable { mutableStateOf(false) }
    val closing: (() -> Unit) -> () -> Unit = { action ->
        {
            expanded = false
            action()
        }
    }

    Box(modifier) {
        MoreButton(onClick = { expanded = true }, contentDescription = stringResource(R.string.plan_options))
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            planItems(closing)
            GoalItems(
                goal = goal,
                atGoalLimit = atGoalLimit,
                isSaving = isSaving,
                onSetStatus = onSetStatus,
                onRename = rename?.takeIf { goal.kind != LearnerSummaryGoal.Kind.EXPLAIN }?.onOpen,
                closing = closing,
                onArchive = { archiving = true },
            )
        }
    }

    if (archiving) {
        ArchiveGoalDialog(
            goal.displayName,
            onArchive = {
                archiving = false
                onSetStatus(LearnerSummaryGoal.Status.ARCHIVED)
            },
            onDismiss = { archiving = false },
        )
    }
    rename?.dialog?.let { RenameGoalDialog(goal.displayName, it, rename) }
}

internal class GoalRename(
    val dialog: RenameDialog?,
    val onOpen: () -> Unit,
    val onClose: () -> Unit,
    val onSave: (String) -> Unit,
)

@Composable
internal fun RenameGoalDialog(
    displayName: String,
    dialog: RenameDialog,
    rename: GoalRename,
) {
    val nameField = rememberTextFieldState(displayName)
    // Main's dialog names the field for screen readers only.
    val label = stringResource(R.string.plan_rename_label)
    val trimmed = nameField.text.trim().toString()
    val canSave = trimmed.isNotEmpty() && trimmed != displayName
    val save = {
        if (canSave && !dialog.saving) rename.onSave(trimmed)
    }

    AlertDialog(
        onDismissRequest = rename.onClose,
        title = { Text(stringResource(R.string.plan_rename_goal)) },
        text = {
            OutlinedTextField(
                state = nameField,
                maxLength = MAX_GOAL_NAME_LENGTH,
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = label },
                supportingText = if (dialog.failed) ({ Text(stringResource(R.string.plan_save_failed)) }) else null,
                isError = dialog.failed,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
                onKeyboardAction = { save() },
                lineLimits = TextFieldLineLimits.SingleLine,
            )
        },
        confirmButton = {
            TextButton(onClick = save, enabled = canSave || dialog.saving, busy = dialog.saving) {
                Text(stringResource(R.string.plan_save))
            }
        },
        dismissButton = { TextButton(onClick = rename.onClose, enabled = !dialog.saving) { Text(stringResource(R.string.plan_cancel)) } },
    )
}

/** Core's `MAX_TITLE_LENGTH`, which bounds a goal's name. */
internal const val MAX_GOAL_NAME_LENGTH = 120

@Composable
internal fun PlanItems(
    page: PlanPageState,
    links: PlanLinks,
    report: FeedbackSheet?,
    hasChapters: Boolean,
    certificates: List<String>,
    open: (StagesSheet) -> Unit,
    closing: (() -> Unit) -> () -> Unit,
) {
    val context = LocalContext.current
    val shareUrl = AppLink.shareUrl("/plan-link/${page.plan.planId}")
    val libraryCourse = page.libraryCourse
    val buddy = page.summary.buddy

    val exam = links.hasExam
    val active = page.goal.status == LearnerSummaryGoal.Status.ACTIVE
    if (active) {
        MenuItem(R.drawable.ic_event_available, stringResource(R.string.learn_week_title), closing { open(StagesSheet.Week) })
    }
    if (exam) MenuItem(R.drawable.ic_school, stringResource(R.string.navigation_exam), closing(links::exam))
    libraryCourse?.let { course ->
        MenuItem(
            R.drawable.ic_library,
            stringResource(R.string.plan_full_course),
            closing { links.course(course.courseId.toString()) },
        )
    }
    if (hasChapters) {
        MenuItem(R.drawable.ic_menu_book, chaptersTitle(page), closing { open(StagesSheet.Chapters) })
    }
    if (page.plan.examDate != null) {
        MenuItem(R.drawable.ic_calendar_month, stringResource(R.string.plan_exam_date), closing { open(StagesSheet.ExamDate) })
    }
    val skipped =
        page.plan.skipped.rows
            .isNotEmpty()
    if (skipped) {
        MenuItem(R.drawable.ic_skip_next, stringResource(R.string.plan_skipped_lessons), closing { open(StagesSheet.Skipped) })
    }
    val placement = page.plan.placementTest?.takeIf { it.isShown() }
    placement?.let { test ->
        PlanPlacementTestRow(test, page.goal.targetLanguage, inMenu = true, onOpen = closing { links.placementTest(test.isLanguage) })
    }
    page.plan.focusTest?.let { FocusTestItem(it, closing(links::focusTest)) }
    if (certificates.isNotEmpty()) {
        MenuItem(
            R.drawable.ic_workspace_premium,
            stringResource(if (certificates.size > 1) R.string.certificates_view_several else R.string.certificates_view),
            closing { links.certificates(certificates) },
        )
    }
    if (active || exam || libraryCourse != null || hasChapters || page.plan.examDate != null || skipped ||
        placement != null || page.plan.focusTest != null || certificates.isNotEmpty()
    ) {
        HorizontalDivider()
    }

    // A course a company keeps for its own team has no link to share; an API that doesn't say has one.
    if (page.plan.shareable != false) {
        MenuItem(
            R.drawable.ic_share,
            stringResource(R.string.plan_share),
            closing { context.shareLink(shareUrl, page.goal.displayName) },
        )
    }
    MenuItem(
        R.drawable.ic_contact_support,
        stringResource(R.string.tutor_ask, buddyName(BuddyKind.of(buddy.kind.value), buddy.name)),
        closing(links::buddy),
    )
    report?.let { ReportProblemItem(it, onClick = closing {}) }
}

@Composable
private fun GoalItems(
    goal: LearnerSummaryGoal,
    atGoalLimit: Boolean,
    isSaving: Boolean,
    onSetStatus: (LearnerSummaryGoal.Status) -> Unit,
    onRename: (() -> Unit)?,
    closing: (() -> Unit) -> () -> Unit,
    onArchive: () -> Unit,
) {
    onRename?.let { MenuItem(R.drawable.ic_edit, stringResource(R.string.plan_rename_goal), closing(it)) }
    if (goal.status != LearnerSummaryGoal.Status.COMPLETED) {
        if (goal.status == LearnerSummaryGoal.Status.PAUSED) {
            MenuItem(
                R.drawable.ic_play_arrow,
                stringResource(R.string.plan_resume_goal),
                closing { onSetStatus(LearnerSummaryGoal.Status.ACTIVE) },
                enabled = !isSaving && !atGoalLimit,
            )
        } else {
            MenuItem(
                R.drawable.ic_pause,
                stringResource(R.string.plan_pause_goal),
                closing { onSetStatus(LearnerSummaryGoal.Status.PAUSED) },
                enabled = !isSaving,
            )
        }
    }
    MenuItem(
        R.drawable.ic_archive,
        stringResource(R.string.plan_archive_goal),
        closing(onArchive),
        enabled = !isSaving,
    )
}

@Composable
internal fun MenuItem(
    @DrawableRes icon: Int,
    text: String,
    onClick: () -> Unit,
    enabled: Boolean = true,
    end: String? = null,
) {
    DropdownMenuItem(
        text = { Text(text) },
        trailingIcon = end?.let { { Text(it, style = MaterialTheme.typography.labelSmall) } },
        onClick = onClick,
        enabled = enabled,
        leadingIcon = { Icon(painterResource(icon), contentDescription = null) },
    )
}

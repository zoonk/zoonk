package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.catalog.courseLevelName
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.StageChip
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionActions
import com.zoonk.android.ui.components.SuggestionDescription
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionOpen
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.PlanCertificates

/** Main's `useOfferTitle`: the offer as Today and the story name it, or that the plan is finished when there's none. */
@Composable
private fun offerTitle(offer: NextLevel?): String =
    when (offer) {
        null -> stringResource(R.string.plan_finished_title)
        is NextLevel.Level -> offer.title
        is NextLevel.Aim -> stringResource(R.string.story_next_level_aim, offer.to)
        is NextLevel.Related -> stringResource(R.string.story_next_level_related)
    }

/**
 * Main's `StudyNextSuggestion`: a finished goal's way on, the offer Today leads with ("Keep going" starts the next level
 * or raises the aim), its related courses, and the certificate it earned.
 */
@Composable
internal fun StudyNextSuggestion(
    offer: NextLevel?,
    slot: Slot,
) {
    val title = offerTitle(offer)
    val host = slot.host
    val start = host.nextLevel
    val starting = start == NextLevelStart.Starting || start == NextLevelStart.Started
    val certificates = host.certificates?.takeIf { it.earned.isNotEmpty() || it.unclaimed.isNotEmpty() }
    val level = offer?.takeIf { it !is NextLevel.Related }
    val related = (offer as? NextLevel.Related)?.courses.orEmpty()

    val certificateAction: @Composable (Boolean) -> Unit =
        { secondary ->
            certificates?.let {
                SuggestionAction(
                    onClick = host.onCertificate,
                    busy = host.claimingCertificate,
                    secondary = secondary,
                    leadingIcon = if (it.unclaimed.isNotEmpty()) ({ ButtonIcon(R.drawable.ic_workspace_premium) }) else null,
                ) { Text(it.actionLabel()) }
            }
        }

    Suggestion(
        label = title,
        summary = title,
        // An offer is the finished Plan's main thing, so it shows in full under the readout; only the plain status is a line.
        layout = if (offer != null) SuggestionLayout.Panel else slot.layout,
        mark = SuggestionMark.Done,
        failed = host.claimFailed,
        lineAction =
            when {
                offer != null -> {
                    { SuggestionOpen() }
                }

                else -> {
                    { certificateAction(true) }
                }
            },
    ) {
        if (offer is NextLevel.Level) StageChip(stringResource(R.string.story_next_level))
        SuggestionHeader(title)
        if (level != null) SuggestionDescription(stringResource(R.string.story_next_level_line))
        if (related.isNotEmpty()) {
            val links = slot.links.closing(close)
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                related.forEach { course ->
                    ListRow(
                        headline = { Text(course.title) },
                        onClick = { links.course(course.courseId.toString()) },
                        leading = { MarkIcon(R.drawable.ic_menu_book) },
                    )
                }
            }
        }
        if (start == NextLevelStart.Failed) SuggestionSaveError()
        if (level != null || certificates != null) {
            SuggestionActions {
                level?.let { offered ->
                    SuggestionAction(onClick = { host.onKeepGoing(offered) }, busy = starting) {
                        Text(stringResource(R.string.story_next_level_keep_going))
                    }
                }
                certificateAction(level != null)
            }
        }
        if (host.claimFailed) SuggestionSaveError()
    }
}

/** Get the ones not written yet first; then open the one, or the Certificates page for several. */
@Composable
private fun PlanCertificates.actionLabel(): String =
    stringResource(
        when {
            unclaimed.isNotEmpty() -> R.string.certificates_get
            earned.size == 1 -> R.string.certificates_view
            else -> R.string.certificates_view_several
        },
    )

/**
 * Main's `CourseCompleteSuggestion`: a unit finished without the write that awards it, such as an
 * exam's course before its exam-day mocks, gets its certificate before the plan's end. "Beginner
 * complete" when the claim would certify that one level, else "Course complete".
 */
@Composable
internal fun CourseCompleteSuggestion(slot: Slot) {
    val host = slot.host
    val level =
        host.certificates
            ?.unclaimed
            ?.singleOrNull()
            ?.courseLevel
    val title =
        level?.let { courseLevelName(it.value) }?.let { stringResource(R.string.plan_level_complete, it) }
            ?: stringResource(R.string.plan_course_complete)
    val claim =
        @Composable {
            SuggestionAction(
                onClick = host.onCertificate,
                busy = host.claimingCertificate,
                leadingIcon = { ButtonIcon(R.drawable.ic_workspace_premium) },
            ) {
                Text(stringResource(R.string.certificates_get))
            }
        }

    Suggestion(
        label = title,
        summary = title,
        layout = slot.layout,
        mark = SuggestionMark.Done,
        failed = host.claimFailed,
        lineAction = claim,
    ) {
        SuggestionHeader(title)
        SuggestionActions { claim() }
        if (host.claimFailed) SuggestionSaveError()
    }
}

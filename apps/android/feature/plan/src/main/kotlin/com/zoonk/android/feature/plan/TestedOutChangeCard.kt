package com.zoonk.android.feature.plan

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionActions
import com.zoonk.android.ui.components.SuggestionCard
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionResult
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.api.models.PlanChange

@Composable
fun restoredLessonsLine(lessons: Int): String =
    stringResource(if (lessons == 1) R.string.testout_lessons_back_one else R.string.testout_lessons_back_other)

@Composable
fun TestedOutChangeCard(
    change: PlanChange,
    undone: Boolean,
    saving: Boolean,
    failed: Boolean,
    onUndo: () -> Unit,
    modifier: Modifier = Modifier,
    refused: Boolean = false,
) {
    val restored = undone || change.status == PlanChange.Status.UNDONE
    val title = planChangeSentence(change)
    SuggestionCard(
        label = title,
        modifier = modifier,
        mark = SuggestionMark.Symbol(R.drawable.ic_playlist_add),
        answered = restored,
        card = {
            if (restored) {
                SuggestionResult(restoredLessonsLine(change.lessonsKnown.toInt()))
            } else {
                val titles = change.skippedLessons
                if (titles == null) {
                    SuggestionHeader(title)
                    PlanEffectDiff(change.effect, summary = false)
                } else {
                    QuietDisclosure(title) {
                        titles.forEach {
                            Text(
                                it,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
                if (change.canUndo && !refused) {
                    SuggestionActions {
                        SuggestionAction(
                            stringResource(R.string.placementtest_restore),
                            onClick = onUndo,
                            busy = saving,
                            secondary = true,
                            leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
                        )
                    }
                }
            }
            if (failed) SuggestionSaveError(stringResource(R.string.plan_undo_failed))
            if (refused) UndoRefusedText()
        },
    )
}

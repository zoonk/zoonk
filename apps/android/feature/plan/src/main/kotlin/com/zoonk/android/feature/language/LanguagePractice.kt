package com.zoonk.android.feature.language

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.LanguageUnitsAlphabet
import kotlinx.coroutines.launch
import java.util.UUID

internal class AlphabetSkipModel(
    private val store: AlphabetStore,
) : ViewModel() {
    /** The row's visit: a skip that didn't save says so only on it. */
    val visit = Visit()

    var skipping by mutableStateOf(false)
        private set

    private val failure = visit.outcome<Unit>()

    /** The skip didn't save, on this visit. */
    val failed get() = failure.value != null

    fun skip(goalId: UUID) {
        skipping = true
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            if (store.skipAlphabet(goalId) is MutationResult.Failed) failure.send(started, Unit)
            skipping = false
        }
    }
}

/** [goalId]'s "I can already read it", one per page. */
@Composable
internal fun alphabetSkip(
    goalId: UUID,
    store: AlphabetStore,
): AlphabetSkipModel = viewModel(key = "alphabet-skip:$goalId") { AlphabetSkipModel(store) }

/**
 * The alphabet lesson for a script the learner's language doesn't use, above the Plan's path. While
 * the next session still opens with it, "I can already read it" takes it out. [model] is the page's
 * [alphabetSkip], whose visit the page holds above the list the row scrolls in.
 */
@Composable
internal fun AlphabetRow(
    alphabet: LanguageUnitsAlphabet,
    goalId: UUID,
    model: AlphabetSkipModel,
    open: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ListRow(
            headline = { Text(alphabet.title) },
            supporting = {
                Text(
                    stringResource(
                        if (alphabet.pending) R.string.language_alphabet_learn_to_read else R.string.language_alphabet_anytime,
                    ),
                )
            },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading = { MarkIcon(R.drawable.ic_translate, size = 16.dp) },
            onClick = { open(AppRoute.Lesson(alphabet.lessonId.toString())) },
        )
        if (alphabet.pending) {
            // Quiet, so the lesson leads and skipping it stays the learner's other choice.
            TextButton(size = ButtonSize.Small, busy = model.skipping, edge = ButtonEdge.Start, onClick = {
                model.skip(goalId)
            }) {
                Text(stringResource(R.string.language_alphabet_skip))
            }
            if (model.failed) {
                Text(
                    stringResource(R.string.language_alphabet_skip_failed),
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

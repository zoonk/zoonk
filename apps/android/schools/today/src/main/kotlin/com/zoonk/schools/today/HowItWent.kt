package com.zoonk.schools.today

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.data.HowItWent

private const val MOST_WORDS = 1000

/** One line for the class diary, in the last minutes of the class. */
@Composable
internal fun HowItWentSheet(
    meeting: ListTodayOutputMeetingsInner,
    model: HowItWentViewModel,
    onClose: () -> Unit,
) {
    var picked by rememberSaveable { mutableStateOf(HowItWent.Taught) }
    val note = rememberTextFieldState()
    VisitOf(model.visit)
    ActOn(model.saved) { onClose() }

    TitledSheet(
        meeting.className,
        onDismiss = onClose,
        footer = {
            if (model.hasFailed) {
                Text(
                    stringResource(R.string.school_note_not_saved),
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            Button(
                onClick = { model.save(meeting, picked, note.text.toString().trim()) },
                Modifier.fillMaxWidth(),
                busy = model.isSaving,
                size = ButtonSize.Large,
            ) { Text(stringResource(R.string.school_note_save)) }
        },
    ) {
        SelectionChips {
            Choice(R.string.school_today_had_class, HowItWent.Taught, picked) { picked = it }
            if (meeting.plans.isNotEmpty()) Choice(R.string.school_today_not_finished, HowItWent.Started, picked) { picked = it }
            Choice(R.string.school_today_no_class, HowItWent.Skipped, picked) { picked = it }
        }
        val next = stringResource(R.string.school_today_for_next)
        OutlinedTextField(
            note,
            Modifier.fillMaxWidth().semantics { contentDescription = next },
            placeholder = { Text(next) },
            maxLength = MOST_WORDS,
        )
    }
}

@Composable
private fun Choice(
    words: Int,
    way: HowItWent,
    picked: HowItWent,
    onPick: (HowItWent) -> Unit,
) = SelectionChip(stringResource(words), selected = way == picked, onClick = { onPick(way) })

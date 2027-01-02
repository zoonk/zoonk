package com.zoonk.schools.student.work

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DayItem

/** Begins something, or goes on with what was begun. */
@Composable
internal fun StartButton(
    item: DayItem,
    opener: ItemOpener,
    modifier: Modifier = Modifier,
) {
    Button(onClick = { opener.open(item) }, modifier = modifier, busy = opener.isOpening(item), size = ButtonSize.Large) {
        val label =
            when {
                item.isStarted -> R.string.school_study_continue
                item.hasWords -> R.string.school_study_see
                else -> R.string.school_study_start
            }
        Text(stringResource(label))
    }
}

package com.zoonk.schools.student.work

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.schoolSubject
import com.zoonk.android.R as ZoonkR

/** One thing to do, with its subject's color or a mark of its own. One that isn't open yet leads nowhere. */
@Composable
internal fun ItemRow(
    item: DayItem,
    opener: ItemOpener,
    end: String? = null,
    hasLetter: Boolean = false,
    mark: (@Composable () -> Unit)? = null,
) {
    ListRow(
        headline = { Text(item.title) },
        onClick = if (item.isOpen) ({ opener.open(item) }) else null,
        busy = opener.isOpening(item),
        leading = mark ?: { SubjectGlyph(schoolSubject(item.subject.key)) },
        trailing =
            if (end == null && !hasLetter) {
                null
            } else {
                {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        // The teacher wrote about it and would like another try.
                        if (hasLetter) {
                            val from = stringResource(R.string.school_today_from_teacher)
                            MarkIcon(ZoonkR.drawable.ic_mail, Modifier.semantics { contentDescription = from })
                        }
                        end?.let { DayDetail(it) }
                    }
                }
            },
    )
}

/** Begins something, or goes on with what was begun. */
@Composable
internal fun StartButton(
    item: DayItem,
    opener: ItemOpener,
    modifier: Modifier = Modifier.fillMaxWidth(),
) {
    Button(onClick = { opener.open(item) }, modifier = modifier, busy = opener.isOpening(item), size = ButtonSize.Large) {
        Text(stringResource(if (item.isStarted) R.string.school_study_continue else R.string.school_study_start))
    }
}

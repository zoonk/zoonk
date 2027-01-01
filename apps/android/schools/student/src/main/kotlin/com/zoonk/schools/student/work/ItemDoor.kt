package com.zoonk.schools.student.work

import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SubjectPicture

@Composable
internal fun DayItem.Picture(
    size: Dp,
    languages: List<String>,
) {
    val fallback =
        when (kind) {
            AssignmentKind.PRACTICE -> PictureKind.Practice
            AssignmentKind.QUICK_CHECK -> PictureKind.QuickCheck
            AssignmentKind.READ_ALOUD -> PictureKind.ReadAloud
            AssignmentKind.WRITING -> PictureKind.Writing
            AssignmentKind.TEST -> PictureKind.Test
            else -> if (subject.language != null) PictureKind.Talk else null
        }
    if (fallback != null) KindPicture(fallback, size, picture = picture) else SubjectPicture(subject.key, size, languages, picture)
}

@Composable
internal fun ItemDoor(
    item: DayItem,
    languages: List<String>,
    opener: ItemOpener,
    line: String? = null,
    done: Boolean = false,
) {
    Door(
        item.title,
        line = line,
        art = {
            if (opener.isOpening(item)) {
                CircularProgressIndicator(Modifier.size(it / 2))
            } else {
                item.Picture(it, languages)
            }
        },
        done = done,
        mark = item.path?.let { { PathDots(it) } },
        onClick = if (item.isOpen) ({ opener.open(item) }) else null,
    )
}

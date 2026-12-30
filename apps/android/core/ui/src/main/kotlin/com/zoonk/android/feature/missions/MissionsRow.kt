package com.zoonk.android.feature.missions

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import com.zoonk.android.R
import com.zoonk.android.feature.buddy.MissionsRing
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ROW_PICTURE_SIZE
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType

/** Today's missions as one row: the ring around the buddy's face and how many are done. It opens a sheet with [content]. */
@Composable
fun MissionsRow(
    done: Int,
    total: Int,
    buddy: BuddyLook,
    modifier: Modifier = Modifier,
    opened: MutableState<Boolean> = rememberSaveable { mutableStateOf(false) },
    next: String? = null,
    content: @Composable ColumnScope.(close: () -> Unit) -> Unit,
) {
    val title = stringResource(R.string.learn_missions_row)
    SheetRow(
        title = title,
        row = { open ->
            ListRow(
                headline = { Text(title) },
                supporting = next?.let { { Text(it) } },
                modifier = modifier,
                onClick = open,
                leadingIsGlyph = false,
                leading = { MissionMark(done, total, buddy) },
                meta = { DoneOfTotal(done, total) },
            )
        },
        opened = opened,
        content = content,
    )
}

@Composable
internal fun MissionMark(
    done: Int,
    total: Int,
    buddy: BuddyLook,
    besideLessons: Boolean = true,
) {
    MissionRowRing(done, total, besideLessons) { size -> Buddy(buddy, Modifier.size(size), crop = BuddyCrop.Face) }
}

@Composable
fun MissionRowRing(
    done: Int,
    total: Int,
    besideLessons: Boolean,
    face: @Composable (Dp) -> Unit,
) {
    val size = if (besideLessons) rowMarkSize() * 1.5f else rowMarkSize()
    Box(Modifier.size(if (besideLessons) ROW_PICTURE_SIZE else size), contentAlignment = Alignment.Center) {
        MissionsRing(done, total, Modifier.size(size)) { face(size * 0.75f) }
    }
}

@Composable
fun DoneOfTotal(
    done: Int,
    total: Int,
) {
    val locale = currentLocale()
    Text(
        stringResource(R.string.missions_done_of, formatNumber(done.toDouble(), locale), formatNumber(total.toDouble(), locale)),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.zoonkType.data.withTabularFigures(),
    )
}

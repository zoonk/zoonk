package com.zoonk.android.feature.missions

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.buddy.MissionsRing
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.ListRow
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
    content: @Composable ColumnScope.(close: () -> Unit) -> Unit,
) {
    val title = stringResource(R.string.today_missions_row)
    val locale = currentLocale()
    SheetRow(
        title = title,
        row = { open ->
            ListRow(
                headline = { Text(title) },
                modifier = modifier,
                onClick = open,
                leadingIsGlyph = false,
                leading = {
                    val size = rowMarkSize()
                    MissionsRing(done, total, Modifier.size(size)) {
                        Buddy(buddy, Modifier.size(size * 0.75f), crop = BuddyCrop.Face)
                    }
                },
                meta = {
                    Text(
                        stringResource(
                            R.string.missions_done_of,
                            formatNumber(done.toDouble(), locale),
                            formatNumber(total.toDouble(), locale),
                        ),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.zoonkType.data.withTabularFigures(),
                    )
                },
            )
        },
        opened = opened,
        content = content,
    )
}

package com.zoonk.android.feature.missions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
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
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

/** Today's missions as one row: the ring around the buddy's face and how many are done. It opens a sheet with [content]. */
@Composable
fun MissionsRow(
    done: Int,
    total: Int,
    buddy: BuddyLook,
    modifier: Modifier = Modifier,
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
                leading = {
                    val size = rowMarkSize()
                    MissionsRing(done, total, Modifier.size(size).requiredSize(size + 4.dp)) {
                        Buddy(buddy, Modifier.size(size), crop = BuddyCrop.Face)
                    }
                },
                meta = {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            painterResource(R.drawable.ic_checklist),
                            contentDescription = null,
                            Modifier.size(14.dp),
                            tint = MaterialTheme.zoonk.brain,
                        )
                        Text(
                            stringResource(
                                R.string.missions_done_of,
                                formatNumber(done.toDouble(), locale),
                                formatNumber(total.toDouble(), locale),
                            ),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.data.withTabularFigures(),
                        )
                    }
                },
            )
        },
        content = content,
    )
}

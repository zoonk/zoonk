package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.files.rememberOpeningFile
import com.zoonk.android.R as ZoonkR

/** Every photo is kept as one of these. */
private const val PHOTO = ".webp"

/** Every page a family sent back, in the order it came. Whoever may not open one sees that it came. */
@Composable
fun TheirFiles(
    app: SchoolsContainer,
    deliveryId: String,
    papers: List<String>,
    modifier: Modifier = Modifier,
    mayOpen: Boolean = true,
) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        papers.forEachIndexed { index, name ->
            val words = stringResource(if (name.endsWith(PHOTO)) R.string.school_work_photo else R.string.school_work_file, index + 1)
            key(name) { if (mayOpen) OpenPaper(app, app.messageFileUrl(deliveryId, name), words) else PaperCame(words) }
        }
    }
}

@Composable
private fun OpenPaper(
    app: SchoolsContainer,
    url: String,
    words: String,
) {
    val file = rememberOpeningFile(app, url)
    OutlinedButton(
        onClick = file::open,
        busy = file.isOpening,
        size = ButtonSize.Small,
        leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_attach_file) },
    ) { Text(words) }
}

@Composable
private fun PaperCame(words: String) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(ZoonkR.drawable.ic_attach_file), contentDescription = null, Modifier.size(18.dp), tint = quiet)
        Text(words, color = quiet, style = MaterialTheme.typography.bodyMedium)
    }
}

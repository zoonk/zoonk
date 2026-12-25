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
    if (!mayOpen) return PapersThatCame(papers, modifier)
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        papers.forEachIndexed { index, name -> key(name) { OpenPaper(app, app.messageFileUrl(deliveryId, name), nameOf(name, index)) } }
    }
}

/** What came, by name, for whoever doesn't open it: the family that sent it, or a teacher when it's about a child's health. */
@Composable
fun PapersThatCame(
    papers: List<String>,
    modifier: Modifier = Modifier,
) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    FlowRow(modifier, Arrangement.spacedBy(16.dp), Arrangement.spacedBy(4.dp)) {
        papers.forEachIndexed { index, name ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(painterResource(ZoonkR.drawable.ic_attach_file), contentDescription = null, Modifier.size(18.dp), tint = quiet)
                Text(nameOf(name, index), color = quiet, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

/** "Photo 1" and "File 2", as a student's own work is called. */
@Composable
private fun nameOf(
    paper: String,
    index: Int,
) = stringResource(if (paper.endsWith(PHOTO)) R.string.school_work_photo else R.string.school_work_file, index + 1)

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

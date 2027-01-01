package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

/** What a drawing's numbers are: an official table's, the learner's own file's, or made up. */
@Composable
fun DataNote(
    source: String?,
    modifier: Modifier = Modifier,
    url: String? = null,
    fileId: String? = null,
    fileName: String? = null,
    /** Whoever wrote the numbers vouches for [source], so its name is enough without an address. */
    isNamed: Boolean = false,
) {
    val style = MaterialTheme.typography.bodySmall
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    val padded = modifier.padding(top = 4.dp)

    if (fileId != null) {
        val label =
            fileName?.let { stringResource(R.string.visual_own_file, it) }
                ?: stringResource(R.string.visual_own_file_unnamed)

        Text(label, padded, color = color, style = style)
        return
    }

    if (source != null && url == null && isNamed) {
        Text(stringResource(R.string.visual_source, source), padded, color = color, style = style)
        return
    }

    if (source == null || url == null) {
        Text(stringResource(R.string.visual_example_data), padded, color = color, style = style)
        return
    }

    val label = stringResource(R.string.visual_source, source)
    val start = label.indexOf(source)

    LinkText(
        text =
            buildAnnotatedString {
                append(label.substring(0, start))
                withLink(LinkAnnotation.Url(url)) {
                    append(source)
                }
                append(label.substring(start + source.length))
            },
        modifier = padded,
        color = color,
        style = style,
    )
}

package com.zoonk.android.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import com.zoonk.android.R

/** Main's `DataNote`: a null [source] means the numbers are a made-up example. */
@Composable
fun DataNote(
    source: String?,
    modifier: Modifier = Modifier,
    url: String? = null,
) {
    val style = MaterialTheme.typography.bodySmall
    val color = MaterialTheme.colorScheme.onSurfaceVariant

    if (source == null) {
        Text(stringResource(R.string.visual_example_data), modifier, color = color, style = style)
        return
    }

    val label = stringResource(R.string.visual_source, source)
    val start = label.indexOf(source)

    Text(
        text =
            buildAnnotatedString {
                if (url == null || start < 0) {
                    append(label)
                } else {
                    append(label.substring(0, start))
                    withLink(LinkAnnotation.Url(url, TextLinkStyles(SpanStyle(textDecoration = TextDecoration.Underline)))) {
                        append(source)
                    }
                    append(label.substring(start + source.length))
                }
            },
        modifier = modifier,
        color = color,
        style = style,
    )
}

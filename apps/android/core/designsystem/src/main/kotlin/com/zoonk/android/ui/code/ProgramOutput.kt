package com.zoonk.android.ui.code

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextDirection
import com.zoonk.android.ui.theme.zoonkType

fun isProgramOutputLanguage(language: String?): Boolean = language == "text" || language == "plaintext" || language == "txt"

@Composable
fun ProgramOutput(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = MaterialTheme.colorScheme.onSurface,
    underlined: IntRange? = null,
) {
    val output =
        remember(text, underlined) {
            buildAnnotatedString {
                append(text)
                underlined?.let { addStyle(SpanStyle(textDecoration = TextDecoration.Underline), it.first, it.last + 1) }
            }
        }
    Text(
        text = output,
        modifier = modifier,
        color = color,
        style = MaterialTheme.zoonkType.code.copy(textDirection = TextDirection.ContentOrLtr),
    )
}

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

private val OUTPUTS = setOf("plaintext", "text", "txt")

/** What a program prints. Under a name it's a file someone keeps, such as a `robots.txt`. */
fun isProgramOutput(
    language: String?,
    title: String?,
): Boolean = title == null && language in OUTPUTS

private val FILE = Regex("\\S*[./]\\S*")

/** Whether it's what someone types in the field its [title] names. One named as a file is that file. */
fun isForField(
    language: String?,
    title: String?,
): Boolean = language == "text" && title != null && !FILE.matches(title)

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
        style = MaterialTheme.zoonkType.code.copy(textDirection = TextDirection.Ltr),
    )
}

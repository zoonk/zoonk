package com.zoonk.android.feature.people

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.zoonk.android.ui.components.LetterMark
import com.zoonk.android.ui.components.markLetter

/** Main's `PersonPhoto`: someone's photo, or their initials. Their name sits beside it, so TalkBack hears nothing for it. */
@Composable
fun PersonPhoto(
    name: String,
    photo: String?,
    size: Dp,
    modifier: Modifier = Modifier,
    fill: Color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ink: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    var failed by remember(photo) { mutableStateOf(false) }
    Box(
        modifier
            .size(size)
            .clip(CircleShape)
            .background(fill)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape)
            .clearAndSetSemantics {},
        contentAlignment = Alignment.Center,
    ) {
        if (photo != null && !failed) {
            // A photo others may see is public, so its request carries no session.
            AsyncImage(
                photo,
                contentDescription = null,
                Modifier.fillMaxSize(),
                contentScale = ContentScale.Crop,
                onError = { failed = true },
            )
        } else {
            LetterMark(
                initialsOf(name),
                size,
                INITIALS_SHARE,
                ink,
                MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Medium),
            )
        }
    }
}

/** The first letter of someone's first and last names. */
fun initialsOf(name: String): String {
    val words = name.trim().split(WORDS).filter(String::isNotEmpty)
    val ends = listOfNotNull(words.firstOrNull(), words.lastOrNull().takeIf { words.size > 1 })
    return ends.joinToString("") { markLetter(it) }.ifEmpty { "?" }
}

private val WORDS = Regex("\\s+")
private const val INITIALS_SHARE = 0.36f

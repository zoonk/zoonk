package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

enum class PreviewKind { Lessons, ToFix, Fixed }

@Composable
fun CollectionPreview(
    kind: PreviewKind,
    description: String,
) {
    val colors = MaterialTheme.colorScheme
    val lessons = kind == PreviewKind.Lessons
    val open = kind == PreviewKind.ToFix
    val ink = if (open) colors.onSurfaceVariant else colors.tertiary
    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        Text(description, color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        Box(Modifier.size(64.dp).background(ink.copy(alpha = 0.1f), CircleShape), contentAlignment = Alignment.Center) {
            Icon(
                painterResource(if (lessons) R.drawable.ic_menu_book else R.drawable.ic_book_2),
                null,
                Modifier.size(32.dp),
                tint = ink,
            )
            Box(
                Modifier.align(Alignment.BottomEnd).size(24.dp).background(colors.surface, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                if (open) {
                    Icon(painterResource(R.drawable.ic_close), null, Modifier.size(20.dp), tint = colors.error)
                } else {
                    DoneMark(Modifier.size(20.dp))
                }
            }
        }
    }
}

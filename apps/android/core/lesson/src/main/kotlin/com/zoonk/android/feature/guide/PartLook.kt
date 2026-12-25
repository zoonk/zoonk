package com.zoonk.android.feature.guide

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.GuidePartState

@Immutable
internal data class PartLook(
    val fill: Color = Color.Transparent,
    val line: Color = Color.Transparent,
    val ink: Color = Color.Unspecified,
) {
    companion object {
        @Composable
        fun pressable() = PartLook(line = MaterialTheme.colorScheme.onSurface.copy(alpha = PRESSABLE_ALPHA))

        @Composable
        fun wrong() = PartLook(fill = MaterialTheme.zoonk.destructive.copy(alpha = WRONG_ALPHA))

        /** Where the turn's part goes: an empty row or cell to fill. */
        @Composable
        fun open() = PartLook(line = MaterialTheme.zoonk.vizAccent)

        /** What to look at. */
        @Composable
        fun lit() = PartLook(fill = highlighterColor())

        @Composable
        fun settled() = PartLook(fill = MaterialTheme.zoonk.vizAccentSoft, ink = MaterialTheme.zoonk.vizAccentText)
    }
}

/** What to look at, on the highlighter that lessons mark their new terms with. */
@Composable
internal fun highlighterColor(): Color = MaterialTheme.zoonk.warning.copy(alpha = HIGHLIGHT_ALPHA)

private const val HIGHLIGHT_ALPHA = 0.25f
internal const val DIM_ALPHA = 0.5f
private const val PRESSABLE_ALPHA = 0.7f
private const val WRONG_ALPHA = 0.09f

internal val GuidePartState.alpha: Float get() = if (this == GuidePartState.DIM) DIM_ALPHA else 1f

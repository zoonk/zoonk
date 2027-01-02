package com.zoonk.android.ui.theme

import android.app.UiModeManager
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.SoundEffectOnInteraction
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.scaffold.ReadWindowPosture

/**
 * Never the wallpaper's colors: they would drop what each color means. The mapping:
 * `.agents/skills/android-material-guidelines/references/design-system.md`. It also reads the
 * window's folds for every layout inside ([com.zoonk.android.ui.scaffold.windowAdaptiveInfo]). A tap plays only
 * Zoonk's own sounds, never Android's click on top, as on the web and iPhone.
 */
@Composable
fun ZoonkTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    moreContrast: Boolean = rememberMoreContrast(),
    content: @Composable () -> Unit,
) {
    val scheme =
        when {
            darkTheme && moreContrast -> DarkMoreContrast
            darkTheme -> Dark
            moreContrast -> LightMoreContrast
            else -> Light
        }

    val language = LocalConfiguration.current.locales[0].language
    val typography = remember(language) { ZoonkMaterialTypography.wrappedFor(language) }
    val roles = remember(language) { ZoonkTypeRoles.wrappedFor(language) }

    CompositionLocalProvider(
        LocalZoonkColors provides scheme.zoonk,
        LocalZoonkTypography provides roles,
        LocalMoreContrast provides moreContrast,
    ) {
        MaterialTheme(colorScheme = scheme.material, typography = typography, shapes = ZoonkMaterialShapes) {
            SoundEffectOnInteraction(enabled = false) { TextStartsOnLayoutStart { ReadWindowPosture(content) } }
        }
    }
}

/** Lays [content] out in [direction], its paragraphs starting on that direction's start, as a formula or a keyboard reads left to right in every language. */
@Composable
fun ProvideLayoutDirection(
    direction: LayoutDirection,
    content: @Composable () -> Unit,
) {
    CompositionLocalProvider(LocalLayoutDirection provides direction) { TextStartsOnLayoutStart(content) }
}

/**
 * Starts every paragraph inside on the side [LocalLayoutDirection] starts, which the theme reads where it's
 * given and the page and task scaffolds read again under anything that set it after the theme.
 */
@Composable
fun TextStartsOnLayoutStart(content: @Composable () -> Unit) {
    val direction = LocalLayoutDirection.current
    val typography = MaterialTheme.typography
    val roles = MaterialTheme.zoonkType
    val aligned = remember(typography, direction) { typography.startingOn(direction) }
    val alignedRoles = remember(roles, direction) { roles.startingOn(direction) }

    MaterialTheme(colorScheme = MaterialTheme.colorScheme, typography = aligned, shapes = MaterialTheme.shapes) {
        CompositionLocalProvider(LocalZoonkTypography provides alignedRoles, content = content)
    }
}

/** A big screen's room for code and tables, a step larger there than in a phone's column. */
@Composable
fun ProvideLargerFigures(content: @Composable () -> Unit) {
    val typography = MaterialTheme.typography
    val roles = MaterialTheme.zoonkType
    val table = typography.bodyMedium.copy(fontSize = 15.sp, lineHeight = 21.sp)
    val code = roles.code.copy(fontSize = 15.sp, lineHeight = 25.sp)

    MaterialTheme(MaterialTheme.colorScheme, typography = typography.copy(bodyMedium = table), shapes = MaterialTheme.shapes) {
        CompositionLocalProvider(LocalZoonkTypography provides roles.copy(code = code), content = content)
    }
}

/** Main's `contrast-more:`: marks drawn translucent for a quiet look draw solid instead. */
val LocalMoreContrast = staticCompositionLocalOf { false }

/** The web has one more-contrast mode, so medium and high contrast share it. */
@Composable
fun rememberMoreContrast(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
        rememberContrastLevel() >= MEDIUM_CONTRAST

private const val MEDIUM_CONTRAST = 0.5f

@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
@Composable
private fun rememberContrastLevel(): Float {
    val context = LocalContext.current
    val uiModeManager = remember(context) { context.getSystemService(UiModeManager::class.java) }
    var level by remember(uiModeManager) { mutableFloatStateOf(uiModeManager.contrast) }

    DisposableEffect(uiModeManager) {
        val listener = UiModeManager.ContrastChangeListener { level = it }
        uiModeManager.addContrastChangeListener(context.mainExecutor, listener)
        onDispose { uiModeManager.removeContrastChangeListener(listener) }
    }

    return level
}

private class Scheme(
    val material: ColorScheme,
    val zoonk: ZoonkColors,
)

private val Light = scheme(LightPalette, dark = false, fixed = LightPalette, inverse = DarkPalette)
private val Dark = scheme(DarkPalette, dark = true, fixed = LightPalette, inverse = LightPalette)
private val LightMoreContrast =
    scheme(LightMoreContrastPalette, dark = false, fixed = LightMoreContrastPalette, inverse = DarkMoreContrastPalette)
private val DarkMoreContrast =
    scheme(DarkMoreContrastPalette, dark = true, fixed = LightMoreContrastPalette, inverse = LightMoreContrastPalette)

/**
 * `tertiary` is progress's blue, which Material never draws by default, so progress indicators
 * pass it. `error` takes the deeper `destructive-text` because Material writes field errors in it.
 * Material's fixed roles don't change with the mode, so they take the light palette.
 */
private fun scheme(
    palette: ZoonkPalette,
    dark: Boolean,
    fixed: ZoonkPalette,
    inverse: ZoonkPalette,
): Scheme =
    with(palette) {
        Scheme(
            material =
                ColorScheme(
                    primary = primary,
                    onPrimary = primaryForeground,
                    primaryContainer = muted,
                    onPrimaryContainer = foreground,
                    inversePrimary = primaryForeground,
                    secondary = mutedForeground,
                    onSecondary = background,
                    secondaryContainer = muted,
                    onSecondaryContainer = foreground,
                    tertiary = success,
                    onTertiary = background,
                    tertiaryContainer = successTint,
                    onTertiaryContainer = successText,
                    background = background,
                    onBackground = foreground,
                    surface = background,
                    onSurface = foreground,
                    surfaceVariant = muted,
                    onSurfaceVariant = mutedForeground,
                    surfaceTint = primary,
                    inverseSurface = foreground,
                    inverseOnSurface = background,
                    error = destructiveText,
                    onError = background,
                    errorContainer = destructiveTint,
                    onErrorContainer = destructiveText,
                    outline = input,
                    outlineVariant = border,
                    scrim = Color.Black,
                    surfaceBright = if (dark) surface3 else background,
                    surfaceDim = if (dark) background else surface3,
                    surfaceContainer = popover,
                    surfaceContainerHigh = muted,
                    surfaceContainerHighest = surface3,
                    surfaceContainerLow = card,
                    surfaceContainerLowest = background,
                    primaryFixed = fixed.muted,
                    primaryFixedDim = fixed.surface3,
                    onPrimaryFixed = fixed.foreground,
                    onPrimaryFixedVariant = fixed.mutedForeground,
                    secondaryFixed = fixed.muted,
                    secondaryFixedDim = fixed.surface3,
                    onSecondaryFixed = fixed.foreground,
                    onSecondaryFixedVariant = fixed.mutedForeground,
                    tertiaryFixed = fixed.successTint,
                    tertiaryFixedDim = fixed.success,
                    onTertiaryFixed = fixed.foreground,
                    onTertiaryFixedVariant = fixed.successText,
                ),
            zoonk = zoonkColors(inverse),
        )
    }

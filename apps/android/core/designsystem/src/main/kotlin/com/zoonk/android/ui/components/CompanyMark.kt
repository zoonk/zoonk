package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.colorspace.ColorSpaces
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.ui.theme.ZoonkRadius

/**
 * Main's `CompanyMark`: a company's own icon in the app's tile shape, or its initials on its color when it has none. Its
 * name sits beside it, so TalkBack hears nothing for the mark. [isTiny] shows one larger letter, where two are too small
 * to read; pass it for a mark that large text makes larger, so its letter stays.
 */
@Composable
fun CompanyMark(
    brand: BrandMark,
    modifier: Modifier = Modifier,
    size: Dp = companyMarkSize(),
    isTiny: Boolean = size < TINY,
    /** Its letters have to be read by everybody, and not only look right on its color. */
    isReadable: Boolean = false,
) {
    val shape = RoundedCornerShape(size * CORNER_SHARE)
    val tile = modifier.size(size).clip(shape).clearAndSetSemantics {}
    var logoFailed by remember(brand.logo) { mutableStateOf(false) }

    if (brand.logo != null && !logoFailed) {
        // A company's logo is public, so its request carries no session.
        AsyncImage(
            model = brand.logo,
            contentDescription = null,
            modifier =
                tile
                    .background(Color.White)
                    .border(1.dp, MaterialTheme.colorScheme.onSurface.copy(alpha = EDGE_ALPHA), shape),
            contentScale = ContentScale.Fit,
            onError = { logoFailed = true },
        )
        return
    }

    val colors = MaterialTheme.colorScheme
    val own = brand.color?.let(::hexColor)
    val (fill, ink) =
        if (own == null) colors.onSurface to colors.surface else own to if (isReadable) readableInkOn(own) else inkOn(own)
    // A company's own color can be as dark as the page.
    val edge =
        if (fill == own &&
            colors.surface.luminance() < 0.5f
        ) {
            Modifier.border(1.dp, Color.White.copy(alpha = DARK_EDGE_ALPHA), shape)
        } else {
            Modifier
        }
    MarkLetters(
        brand.initials(if (isTiny) 1 else 2),
        size,
        if (isTiny) TINY_LETTER_SHARE else LETTERS_SHARE,
        ink,
        tile.background(fill).then(edge),
    )
}

/**
 * Main's `CoursePicture`: its box is there before the picture is, lit like one on the company's own [color], so a course
 * looks finished and nothing moves when the picture comes.
 */
@Composable
fun BrandCoursePicture(
    color: String?,
    image: String?,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.surface.luminance() < 0.5f
    val own = color?.let(::hexColor) ?: colors.onSurfaceVariant
    val light =
        if (dark) {
            listOf(Color.White.copy(alpha = 0.08f), Color.Black.copy(alpha = 0.2f))
        } else {
            listOf(Color.White.copy(alpha = 0.4f), Color.Black.copy(alpha = 0.06f))
        }
    Box(
        modifier
            .clip(RoundedCornerShape(ZoonkRadius.xl))
            .background(lerp(colors.surface, own, if (dark) 0.38f else 0.14f))
            .background(Brush.linearGradient(light))
            .clearAndSetSemantics {},
    ) {
        // The pictures on a company's page are public, so their request carries no session.
        AsyncImage(model = image, contentDescription = null, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    }
}

/** Main's `ProductMark`: what a company makes, by its own picture, or by the first letter of its name. */
@Composable
fun ProductMark(
    name: String,
    image: String?,
    size: Dp = companyMarkSize(),
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(size * CORNER_SHARE)
    val tile = Modifier.size(size).clip(shape).clearAndSetSemantics {}
    var pictureFailed by remember(image) { mutableStateOf(false) }

    if (image != null && !pictureFailed) {
        AsyncImage(
            model = image,
            contentDescription = null,
            // So a picture on white still has the tile's shape on a white page.
            modifier = tile.background(Color.White).border(1.dp, colors.onSurface.copy(alpha = EDGE_ALPHA), shape),
            contentScale = ContentScale.Crop,
            onError = { pictureFailed = true },
        )
        return
    }
    MarkLetters(markLetter(name), size, LETTERS_SHARE, colors.onSurface, tile.background(colors.surfaceContainerHigh))
}

@Composable
private fun MarkLetters(
    letters: String,
    size: Dp,
    share: Float,
    ink: Color,
    modifier: Modifier,
) = Box(modifier, contentAlignment = Alignment.Center) {
    LetterMark(
        letter = letters,
        size = size,
        share = share,
        color = ink,
        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
        modifier = Modifier.fillMaxSize(),
    )
}

/** Black letters on a light color, white on the rest: main's cut, at OKLab's lightness 0.71. */
private fun inkOn(color: Color): Color = if (color.convert(ColorSpaces.Oklab).red > LIGHT_FROM) Color.Black else Color.White

/** Whichever of black and white letters WCAG counts further from it, so they read on any color: 4.5 at least. */
private fun readableInkOn(color: Color): Color =
    (color.luminance() + GLARE).let { light -> if (light / GLARE > (1 + GLARE) / light) Color.Black else Color.White }

/** `#rrggbb` as a color; null for anything else. */
private fun hexColor(hex: String): Color? =
    hex
        .takeIf { HEX_COLOR.matches(it) }
        ?.drop(1)
        ?.toInt(radix = 16)
        ?.let { Color(OPAQUE or it) }

/** A company's mark in a list, or [atDefaultText] elsewhere: it grows with the text beside it, as a row's marks do. */
@Composable
fun companyMarkSize(atDefaultText: Dp = 40.dp): Dp = atDefaultText * glyphScale()

private val HEX_COLOR = Regex("#[0-9a-fA-F]{6}")
private const val OPAQUE = 0xFF000000.toInt()
private const val LIGHT_FROM = 0.71f

/** What WCAG adds for the light a screen reflects. */
private const val GLARE = 0.05f
private const val EDGE_ALPHA = 0.1f
private const val DARK_EDGE_ALPHA = 0.12f

/** Main's `rounded-[22%]`. */
private const val CORNER_SHARE = 0.22f

/** Main's `42cqw`, and `66cqw` for the one letter of a tiny mark. */
private const val LETTERS_SHARE = 0.42f
private const val TINY_LETTER_SHARE = 0.66f
private val TINY = 24.dp

package com.zoonk.android.ui.characters

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.center
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Matrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.luminance
import kotlin.math.min

/**
 * `Color` is the pair as worn. `Outline` is the same paths stroked in one neutral color with no lens,
 * tint or shine, for a pair not earned yet.
 */
enum class GlassesTone { Color, Outline }

/**
 * How a pair is painted: in its own colors, or every line in [outline]. [ink] is the ink frames'
 * color: dark on the buddy's face, which is always light, and light for a pair alone on a dark page.
 */
private class GlassesPaint(
    val outline: Color?,
    val ink: Color,
) {
    val isOutline get() = outline != null

    fun of(color: Color): Color = outline ?: color

    val frame: Color get() = outline ?: ink
}

/** Main's `MonocleChain`: hanging below the face on a whole buddy, short and falling from the lens's side when it's drawn alone, so it reads as a monocle. */
internal enum class MonocleChain { Hanging, Short, None }

/** Main's `BuddyGlassesFrame`: every pair in the face's 120-unit box (eyes at x 44 and 76, y 58). */
internal fun ArtPainter.drawGlasses(
    glasses: BuddyGlasses,
    chain: MonocleChain,
    outline: Color? = null,
    ink: Color = GlassesInk,
) {
    val paint = GlassesPaint(outline, ink)

    when (glasses) {
        BuddyGlasses.Round -> roundGlasses(paint)
        BuddyGlasses.Star -> starGlasses(paint)
        BuddyGlasses.Aviator -> aviatorGlasses(paint)
        BuddyGlasses.CatEye -> catEyeGlasses(paint)
        BuddyGlasses.Retro -> retroGlasses(paint)
        BuddyGlasses.Monocle -> monocleGlasses(paint, chain)
        BuddyGlasses.Diamond -> diamondGlasses(paint)
        BuddyGlasses.Heart -> heartGlasses(paint)
        BuddyGlasses.Shutter -> shutterGlasses(paint)
        BuddyGlasses.HalfMoon -> halfMoonGlasses(paint)
        BuddyGlasses.Goggles -> gogglesGlasses(paint)
        BuddyGlasses.Hexagon -> hexagonGlasses(paint)
        BuddyGlasses.FlipUp -> flipUpGlasses(paint)
    }
}

/**
 * One pair alone, drawn as the buddy wears it, for the collection: main's `BuddyGlassesArt`. Every
 * pair's box is 90 by 50 units of the face, so pairs side by side share a size, and centers on the
 * pair's ink, so it sits on the middle of its row or tile: most pairs on the eyes (x 60, y 58). Give
 * it a width; its height follows.
 */
@Composable
fun BuddyGlassesMark(
    glasses: BuddyGlasses,
    modifier: Modifier = Modifier,
    tone: GlassesTone = GlassesTone.Color,
) {
    val colors = MaterialTheme.colorScheme
    val ink = if (colors.surface.luminance() < DARK_SURFACE) colors.onSurface else GlassesInk
    val outline = colors.onSurfaceVariant.takeIf { tone == GlassesTone.Outline }
    val box = Rect(glasses.inkMiddle - GlassesBoxSize.center, GlassesBoxSize)

    Canvas(modifier.aspectRatio(GlassesBoxSize.width / GlassesBoxSize.height)) {
        val scale = min(size.width / box.width, size.height / box.height)

        withTransform({
            translate(size.width / 2, size.height / 2)
            scale(scale, scale, pivot = Offset.Zero)
            translate(-box.center.x, -box.center.y)
        }) {
            ArtPainter(this, { PartPose.Still }).drawGlasses(glasses, chain = MonocleChain.Short, outline = outline, ink = ink)
        }
    }
}

private fun ArtPainter.lenses(
    shapes: List<Path>,
    paint: GlassesPaint,
    tint: Color,
    tintAlpha: Float,
    rim: Color,
    width: Float,
    join: StrokeJoin = StrokeJoin.Miter,
) = shapes.forEach {
    if (!paint.isOutline) fill(it, tint, alpha = tintAlpha)
    stroke(it, rim, width, join = join)
}

private fun ArtPainter.lines(
    paths: List<Path>,
    color: Color,
    width: Float,
) = paths.forEach { stroke(it, color, width, cap = StrokeCap.Round) }

private fun ArtPainter.shine(
    paint: GlassesPaint,
    paths: List<Path>,
    width: Float,
    alpha: Float,
) {
    if (paint.isOutline) return
    paths.forEach { stroke(it, Color.White, width, alpha = alpha, cap = StrokeCap.Round) }
}

private fun ArtPainter.roundGlasses(paint: GlassesPaint) {
    lines(Round.temples, paint.frame, 3.4f)
    lenses(Round.lenses, paint, Color.White, 0.14f, paint.frame, 3.8f)
    stroke(Round.bridge, paint.frame, 3.4f, cap = StrokeCap.Round)
    shine(paint, Round.highlights, 2.2f, 0.75f)
}

private fun ArtPainter.starGlasses(paint: GlassesPaint) {
    val rim = paint.of(Star.frame)
    lines(Star.temples, rim, 3.4f)
    lenses(Star.lenses, paint, Color(0xFFFFD36E), 0.16f, rim, if (paint.isOutline) 3.8f else 5.4f, StrokeJoin.Round)
    if (paint.isOutline) return
    Star.lenses.forEach { stroke(it, Color(0xFFFFCF4A), 3f, join = StrokeJoin.Round) }
    Star.highlights.forEach { stroke(it, Color(0xFFFFF6D6), 1.6f, cap = StrokeCap.Round) }
    fill(Star.spark, Color.White)
}

private fun ArtPainter.aviatorGlasses(paint: GlassesPaint) {
    val brass = paint.of(Aviator.brass)
    lines(Aviator.temples, paint.of(Color(0xFFC98B1C)), 2.4f)
    Aviator.lenses.forEach { (lens, mirror, gold) ->
        if (paint.isOutline) {
            stroke(lens, paint.frame, 2.6f, join = StrokeJoin.Round)
        } else {
            fill(lens, mirror)
            stroke(lens, gold, 2.6f, join = StrokeJoin.Round)
        }
    }
    stroke(Aviator.bar, brass, 2.6f)
    stroke(Aviator.bridge, brass, 2.2f, cap = StrokeCap.Round)
    shine(paint, Aviator.glare, 2.6f, 0.55f)
    shine(paint, Aviator.softGlare, 1.8f, 0.4f)
}

private fun ArtPainter.catEyeGlasses(paint: GlassesPaint) {
    val rim = paint.of(CatEye.frame)
    lines(CatEye.temples, paint.of(Color(0xFFC42A6E)), 3.2f)
    lenses(CatEye.lenses, paint, Color.White, 0.14f, rim, 3.8f, StrokeJoin.Round)
    stroke(CatEye.bridge, rim, 3.4f, cap = StrokeCap.Round)
    shine(paint, CatEye.highlights, 2f, 0.7f)
    if (paint.isOutline) return
    CatEye.gems.forEach { fill(it, Color.White) }
    CatEye.sparkles.forEach { fill(it, Color(0xFFFFE0F0)) }
}

private fun ArtPainter.retroGlasses(paint: GlassesPaint) {
    lines(Retro.temples, paint.of(Color(0xFF5A2A10)), 4f)
    Retro.lenses.forEach { (lens, tortoise) ->
        if (paint.isOutline) {
            stroke(lens, paint.frame, 4f)
        } else {
            fill(lens, Color.White, alpha = 0.12f)
            stroke(lens, tortoise, 5f)
        }
    }
    stroke(Retro.bridge, paint.of(Color(0xFF6B3514)), 4f, cap = StrokeCap.Round)
    shine(paint, Retro.highlights, 1.8f, 0.7f)
    if (!paint.isOutline) Retro.rivets.forEach { fill(it, Color(0xFFF3D9A4)) }
}

private fun ArtPainter.monocleGlasses(
    paint: GlassesPaint,
    chain: MonocleChain,
) {
    when (chain) {
        MonocleChain.Hanging -> stroke(Monocle.chain, paint.of(Aviator.brass), 1.8f, cap = StrokeCap.Round, dash = Monocle.links)
        MonocleChain.Short -> stroke(Monocle.shortChain, paint.of(Aviator.brass), 1.8f, cap = StrokeCap.Round, dash = Monocle.links)
        MonocleChain.None -> Unit
    }
    if (paint.isOutline) {
        stroke(Monocle.lens, paint.frame, 3.6f)
        return
    }
    fill(Monocle.lens, Color.White, alpha = 0.16f)
    stroke(Monocle.lens, Monocle.gold, 3.6f)
    stroke(Monocle.rim, Color(0xFF9C6B12), 0.9f, alpha = 0.7f)
    stroke(Monocle.highlight, Color.White, 2.2f, alpha = 0.75f, cap = StrokeCap.Round)
    fill(if (chain == MonocleChain.Short) Monocle.sideStud else Monocle.stud, Color(0xFFF2B53C))
}

private fun ArtPainter.diamondGlasses(paint: GlassesPaint) {
    val rim = paint.of(Color(0xFF2F55D4))
    lines(Diamond.temples, paint.of(Color(0xFF2341A8)), 3.4f)
    lenses(Diamond.lenses, paint, Color(0xFF9FDCFF), 0.3f, rim, 3.8f, StrokeJoin.Round)
    stroke(Diamond.bridge, rim, 3.4f, cap = StrokeCap.Round)
    shine(paint, Diamond.highlights, 2f, 0.8f)
}

private fun ArtPainter.heartGlasses(paint: GlassesPaint) {
    val rim = paint.of(Color(0xFFE11D48))
    lines(Heart.temples, paint.of(Color(0xFFBE123C)), 3.2f)
    lenses(Heart.lenses, paint, Color(0xFFFF8FB0), 0.28f, rim, 3.8f, StrokeJoin.Round)
    stroke(Heart.bridge, rim, 3.4f, cap = StrokeCap.Round)
    shine(paint, Heart.highlights, 2f, 0.8f)
}

private fun ArtPainter.shutterGlasses(paint: GlassesPaint) {
    val rim = paint.of(Color(0xFFF2600F))
    lines(Shutter.temples, paint.of(Color(0xFFC24A06)), 3.4f)
    lenses(Shutter.lenses, paint, Color.White, 0.12f, rim, 3.6f)
    Shutter.slats.forEach { stroke(it, rim, 2.4f) }
    stroke(Shutter.bridge, rim, 3.4f, cap = StrokeCap.Round)
    shine(paint, Shutter.highlights, 1.6f, 0.75f)
}

private fun ArtPainter.halfMoonGlasses(paint: GlassesPaint) {
    lines(HalfMoon.temples, paint.frame, 3.2f)
    lenses(HalfMoon.lenses, paint, Color.White, 0.16f, paint.frame, 3.6f, StrokeJoin.Round)
    stroke(HalfMoon.bridge, paint.frame, 3.2f, cap = StrokeCap.Round)
    shine(paint, HalfMoon.highlights, 2f, 0.75f)
}

private fun ArtPainter.gogglesGlasses(paint: GlassesPaint) {
    Goggles.straps.forEach { stroke(it, paint.frame, 8f) }
    if (!paint.isOutline) fill(Goggles.bridge, paint.frame)
    stroke(Goggles.bridge, paint.frame, 2.4f, join = StrokeJoin.Round)
    lenses(Goggles.lenses, paint, Color(0xFFFFB93D), 0.38f, paint.frame, 5f)
    Goggles.rims.forEach { stroke(it, paint.of(Aviator.brass), 1.8f) }
    shine(paint, Goggles.highlights, 2.2f, 0.75f)
}

private fun ArtPainter.hexagonGlasses(paint: GlassesPaint) {
    val rim = paint.of(Color(0xFFC0603F))
    lines(Hexagon.temples, paint.of(Color(0xFF9C4A2E)), 3.2f)
    lenses(Hexagon.lenses, paint, Color(0xFFFFD6C4), 0.22f, rim, 3.6f, StrokeJoin.Round)
    stroke(Hexagon.bridge, rim, 3.4f, cap = StrokeCap.Round)
    shine(paint, Hexagon.highlights, 2f, 0.75f)
}

private fun ArtPainter.flipUpGlasses(paint: GlassesPaint) {
    lines(FlipUp.temples + FlipUp.hinges, paint.frame, 3.4f)
    lenses(FlipUp.shades, paint, Color(0xFF1D5A4C), 0.9f, paint.frame, 3f)
    lenses(FlipUp.lenses, paint, Color.White, 0.14f, paint.frame, 3.8f)
    stroke(FlipUp.bridge, paint.frame, 3.4f, cap = StrokeCap.Round)
    shine(paint, FlipUp.highlights, 2f, 0.75f)
    shine(paint, FlipUp.shadeGlints, 2f, 0.45f)
}

private fun pair(path: String): List<Path> = listOf(svg(path), svg(path).mirrored(BUDDY_VIEW_SIZE))

private object Round {
    val temples = listOf(svg("M31 55 L19 51"), svg("M89 55 L101 51"))
    val lenses = listOf(circle(44f, 58f, 14f), circle(76f, 58f, 14f))
    val bridge = svg("M58 56.5 Q60 53 62 56.5")
    val highlights = listOf(svg("M35 51 Q38 47 43 46"), svg("M67 51 Q70 47 75 46"))
}

private object Star {
    val frame = Color(0xFFB86B00)
    val temples = listOf(svg("M24.4 54.5 L18 51.5"), svg("M95.6 54.5 L102 51.5"))
    val lenses =
        listOf(
            svg(
                "M41.01 39.60 L48.50 48.97 L60.36 50.77 L53.76 60.79 L55.71 72.62 L44.15 69.44 L33.50 74.95 " +
                    "L32.95 62.97 L24.42 54.55 L35.64 50.33 Z",
            ),
            svg(
                "M78.99 39.60 L84.36 50.33 L95.58 54.55 L87.05 62.97 L86.50 74.95 L75.85 69.44 L64.29 72.62 " +
                    "L66.24 60.79 L59.64 50.77 L71.50 48.97 Z",
            ),
        )
    val highlights = listOf(svg("M36 50.5 L40.6 43.5"), svg("M72 50.5 L76.6 43.5"))
    val spark = sparkAt(x = 92f, y = 36f, size = 8f)
}

private object Aviator {
    val brass = Color(0xFFE0A534)
    val temples = listOf(svg("M29.5 49.5 L19 48.5"), svg("M90.5 49.5 L101 48.5"))
    private val lens =
        svg("M29 50 C29 47.5, 31 46.5, 34 46.5 L55 46.5 C58.5 46.5, 59.5 49.5, 58.5 53 C56.5 62, 52 71, 42 71.5 C33 72, 28.5 64, 29 50 Z")
    val lenses =
        listOf(lens, lens.mirrored(BUDDY_VIEW_SIZE)).map { shape ->
            Triple(
                shape,
                linearIn(
                    shape,
                    Offset(0f, 0f),
                    Offset(0f, 1f),
                    0f to Color(0xFF1B1F5E).copy(alpha = 0.82f),
                    0.55f to Color(0xFF3A5BB8).copy(alpha = 0.55f),
                    1f to Color(0xFF7CF5FF).copy(alpha = 0.4f),
                ),
                goldIn(shape),
            )
        }
    val bar = svg("M55 46.5 L65 46.5")
    val bridge = svg("M57.5 52.5 Q60 50.3 62.5 52.5")
    val glare = listOf(svg("M33 60 L45 49"), svg("M65 60 L77 49"))
    val softGlare = listOf(svg("M36 65 L41 60.5"), svg("M68 65 L73 60.5"))
}

private object CatEye {
    val frame = Color(0xFFFF4F9A)
    val temples = listOf(svg("M29.5 50 L19 49"), svg("M90.5 50 L101 49"))
    val lenses = pair("M57 52 C50 46, 38 45, 26.5 43.5 C28 50, 29 56, 31.5 62 C34.5 70, 46 73, 53.5 68.5 C58.5 65, 59.5 57, 57 52 Z")
    val bridge = svg("M56.5 53.5 Q60 50 63.5 53.5")
    val highlights = listOf(svg("M33 50 Q37 47.5 42 47.5"), svg("M78 47.5 Q83 47.5 87 50"))
    val gems = listOf(circle(28.5f, 45.5f, 1.9f), circle(91.5f, 45.5f, 1.9f))
    val sparkles = listOf(circle(32.8f, 46.6f, 1.1f), circle(87.2f, 46.6f, 1.1f))
}

private object Retro {
    val temples = listOf(svg("M29.5 50 L18.5 48.5"), svg("M90.5 50 L101.5 48.5"))
    val lenses =
        listOf(rect(29.5f, 45.5f, 29f, 25f, 7f), rect(61.5f, 45.5f, 29f, 25f, 7f)).map { shape ->
            shape to
                linearIn(
                    shape,
                    Offset(0f, 0f),
                    Offset(1f, 1f),
                    0f to Color(0xFF6B3514),
                    0.3f to Color(0xFFB8692C),
                    0.55f to Color(0xFF4A220C),
                    0.8f to Color(0xFFA45A22),
                    1f to Color(0xFF3D1B08),
                )
        }
    val bridge = svg("M57.5 53 Q60 49.5 62.5 53")
    val highlights = listOf(svg("M34 50.5 L41 50.5"), svg("M66 50.5 L73 50.5"))
    val rivets = listOf(circle(31f, 47.5f, 1.2f), circle(89f, 47.5f, 1.2f))
}

private object Monocle {
    val chain = svg("M86.5 69 C 94 80, 88 92, 74 97.5")
    val shortChain = svg("M90.5 58 C 97.5 58, 100.5 63, 100.5 70 L 100.5 78")
    val links = PathEffect.dashPathEffect(floatArrayOf(2.6f, 1.8f))
    val lens = circle(76f, 58f, 14.5f)
    val gold = goldIn(lens)
    val rim = circle(76f, 58f, 12f)
    val highlight = svg("M67 51 Q70 46.5 75 45.5")
    val stud = circle(87f, 68f, 1.8f)

    /** Where the short chain meets the lens: its side, so a pair alone reads as a monocle. */
    val sideStud = circle(90.5f, 58f, 1.8f)
}

private object Diamond {
    val temples = listOf(svg("M31.5 56.5 L19 51.5"), svg("M88.5 56.5 L101 51.5"))
    val lenses = pair("M44 43.5 L57.5 58 L44 72.5 L30.5 58 Z")
    val bridge = svg("M57.5 58 L62.5 58")
    val highlights = listOf(svg("M36 55.5 L41.5 49.5"), svg("M68 55.5 L73.5 49.5"))
}

private object Heart {
    val temples = listOf(svg("M30 51 L19 48.5"), svg("M90 51 L101 48.5"))
    val lenses =
        pair(
            "M44 71 C38 66.5 29.5 60.5 29.5 52.8 C29.5 48 33 45 37 45 C40.3 45 42.6 47 44 49.6 " +
                "C45.4 47 47.7 45 51 45 C55 45 58.5 48 58.5 52.8 C58.5 60.5 50 66.5 44 71 Z",
        )
    val bridge = svg("M57.5 52.5 Q60 50 62.5 52.5")
    val highlights = listOf(svg("M33.5 51.5 Q34.5 48.5 37.5 48.2"), svg("M65.5 51.5 Q66.5 48.5 69.5 48.2"))
}

private object Shutter {
    val temples = listOf(svg("M30 51 L19 49"), svg("M90 51 L101 49"))
    val lenses = listOf(rect(29.5f, 46.5f, 29f, 23f, 4.5f), rect(61.5f, 46.5f, 29f, 23f, 4.5f))
    val slats = listOf(52, 56, 60, 64).map { svg("M31 $it L57 $it M63 $it L89 $it") }
    val bridge = svg("M57.5 54 Q60 51 62.5 54")
    val highlights = listOf(svg("M33.5 49.4 L39 49.4"), svg("M65.5 49.4 L71 49.4"))
}

private object HalfMoon {
    val temples = listOf(svg("M31 59.5 L19 54"), svg("M89 59.5 L101 54"))
    val lenses = pair("M30.5 59.5 L57.5 59.5 A13.5 12.5 0 0 1 30.5 59.5 Z")
    val bridge = svg("M57.5 59.5 Q60 56.5 62.5 59.5")
    val highlights = listOf(svg("M35.5 63 Q37.5 67 41.5 68"), svg("M67.5 63 Q69.5 67 73.5 68"))
}

private object Goggles {
    val straps = listOf(svg("M30 57 L16.5 55"), svg("M90 57 L103.5 55"))
    val bridge = rect(56f, 52f, 8f, 11f)
    val lenses = listOf(circle(44f, 58f, 14f), circle(76f, 58f, 14f))
    val rims = listOf(circle(44f, 58f, 11f), circle(76f, 58f, 11f))
    val highlights = listOf(svg("M36.5 52.5 Q39 49.5 43 49"), svg("M68.5 52.5 Q71 49.5 75 49"))
}

private object Hexagon {
    val temples = listOf(svg("M30.5 56.5 L19 51.5"), svg("M89.5 56.5 L101 51.5"))
    val lenses = pair("M29.5 58 L36.75 45.4 L51.25 45.4 L58.5 58 L51.25 70.6 L36.75 70.6 Z")
    val bridge = svg("M58.5 58 L61.5 58")
    val highlights = listOf(svg("M34.5 55.5 L38.5 48.8"), svg("M66.5 55.5 L70.5 48.8"))
}

private object FlipUp {
    val temples = listOf(svg("M31 55 L19 51"), svg("M89 55 L101 51"))
    val hinges =
        listOf(svg("M37.5 44.5 L36.5 40.5"), svg("M50.5 44.5 L51.5 40.5"), svg("M69.5 44.5 L68.5 40.5"), svg("M82.5 44.5 L83.5 40.5"))
    val shades = listOf(ellipse(44f, 36.5f, 14f, 5f), ellipse(76f, 36.5f, 14f, 5f))
    val lenses = listOf(circle(44f, 58f, 13.5f), circle(76f, 58f, 13.5f))
    val bridge = svg("M57.5 56.5 Q60 53 62.5 56.5")
    val highlights = listOf(svg("M35.5 51 Q38 47.5 42.5 46.8"), svg("M67.5 51 Q70 47.5 74.5 46.8"))
    val shadeGlints = listOf(svg("M36 34.5 L42 33.6"), svg("M68 34.5 L74 33.6"))
}

private fun goldIn(shape: Path): Brush =
    linearIn(
        shape,
        Offset(0f, 0f),
        Offset(0f, 1f),
        0f to Color(0xFFFFE7A3),
        0.5f to Color(0xFFF2B53C),
        1f to Color(0xFFB87412),
    )

private fun sparkAt(
    x: Float,
    y: Float,
    size: Float,
): Path =
    svg("M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z").apply {
        transform(
            Matrix().apply {
                translate(x, y)
                scale(size / SPARK_BOX, size / SPARK_BOX)
            },
        )
    }

/** The ink frames' color on the buddy's face. */
internal val GlassesInk = Color(0xFF221B52)

private val GlassesBoxSize = Size(90f, 50f)

/**
 * The middle of what a pair draws alone: main's `GLASSES_MIDDLE`. The monocle's lens and chain sit
 * right of the eyes, the flip-up's raised shades above them, the half-moon's lenses below.
 */
private val BuddyGlasses.inkMiddle: Offset
    get() =
        when (this) {
            BuddyGlasses.Aviator -> Offset(60f, 59f)
            BuddyGlasses.CatEye, BuddyGlasses.Star -> Offset(60f, 57f)
            BuddyGlasses.FlipUp -> Offset(60f, 51.7f)
            BuddyGlasses.HalfMoon -> Offset(60f, 63.1f)
            BuddyGlasses.Monocle -> Offset(80f, 60.3f)
            else -> Offset(60f, 58f)
        }
private const val DARK_SURFACE = 0.5f
private const val SPARK_BOX = 24f

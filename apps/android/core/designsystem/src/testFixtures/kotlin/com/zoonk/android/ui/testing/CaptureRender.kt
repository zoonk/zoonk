package com.zoonk.android.ui.testing

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.os.Build
import android.view.Gravity
import android.view.View
import android.view.Window
import android.view.WindowManager
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.SemanticsNodeInteractionsProvider
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.window.DialogWindowProvider
import androidx.core.graphics.createBitmap
import com.zoonk.android.ui.components.LoadFailed
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.roundToInt

fun SemanticsNodeInteraction.tapForRender() = performSemanticsAction(SemanticsActions.OnClick)

/**
 * The node as it's drawn now. Compose skips its pre-capture redraw on Robolectric, and SDK 37 PixelCopy
 * reads the window surface, which the RenderThread updates on its own after a draw. So this redraws and
 * waits for that frame to be committed, as Compose's redraw does on a device, before copying it.
 * https://android.googlesource.com/platform/frameworks/support/+/bcef06da086866f7389fdb8e8d5a80cff2ea2808
 *
 * It fails on a picture of a load failure, unless [showsFailure] says that failure is what it renders.
 */
fun SemanticsNodeInteraction.captureRender(
    scenario: String? = null,
    anchors: Map<String, SemanticsMatcher> = emptyMap(),
    showsFailure: Boolean = false,
): ImageBitmap {
    if (LayoutCapture.enabled) RenderWatchdog.rendered()
    val view = (fetchSemanticsNode().root as ViewRootForTest).view
    val committed = view.commitRenderFrame { fetchSemanticsNode() }
    val dialog = if (committed) view.dialogWindow()?.dialogWindowPicture(this) else null
    if (!showsFailure) checkLoaded(listOf(fetchSemanticsNode()))
    return (dialog ?: captureToImage()).withLayout(this, view, scenario, anchors)
}

/** The entire screen, including a sheet or popup drawn in another Compose root. */
fun SemanticsNodeInteractionsProvider.captureScreenRender(
    scenario: String? = null,
    showsFailure: Boolean = false,
): ImageBitmap {
    if (LayoutCapture.enabled) RenderWatchdog.rendered()
    val roots = onAllNodes(isRoot())
    val nodes = roots.fetchSemanticsNodes()
    if (!showsFailure) checkLoaded(nodes)
    val drawn = nodes.withIndex().filter { !it.value.boundsInWindow.isEmpty }
    if (drawn.size == 1) return roots[drawn.single().index].captureRender(scenario, showsFailure = true)
    if (drawn.isEmpty()) return onRoot().captureRender(scenario, showsFailure = true)

    val views = drawn.map { (it.value.root as ViewRootForTest).view }
    val dialogs =
        views
            .mapNotNull { view ->
                if (view.commitRenderFrame { roots.fetchSemanticsNodes() }) view.dialogWindow() else null
            }.distinct()
    val background = views.first()
    val node = roots[drawn.first().index]
    val image = node.captureMisplacedDialogs(background, dialogs) ?: onRoot().captureToImage()
    return image.withLayout(node, background, scenario, emptyMap())
}

/** Robolectric draws floating dialogs at their decor views' reported origin of (0, 0). */
private fun SemanticsNodeInteraction.captureMisplacedDialogs(
    background: View,
    dialogs: List<Window>,
): ImageBitmap? {
    if (dialogs.isEmpty()) return null

    val frame = android.graphics.Rect()
    background.getWindowVisibleDisplayFrame(frame)
    val positions = dialogs.map { window -> window to window.positionIn(frame, background.layoutDirection) }
    val origin = IntArray(2)
    if (positions.all { (window, position) ->
            window.decorView.getLocationOnScreen(origin)
            abs(origin[0] - position.left) <= 1 && abs(origin[1] - position.top) <= 1
        }
    ) {
        return null
    }

    val picture = captureToImage().asAndroidBitmap().copy(Bitmap.Config.ARGB_8888, true)
    val canvas = Canvas(picture)

    positions.forEach { (window, position) ->
        val layout = window.attributes
        if (layout.flags and WindowManager.LayoutParams.FLAG_DIM_BEHIND != 0) {
            canvas.drawColor(Color.argb((layout.dimAmount * 255).roundToInt(), 0, 0, 0))
        }
        canvas.drawBitmap(
            window.drawPicture(),
            (position.left - frame.left).toFloat(),
            (position.top - frame.top).toFloat(),
            null,
        )
    }

    return picture.asImageBitmap()
}

private fun Window.positionIn(
    frame: android.graphics.Rect,
    direction: Int,
): android.graphics.Rect =
    android.graphics.Rect().also { position ->
        val layout = attributes
        Gravity.apply(layout.gravity, decorView.width, decorView.height, frame, layout.x, layout.y, position, direction)
    }

private fun View.commitRenderFrame(waitForIdle: () -> Unit): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || !isHardwareAccelerated) {
        postInvalidate()
        return false
    }

    val committed = AtomicBoolean(false)
    viewTreeObserver.registerFrameCommitCallback { committed.set(true) }
    postInvalidate()
    val deadline = System.nanoTime() + COMMIT_TIMEOUT_NANOS
    while (!committed.get()) {
        check(System.nanoTime() < deadline) { "The frame to capture was never committed" }
        Thread.sleep(1)
        // Waits for the UI to idle, which runs the redraw and the commit callback the RenderThread posts.
        waitForIdle()
    }
    return true
}

/**
 * A dialog's own picture, cropped to the node: its window's root drawn on its own. Robolectric's PixelCopy of a dialog's
 * window returns the page behind it at the dialog's bounds, so a dialog render would show the page. A dialog that fills
 * the window measures a pixel taller than it there, so the node is cut to what its window shows.
 */
private fun Window.dialogWindowPicture(node: SemanticsNodeInteraction): ImageBitmap {
    val window = drawPicture()
    val shown = node.fetchSemanticsNode().boundsInWindow.intersect(Rect(0f, 0f, window.width.toFloat(), window.height.toFloat()))
    return Bitmap
        .createBitmap(
            window,
            shown.left.roundToInt(),
            shown.top.roundToInt(),
            shown.width.roundToInt(),
            shown.height.roundToInt(),
        ).asImageBitmap()
}

/** A fake answer that no longer decodes, or a request the render forgot to fake, draws a load failure instead of the screen. */
private fun checkLoaded(nodes: List<SemanticsNode>) {
    check(nodes.flatMap { it.withDescendants() }.none { LoadFailed in it.config }) {
        "The render shows a load failure instead of its screen: fix the fake data it loads, " +
            "or pass showsFailure = true when the failure is what it renders."
    }
}

private fun SemanticsNode.withDescendants(): List<SemanticsNode> = listOf(this) + children.flatMap { it.withDescendants() }

private fun View.dialogWindow(): Window? =
    generateSequence(this as View?) { it.parent as? View }.firstNotNullOfOrNull { (it as? DialogWindowProvider)?.window }

private fun Window.drawPicture(): Bitmap = createBitmap(decorView.width, decorView.height).also { decorView.draw(Canvas(it)) }

/** With `-Pzoonk.shots`, the layout of the frame just copied, which [writeRender] writes beside the picture. */
private fun ImageBitmap.withLayout(
    node: SemanticsNodeInteraction,
    view: View,
    scenario: String?,
    anchors: Map<String, SemanticsMatcher>,
): ImageBitmap {
    if (LayoutCapture.enabled) {
        RenderWatchdog.rendered()
        val bitmap = asAndroidBitmap()
        LayoutCapture.remember(bitmap, LayoutCapture.read(node.fetchSemanticsNode(), view, bitmap, scenario, anchors))
    }
    return this
}

private const val COMMIT_TIMEOUT_NANOS = 2_000_000_000L

package com.zoonk.android.ui.testing

import android.content.res.Configuration
import android.graphics.Bitmap
import android.view.View
import android.view.WindowManager
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.isSpecified
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.LayoutInfo
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.ResolvedTextDirection
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.core.graphics.get
import com.zoonk.android.ui.components.DrawnDescriptionsKey
import com.zoonk.android.ui.components.EditorScrollKey
import com.zoonk.android.ui.components.FoldedPassageKey
import com.zoonk.android.ui.components.LayoutAppFrameKey
import com.zoonk.android.ui.components.LayoutHoldsKey
import com.zoonk.android.ui.components.LayoutNoWordsKey
import com.zoonk.android.ui.components.LayoutPageMarginKey
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.LayoutPartKey
import com.zoonk.android.ui.components.LayoutScrollSignKey
import com.zoonk.android.ui.components.LayoutTargetKey
import com.zoonk.android.ui.components.ReservedRoomKey
import com.zoonk.android.ui.theme.Geist
import com.zoonk.android.ui.theme.GeistMono
import java.io.File
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.Collections
import java.util.Locale
import java.util.WeakHashMap
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * The alignment report's capture of one render: the shared pieces' parts, named by
 * [LayoutPart], read from the unmerged semantics tree in the frame [captureRender] copied. Units are dp,
 * from the picture's top start. What the tree doesn't give is written "not measured", never estimated:
 * a text whose own semantics were cleared has no text layout, and lazy rows that weren't
 * composed aren't there.
 */
internal object LayoutCapture {
    private val captures = Collections.synchronizedMap(WeakHashMap<Bitmap, String>())

    val enabled: Boolean get() = rendering && !drawOnly

    /** The renders run with `-Pzoonk.shots`, even when `-Pzoonk.drawOnly` keeps them from writing anything. */
    val rendering: Boolean get() = System.getProperty("zoonk.shots").orEmpty().isNotEmpty()

    val drawOnly: Boolean get() = System.getProperty("zoonk.drawOnly") == "true"

    fun remember(
        bitmap: Bitmap,
        capture: Json.Raw,
    ) {
        captures[bitmap] = capture.json
    }

    fun of(bitmap: Bitmap): String? = captures[bitmap]

    /** A record for a picture whose layout wasn't read, and why. */
    fun notMeasured(reason: String): String =
        Json
            .obj(
                "version" to 1,
                "platform" to "android",
                "screen" to testName(),
                "elements" to NOT_MEASURED,
                "reason" to reason,
            ).json

    fun read(
        captured: SemanticsNode,
        view: View,
        bitmap: Bitmap,
        scenario: String?,
        anchors: Map<String, SemanticsMatcher>,
    ): Json.Raw {
        val owner = requireNotNull(captured.root) { "The captured node has no root" }
        val top = owner.semanticsOwner.unmergedRootSemanticsNode.find(captured.id) ?: captured
        val density = owner.density.density
        val origin = top.positionInRoot
        val reader = Reader(density, origin.x, origin.y, bitmap, surface(view), view.resources)
        reader.elements(top, anchors)
        val config = view.resources.configuration
        return Json.obj(
            "version" to 2,
            "measuredRules" to PAGE_RULES,
            "platform" to "android",
            // A screen drawn inside AppShell is the app's; its content alone, or a dialog's window, isn't.
            "frame" to if (top.drawsAppFrame()) "app" else "content",
            "scenario" to (scenario ?: NOT_DECLARED),
            "screen" to testName(),
            "configuration" to configuration(config, bitmap, density),
            "unit" to "dp",
            "scale" to density,
            "activeSurface" to surface(view),
            "elements" to reader.json(),
        )
    }

    private fun configuration(
        config: Configuration,
        bitmap: Bitmap,
        density: Float,
    ) = Json.obj(
        "size" to if (config.smallestScreenWidthDp >= TABLET_WIDTH) "tablet" else "phone",
        "width" to bitmap.width / density,
        "height" to bitmap.height / density,
        "pointer" to "touch",
        "locale" to config.locales[0].toLanguageTag(),
        "textScale" to config.fontScale,
        // Only the configuration's night mode: a test that passes its theme a scheme of its own isn't seen.
        "scheme" to if (config.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES) "dark" else "light",
    )

    private fun SemanticsNode.drawsAppFrame(): Boolean = config.contains(LayoutAppFrameKey) || children.any { it.drawsAppFrame() }

    /** A dialog's or a sheet's window is its own surface for the one-filled-action check. */
    private fun surface(view: View): String {
        val type = (view.rootView.layoutParams as? WindowManager.LayoutParams)?.type
        return if (type == null || type == WindowManager.LayoutParams.TYPE_BASE_APPLICATION) "page" else "dialog"
    }

    /** The test that captured, for the capture's `screen`: the outermost frame in the app's own test classes. */
    private fun testName(): String =
        Thread
            .currentThread()
            .stackTrace
            .lastOrNull { frame -> frame.className.startsWith("com.zoonk.") && "\$" !in frame.className }
            ?.let { "${it.className.substringAfterLast('.')}.${it.methodName}" }
            ?: "unknown"

    private class Reader(
        val density: Float,
        val originX: Float,
        val originY: Float,
        val bitmap: Bitmap,
        val surface: String,
        val resources: android.content.res.Resources,
    ) {
        private val written = mutableListOf<Element>()
        private val hidden = mutableListOf<Map<String, Any?>>()
        val anchorElements = mutableListOf<Map<String, Any?>>()

        fun elements(
            top: SemanticsNode,
            anchors: Map<String, SemanticsMatcher>,
        ) {
            if (generateSequence(top) { it.parent }.any { it.config.contains(ReservedRoomKey) }) return
            walk(top, group = null, row = null, holder = null)
            stackGroups()
            captureAnchors(top, anchors)
        }

        private val pageElements = mutableListOf<Map<String, Any?>>()

        fun json(): List<Map<String, Any?>> = written.map { it.json() } + hidden + anchorElements + pageElements

        private fun SemanticsNode.visibleChildren(): List<SemanticsNode> = children.filterNot { it.config.contains(ReservedRoomKey) }

        private fun pageNode(node: SemanticsNode) {
            fun record(part: String): MutableMap<String, Any?> =
                linkedMapOf(
                    "id" to "page.${node.id}.$part",
                    "piece" to "page",
                    "part" to part,
                    "group" to null,
                    "row" to null,
                    "bounds" to bounds(node),
                    "ink" to null,
                    "surface" to surface,
                )
            val ancestors = generateSequence(node) { it.parent }.toList()
            val scrolling =
                ancestors.any {
                    it.config.contains(SemanticsProperties.HorizontalScrollAxisRange) ||
                        it.config.contains(SemanticsProperties.VerticalScrollAxisRange)
                }
            val control = node.config.getOrNull(SemanticsProperties.Role)
            val action = node.config.getOrNull(LayoutPartKey)?.part == LayoutPart.Part.Action
            if (action || control == Role.Button || node.config.contains(SemanticsActions.SetText)) {
                pageElements +=
                    record("control").apply {
                        put("variant", if (node.config.contains(SemanticsActions.SetText)) "field" else "button")
                        put("name", text(node))
                        put("controlParent", "controls.${node.layoutInfo.parentInfo?.hashCode()}")
                    }
            }
            if ((action || control == Role.Button || node.config.contains(SemanticsActions.SetText)) && !scrolling && isClipped(node) &&
                (node.config.getOrNull(LayoutPartKey)?.variant != LayoutPart.Variant.Ghost || contentClipped(node))
            ) {
                val shown = node.boundsInRoot
                val at = node.positionInRoot
                pageElements +=
                    record("cut").apply {
                        put(
                            "overflow",
                            listOf(
                                maxOf(shown.left - at.x, at.x + node.size.width - shown.right, 0f) / density,
                                maxOf(shown.top - at.y, at.y + node.size.height - shown.bottom, 0f) / density,
                            ),
                        )
                        put("name", "control's visible box")
                        put("text", text(node))
                    }
            }
            val scroll = node.config.getOrNull(SemanticsProperties.HorizontalScrollAxisRange)
            val paged = node.config.contains(SemanticsActions.PageLeft) || node.config.contains(SemanticsActions.PageRight)
            if (scroll != null && scroll.maxValue() > 0 && !paged && node.config.getOrNull(LayoutScrollSignKey) != true) {
                pageElements +=
                    record("cut").apply {
                        put("overflow", listOf(scroll.maxValue() / density, 0f))
                        put("reason", "horizontal scroll has no kit scroll sign")
                        put("name", "horizontal scroller")
                    }
            }
            val layout = textLayout(node) ?: return
            val clamped = layout.layoutInput.maxLines < Int.MAX_VALUE || (0 until layout.lineCount).any { layout.isLineEllipsized(it) }
            if (!scrolling && !clamped && layout.layoutInput.text.isNotEmpty() && !linesShown(node, layout)) {
                val shown = node.boundsInRoot
                val at = node.positionInRoot
                val shift = alignmentShift(layout)
                val across =
                    (0 until layout.lineCount).maxOfOrNull {
                        maxOf(shown.left - at.x - shift - layout.getLineLeft(it), at.x + shift + layout.getLineRight(it) - shown.right, 0f)
                    } ?: 0f
                val down = maxOf(shown.top - at.y, at.y + layout.getLineBottom(layout.lineCount - 1) - shown.bottom, 0f)
                val scrollHeight = node.config.getOrNull(EditorScrollKey)?.invoke() ?: 0
                val editor = scrollHeight in 1 until Int.MAX_VALUE && down <= scrollHeight + HALF_PIXEL && !isClipped(node)
                val folded = ancestors.any { it.config.getOrNull(FoldedPassageKey) == true && !isClipped(it) }
                if (across > HALF_PIXEL || layout.didOverflowWidth || !(editor || folded)) {
                    pageElements +=
                        record("cut").apply {
                            put("overflow", listOf(across / density, down / density))
                            put("text", layout.layoutInput.text.text)
                            put("name", "text's visible box")
                        }
                }
            }
            pageElements +=
                record("text").apply {
                    put("text", layout.layoutInput.text.text)
                    put("name", layout.layoutInput.text.text)
                    put(
                        "lineTexts",
                        (0 until layout.lineCount).map { line ->
                            layout.layoutInput.text.text
                                .substring(layout.getLineStart(line), layout.getLineEnd(line, visibleEnd = true))
                        },
                    )
                    if (layout.lineCount > 1) {
                        fun width(line: Int) = layout.getLineRight(line) - layout.getLineLeft(line)
                        val widest = (0 until layout.lineCount).maxOf(::width)
                        if (widest > 0f) put("lastLineShare", width(layout.lineCount - 1) / widest)
                        loneWordRoom(layout)?.let { put("loneWordRoom", it) }
                    }
                    val role =
                        when {
                            ancestors.any {
                                it.config.getOrNull(SemanticsProperties.Role) == Role.Button ||
                                    it.config.getOrNull(LayoutPartKey)?.part == LayoutPart.Part.Action
                            } -> {
                                "button"
                            }

                            ancestors.any { it.config.contains(SemanticsProperties.Heading) } -> {
                                "title"
                            }

                            else -> {
                                when (ancestors.firstNotNullOfOrNull { it.config.getOrNull(LayoutPartKey) }?.part) {
                                    LayoutPart.Part.Label -> "label"
                                    LayoutPart.Part.Value -> "facts"
                                    else -> null
                                }
                            }
                        }
                    role?.let { put("textRole", it) }
                    put("align", align(layout))
                    putAll(textColumn(node, layout, ancestors))
                }
        }

        /**
         * The sides on which the kit's sideways strip around a text fades past the column, the sides it continues to: what's
         * under the fade is the strip's sign, not words off the column.
         */
        private fun fades(ancestors: List<SemanticsNode>): Pair<Boolean, Boolean> {
            if (ancestors.none { it.config.getOrNull(LayoutScrollSignKey) == true }) return false to false
            val strip = ancestors.firstOrNull { it.config.contains(SemanticsProperties.HorizontalScrollAxisRange) } ?: return false to false
            val range = strip.config[SemanticsProperties.HorizontalScrollAxisRange]
            val back = range.value() > 0f
            val more = range.value() < range.maxValue()
            val toStart = if (range.reverseScrolling) more else back
            val toEnd = if (range.reverseScrolling) back else more
            return if (strip.layoutInfo.layoutDirection == LayoutDirection.Rtl) toEnd to toStart else toStart to toEnd
        }

        /**
         * A page text's column, the room of the page around it ([LayoutPageMarginKey]) less its margin, and the letters it laid out
         * as far as they show, which the alignment check keeps inside it. A text on no page (a dialog, a piece alone) isn't judged.
         */
        private fun textColumn(
            node: SemanticsNode,
            layout: TextLayoutResult,
            ancestors: List<SemanticsNode>,
        ): Map<String, Any?> {
            val page = ancestors.firstOrNull { it.config.contains(LayoutPageMarginKey) }
            if (page == null || layout.lineCount == 0) return emptyMap()
            val margin = page.config[LayoutPageMarginKey].value
            val (x, _, width) = bounds(page)
            val column = listOf(x + margin, x + width - margin)
            val at = node.positionInRoot.x + alignmentShift(layout)
            val lines = 0 until layout.lineCount
            val shown = node.boundsInRoot
            val (fadesLeft, fadesRight) = fades(ancestors)
            val shownLeft = if (fadesLeft) maxOf(shown.left, originX + column[0] * density) else shown.left
            val shownRight = if (fadesRight) minOf(shown.right, originX + column[1] * density) else shown.right
            val left = maxOf(at + lines.minOf(layout::getLineLeft), shownLeft)
            val right = minOf(at + lines.maxOf(layout::getLineRight), shownRight)
            if (right <= left) return emptyMap()
            val (_, y, _, height) = bounds(node)
            return mapOf(
                "column" to column,
                "ink" to listOf((left - originX) / density, y, (right - left) / density, height),
            )
        }

        /** Holders (`layoutHolds()`) whose row is already written: one row holds what its holder opens. */
        private val heldBy = mutableSetOf<Int>()

        private fun walk(
            node: SemanticsNode,
            group: Element?,
            row: Element?,
            holder: SemanticsNode?,
        ) {
            pageNode(node)
            val unread =
                node.config.isClearingSemantics && node.visibleChildren().isEmpty() && textLayout(node) == null && !drawsNoWords(node)
            // Only a main action's fill counts toward one filled action per surface, so other buttons aren't written.
            val part =
                node.config.getOrNull(LayoutPartKey)?.takeUnless {
                    it.part == LayoutPart.Part.Action &&
                        it.variant != LayoutPart.Variant.Filled
                }
            if (part == null && unread) {
                hidden +=
                    mapOf(
                        "id" to "h${hidden.size}",
                        "part" to "unmeasured",
                        "group" to group?.id,
                        "row" to row?.id,
                        "bounds" to bounds(node),
                        "reason" to CLEARED,
                    )
                return
            }
            var nextGroup = group
            var nextRow = row
            var nextHolder = if (node.config.contains(LayoutHoldsKey)) node else holder
            if (part != null) {
                val element = Element("e${written.size}", part, node, group, row)
                written += element
                when (part.part) {
                    LayoutPart.Part.Group -> {
                        nextGroup = element
                        nextRow = null
                        nextHolder = null
                    }

                    LayoutPart.Part.Row -> {
                        nextRow = element
                        if (nextHolder != null && heldBy.add(nextHolder.id)) element.held = nextHolder
                    }

                    else -> {}
                }
            }
            node.visibleChildren().forEach { walk(it, nextGroup, nextRow, nextHolder) }
        }

        /**
         * Rows no piece frames (a screen's own column of list rows) are grouped by the stack that holds them
         * directly, or through one wrapper such as a lazy list's item, and only while they touch (a hairline
         * between them at most): a heading or a gap starts another list. Its group says so (`"source": "stack"`).
         */
        private fun stackGroups() {
            val loose = written.filter { it.part.part == LayoutPart.Part.Row && it.group == null && it.node != null }
            val chains = loose.associateWith { row -> ancestors(row.node!!.layoutInfo).take(STACK_DEPTH) }
            val stacks =
                loose.groupBy { row ->
                    chains.getValue(row).firstOrNull { layout ->
                        loose.any { other -> other !== row && other.part.piece == row.part.piece && layout in chains.getValue(other) }
                    }
                }
            stacks.forEach { (stack, rows) ->
                if (stack == null) return@forEach
                rows
                    .sortedBy { bounds(it.node!!)[1] }
                    .fold(mutableListOf<MutableList<Element>>()) { lists, row ->
                        val previous = lists.lastOrNull()?.last()?.let { bounds(it.node!!) }
                        val top = bounds(row.node!!)[1]
                        if (previous != null &&
                            top - (previous[1] + previous[3]) <= ADJACENT
                        ) {
                            lists.last() += row
                        } else {
                            lists += mutableListOf(row)
                        }
                        lists
                    }.filter { it.size > 1 }
                    .forEach { list ->
                        val boxes = list.map { bounds(it.node!!) }
                        val left = boxes.minOf { it[0] }
                        val top = boxes.minOf { it[1] }
                        val group =
                            Element("e${written.size}", LayoutPart(list.first().part.piece, LayoutPart.Part.Group), null, null, null)
                        group.stack = listOf(left, top, boxes.maxOf { it[0] + it[2] } - left, boxes.maxOf { it[1] + it[3] } - top)
                        written += group
                        list.forEach { row ->
                            row.group = group
                            written.filter { it.row === row }.forEach { it.group = group }
                        }
                    }
            }
        }

        private fun ancestors(layout: LayoutInfo): List<LayoutInfo> = generateSequence(layout.parentInfo) { it.parentInfo }.toList()

        private fun captureAnchors(
            top: SemanticsNode,
            anchors: Map<String, SemanticsMatcher>,
        ) {
            anchors.forEach { (name, matcher) ->
                val nodes = mutableListOf<SemanticsNode>()

                fun visit(node: SemanticsNode) {
                    if (matcher.matches(node)) nodes += node
                    node.visibleChildren().forEach(::visit)
                }
                visit(top)
                val node = nodes.singleOrNull()
                val element = node?.let { found -> written.firstOrNull { it.node?.id == found.id } }
                when {
                    element != null -> {
                        element.anchor = name
                    }

                    node != null -> {
                        anchorElements +=
                            mapOf("id" to "a:$name", "part" to "anchor", "anchor" to name, "bounds" to bounds(node))
                    }

                    // Not composed (a lazy row off screen) or not one node: written so the pair says so, never as a place.
                    else -> {
                        anchorElements +=
                            mapOf("id" to "a:$name", "part" to "anchor", "anchor" to name, "bounds" to NOT_MEASURED, "found" to nodes.size)
                    }
                }
            }
        }

        private inner class Element(
            val id: String,
            val part: LayoutPart,
            val node: SemanticsNode?,
            var group: Element?,
            val row: Element?,
        ) {
            /** Partly hidden by what holds it (a scroll's edge, a bar over a list): its pixels aren't all its own. */
            private val clipped = node?.let { isClipped(it) } ?: false

            /**
             * A mark, end or action drawn at reduced alpha (disabled, it or what holds or fills it): its faint edge may
             * not reach the threshold. A row's or group's ink is its content, inside its box anyway.
             */
            private val dimmed =
                part.part != LayoutPart.Part.Row && part.part != LayoutPart.Part.Group && node?.let { isDimmed(it) } ?: false

            private fun pixelInk(box: List<Float>?): Any? =
                when {
                    clipped -> NOT_MEASURED
                    box == null -> null
                    dimmed -> edgeShown(ink(box, part.part == LayoutPart.Part.End), box)
                    else -> ink(box, part.part == LayoutPart.Part.End)
                }

            /** A stack group's frame: its rows' bounds together. */
            var stack: List<Float>? = null

            /** A row's holder (`layoutHolds()`): its frame reaches the end of the rows the row opens. */
            var held: SemanticsNode? = null
            var anchor: String? = null

            fun json(): Map<String, Any?> {
                val fields =
                    linkedMapOf<String, Any?>(
                        "id" to id,
                        "piece" to part.piece,
                        "part" to part.part.id,
                        "group" to group?.id,
                        "row" to row?.id,
                    )
                val box = node?.let { bounds(it) } ?: stack
                fields["bounds"] = held?.let { bounds(it) } ?: box
                when (part.part) {
                    LayoutPart.Part.Group -> {
                        groupFields(fields)
                    }

                    LayoutPart.Part.Row -> {
                        rowFields(fields, box)
                    }

                    LayoutPart.Part.Lead, LayoutPart.Part.Label, LayoutPart.Part.Note, LayoutPart.Part.Value -> {
                        textFields(fields)
                    }

                    LayoutPart.Part.Action -> {
                        fields["ink"] = pixelInk(box)
                        fields["variant"] = part.variant?.id
                        fields["surface"] = surface
                        node?.let { fields["text"] = text(it) }
                        node?.config?.getOrNull(LayoutTargetKey)?.let { fields["target"] = it }
                        // So the filled-action count can say a disabled one is disabled.
                        if (node?.config?.contains(SemanticsProperties.Disabled) == true) fields["disabled"] = true
                    }

                    else -> {
                        fields["ink"] = pixelInk(box)
                    }
                }
                if (clipped) fields["clipped"] = true
                if (stack != null) fields["source"] = "stack"
                anchor?.let { fields["anchor"] = it }
                return fields
            }

            private fun groupFields(fields: MutableMap<String, Any?>) {
                fields["ink"] = NOT_MEASURED
                val rows = written.filter { it.group === this && it.part.part == LayoutPart.Part.Row }
                // The end edge is on the left in a right-to-left layout.
                val rtl =
                    rows
                        .firstOrNull()
                        ?.node
                        ?.layoutInfo
                        ?.layoutDirection == LayoutDirection.Rtl
                val ends =
                    rows.mapNotNull { row ->
                        val inset = row.part.endInset?.value ?: return@mapNotNull null
                        val box = row.node?.let { bounds(it) } ?: return@mapNotNull null
                        if (rtl) box[0] + inset else box[0] + box[2] - inset
                    }
                fields["endEdge"] = (if (rtl) ends.maxOrNull() else ends.minOrNull()) ?: NOT_MEASURED
                fields["gap"] = part.gap?.value ?: NOT_MEASURED
                if (rtl) fields["direction"] = "rtl"
            }

            private fun rowFields(
                fields: MutableMap<String, Any?>,
                box: List<Float>?,
            ) {
                fields["ink"] = pixelInk(box)
                fields["margins"] = listOf(0, 0)
                // Where this row's end glyph, control or value ends; a row keeping an empty end slot declares the slot's start.
                val inset = part.endInset?.value
                val rtl = node?.layoutInfo?.layoutDirection == LayoutDirection.Rtl
                fields["endEdge"] =
                    if (inset != null && box != null) (if (rtl) box[0] + inset else box[0] + box[2] - inset) else NOT_MEASURED
                // Holding the rows it opens, its frame reaches past its own line: its middle is its own.
                if (held != null && box != null) fields["middle"] = box[1] + box[3] / 2
            }

            private fun textFields(fields: MutableMap<String, Any?>) {
                val node = node ?: return
                // Texts with words: an empty text (a value with nothing to say yet) draws no glyphs.
                val laidOutTexts = textNodes(node)
                val texts =
                    laidOutTexts.mapNotNull { text ->
                        textLayout(text)?.takeIf { it.layoutInput.text.isNotEmpty() }?.let {
                            text to
                                it
                        }
                    }
                fields["text"] = text(node)
                if (laidOutTexts.isEmpty() && drawsNoWords(node)) {
                    fields["ink"] = pixelInk(bounds(node))
                    return
                }
                val (text, layout) =
                    texts.firstOrNull() ?: run {
                        fields["ink"] = pixelInk(bounds(node))
                        // The shape takes no "not measured" line count: an unknown one is left out.
                        listOf("baseline", "capTop", "capBottom", "type").forEach { fields[it] = NOT_MEASURED }
                        // Zero only when it's known: texts laid out with no words. Semantics that hide a text's layout
                        // (clearAndSetSemantics) leave the count unknown.
                        fields["texts"] = drawnDescriptions(node) ?: if (laidOutTexts.isEmpty()) NOT_MEASURED else 0
                        return
                    }
                val lines = texts.map { (each, result) -> lineBox(each, result) }
                val left = lines.minOf { it[0] }
                val top = lines.minOf { it[1] }
                val laidOut = listOf(left, top, lines.maxOf { it[0] + it[2] } - left, lines.maxOf { it[1] + it[3] } - top)
                // Where the paragraph's lines are laid out: real layout, whether or not anyone can see them.
                fields["lineBounds"] = laidOut
                // Ink only once the lines are seen: no line past what shows of its text's box, and the picture
                // shows each line in the text's own color (what covers it, varied or not, is no evidence).
                val textClipped = texts.any { (each, result) -> !linesShown(each, result) }
                if (textClipped) fields["clipped"] = true
                val seen = !textClipped && texts.all { (each, result) -> drawnInItsColor(each, result) }
                fields["ink"] = if (seen) laidOut else NOT_MEASURED
                val y =
                    (
                        text.layoutInfo.coordinates
                            .positionInRoot()
                            .y - originY
                    ) / density
                val baseline = y + layout.firstBaseline / density
                fields["baseline"] = baseline
                val capHeight = capHeight(layout)
                val face = if (capHeight == null) ideographicFace(layout) else null
                when {
                    capHeight != null -> {
                        fields["capTop"] = baseline - capHeight
                        fields["capBottom"] = baseline
                        fields["textBox"] = "capitals"
                    }

                    face != null -> {
                        fields["capTop"] = baseline + face.first
                        fields["capBottom"] = baseline + face.second
                        fields["textBox"] = "ideographic face"
                    }

                    else -> {
                        fields["capTop"] = NOT_MEASURED
                        fields["capBottom"] = NOT_MEASURED
                    }
                }
                // Every line the part's words take, when it stacks more than one text; texts side by side share theirs.
                fields["lines"] =
                    texts
                        .flatMap { (each, result) ->
                            val top =
                                each.layoutInfo.coordinates
                                    .positionInRoot()
                                    .y
                            (0 until result.lineCount).map { ((top + result.getLineTop(it)) / density).roundToInt() }
                        }.distinct()
                        .size
                fields["type"] = type(layout)
                // How many texts the part holds: a row's descriptions count one each toward E5's lines, as the row drew them.
                fields["texts"] = drawnDescriptions(node) ?: texts.size
            }
        }

        private fun loneWordRoom(layout: TextLayoutResult): Boolean? {
            val input = layout.layoutInput
            val last = layout.lineCount - 1
            val gap = input.text.text.lastIndexOf(' ')
            if (gap < 1 || layout.getLineStart(last) != gap + 1 || input.placeholders.isNotEmpty()) return null
            val start = input.text.text.lastIndexOf(' ', gap - 1) + 1
            if (start <= layout.getLineStart(last - 1)) return null
            val pair = input.text.subSequence(start, input.text.length)
            val measurer =
                TextMeasurer(input.fontFamilyResolver, input.defaultLocaleList, input.density, input.layoutDirection, cacheSize = 0)
            return measurer.measure(pair, input.style, softWrap = false).size.width <= input.constraints.maxWidth
        }

        /**
         * A text's paragraph can be laid out at the width it was offered while the text takes less: its lines'
         * positions are the paragraph's, and an end-aligned or centered line is drawn that much further in.
         */
        private fun alignmentShift(layout: TextLayoutResult): Float {
            val extra = layout.size.width - layout.multiParagraph.width
            // Start and end follow the paragraph's own direction: English in a right-to-left layout still starts on the left.
            val rtl = layout.multiParagraph.getParagraphDirection(0) == ResolvedTextDirection.Rtl
            return when (layout.layoutInput.style.textAlign) {
                TextAlign.Center -> extra / 2
                TextAlign.Right -> extra
                TextAlign.End -> if (rtl) 0f else extra
                TextAlign.Left -> 0f
                else -> if (rtl) extra else 0f
            }
        }

        private fun align(layout: TextLayoutResult): String {
            val rtl = layout.multiParagraph.getParagraphDirection(0) == ResolvedTextDirection.Rtl
            return when (layout.layoutInput.style.textAlign) {
                TextAlign.Center -> "center"
                TextAlign.Justify -> "justify"
                TextAlign.End -> "end"
                TextAlign.Right -> if (rtl) "start" else "end"
                TextAlign.Left -> if (rtl) "end" else "start"
                else -> "start"
            }
        }

        /** A text's glyphs' line boxes, from its first line's top to its last line's bottom. */
        private fun lineBox(
            text: SemanticsNode,
            layout: TextLayoutResult,
        ): List<Float> {
            val origin = text.layoutInfo.coordinates.positionInRoot()
            val x = (origin.x - originX + alignmentShift(layout)) / density
            val y = (origin.y - originY) / density
            val last = layout.lineCount - 1
            val left = (0..last).minOf { layout.getLineLeft(it) } / density
            val right = (0..last).maxOf { layout.getLineRight(it) } / density
            return listOf(
                x + left,
                y + layout.getLineTop(0) / density,
                right - left,
                (layout.getLineBottom(last) - layout.getLineTop(0)) / density,
            )
        }

        /** A row's descriptions as the row itself decided they're drawn, so the record and the row never differ. */
        private fun drawnDescriptions(node: SemanticsNode): Int? = node.config.getOrNull(DrawnDescriptionsKey)?.invoke()

        /** The part's own text, or the texts inside it, in order. */
        private fun drawsNoWords(node: SemanticsNode): Boolean {
            if (node.config.getOrNull(LayoutNoWordsKey) == true) return true
            val children = node.visibleChildren()
            return children.isNotEmpty() && children.all { drawsNoWords(it) }
        }

        private fun textNodes(node: SemanticsNode): List<SemanticsNode> =
            if (node.config.getOrNull(SemanticsActions.GetTextLayoutResult) != null) {
                listOf(node)
            } else {
                node.visibleChildren().flatMap { textNodes(it) }
            }

        private fun textLayout(node: SemanticsNode): TextLayoutResult? {
            val results = mutableListOf<TextLayoutResult>()
            val _ =
                node.config
                    .getOrNull(SemanticsActions.GetTextLayoutResult)
                    ?.action
                    ?.invoke(results)
            return results.firstOrNull()
        }

        private fun text(node: SemanticsNode): String {
            val words = mutableListOf<String>()

            fun visit(node: SemanticsNode) {
                node.config.getOrNull(SemanticsProperties.Text)?.forEach { words += it.text }
                node.visibleChildren().forEach(::visit)
            }
            visit(node)
            return words.joinToString(" ")
        }

        /**
         * For text in a script with no capitals (Han, kana, Hangul), the box its glyphs are drawn in. As on web,
         * take the union of several full-frame glyphs laid out through the text's typeface and fallback.
         * Return its top and bottom from the baseline, in dp; null for any other text.
         * A row's mark a dp off this box is a lead, not a fault: rows center their mark on the label's line box in
         * every script, and the JVM's fallback face isn't the one a device draws with.
         */
        private fun ideographicFace(layout: TextLayoutResult): Pair<Float, Float>? {
            val text = layout.layoutInput.text.text
            val hangul = text.any { Character.UnicodeScript.of(it.code) == Character.UnicodeScript.HANGUL }
            val ideographic =
                hangul ||
                    text.any {
                        val script = Character.UnicodeScript.of(it.code)
                        script == Character.UnicodeScript.HAN ||
                            script == Character.UnicodeScript.HIRAGANA ||
                            script == Character.UnicodeScript.KATAKANA
                    }
            if (!ideographic) return null
            val style = layout.layoutInput.style
            val typeface =
                layout.layoutInput.fontFamilyResolver
                    .resolve(style.fontFamily, style.fontWeight ?: FontWeight.Normal, style.fontStyle ?: FontStyle.Normal)
                    .value as? android.graphics.Typeface ?: return null
            val paint =
                android.graphics.Paint().apply {
                    this.typeface = typeface
                    textSize = with(layout.layoutInput.density) { style.fontSize.toPx() }
                }
            val glyphs = if (hangul) "국한활" else "国書鬱"
            val bounds = android.graphics.Rect()
            paint.getTextBounds(glyphs, 0, glyphs.length, bounds)
            if (bounds.height() <= 0) return null
            return bounds.top / density to bounds.bottom / density
        }

        /**
         * The font's own cap height (its `OS/2` table), for the two faces the app ships, when that face drew every
         * character: Japanese, Korean or Arabic in a Geist style is drawn by a system font whose capitals sit
         * elsewhere, so such text, mixed text included, isn't measured. Neither is text with a span in another family.
         */
        private fun capHeight(layout: TextLayoutResult): Float? {
            val style = layout.layoutInput.style
            val text = layout.layoutInput.text
            if (text.spanStyles.any { it.item.fontFamily != null && it.item.fontFamily != style.fontFamily }) return null
            if (!FontFiles.covers(style.fontFamily, text.text, resources)) return null
            val ratio = FontFiles.capRatio(style.fontFamily, resources) ?: return null
            val size = with(layout.layoutInput.density) { style.fontSize.toPx() }
            return ratio * size / density
        }

        private fun type(layout: TextLayoutResult): String {
            val style = layout.layoutInput.style
            val family =
                when (style.fontFamily) {
                    Geist -> "Geist"
                    GeistMono -> "GeistMono"
                    null -> "default"
                    else -> "other"
                }
            val lineHeight =
                style.lineHeight.value
                    .takeUnless { it.isNaN() }
                    ?.let(::decimals) ?: "auto"
            return "$family ${decimals(style.fontSize.value)} ${style.fontWeight?.weight ?: 400} $lineHeight"
        }

        /**
         * Every laid-out line of [layout], where it's drawn (its alignment included), lies inside what shows of
         * [text]'s box: nothing over or around the text cut it. A box cut only past its words cuts no line.
         */
        private fun linesShown(
            text: SemanticsNode,
            layout: TextLayoutResult,
        ): Boolean {
            val shown = text.boundsInRoot
            val origin = text.layoutInfo.coordinates.positionInRoot()
            val x = origin.x + alignmentShift(layout)
            return (0 until layout.lineCount).all { line ->
                x + layout.getLineLeft(line) >= shown.left - HALF_PIXEL &&
                    x + layout.getLineRight(line) <= shown.right + HALF_PIXEL &&
                    origin.y + layout.getLineTop(line) >= shown.top - HALF_PIXEL &&
                    origin.y + layout.getLineBottom(line) <= shown.bottom + HALF_PIXEL
            }
        }

        /**
         * Each of [layout]'s lines shows pixels of the text's own resolved colors (its style's and its spans'),
         * from near its start to near its end: words under a cover, partly or wholly, or the color of what's
         * behind them, aren't shown. A text drawn with a brush, or dimmed by its parent so no pixel is its
         * color, can't be shown this way.
         */
        private fun drawnInItsColor(
            text: SemanticsNode,
            layout: TextLayoutResult,
        ): Boolean {
            val style = layout.layoutInput.style
            if (style.brush != null || !style.color.isSpecified) return false
            val colors =
                listOf(style.color) +
                    layout.layoutInput.text.spanStyles
                        .map { it.item.color }
                        .filter { it.isSpecified }
            val origin = text.layoutInfo.coordinates.positionInRoot()
            val x = origin.x + alignmentShift(layout)
            val reach = with(layout.layoutInput.density) { style.fontSize.toPx() } * LINE_END_REACH
            return (0 until layout.lineCount).all { line ->
                val left = (x + layout.getLineLeft(line)).roundToInt().coerceAtLeast(0)
                val right = (x + layout.getLineRight(line)).roundToInt().coerceAtMost(bitmap.width)
                val top = (origin.y + layout.getLineTop(line)).roundToInt().coerceAtLeast(0)
                val bottom = (origin.y + layout.getLineBottom(line)).roundToInt().coerceAtMost(bitmap.height)
                // A line with no width (an empty one) has nothing to show; one the picture can't hold isn't shown.
                if (right - left < 1) return@all layout.getLineRight(line) <= layout.getLineLeft(line)
                if (bottom - top < 2) return@all false
                val width = right - left
                val pixels = IntArray(width * (bottom - top))
                bitmap.getPixels(pixels, 0, width, left, top, width, bottom - top)
                val edge = (0 until width).map { pixels[it] } + (0 until width).map { pixels[pixels.size - width + it] }
                val background =
                    edge
                        .groupingBy { it }
                        .eachCount()
                        .maxBy { it.value }
                        .key
                val expected = colors.map { it.compositeOver(Color(background)).toArgb() }
                if (!differs(expected.first(), background)) return@all false
                var first = Int.MAX_VALUE
                var last = -1
                pixels.forEachIndexed { index, color ->
                    if (expected.any { !differs(color, it) }) {
                        val px = index % width
                        if (px < first) first = px
                        if (px > last) last = px
                    }
                }
                last >= 0 && first <= reach && width - 1 - last <= reach
            }
        }

        /**
         * A dimmed part's ink is its edge only where it reaches its box's start and end: a pale border under the
         * threshold would otherwise give the letters' edge. Nothing found isn't "draws nothing" either.
         */
        private fun edgeShown(
            ink: Any?,
            box: List<Float>,
        ): Any? {
            val found = (ink as? List<*>)?.filterIsInstance<Float>()?.takeIf { it.size == 4 } ?: return NOT_MEASURED
            val reachesStart = abs(found[0] - box[0]) <= EDGE_SLACK
            val reachesEnd = abs(found[0] + found[2] - (box[0] + box[2])) <= EDGE_SLACK
            return if (reachesStart && reachesEnd) found else NOT_MEASURED
        }

        private fun isDimmed(node: SemanticsNode): Boolean {
            fun disabled(each: SemanticsNode) = each.config.contains(SemanticsProperties.Disabled)

            fun below(each: SemanticsNode): Boolean = each.visibleChildren().any { disabled(it) || below(it) }
            return disabled(node) || generateSequence(node.parent) { it.parent }.any(::disabled) || below(node)
        }

        private fun contentClipped(node: SemanticsNode): Boolean =
            node.visibleChildren().any { child ->
                val layout = textLayout(child)
                when {
                    layout != null -> !linesShown(child, layout)
                    child.visibleChildren().isEmpty() -> isClipped(child)
                    else -> contentClipped(child)
                }
            }

        private fun isClipped(node: SemanticsNode): Boolean {
            val shown = node.boundsInRoot
            val whole = node.positionInRoot
            return abs(shown.left - whole.x) > HALF_PIXEL ||
                abs(shown.top - whole.y) > HALF_PIXEL ||
                abs(shown.width - node.size.width) > HALF_PIXEL ||
                abs(shown.height - node.size.height) > HALF_PIXEL
        }

        fun bounds(node: SemanticsNode): List<Float> {
            val position = node.positionInRoot
            return listOf(
                (position.x - originX) / density,
                (position.y - originY) / density,
                node.size.width / density,
                node.size.height / density,
            )
        }

        /**
         * What is drawn inside a known box: the pixels that differ from the box's edge color. A box that
         * reaches past the picture, or draws nothing, has no ink.
         */
        private fun ink(
            box: List<Float>,
            end: Boolean,
        ): Any? {
            val area = Rect(box[0] * density, box[1] * density, (box[0] + box[2]) * density, (box[1] + box[3]) * density)
            val left = area.left.toInt().coerceAtLeast(0)
            val top = area.top.toInt().coerceAtLeast(0)
            val right = area.right.toInt().coerceAtMost(bitmap.width)
            val bottom = area.bottom.toInt().coerceAtMost(bitmap.height)
            if (right - left < 2 || bottom - top < 2) return NOT_MEASURED
            val width = right - left
            val pixels = IntArray(width * (bottom - top))
            bitmap.getPixels(pixels, 0, width, left, top, width, bottom - top)
            // A filled end can paint its entire box. Read the row beside it, not the fill behind its check mark.
            val edge =
                if (end && left > 0 && right < bitmap.width) {
                    (top until bottom).flatMap { y -> listOf(bitmap[left - 1, y], bitmap[right, y]) }
                } else {
                    (0 until width).map { pixels[it] } + (0 until width).map { pixels[pixels.size - width + it] }
                }
            val background =
                edge
                    .groupingBy { it }
                    .eachCount()
                    .maxBy { it.value }
                    .key
            var minX = Int.MAX_VALUE
            var minY = Int.MAX_VALUE
            var maxX = -1
            var maxY = -1
            pixels.forEachIndexed { index, color ->
                if (differs(color, background)) {
                    val px = index % width
                    val py = index / width
                    if (px < minX) minX = px
                    if (px > maxX) maxX = px
                    if (py < minY) minY = py
                    if (py > maxY) maxY = py
                }
            }
            if (maxX < 0) return null
            return listOf(
                (left + minX) / density,
                (top + minY) / density,
                (maxX - minX + 1) / density,
                (maxY - minY + 1) / density,
            )
        }

        private fun differs(
            a: Int,
            b: Int,
        ): Boolean = (0..3).any { shift -> abs((a shr (shift * 8) and 0xFF) - (b shr (shift * 8) and 0xFF)) > INK_THRESHOLD }
    }

    /** The app's two faces, read from their files: cap height per em (`OS/2`, `head`) and the characters they draw (`cmap`). */
    private object FontFiles {
        private class Face(
            val capRatio: Float?,
            val draws: (Int) -> Boolean,
        )

        private val faces = mutableMapOf<String, Face>()

        fun capRatio(
            family: FontFamily?,
            resources: android.content.res.Resources,
        ): Float? = face(family, resources)?.capRatio

        /** Whether [family]'s own file draws every character of [text], so no fallback font drew any of it. */
        fun covers(
            family: FontFamily?,
            text: String,
            resources: android.content.res.Resources,
        ): Boolean {
            val face = face(family, resources) ?: return false
            return text.codePoints().allMatch { it < ' '.code || face.draws(it) }
        }

        private fun face(
            family: FontFamily?,
            resources: android.content.res.Resources,
        ): Face? {
            val id =
                when (family) {
                    Geist -> "fonts/geist.ttf"
                    GeistMono -> "fonts/geist_mono.ttf"
                    else -> return null
                }
            return faces.getOrPut(id) { read(resources.assets.open(id).use { it.readBytes() }) }
        }

        private fun read(bytes: ByteArray): Face {
            val font = ByteBuffer.wrap(bytes)
            val tables = font.getShort(4).toInt()

            fun table(tag: String): Int? =
                (0 until tables).firstNotNullOfOrNull { index ->
                    val entry = 12 + index * 16
                    val found = String(bytes, entry, 4, Charsets.US_ASCII)
                    if (found == tag) font.getInt(entry + 8) else null
                }
            val head = table("head")
            val os2 = table("OS/2")
            val capRatio =
                if (head == null || os2 == null || font.getShort(os2).toInt() < 2) {
                    null
                } else {
                    font.getShort(os2 + 88).toFloat() / (font.getShort(head + 18).toInt() and 0xFFFF)
                }
            return Face(capRatio, table("cmap")?.let { characterMap(font, it) } ?: { false })
        }

        /** The Unicode subtable of a `cmap`: format 12 (every plane) when there is one, else format 4 (the first plane). */
        private fun characterMap(
            font: ByteBuffer,
            cmap: Int,
        ): ((Int) -> Boolean)? {
            val subtables =
                (0 until u16(font, cmap + 2)).map { index ->
                    val record = cmap + 4 + index * 8
                    cmap + font.getInt(record + 4)
                }
            subtables.firstOrNull { u16(font, it) == 12 }?.let { table ->
                val groups =
                    (0 until font.getInt(table + 12)).map { index ->
                        val group = table + 16 + index * 12
                        font.getInt(group).toLong()..font.getInt(group + 4).toLong()
                    }
                return { code -> groups.any { code.toLong() in it } }
            }
            val table = subtables.firstOrNull { u16(font, it) == 4 } ?: return null
            val segments = u16(font, table + 6) / 2
            val ends = table + 14
            val starts = ends + segments * 2 + 2
            val deltas = starts + segments * 2
            val offsets = deltas + segments * 2
            return { code ->
                (0 until segments).any { index ->
                    val start = u16(font, starts + index * 2)
                    val end = u16(font, ends + index * 2)
                    code in start..end && glyph(font, code, start, deltas + index * 2, offsets + index * 2) != 0
                }
            }
        }

        private fun glyph(
            font: ByteBuffer,
            code: Int,
            start: Int,
            delta: Int,
            offset: Int,
        ): Int {
            val rangeOffset = u16(font, offset)
            if (rangeOffset == 0) return (code + font.getShort(delta)) and 0xFFFF
            val found = u16(font, offset + rangeOffset + (code - start) * 2)
            return if (found == 0) 0 else (found + font.getShort(delta)) and 0xFFFF
        }

        private fun u16(
            font: ByteBuffer,
            at: Int,
        ) = font.getShort(at).toInt() and 0xFFFF
    }

    /** Why an area is written as unmeasured: the node's own layout semantics were cleared; its unmerged descendants can still be read. */
    private const val CLEARED = "clearAndSetSemantics removes the node's own text layout and control semantics"

    private val PAGE_RULES = listOf("centered-lines", "cut", "line-end", "lone-word", "one-height")

    /** How far up a list's stack can be from its rows: their parent, or the parent of a wrapper. */
    private const val STACK_DEPTH = 2

    /** The most two rows of one list are apart: the hairline between them. */
    private const val ADJACENT = 2f
    private const val HALF_PIXEL = 0.5f

    /** How far a dimmed part's ink may stop short of its box and still be its edge, in dp. */
    private const val EDGE_SLACK = 1f
    private const val NOT_DECLARED = "not declared"
    private const val INK_THRESHOLD = 24

    /** How far in from a line's end its first or last stroke may start: a glyph's side bearing, or a space. */
    private const val LINE_END_REACH = 0.35f
    private const val TABLET_WIDTH = 600

    private fun SemanticsNode.find(id: Int): SemanticsNode? {
        if (this.id == id) return this
        children.forEach { child -> child.find(id)?.let { return it } }
        return null
    }
}

/**
 * Writes a review picture and, when it came from [captureRender] while `-Pzoonk.shots` is set, its layout
 * capture beside it (`<name>.json`, which `pnpm verify:alignment` reads), with the picture's file and hash.
 */
fun writeRender(
    file: File,
    bitmap: Bitmap,
) {
    if (LayoutCapture.drawOnly) return
    file.parentFile?.mkdirs()
    if (LayoutCapture.enabled) {
        val written = "zoonk.render.written.${file.canonicalPath}"
        check(System.getProperties().putIfAbsent(written, "true") == null) { "Render already written in this test run: $file" }
    }
    file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    if (!LayoutCapture.enabled) return
    val sha = MessageDigest.getInstance("SHA-256").digest(file.readBytes()).joinToString("") { "%02x".format(Locale.ROOT, it) }
    val item =
        Json.obj(
            "file" to file.name,
            "sha256" to sha,
        )
    // A picture that isn't the frame captureRender copied (a copy, or several windows drawn together) says so.
    val capture = LayoutCapture.of(bitmap) ?: LayoutCapture.notMeasured(NOT_ONE_FRAME)
    // The capture is the shared report's capture file; `picture` names its PNG.
    File(file.parentFile, file.nameWithoutExtension + ".json").writeText("{\"picture\":${item.json},${capture.removePrefix("{")}\n")
}

/** Just enough JSON for the capture: maps, lists, strings, numbers, booleans and null. */
internal object Json {
    /** Text that is already JSON. */
    class Raw(
        val json: String,
    )

    fun obj(vararg fields: Pair<String, Any?>): Raw = Raw(write(linkedMapOf(*fields)))

    fun write(value: Any?): String =
        when (value) {
            null -> "null"
            is Raw -> value.json
            is String -> quote(value)
            is Boolean -> value.toString()
            is Float -> if (value.isNaN()) quote(NOT_MEASURED) else decimals(value)
            is Double -> write(value.toFloat())
            is Number -> value.toString()
            is Map<*, *> -> value.entries.joinToString(",", "{", "}") { (key, item) -> "${quote(key.toString())}:${write(item)}" }
            is List<*> -> value.joinToString(",", "[", "]") { write(it) }
            else -> quote(value.toString())
        }

    private fun quote(text: String): String =
        buildString {
            append('"')
            text.forEach { char ->
                when {
                    char == '"' -> append("\\\"")
                    char == '\\' -> append("\\\\")
                    char < ' ' -> append("\\u%04x".format(Locale.ROOT, char.code))
                    else -> append(char)
                }
            }
            append('"')
        }
}

/** Two decimals: a hundredth of a dp is finer than any device pixel. */
private fun decimals(value: Float): String = "%.2f".format(Locale.ROOT, value).trimEnd('0').trimEnd('.')

private const val NOT_MEASURED = "not measured"
private const val NOT_ONE_FRAME = "the picture isn't the one frame captureRender copied: a copy, or several windows drawn together"

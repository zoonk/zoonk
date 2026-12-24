package com.zoonk.schools.family

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.graphics.createBitmap
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.FamilyStore
import com.zoonk.schools.files.PaperFiles
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID
import com.zoonk.android.R as ZoonkR

/** Enough to read a line of small print, zoomed in, without holding a poster in memory. */
private const val DRAWN_WIDTH = 1800
private const val CLOSEST = 4f
private const val CLOSER = 2.5f

/** A page of paper is about this wide at arm's length. */
private val SHEET_WIDTH = 720.dp
private const val PDF = "application/pdf"

class ReportCard(
    val file: File,
    val pages: List<ImageBitmap>,
)

class ReportCardViewModel(
    private val store: FamilyStore,
    private val files: PaperFiles,
    private val childId: UUID,
    private val name: String,
) : ViewModel() {
    var card by mutableStateOf<ReportCard?>(null)
        private set
    var hasFailed by mutableStateOf(false)
        private set

    init {
        load()
    }

    fun load() {
        hasFailed = false
        viewModelScope.launch {
            val printed = (store.reportCard(childId) as? MutationResult.Done)?.value
            card = printed?.let { read(it) }
            hasFailed = card == null
        }
    }

    private suspend fun read(printed: ByteArray): ReportCard? =
        try {
            val file = files.keep(name, printed)
            ReportCard(file, withContext(Dispatchers.IO) { file.drawPages() })
        } catch (_: IOException) {
            null
        }
}

private fun File.drawPages(): List<ImageBitmap> =
    PdfRenderer(ParcelFileDescriptor.open(this, ParcelFileDescriptor.MODE_READ_ONLY)).use { pdf ->
        List(pdf.pageCount) { index ->
            pdf.openPage(index).use { page ->
                val drawn = createBitmap(DRAWN_WIDTH, DRAWN_WIDTH * page.height / page.width)
                drawn.eraseColor(Color.WHITE)
                page.render(drawn, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                drawn.asImageBitmap()
            }
        }
    }

/** The report card as the school prints it, to look at, share or print. Another school asks for it when a child changes schools. */
@Composable
fun ReportCardScreen(
    app: SchoolsContainer,
    childId: UUID,
    childName: String,
    /** What this school calls it, such as "Boletim". */
    title: String,
    onBack: () -> Unit,
) {
    val name = "$title $childName"
    val model = viewModel { ReportCardViewModel(app.family, app.papers, childId, name) }
    val context = LocalContext.current
    val activity = LocalActivity.current
    val card = model.card

    PageScaffold(
        onBack = onBack,
        title = { Text(title) },
        bottomBar =
            card?.let {
                {
                    TaskActions { main ->
                        OutlinedButton(
                            onClick = { activity?.print(it, name) },
                            leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_print) },
                        ) { Text(stringResource(ZoonkR.string.certificates_print)) }
                        Button(
                            onClick = { context.share(app.papers, it.file) },
                            modifier = main,
                            leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_share) },
                        ) { Text(stringResource(ZoonkR.string.certificates_share)) }
                    }
                }
            },
    ) { padding ->
        when {
            card != null -> Pages(card.pages, name, Modifier.padding(padding))
            model.hasFailed -> LoadFailedMessage(onRetry = model::load, Modifier.padding(padding))
            else -> PageLoading(Modifier.padding(padding))
        }
    }
}

/** As wide as the screen or a sheet in the hand, and closer with two fingers or two taps, around where they are. */
@Composable
private fun Pages(
    pages: List<ImageBitmap>,
    name: String,
    modifier: Modifier,
) {
    var scale by remember { mutableFloatStateOf(1f) }
    val across = rememberScrollState()
    val down = rememberScrollState()
    val scope = rememberCoroutineScope()

    BoxWithConstraints(modifier.fillMaxSize().background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
        val sheet = minOf(maxWidth, SHEET_WIDTH)
        val density = LocalDensity.current

        /** What's left beside a page narrower than the screen, which stays in the middle. */
        fun beside(scale: Float) = with(density) { ((maxWidth - sheet * scale) / 2).coerceAtLeast(0.dp).toPx() }

        /** How far to scroll so that what's under [at] stays there. */
        fun zoom(
            to: Float,
            at: Offset,
        ): Offset {
            val next = to.coerceIn(1f, CLOSEST)
            val by = next / scale
            val x = beside(next) + (across.value + at.x - beside(scale)) * by - at.x
            val y = (down.value + at.y) * by - at.y
            scale = next
            return Offset(x - across.value, y - down.value)
        }
        val pinch =
            rememberTransformableState { at, by, _, _ ->
                val moved = zoom(scale * by, at)
                across.dispatchRawDelta(moved.x)
                down.dispatchRawDelta(moved.y)
            }
        val toggle = { at: Offset ->
            val moved = zoom(if (scale > 1f) 1f else CLOSER, at)
            scope.launch {
                // There's nowhere to scroll until the wider page is laid out.
                withFrameNanos {}
                across.scrollBy(moved.x)
                down.scrollBy(moved.y)
            }
            Unit
        }
        Column(
            Modifier
                .fillMaxSize()
                .transformable(pinch, canPan = { false })
                .pointerInput(Unit) { detectTapGestures(onDoubleTap = toggle) }
                .horizontalScroll(across)
                .verticalScroll(down)
                .padding(vertical = 8.dp)
                .widthIn(min = maxWidth),
            Arrangement.spacedBy(12.dp),
            Alignment.CenterHorizontally,
        ) {
            pages.forEachIndexed { index, page ->
                Image(
                    page,
                    contentDescription = name.takeIf { index == 0 },
                    Modifier.width(sheet * scale).aspectRatio(page.width.toFloat() / page.height),
                )
            }
        }
    }
}

private fun Context.share(
    files: PaperFiles,
    file: File,
) {
    val uri = files.lend(file)
    val send =
        Intent(Intent.ACTION_SEND).apply {
            type = PDF
            putExtra(Intent.EXTRA_STREAM, uri)
            clipData = ClipData.newRawUri(file.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    startActivity(Intent.createChooser(send, null))
}

private fun Context.print(
    card: ReportCard,
    name: String,
) = getSystemService(PrintManager::class.java).print(name, PaperToPrint(card, name), null)

private class PaperToPrint(
    private val card: ReportCard,
    private val name: String,
) : PrintDocumentAdapter() {
    override fun onLayout(
        oldAttributes: PrintAttributes?,
        newAttributes: PrintAttributes,
        cancellationSignal: CancellationSignal,
        callback: LayoutResultCallback,
        extras: Bundle?,
    ) {
        val info =
            PrintDocumentInfo
                .Builder("$name.pdf")
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                .setPageCount(card.pages.size)
                .build()
        callback.onLayoutFinished(info, false)
    }

    override fun onWrite(
        pages: Array<out PageRange>,
        destination: ParcelFileDescriptor,
        cancellationSignal: CancellationSignal,
        callback: WriteResultCallback,
    ) = try {
        FileOutputStream(destination.fileDescriptor).use { out -> card.file.inputStream().use { it.copyTo(out) } }
        callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
    } catch (_: IOException) {
        callback.onWriteFailed(null)
    }
}

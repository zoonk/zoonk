package com.zoonk.android.feature.activities

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.PictureShape
import com.zoonk.android.ui.components.PrivatePicture
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.ActivityReadings.SketchReadingsValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.SketchAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue
import com.zoonk.api.models.SketchAnswer
import com.zoonk.api.models.SketchPoint
import com.zoonk.api.models.SketchReadings
import kotlin.math.hypot
import kotlin.math.round
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSketchValue as SketchContent

typealias Strokes = List<List<SketchPoint>>

fun sketchAnswer(strokes: Strokes) = SketchAnswerValue(SketchAnswer(SketchAnswer.Kind.SKETCH, strokes))

fun inkRemaining(strokes: Strokes): Double {
    var remaining = 0.5
    for (stroke in strokes) {
        for ((a, b) in stroke.zipWithNext()) {
            remaining -= hypot(a.x - b.x, a.y - b.y)
        }
    }
    return remaining.coerceAtLeast(0.0)
}

val sketchRenderer =
    ActivityRenderer(
        practice =
            PracticeTool(
                title = { (it.content as SketchContent).value.fields.comparison },
                read = { _, answer ->
                    val remaining =
                        if (answer is SketchPhotoAnswerValue) {
                            0.0
                        } else {
                            inkRemaining(
                                (answer as? SketchAnswerValue)?.value?.strokes.orEmpty(),
                            )
                        }
                    PracticeReading(remaining == 0.0, remaining)
                },
            ),
        canvas = { props ->
            val fields = (props.content as SketchContent).value.fields
            val reading = (props.readings as? SketchReadingsValue)?.value
            SketchCanvas(
                props.step,
                fields.reference.alt,
                fields.construction.alt,
                props.answer,
                reading,
                result = props.isChecked,
                locked = props.isLocked,
                edit = props.onAnswerChange,
            )
        },
    )

/** Enough to compare: a photo, or a little ink. */
fun isDrawn(answer: ActivityAnswer?): Boolean = answer is SketchPhotoAnswerValue || inkRemaining(answer.strokes) == 0.0

private val ActivityAnswer?.strokes: Strokes get() = (this as? SketchAnswerValue)?.value?.strokes.orEmpty()

/** The object to draw over one large pad, or once checked, the learner's drawing beside the lesson's. */
@Composable
fun SketchCanvas(
    step: LessonStep?,
    reference: String,
    construction: String,
    answer: ActivityAnswer?,
    reading: SketchReadings?,
    result: Boolean,
    locked: Boolean,
    edit: (ActivityAnswer?) -> Unit,
) {
    ActivityCanvas {
        if (result) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Compared(stringResource(R.string.player_sketch_yours)) {
                    val image =
                        remember(reading?.thumbnail) {
                            reading?.thumbnail?.let { Base64.decode(it, 0) }?.let {
                                BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap()
                            }
                        }
                    if (image != null) {
                        Image(image, null, Modifier.size(COMPARED))
                    } else {
                        Ink(reading?.strokes ?: answer.strokes, Modifier.size(COMPARED))
                    }
                }
                Compared(stringResource(R.string.player_sample_recording)) { Picture(step, "construction", construction, COMPARED) }
            }
            return@ActivityCanvas
        }
        Box(Modifier.fillMaxWidth().heightIn(min = REFERENCE), contentAlignment = Alignment.Center) {
            Picture(step, "reference", reference, REFERENCE)
        }
        Box(Modifier.align(Alignment.CenterHorizontally).widthIn(max = 320.dp).fillMaxWidth()) {
            val photo = (answer as? SketchPhotoAnswerValue)?.value?.pathname
            if (photo == null) {
                Pad(answer.strokes, locked) { strokes -> edit(if (strokes.isEmpty()) null else sketchAnswer(strokes)) }
                LocalSketchUpload.current?.let { upload ->
                    SketchPhotoButton(enabled = !locked, upload, Modifier.align(Alignment.BottomStart)) { edit(it) }
                }
            } else {
                LocalPrivatePictures.current?.images?.fileUrl(photo)?.let { url ->
                    PrivatePicture(
                        url,
                        stringResource(R.string.player_sketch_yours),
                        null,
                        null,
                        PictureFrame.Question,
                        Modifier.fillMaxWidth().aspectRatio(1f),
                        PictureShape.Square,
                    )
                }
                OutlinedIconButton(onClick = { edit(null) }, modifier = Modifier.align(Alignment.BottomEnd), enabled = !locked) {
                    Icon(painterResource(R.drawable.ic_close), contentDescription = stringResource(R.string.player_sketch_remove))
                }
            }
        }
    }
}

@Composable
private fun RowScope.Compared(
    label: String,
    drawing: @Composable () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(
            Modifier
                .fillMaxWidth()
                .heightIn(min = REFERENCE)
                .background(MaterialTheme.colorScheme.surface, shape)
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
                .padding(8.dp),
            contentAlignment = Alignment.Center,
        ) { drawing() }
        Text(label, textAlign = TextAlign.Center, style = MaterialTheme.typography.labelLarge)
    }
}

private val COMPARED = 96.dp
private val REFERENCE = 112.dp

/** A stroke around, as a pencil goes. */
private val HAND_WAY = DpOffset(90.dp, 20.dp) to DpOffset(60.dp, 90.dp)

@Composable
private fun Picture(
    step: LessonStep?,
    key: String,
    alt: String,
    side: Dp,
) {
    val image = step?.optionPictures?.get(key)
    if (image != null) {
        PrivatePicture(image.url, image.alt, image.width, image.height, PictureFrame.Question, Modifier.size(side), PictureShape.Square)
    } else {
        Text(
            if (step?.imagePending ==
                true
            ) {
                stringResource(R.string.player_drawing_picture)
            } else {
                alt
            },
            style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun Ink(
    strokes: Strokes,
    modifier: Modifier,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    Canvas(modifier) {
        for (stroke in strokes) {
            for ((a, b) in stroke.zipWithNext()) {
                drawLine(
                    ink,
                    Offset(a.x.toFloat() * size.width, a.y.toFloat() * size.height),
                    Offset(
                        b.x.toFloat() * size.width,
                        b.y.toFloat() * size.height,
                    ),
                    size.width * 0.012f,
                    StrokeCap.Round,
                )
            }
        }
    }
}

@Composable
private fun Pad(
    strokes: Strokes,
    locked: Boolean,
    edit: (Strokes) -> Unit,
) {
    var line by remember { mutableStateOf(emptyList<SketchPoint>()) }
    val update by rememberUpdatedState(edit)
    val label = stringResource(R.string.player_sketch_pad)
    val room = minOf(512, 1600 - strokes.sumOf { it.size })
    val full = room < 2 || strokes.size >= 64
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val modifier =
        Modifier
            .fillMaxWidth()
            .aspectRatio(1f)
            .background(MaterialTheme.colorScheme.surface, shape)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .semantics { contentDescription = label }
            .pointerInput(strokes, locked) {
                if (locked || full) return@pointerInput
                awaitEachGesture {
                    fun normal(value: Float) = round(value.coerceIn(0f, 1f) * 1000) / 1000.0

                    fun append(p: Offset) {
                        val point = SketchPoint(normal(p.x / size.width), normal(p.y / size.height))
                        if (line.size < room && point != line.lastOrNull()) line = line + point
                    }
                    val down = awaitFirstDown()
                    down.consume()
                    append(down.position)
                    val ended =
                        drag(down.id) { change ->
                            append(change.position)
                            change.consume()
                        }
                    if (ended && line.size >= 2) update(strokes + listOf(line))
                    line = emptyList()
                }
            }
    Column {
        Box {
            Ink(strokes + listOf(line), modifier)
            if (LocalShowsHand.current) ToolHand(Modifier.align(HAND_PLACE), HAND_WAY)
            if (strokes.isNotEmpty()) {
                IconButton(
                    onClick = { edit(strokes.dropLast(1)) },
                    modifier = Modifier.align(Alignment.BottomEnd),
                    enabled = !locked && line.isEmpty(),
                ) { Icon(painterResource(R.drawable.ic_undo), contentDescription = stringResource(R.string.practice_undo)) }
            }
        }
        if (full) Text(stringResource(R.string.player_sketch_full), style = MaterialTheme.typography.bodyMedium)
    }
}

private val HAND_PLACE = BiasAlignment(-0.33f, -0.33f)

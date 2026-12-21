package com.zoonk.android.feature.activities

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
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
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.Verdict
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.PictureShape
import com.zoonk.android.ui.components.PrivatePicture
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.api.models.ActivityReadings.SketchReadingsValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.SketchAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue
import com.zoonk.api.models.SketchAnswer
import com.zoonk.api.models.SketchAssessment
import com.zoonk.api.models.SketchPoint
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
        badge = { null },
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
                props.preview,
                props.isChecked,
                reading?.strokes ?: (props.answer as? SketchAnswerValue)?.value?.strokes.orEmpty(),
                props.isLocked,
                (props.answer as? SketchPhotoAnswerValue)?.value?.pathname,
                reading?.assessment,
            ) { strokes ->
                props.onAnswerChange(if (strokes.isEmpty()) null else sketchAnswer(strokes))
            }
        },
    )

@Composable
fun SketchCanvas(
    step: LessonStep?,
    reference: String,
    construction: String,
    preview: Boolean,
    result: Boolean,
    strokes: Strokes,
    locked: Boolean,
    photo: String?,
    note: SketchAssessment?,
    edit: (Strokes) -> Unit,
) {
    ActivityCanvas {
        if (result) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    val image =
                        remember(note?.thumbnail) {
                            note
                                ?.thumbnail
                                ?.let {
                                    android.util.Base64.decode(it, 0)
                                }?.let {
                                    android.graphics.BitmapFactory
                                        .decodeByteArray(it, 0, it.size)
                                        ?.asImageBitmap()
                                }
                        }
                    if (image != null) Image(image, null, Modifier.size(96.dp)) else Ink(strokes, Modifier.size(96.dp))
                    Text(
                        stringResource(R.string.player_sketch_yours),
                        textAlign = TextAlign.Center,
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Picture(step, "construction", construction, 96)
                    Text(
                        stringResource(R.string.player_sample_recording),
                        textAlign = TextAlign.Center,
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
            }
        } else {
            Column(
                Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Picture(step, "reference", reference, if (preview) 160 else 128)
                if (!preview) {
                    if (photo == null) {
                        Pad(strokes, locked, edit)
                    } else {
                        LocalPrivatePictures.current?.images?.fileUrl(photo)?.let { url ->
                            PrivatePicture(
                                url,
                                stringResource(R.string.player_sketch_yours),
                                null,
                                null,
                                PictureFrame.Question,
                                Modifier.size(240.dp),
                                PictureShape.Square,
                            )
                        }
                    }
                }
            }
        }
    }
    if (result && note != null) {
        val verdict = if (note.right) Verdict.Correct else Verdict.Almost
        VerdictBar(verdict.tone) {
            VerdictHeader(stringResource(verdict.label))
            when (note.subject) {
                SketchAssessment.Subject.DRAWING -> {
                    note.points.forEach { Text(it) }
                }

                SketchAssessment.Subject.BLANK -> {
                    Text(stringResource(R.string.player_sketch_blank))
                }

                SketchAssessment.Subject.UNRELATED -> {
                    Text(stringResource(R.string.player_sketch_unrelated))
                }

                SketchAssessment.Subject.UNREADABLE, SketchAssessment.Subject.UNKNOWN_DEFAULT_OPEN_API -> {
                    Text(
                        stringResource(R.string.player_sketch_unreadable),
                    )
                }
            }
        }
    }
}

@Composable
private fun Picture(
    step: LessonStep?,
    key: String,
    alt: String,
    side: Int,
) {
    val image = step?.optionPictures?.get(key)
    if (image != null) {
        PrivatePicture(image.url, image.alt, image.width, image.height, PictureFrame.Question, Modifier.size(side.dp), PictureShape.Square)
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
        )
    }
}

@Composable
private fun Ink(
    strokes: Strokes,
    modifier: Modifier,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    Canvas(
        modifier
            .background(
                MaterialTheme.colorScheme.surface,
                MaterialTheme.shapes.medium,
            ).border(1.dp, MaterialTheme.colorScheme.outlineVariant, MaterialTheme.shapes.medium),
    ) {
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
    val modifier =
        Modifier
            .widthIn(max = 256.dp)
            .fillMaxWidth()
            .aspectRatio(1f)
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
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Ink(strokes + listOf(line), modifier)
        TextButton(enabled = strokes.isNotEmpty() && !locked && line.isEmpty(), onClick = { edit(strokes.dropLast(1)) }) {
            Icon(painterResource(R.drawable.ic_undo), contentDescription = null)
            Text(stringResource(R.string.practice_undo))
        }
        if (full) Text(stringResource(R.string.player_sketch_full))
    }
}

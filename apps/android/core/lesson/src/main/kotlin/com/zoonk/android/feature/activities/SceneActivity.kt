package com.zoonk.android.feature.activities

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.graphics.toColorInt
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.api.models.ActivityReadings
import com.zoonk.api.models.LessonStepAnswerActivityAnswerScene
import com.zoonk.api.models.SceneDrawing
import com.zoonk.api.models.SceneFields
import com.zoonk.api.models.SceneFrame
import com.zoonk.api.models.SceneLayer
import com.zoonk.api.models.SceneOutcome
import com.zoonk.api.models.SceneView
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerSceneValue as SceneAnswer
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSceneValue as SceneContent
import com.zoonk.api.models.SceneFieldsSwitchesInner.Kind as Control

val sceneRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { SceneActivity(it) },
        practice =
            PracticeTool(read = { task, answer ->
                val fields = (task.content as SceneContent).value.fields
                val frames = (answer as? SceneAnswer)?.value?.frames.orEmpty()
                val ready =
                    frames.size == fields.rounds.size &&
                        frames.all { f ->
                            if (fields.switches.first().kind == Control.ACTION) {
                                '0' !in f.positions && f.marked.size + f.rejected.size == fields.things.size
                            } else {
                                f.none || f.marked.isNotEmpty()
                            }
                        }
                PracticeReading(ready)
            }),
    )

private fun SceneFrame.move(
    views: List<SceneView>,
    index: Int,
    position: Int,
): SceneFrame {
    val key = positions.replaceRange(index, index + 1, position.toString())
    val before = views.first { it.positions == positions }
    val after = views.first { it.positions == key }
    val changed =
        before.drawings.indices
            .filter { i ->
                before.drawings[i] != after.drawings[i] || before.references.getOrNull(i) != after.references.getOrNull(i)
            }.map { it.toLong() }
            .toSet()
    return copy(positions = key, marked = marked - changed, rejected = rejected - changed, none = none && changed.isEmpty())
}

private fun SceneFrame.choose(
    index: Long,
    yes: Boolean,
): SceneFrame =
    copy(
        none = false,
        marked = if (yes && index !in marked) marked + index else marked - index,
        rejected = if (!yes && index !in rejected) rejected + index else rejected - index,
    )

@Composable
private fun SceneActivity(props: ActivityProps) {
    val fields = (props.content as SceneContent).value.fields
    val frames =
        (props.answer as? SceneAnswer)?.value?.frames ?: fields.rounds.mapIndexed { i, round ->
            SceneFrame(round = i.toLong(), positions = round.start, marked = emptyList(), rejected = emptyList(), none = false)
        }
    val results = (props.readings as? ActivityReadings.SceneReadingsValue)?.value?.outcomes
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        fields.rounds.forEachIndexed { i, round ->
            val frame = frames.getOrNull(i) ?: return@forEachIndexed
            val views = round.views.orEmpty()
            val view = views.firstOrNull { it.positions == frame.positions } ?: return@forEachIndexed
            SceneRound(fields, frame, view, views, results?.getOrNull(i), props.isLocked, props.preview) { next ->
                val updated = frames.toMutableList().apply { set(i, next) }
                val value =
                    LessonStepAnswerActivityAnswerScene(
                        kind = LessonStepAnswerActivityAnswerScene.Kind.SCENE,
                        frames = updated,
                    )
                props.onAnswerChange(SceneAnswer(value))
            }
        }
    }
}

@Composable
private fun SceneRound(
    fields: SceneFields,
    frame: SceneFrame,
    view: SceneView,
    views: List<SceneView>,
    outcome: SceneOutcome?,
    locked: Boolean,
    preview: Boolean,
    submit: (SceneFrame) -> Unit,
) {
    val labels = fields.labels ?: return
    val drawings = outcome?.drawings ?: view.drawings
    val positions = frame.positions.map { it.digitToInt() }
    val distance = fields.switches.last().takeIf { it.kind == Control.DISTANCE }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (fields.switches.first().kind == Control.ACTION) {
            drawings.forEachIndexed { i, drawing ->
                ScenePicture(drawing, 240f, 164f, Modifier.align(Alignment.CenterHorizontally).width(200.dp))
                Text(
                    fields.things[i].name,
                    Modifier.fillMaxWidth().clearAndSetSemantics {},
                    style = MaterialTheme.typography.titleSmall,
                    textAlign = TextAlign.Center,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (positions[i] == 0) {
                        Pick(fields.switches[i].options[1], false, locked) {
                            submit(frame.move(views, i, 1))
                        }
                    } else {
                        listOf(true, false).forEach { yes ->
                            val active = i.toLong() in (if (yes) frame.marked else frame.rejected)
                            Pick(
                                labels[if (yes) 1 else 2],
                                active,
                                locked,
                                outcome?.takeIf { active }?.let {
                                    (i.toLong() in it.correct) ==
                                        yes
                                },
                            ) {
                                submit(frame.choose(i.toLong(), yes))
                            }
                        }
                    }
                }
            }
            return@Column
        }

        @Composable fun RowScope.target(i: Int) {
            if (preview) {
                Text(
                    fields.things[i].name,
                    Modifier.weight(1f),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.bodyMedium,
                )
                return
            }
            val active = i.toLong() in frame.marked
            val correct = i.toLong() in outcome?.correct.orEmpty()
            Pick(fields.things[i].name, active, locked, if (outcome?.fair == true && active) correct else null) {
                submit(frame.choose(i.toLong(), true))
            }
        }
        if (distance != null) {
            Row {
                listOf(distance.options[0], distance.options[positions.last()], "").forEach {
                    Text(it, Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.labelMedium)
                }
            }
            drawings.forEachIndexed { i, drawing ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    ScenePicture(view.references[i], 120f, 102f, Modifier.weight(1f))
                    ScenePicture(drawing, 120f, 102f, Modifier.weight(1f))
                    target(i)
                }
            }
        } else {
            fields.switches.forEachIndexed {
                i,
                control,
                ->
                Text(control.options[positions[i]], style = MaterialTheme.typography.labelMedium)
            }
            Box(Modifier.fillMaxWidth().aspectRatio(140f * drawings.size / 120f).clip(RoundedCornerShape(12.dp))) {
                Row { drawings.forEach { ScenePicture(it, 140f, 120f, Modifier.weight(1f)) } }
                if (fields.switches.first().kind == Control.BARRIER) {
                    Box(
                        Modifier
                            .align(if (positions.first() == 0) Alignment.Center else Alignment.CenterEnd)
                            .padding(8.dp)
                            .width(12.dp)
                            .fillMaxHeight()
                            .background(Color.White, RoundedCornerShape(4.dp)),
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { fields.things.indices.forEach { target(it) } }
        }
        if (!preview) {
            Row {
                Pick(labels.first(), frame.none, locked, outcome?.takeIf { frame.none && it.fair }?.correct?.isEmpty()) {
                    submit(frame.copy(none = !frame.none, marked = emptyList()))
                }
            }
        }
        if (fields.timing == SceneFields.Timing.OBSERVE) {
            fields.switches.forEachIndexed { i, control ->
                Text(control.label, style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    control.options.forEachIndexed { p, text ->
                        val active = positions[i] == p
                        val unfair = if (control.kind == Control.FAN) p == 1 else p == 0
                        Pick(text, active, locked, if (outcome?.fair == false && active && unfair) false else null) {
                            submit(frame.move(views, i, p))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RowScope.Pick(
    text: String,
    picked: Boolean,
    locked: Boolean,
    right: Boolean? = null,
    select: () -> Unit,
) {
    ActivityTile(
        picked = picked,
        result =
            right?.let {
                if (it) AnswerResult.Right else AnswerResult.Wrong
            },
        enabled = !locked,
        onClick = select,
    ) {
        if (picked && right == null) {
            Box(Modifier.padding(end = 6.dp).size(7.dp).background(MaterialTheme.colorScheme.onSurface, CircleShape))
        }
        Text(text, textAlign = TextAlign.Center)
    }
}

@Composable
private fun ScenePicture(
    drawing: SceneDrawing,
    width: Float,
    height: Float,
    modifier: Modifier,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    val paths = remember(drawing, ink) { drawing.layers.map { it.toLayer(ink) } }
    Canvas(modifier.aspectRatio(width / height).semantics { contentDescription = drawing.alt }) {
        scale(size.width / width, size.height / height, pivot = Offset.Zero) {
            drawLayers(paths)
        }
    }
}

internal data class DrawingLayer(
    val path: androidx.compose.ui.graphics.Path,
    val color: Color,
    val stroke: Float,
)

internal fun SceneLayer.toLayer(ink: Color) =
    DrawingLayer(
        PathParser().parsePathString(path).toPath(),
        if (color == "ink") ink else Color(color.toColorInt()),
        stroke.toFloat(),
    )

internal fun DrawScope.drawLayers(
    paths: List<DrawingLayer>,
    alpha: Float = 1f,
) {
    paths.forEach { (path, color, stroke) ->
        if (stroke > 0) drawPath(path, color, alpha, style = Stroke(stroke, cap = StrokeCap.Round)) else drawPath(path, color, alpha)
    }
}

package com.lawthal.app.ui

import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** The few icons the app draws itself (24-unit grid, same shapes as the site). */
object Ic {
    private fun icon(name: String, vararg fills: String, stroke: List<String> = emptyList()) =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
            fills.forEach { addPath(addPathNodes(it), fill = SolidColor(Color.Black)) }
            stroke.forEach { addPath(addPathNodes(it), stroke = SolidColor(Color.Black), strokeLineWidth = 2f, strokeLineCap = StrokeCap.Round) }
        }.build()

    val Saved = icon("saved", "M6 3h12v18l-6-4.5L6 21z")
    val SavedOutline = icon("savedOutline", stroke = listOf("M7 4h10v15l-5-3.7L7 19z"))
    val Today = icon("today", stroke = listOf("M5 4h14v16H5z", "M8 9h8", "M8 13h8", "M8 17h5"))
    val Sections = icon("sections", stroke = listOf("M4 5h16v4H4z", "M4 12h7v7H4z", "M13 12h7v7h-7z"))
    val Pause = icon("pause", stroke = listOf("M8 5v14", "M16 5v14"))
    val Play = icon("play", "M8 5l11 7-11 7z")
    val Headphones = icon("listen", stroke = listOf("M4 15v-3a8 8 0 0 1 16 0v3", "M4 15h3v5H4z", "M17 15h3v5h-3z"))
    val Back10 = icon("back", stroke = listOf("M11 7l-5 5 5 5", "M18 7l-5 5 5 5"))
    val Fwd10 = icon("fwd", stroke = listOf("M6 7l5 5-5 5", "M13 7l5 5-5 5"))
    val Open = icon("open", stroke = listOf("M14 4h6v6", "M20 4l-9 9", "M18 14v6H4V6h6"))
    val Up = icon("up", stroke = listOf("M6 14l6-6 6 6"))
    val Down = icon("down", stroke = listOf("M6 10l6 6 6-6"))
}

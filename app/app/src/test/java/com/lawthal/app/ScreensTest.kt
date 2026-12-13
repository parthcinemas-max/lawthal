package com.lawthal.app

import android.graphics.Bitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.semantics.SemanticsActions
import com.lawthal.app.data.Prefs
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Renders the real screens on the JVM and saves them as PNGs in app/screens/ for review. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w393dp-h852dp-xxhdpi")
class ScreensTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private fun settle() { repeat(3) { Thread.sleep(400); rule.mainClock.advanceTimeBy(800); rule.waitForIdle() } }
    private fun shot(name: String) {
        settle()
        val dir = File(System.getProperty("lawthal.shots") ?: "screens").apply { mkdirs() }
        rule.runOnUiThread {
            val v = rule.activity.window.decorView
            val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
            val canvas = android.graphics.Canvas(b)
            // Every window on screen, in order (the evidence sheet is a window of its own).
            val wmg = Class.forName("android.view.WindowManagerGlobal")
            val g = wmg.getMethod("getInstance").invoke(null)
            @Suppress("UNCHECKED_CAST")
            val views = wmg.getDeclaredField("mViews").apply { isAccessible = true }.get(g) as List<android.view.View>
            views.forEach { w -> val loc = IntArray(2); w.getLocationOnScreen(loc); canvas.save(); canvas.translate(loc[0].toFloat(), loc[1].toFloat()); w.draw(canvas); canvas.restore() }
            File(dir, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }

    @Test fun tour() {
        shot("01-today")
        rule.onRoot().performTouchInput { swipeUp(startY = bottom * .8f, endY = bottom * .2f, durationMillis = 300) }
        shot("02-today-next")
        rule.onAllNodesWithText("Read the analysis")[0].performClick()
        shot("03-article-top")
        val list = rule.onAllNodes(hasScrollToIndexAction())[0]
        list.performScrollToIndex(2); shot("04-article-tools")
        list.performScrollToIndex(4); shot("05-article-prose")
        rule.onAllNodes(SemanticsMatcher("clipping chip") { (if (SemanticsActions.OnClick in it.config) it.config[SemanticsActions.OnClick].label else null) == "See the clipping" })[0].performClick()
        shot("06-evidence-sheet")
    }

    @Test fun tabs() {
        rule.onNodeWithText("Sections").performClick(); shot("07-sections")
        rule.onNodeWithText("Settings").performClick(); shot("08-settings")
        rule.onNodeWithText("Search").performClick(); shot("09-search")
    }

    @Test fun dark() {
        rule.runOnUiThread { Prefs.updateTheme("dark") }
        rule.onAllNodesWithText("Read the analysis")[0].performClick()
        rule.onAllNodes(hasScrollToIndexAction())[0].performScrollToIndex(4)
        shot("10-article-dark")
        rule.runOnUiThread { Prefs.updateTheme("system") }
    }

    @Test fun widget() {
        rule.runOnUiThread {
            val c = rule.activity
            val feed = kotlinx.coroutines.runBlocking { com.lawthal.app.data.Repo.load() }
            val parent = android.widget.FrameLayout(c)
            val v = com.lawthal.app.widget.TodayWidget.views(c, feed).apply(c, parent)
            val d = c.resources.displayMetrics.density
            val w = (330 * d).toInt(); val h = (250 * d).toInt()
            v.measure(android.view.View.MeasureSpec.makeMeasureSpec(w, android.view.View.MeasureSpec.EXACTLY), android.view.View.MeasureSpec.makeMeasureSpec(h, android.view.View.MeasureSpec.EXACTLY))
            v.layout(0, 0, w, h)
            val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            android.graphics.Canvas(b).apply { drawColor(0xFF6B7F99.toInt()) }.also { v.draw(it) }
            val dir = File(System.getProperty("lawthal.shots") ?: "screens").apply { mkdirs() }
            File(dir, "11-widget.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
}

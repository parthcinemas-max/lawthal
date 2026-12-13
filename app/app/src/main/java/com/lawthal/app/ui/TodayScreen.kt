package com.lawthal.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.lawthal.app.data.Article
import com.lawthal.app.data.Feed
import com.lawthal.app.data.Prefs
import kotlinx.coroutines.delay
import kotlin.math.absoluteValue

private const val BRIEF_AFTER = 5

/** Today: the newest pieces as full-screen cards, one per swipe, like a reel. After five cards, a briefing card. */
@Composable
fun TodayScreen(feed: Feed, nav: Nav) {
    val items: List<Article?> = remember(feed) {
        feed.articles.let { if (it.size > BRIEF_AFTER) it.take(BRIEF_AFTER) + listOf(null) + it.drop(BRIEF_AFTER) else it }
    }
    val pager = rememberPagerState { items.size }
    var swipes by remember { mutableIntStateOf(0) }
    var showHints by remember { mutableStateOf(false) }

    LaunchedEffect(pager) {
        snapshotFlow { pager.currentPage }.collect {
            if (it > 0) swipes++
            showHints = false
            if (swipes >= 3 && !Prefs.seenHints) Prefs.hintsSeen()
        }
    }
    // Small hints after five seconds on a card, until the reader has swiped a few times.
    LaunchedEffect(pager.currentPage, Prefs.seenHints) {
        if (Prefs.seenHints) return@LaunchedEffect
        delay(5000); showHints = true
    }

    Box(Modifier.fillMaxSize().background(Ink)) {
        VerticalPager(pager, Modifier.fillMaxSize(), beyondViewportPageCount = 1, key = { items[it]?.slug ?: "brief" }) { page ->
            val off = (pager.currentPage - page) + pager.currentPageOffsetFraction
            val a = items[page]
            Box(Modifier.fillMaxSize().graphicsLayer {
                // A clear page change: the outgoing card dims and shrinks slightly.
                val f = off.absoluteValue.coerceIn(0f, 1f)
                alpha = 1f - f * .35f; scaleX = 1f - f * .06f; scaleY = scaleX
            }) {
                if (a == null) BriefingCard(feed, nav) else StoryCard(a, page == pager.currentPage) { nav.read(a.slug) }
            }
        }
        // Wordmark and counter.
        Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 20.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("LAWTHAL", color = Color.White, fontWeight = FontWeight.Bold, letterSpacing = 2.sp, fontSize = 15.sp)
            Spacer(Modifier.weight(1f))
            val n = items.take(pager.currentPage + 1).count { it != null }
            Text(
                "%02d / %02d".format(n.coerceAtLeast(1), feed.articles.size), color = Color.White.copy(alpha = .85f), fontSize = 12.sp,
                modifier = Modifier.clip(RoundedCornerShape(50)).background(Color.Black.copy(alpha = .35f)).padding(horizontal = 10.dp, vertical = 4.dp)
                    .semantics { contentDescription = "Story $n of ${feed.articles.size}" },
            )
        }
        AnimatedVisibility(showHints, Modifier.fillMaxSize(), enter = fadeIn(tween(400)), exit = fadeOut(tween(200))) {
            Hints(first = pager.currentPage == 0, last = pager.currentPage == items.lastIndex) { showHints = false }
        }
    }
}

@Composable
private fun Hints(first: Boolean, last: Boolean, dismiss: () -> Unit) {
    val style = Modifier.clip(RoundedCornerShape(50)).background(Color.Black.copy(alpha = .55f)).padding(horizontal = 11.dp, vertical = 5.dp)
    Box(Modifier.fillMaxSize().clearAndSetSemantics { }) {
        if (!first) Row(Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 96.dp).then(style), verticalAlignment = Alignment.CenterVertically) {
            Icon(Ic.Up, null, tint = Color.White, modifier = Modifier.size(14.dp)); Text(" Previous", color = Color.White, fontSize = 12.sp)
        }
        Text("Tap to read", color = Color.White, fontSize = 12.sp, modifier = Modifier.align(androidx.compose.ui.BiasAlignment(0f, -.3f)).then(style))
        if (!last) Row(Modifier.align(Alignment.BottomCenter).padding(bottom = 6.dp).then(style), verticalAlignment = Alignment.CenterVertically) {
            Icon(Ic.Down, null, tint = Color.White, modifier = Modifier.size(14.dp)); Text(" Next", color = Color.White, fontSize = 12.sp)
        }
    }
}

@Composable
private fun StoryCard(a: Article, active: Boolean, open: () -> Unit) {
    val zoom by animateFloatAsState(if (active) 1.06f else 1f, tween(6000), label = "zoom")
    val read = a.slug in Prefs.read
    Box(
        Modifier.fillMaxSize().clickable(role = Role.Button, onClickLabel = "Read the analysis", onClick = open)
            .semantics(mergeDescendants = false) { },
    ) {
        ArticleImage(a, Modifier.fillMaxSize().graphicsLayer { scaleX = zoom; scaleY = zoom })
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(
            0f to Color.Black.copy(alpha = .55f), .22f to Color.Transparent, .45f to Color.Transparent, 1f to Color.Black.copy(alpha = .92f))))
        Column(Modifier.align(Alignment.TopStart).statusBarsPadding().padding(start = 20.dp, end = 20.dp, top = 52.dp)) {
            TopicChip(a.topic)
        }
        Column(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(start = 22.dp, end = 22.dp, bottom = 38.dp)) {
            Kicker("${a.format} · ${a.sectionLabel}${if (a.audience == "global") " · Global" else ""}", color = Gold)
            Spacer(Modifier.height(10.dp))
            Text(a.title, color = Color.White, style = MaterialTheme.typography.headlineMedium, maxLines = 6, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(10.dp))
            Text(
                "${a.dateLabel} · ${shortDate(a.eventDate)} · ${a.minutes} min read" + if (read) " · ✓ Read" else "",
                color = Color.White.copy(alpha = .8f), fontSize = 13.sp,
            )
            Spacer(Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.clip(RoundedCornerShape(50)).border(1.dp, Color.White.copy(alpha = .5f), RoundedCornerShape(50))) {
                    SaveButton(a.slug, tint = Color.White)
                }
                Button(onClick = open, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Ink)) {
                    Text("Read the analysis", fontWeight = FontWeight.Bold)
                }
            }
            if (a.image != null) {
                Spacer(Modifier.height(10.dp))
                Text("Representational image. Adobe Stock #${a.image.id}.", color = Color.White.copy(alpha = .55f), fontSize = 10.sp)
            }
        }
    }
}

/** After five stories: follow sections and see what the app can do. */
@Composable
private fun BriefingCard(feed: Feed, nav: Nav) {
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF1B1C1F), Ink)))) {
        Column(Modifier.align(Alignment.Center).fillMaxWidth().padding(24.dp)) {
            Kicker("Your briefing", color = Gold)
            Spacer(Modifier.height(10.dp))
            Text("Follow the sections you track", color = Color.White, style = MaterialTheme.typography.headlineMedium)
            Spacer(Modifier.height(8.dp))
            Text("Followed sections lead your alerts and your library. Your choices stay on this phone.",
                color = Color.White.copy(alpha = .75f), style = MaterialTheme.typography.bodyMedium)
            Spacer(Modifier.height(16.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                feed.sections.forEach { s ->
                    val on = s.id in Prefs.followed
                    FilterChip(
                        selected = on, onClick = { Prefs.toggleFollow(s.id) }, label = { Text(s.label) },
                        colors = FilterChipDefaults.filterChipColors(
                            labelColor = Color.White, selectedContainerColor = Gold, selectedLabelColor = Ink,
                        ),
                    )
                }
            }
            Spacer(Modifier.height(22.dp))
            ToolLink("Listen to any analysis", "Open a piece and tap Listen. It reads aloud on your phone.") { nav.tab(Tab.Settings) }
            ToolLink("Read offline", "Every piece here is saved on your phone, with its evidence.") { nav.tab(Tab.Sections) }
            ToolLink("Saved pieces · ${Prefs.saved.size}", "Tap the ribbon on any card to keep it.") { nav.tab(Tab.Saved) }
        }
    }
}

@Composable
private fun ToolLink(title: String, body: String, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 5.dp).clip(RoundedCornerShape(14.dp)).background(Color.White)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(body, color = Soft, fontSize = 13.sp)
        }
        Box(Modifier.size(30.dp).clip(RoundedCornerShape(50)).background(Gold), contentAlignment = Alignment.Center) {
            Text("→", color = Ink, fontWeight = FontWeight.Bold)
        }
    }
}

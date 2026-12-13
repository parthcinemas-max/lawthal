package com.lawthal.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.lawthal.app.Speech
import com.lawthal.app.data.Article
import com.lawthal.app.data.Claim
import com.lawthal.app.data.Feed
import com.lawthal.app.data.Prefs

private enum class Mode(val label: String) { Full("Full analysis"), Brief("60-sec brief"), Exam("Exam view") }
private val KIND = mapOf("fact" to "Fact", "analysis" to "Our analysis, based on this", "question" to "A question we raise, based on this", "assumption" to "Our assumption, based on this")

/** Which clipping to show: the sentences of one block and, if a number was tapped, that source. */
private data class Clip(val block: List<Claim>, val source: Int?)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ArticleScreen(a: Article, feed: Feed, nav: Nav) {
    val context = ctx()
    val list = rememberLazyListState()
    var mode by remember(a.slug) { mutableStateOf(Mode.Full) }
    var clip by remember { mutableStateOf<Clip?>(null) }
    val showBar by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
    LaunchedEffect(a.slug) { Prefs.markRead(a.slug) }
    val cite: (List<Claim>, Int?) -> Unit = { block, src -> clip = Clip(block, src) }

    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        LazyColumn(state = list, modifier = Modifier.fillMaxSize()) {
            item("head") { Header(a) }
            item("facts") { Facts(a, feed) }
            item("tools") {
                Column(Modifier.padding(horizontal = 20.dp)) {
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                        Mode.entries.forEachIndexed { i, m ->
                            SegmentedButton(selected = mode == m, onClick = { mode = m }, shape = SegmentedButtonDefaults.itemShape(i, Mode.entries.size),
                                label = { Text(m.label, maxLines = 1, fontSize = 12.5.sp) }, icon = {})
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    ListenBar(a)
                    Spacer(Modifier.height(14.dp))
                    Text(
                        "${a.minutes} min read · ${a.takeaways.size} key points" + (if (a.quiz.isNotEmpty()) " · ${a.quiz.size}-question quiz" else ""),
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "${a.format}: this piece explains and interprets a decided judgment, enacted law or issued regulation. It is analysis, not legal advice. " +
                            "Every statement carries numbered evidence: tap a number, or a source under a paragraph, to see the source, its byline and its own words.",
                        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(14.dp),
                    )
                }
            }
            when (mode) {
                Mode.Full -> { prose(a, cite); keyPoints(a, cite); note("For corporates", a.forCorporates, a, cite); note("For aspirants and law students", a.forStudents, a, cite); provisions(a); quiz(a, cite) }
                Mode.Brief -> { keyPoints(a, cite); note("For corporates", a.forCorporates, a, cite) }
                Mode.Exam -> { note("For aspirants and law students", a.forStudents, a, cite); provisions(a); quiz(a, cite) }
            }
            sources(a)
            item("fine") {
                Column(Modifier.padding(20.dp)) {
                    Text(
                        "This analysis is for information and education. It is not legal advice and is not a substitute for the official text of the judgment, order or notification. " +
                            "Lawthal's pieces are produced and checked by AI systems under our editorial policy.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row { TextButton(onClick = { nav.go(Route.Policy("corrections")) }) { Text("Report an error") }
                        TextButton(onClick = { nav.go(Route.Policy("editorial-policy")) }) { Text("Editorial policy") } }
                }
            }
            val related = feed.articles.filter { it.section == a.section && it.slug != a.slug }.take(3)
            if (related.isNotEmpty()) {
                item("more-h") { Text("More from ${a.sectionLabel}", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(start = 20.dp, top = 12.dp, bottom = 4.dp).semantics { heading() }) }
                related.forEach { r -> item("rel-${r.slug}") { ArticleRow(r) { nav.read(it) } } }
            }
            item("end") { Spacer(Modifier.navigationBarsPadding().height(32.dp)) }
        }

        // Over the image: round buttons. Once the reader scrolls on: a solid bar with the headline.
        Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 10.dp, vertical = 6.dp)) {
            RoundIcon(Icons.AutoMirrored.Filled.ArrowBack, "Back") { nav.back() }
            Spacer(Modifier.weight(1f))
            RoundIcon(Icons.Filled.Share, "Share") { share(context, a) }
            Spacer(Modifier.width(8.dp))
            Box(Modifier.clip(RoundedCornerShape(50)).background(Color.Black.copy(alpha = .4f))) { SaveButton(a.slug, tint = Color.White) }
        }
        AnimatedVisibility(showBar, enter = slideInVertically { -it } + fadeIn(), exit = slideOutVertically { -it } + fadeOut()) {
            Surface(shadowElevation = 3.dp, color = MaterialTheme.colorScheme.surface) {
                Row(Modifier.fillMaxWidth().statusBarsPadding().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { nav.back() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                    Text(a.title, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    IconButton(onClick = { Speech.toggle(context, a) }) {
                        Icon(if (Speech.slug == a.slug && Speech.playing) Ic.Pause else Ic.Headphones, if (Speech.playing) "Pause listening" else "Listen")
                    }
                    SaveButton(a.slug)
                    IconButton(onClick = { share(context, a) }) { Icon(Icons.Filled.Share, "Share") }
                }
            }
        }
    }

    clip?.let { c ->
        ModalBottomSheet(onDismissRequest = { clip = null }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = false)) {
            ClipSheet(a, c)
        }
    }
}

@Composable
private fun RoundIcon(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, onClick: () -> Unit) {
    Box(Modifier.clip(RoundedCornerShape(50)).background(Color.Black.copy(alpha = .4f))) {
        IconButton(onClick = onClick) { Icon(icon, label, tint = Color.White) }
    }
}

@Composable
private fun Header(a: Article) {
    Box(Modifier.fillMaxWidth().height(520.dp)) {
        ArticleImage(a, Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(
            0f to Color.Black.copy(alpha = .5f), .25f to Color.Transparent, .4f to Color.Black.copy(alpha = .15f), 1f to Color.Black.copy(alpha = .93f))))
        Column(Modifier.align(Alignment.BottomStart).padding(start = 20.dp, end = 20.dp, bottom = 18.dp)) {
            TopicChip(a.topic)
            Spacer(Modifier.height(12.dp))
            Kicker("${a.format} · ${a.sectionLabel}${if (a.audience == "global") " · Global" else ""}", color = Gold)
            Spacer(Modifier.height(8.dp))
            Text(a.title, color = Color.White, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
            Spacer(Modifier.height(10.dp))
            Text(a.dek, color = Color.White.copy(alpha = .85f), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp, lineHeight = 23.sp))
            if (a.image != null) {
                Spacer(Modifier.height(10.dp))
                Text("Representational image. Adobe Stock #${a.image.id}.", color = Color.White.copy(alpha = .55f), fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun Facts(a: Article, feed: Feed) {
    val rows = listOf(
        "Court or authority" to a.court, "Bench" to a.bench, "Case or instrument" to a.citation,
        a.dateLabel to longDate(a.eventDate), "Published" to longDate(a.published),
        "Revised" to (if (a.revised.isNotBlank()) "${longDate(a.revised)}, to our evidence standard" else ""),
    ).filter { it.second.isNotBlank() }
    Column(Modifier.padding(20.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(36.dp).clip(RoundedCornerShape(50)).border(1.5.dp, Gold, RoundedCornerShape(50)), contentAlignment = Alignment.Center) {
                Text("L", style = MaterialTheme.typography.titleMedium)
            }
            Spacer(Modifier.width(12.dp))
            Column {
                Text("Lawthal Analysis Desk", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                if (feed.publisherName.isNotBlank()) Text("Published by ${feed.publisherName}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Spacer(Modifier.height(14.dp))
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp)).padding(14.dp)) {
            rows.forEachIndexed { i, (k, v) ->
                if (i > 0) HorizontalDivider(Modifier.padding(vertical = 9.dp), color = MaterialTheme.colorScheme.outlineVariant)
                Kicker(k, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(2.dp))
                Text(v, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun ListenBar(a: Article) {
    val context = ctx()
    val mine = Speech.slug == a.slug
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(50)).background(Ink).padding(horizontal = 6.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = { Speech.toggle(context, a) }) {
            Icon(if (mine && Speech.playing) Ic.Pause else Ic.Play, if (mine && Speech.playing) "Pause" else "Listen to this analysis", tint = Gold)
        }
        Column(Modifier.weight(1f)) {
            Text(if (mine && Speech.playing) "Listening" else if (mine) "Paused" else "Listen", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            Text(
                if (Speech.unavailable) "No text-to-speech voice on this phone" else if (mine) "Part ${Speech.index + 1} of ${Speech.total}" else "Read aloud on your phone · ${a.minutes} min",
                color = Color.White.copy(alpha = .7f), fontSize = 12.sp,
            )
        }
        if (mine) {
            IconButton(onClick = { Speech.skip(-1) }) { Icon(Ic.Back10, "Previous paragraph", tint = Color.White) }
            IconButton(onClick = { Speech.skip(1) }) { Icon(Ic.Fwd10, "Next paragraph", tint = Color.White) }
        }
        val rates = listOf(.8f, 1f, 1.25f, 1.5f)
        TextButton(onClick = { Prefs.updateSpeechRate(rates[(rates.indexOf(Prefs.speechRate).coerceAtLeast(0) + 1) % rates.size]) }) {
            Text("${Prefs.speechRate.toString().removeSuffix(".0")}×", color = Gold, fontWeight = FontWeight.Bold)
        }
    }
}

// ---------- Text with evidence ----------

/** One block of our sentences, with a superscript number after each sentence for each of its sources. */
@Composable
private fun Said(a: Article, block: List<Claim>, cite: (List<Claim>, Int?) -> Unit, style: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.bodyLarge) {
    val fact = MaterialTheme.colorScheme.secondary
    val light = MaterialTheme.colorScheme.onSurfaceVariant
    val text: AnnotatedString = buildAnnotatedString {
        block.forEachIndexed { n, c ->
            if (n > 0) append(" ")
            append(c.text)
            val ids = c.evidence.map { it.source }.distinct().filter { it in a.sources.indices }.sorted()
            val mark = SpanStyle(color = if (c.isFact) fact else light, fontWeight = FontWeight.Bold, fontSize = 13.sp, baselineShift = BaselineShift(.4f))
            ids.forEachIndexed { k, s ->
                withStyle(mark) { append(if (k == 0) "\u2009" else ",") }
                withLink(LinkAnnotation.Clickable("src$s", TextLinkStyles(mark)) { cite(block, s) }) { append("${s + 1}") }
            }
        }
    }
    Text(text, style = style)
    val srcs = block.flatMap { c -> c.evidence.map { it.source } }.distinct().filter { it in a.sources.indices }
    if (srcs.isNotEmpty()) {
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Evidence", fontSize = 12.sp, color = light, modifier = Modifier.padding(end = 2.dp))
            srcs.forEach { s ->
                val src = a.sources[s]
                Row(
                    Modifier.clip(RoundedCornerShape(50)).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(50))
                        .clickable(role = Role.Button, onClickLabel = "See the clipping") { cite(block, s) }.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("${s + 1}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = fact)
                    Spacer(Modifier.width(5.dp))
                    Text(src.publisher.ifBlank { src.name }, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 160.dp))
                }
            }
        }
    }
}

private fun LazyListScope.prose(a: Article, cite: (List<Claim>, Int?) -> Unit) {
    a.sections.forEachIndexed { si, s ->
        item("h$si") { Text(s.heading, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 26.dp, bottom = 6.dp).semantics { heading() }) }
        s.paragraphs.forEachIndexed { pi, p -> item("p$si-$pi") { Column(Modifier.padding(horizontal = 20.dp, vertical = 9.dp)) { Said(a, p, cite) } } }
    }
}

private fun LazyListScope.keyPoints(a: Article, cite: (List<Claim>, Int?) -> Unit) {
    item("kp") {
        Column(Modifier.padding(20.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(18.dp)) {
            Text("Key points", style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            a.takeaways.forEach { t ->
                Row(Modifier.padding(top = 12.dp)) {
                    Box(Modifier.padding(top = 9.dp).size(7.dp).clip(RoundedCornerShape(50)).background(Gold))
                    Spacer(Modifier.width(12.dp))
                    Column { Said(a, t, cite, MaterialTheme.typography.bodyLarge.copy(fontSize = 16.5.sp, lineHeight = 25.sp)) }
                }
            }
        }
    }
}

private fun LazyListScope.note(title: String, block: List<Claim>, a: Article, cite: (List<Claim>, Int?) -> Unit) {
    if (block.isEmpty()) return
    item("n-$title") {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 10.dp).fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(16.dp)).padding(18.dp)) {
            Kicker(title)
            Spacer(Modifier.height(8.dp))
            Said(a, block, cite, MaterialTheme.typography.bodyLarge.copy(fontSize = 16.5.sp, lineHeight = 25.sp))
        }
    }
}

private fun LazyListScope.provisions(a: Article) {
    if (a.statutes.isEmpty()) return
    item("prov") {
        Column(Modifier.padding(20.dp)) {
            Text("Provisions", style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            a.statutes.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp)) }
        }
    }
}

private fun LazyListScope.quiz(a: Article, cite: (List<Claim>, Int?) -> Unit) {
    if (a.quiz.isEmpty()) return
    item("quiz") {
        val picked = remember(a.slug) { mutableStateMapOf<Int, Int>() }
        Column(Modifier.padding(20.dp)) {
            Text("Test yourself", style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            Text("${a.quiz.size} questions drawn only from this piece. Your answers stay on this phone.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            a.quiz.forEachIndexed { qi, q ->
                Spacer(Modifier.height(18.dp))
                Text("${qi + 1}. ${q.q}", style = MaterialTheme.typography.titleMedium)
                q.options.forEachIndexed { oi, o ->
                    val chosen = picked[qi]
                    val right = oi == q.answer
                    val bg = when { chosen == null -> Color.Transparent; right -> Color(0x3324A148); oi == chosen -> Color(0x33D93025); else -> Color.Transparent }
                    Text(
                        (if (chosen != null && right) "✓ " else if (chosen == oi) "✕ " else "") + o,
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(bg)
                            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp))
                            .clickable(enabled = chosen == null, role = Role.Button) { picked[qi] = oi }.padding(14.dp),
                    )
                }
                if (picked[qi] != null) Column(Modifier.padding(top = 10.dp)) {
                    Said(a, q.why, cite, MaterialTheme.typography.bodyMedium)
                }
            }
            if (picked.size == a.quiz.size) {
                Spacer(Modifier.height(14.dp))
                Text("You got ${a.quiz.indices.count { picked[it] == a.quiz[it].answer }} of ${a.quiz.size}.", fontWeight = FontWeight.Bold)
            }
        }
    }
}

private fun LazyListScope.sources(a: Article) {
    item("src") {
        val context = ctx()
        Column(Modifier.padding(20.dp)) {
            Text("Sources", style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            a.sources.forEachIndexed { i, s ->
                Row(Modifier.padding(top = 12.dp).fillMaxWidth().clickable(role = Role.Button, onClickLabel = "Open the source") { openUrl(context, s.url) }) {
                    Text("${i + 1}.", fontWeight = FontWeight.Bold, modifier = Modifier.width(28.dp))
                    Column(Modifier.weight(1f)) {
                        if (s.publisher.isNotBlank()) Text(listOf(s.publisher, s.byline).filter { it.isNotBlank() }.joinToString(", ") + if (s.date.isNotBlank()) " · ${shortDate(s.date)}" else "",
                            fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(s.title, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.secondary)
                    }
                    Icon(Ic.Open, null, Modifier.size(18.dp).padding(top = 2.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

/** The clipping: the source's own short words behind our sentences, drawn in our type (no logos, no page images). */
@Composable
private fun ClipSheet(a: Article, c: Clip) {
    val context = ctx()
    val sources = (if (c.source != null) listOf(c.source) else c.block.flatMap { it.evidence.map { e -> e.source } }.distinct()).filter { it in a.sources.indices }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp).navigationBarsPadding()) {
        sources.forEach { s ->
            val src = a.sources[s]
            Kicker("Source ${s + 1}")
            Spacer(Modifier.height(4.dp))
            Text(src.name, style = MaterialTheme.typography.titleMedium)
            if (src.date.isNotBlank()) Text(longDate(src.date), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(src.title, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
            c.block.forEach { claim ->
                claim.evidence.filter { it.source == s }.forEach { e ->
                    Column(Modifier.padding(top = 14.dp).fillMaxWidth().clip(RoundedCornerShape(4.dp)).background(Color(0xFFFBF7EC)).padding(16.dp)) {
                        Text("“${e.quote}”", color = Ink, style = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp, lineHeight = 26.sp, fontStyle = FontStyle.Italic))
                        if (e.note.isNotBlank()) Text(e.note, color = Soft, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
                        HorizontalDivider(Modifier.padding(vertical = 10.dp), color = Color(0x22111214))
                        Text(KIND[claim.kind] ?: "Fact", color = GoldInk, fontWeight = FontWeight.Bold, fontSize = 11.sp, letterSpacing = .8.sp)
                        Text(claim.text, color = Ink, fontSize = 14.sp, lineHeight = 20.sp)
                    }
                }
            }
            Spacer(Modifier.height(14.dp))
            OutlinedButton(onClick = { openUrl(context, src.url) }, modifier = Modifier.semantics { contentDescription = "Open the source: ${src.name}" }) {
                Text("Open the source"); Spacer(Modifier.width(6.dp)); Icon(Ic.Open, null, Modifier.size(16.dp))
            }
            Spacer(Modifier.height(20.dp))
        }
        Text("Quotations are the source's own words, kept short. Rely on the official text.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

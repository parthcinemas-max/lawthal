package com.lawthal.app.data

import org.json.JSONArray
import org.json.JSONObject

/** One piece of evidence: the source's own words behind a sentence. */
data class Evidence(val source: Int, val quote: String, val note: String)

/** One sentence we say, what kind of statement it is, and its evidence. */
data class Claim(val text: String, val kind: String, val evidence: List<Evidence>) {
    val isFact get() = kind == "fact"
}

data class Section(val heading: String, val paragraphs: List<List<Claim>>)
data class Source(val title: String, val url: String, val publisher: String, val byline: String, val date: String) {
    val name get() = listOf(publisher, byline).filter { it.isNotBlank() }.joinToString(", ").ifBlank { title }
}
data class Quiz(val q: String, val options: List<String>, val answer: Int, val why: List<Claim>)
data class Image(val id: String, val alt: String, val focusX: Float, val focusY: Float)

data class Article(
    val slug: String, val section: String, val sectionLabel: String, val topic: String, val audience: String,
    val format: String, val publishAt: String, val published: String, val revised: String,
    val eventDate: String, val dateLabel: String, val title: String, val shortTitle: String, val dek: String,
    val court: String, val bench: String, val citation: String, val image: Image?,
    val sections: List<Section>, val takeaways: List<List<Claim>>, val forCorporates: List<Claim>, val forStudents: List<Claim>,
    val statutes: List<String>, val tags: List<String>, val sources: List<Source>, val quiz: List<Quiz>,
    val seriesPart: Int, val seriesTotal: Int, val url: String,
) {
    val minutes: Int get() = maxOf(1, Math.round(wordCount / 220f))
    private val wordCount: Int by lazy {
        (sections.flatMap { s -> listOf(s.heading) + s.paragraphs.flatten().map { it.text } } +
            takeaways.flatten().map { it.text } + forCorporates.map { it.text } + forStudents.map { it.text })
            .sumOf { it.split(Regex("\\s+")).count(String::isNotBlank) }
    }
    /** All text a search looks through. */
    val haystack: String by lazy {
        listOf(title, dek, court, bench, citation, sectionLabel, topic, tags.joinToString(" "), statutes.joinToString(" "))
            .joinToString(" · ").lowercase()
    }
}

data class SiteSection(val id: String, val label: String, val navLabel: String, val beat: String)
data class Page(val id: String, val title: String, val html: String)

data class Feed(
    val generated: String, val siteUrl: String, val name: String, val motto: String, val tagline: String,
    val publisherName: String, val sections: List<SiteSection>, val pages: List<Page>, val articles: List<Article>,
) {
    fun article(slug: String) = articles.firstOrNull { it.slug == slug }
    fun page(id: String) = pages.firstOrNull { it.id == id }
    fun section(id: String) = sections.firstOrNull { it.id == id }

    companion object {
        fun parse(text: String): Feed {
            val o = JSONObject(text)
            val site = o.getJSONObject("site")
            return Feed(
                generated = o.optString("generated"), siteUrl = o.optString("siteUrl"),
                name = site.optString("name", "Lawthal"), motto = site.optString("motto"), tagline = site.optString("tagline"),
                publisherName = site.optString("publisherName"),
                sections = site.getJSONArray("sections").objects().map {
                    SiteSection(it.getString("id"), it.getString("label"), it.optString("navLabel"), it.optString("beat"))
                },
                pages = o.getJSONArray("pages").objects().map { Page(it.getString("id"), it.getString("title"), it.getString("html")) },
                articles = o.getJSONArray("articles").objects().map(::article),
            )
        }

        private fun article(o: JSONObject): Article {
            val img = o.optJSONObject("image")
            val series = o.optJSONObject("series")
            return Article(
                slug = o.getString("slug"), section = o.getString("section"), sectionLabel = o.optString("sectionLabel"),
                topic = o.optString("topic"), audience = o.optString("audience"), format = o.optString("format", "Analysis"),
                publishAt = o.optString("publishAt"), published = o.optString("published"), revised = o.optString("revised"),
                eventDate = o.optString("eventDate"), dateLabel = o.optString("dateLabel"), title = o.getString("title"),
                shortTitle = o.optString("shortTitle"), dek = o.optString("dek"), court = o.optString("court"),
                bench = o.optString("bench"), citation = o.optString("citation"),
                image = img?.let {
                    val f = it.optString("focus", "50% 50%").split(" ").map { p -> p.trimEnd('%').toFloatOrNull()?.div(100f) ?: .5f }
                    Image(it.getString("id"), it.optString("alt"), f.getOrElse(0) { .5f }, f.getOrElse(1) { .5f })
                },
                sections = o.getJSONArray("sections").objects().map { s ->
                    Section(s.getString("heading"), s.getJSONArray("paragraphs").arrays().map(::claims))
                },
                takeaways = o.getJSONArray("takeaways").arrays().map(::claims),
                forCorporates = claims(o.optJSONArray("forCorporates")), forStudents = claims(o.optJSONArray("forStudents")),
                statutes = o.optJSONArray("statutes").strings(), tags = o.optJSONArray("tags").strings(),
                sources = o.getJSONArray("sources").objects().map {
                    Source(it.optString("title"), it.optString("url"), it.optString("publisher"), it.optString("byline"), it.optString("date"))
                },
                quiz = (o.optJSONArray("quiz") ?: JSONArray()).objects().map {
                    Quiz(it.getString("q"), it.getJSONArray("options").strings(), it.optInt("answer"), claims(it.optJSONArray("why")))
                },
                seriesPart = series?.optInt("part") ?: 0, seriesTotal = series?.optInt("total") ?: 0,
                url = o.optString("url"),
            )
        }

        private fun claims(a: JSONArray?): List<Claim> = (a ?: JSONArray()).objects().map { c ->
            Claim(c.getString("t"), c.optString("k", "fact"), (c.optJSONArray("e") ?: JSONArray()).objects().map {
                Evidence(it.getInt("s"), it.optString("q"), it.optString("n"))
            })
        }

        private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }
        private fun JSONArray.arrays() = (0 until length()).map { getJSONArray(it) }
        private fun JSONArray?.strings(): List<String> = if (this == null) emptyList() else (0 until length()).map { getString(it) }
    }
}

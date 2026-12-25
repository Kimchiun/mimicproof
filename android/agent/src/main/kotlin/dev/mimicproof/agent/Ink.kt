package dev.mimicproof.agent

import android.graphics.Bitmap
import android.graphics.Rect
import android.graphics.Region
import android.graphics.RegionIterator
import kotlin.math.abs
import kotlin.math.max

/** How strongly something is drawn: the largest step in brightness between points next to each other, from 0 to 255. A color that changes slowly, as in a gradient, is no step. */
class Ink(private val picture: Bitmap) {
    private val all = Rect(0, 0, picture.width, picture.height)

    /** Whether the whole area has one color. Windows that forbid pictures come out black. */
    fun flat(area: Rect): Boolean {
        val r = Rect(area)
        if (!r.intersect(all)) return true
        var first: Int? = null
        for (y in r.top until r.bottom step max(1, r.height() / GRID)) for (x in r.left until r.right step max(1, r.width() / GRID)) {
            val p = picture.getPixel(x, y)
            if (first == null) first = p else if (p != first) return false
        }
        return true
    }

    fun steps(area: Region): Int {
        var most = 0
        val parts = RegionIterator(area)
        val r = Rect()
        while (parts.next(r)) if (r.intersect(all)) most = max(most, steps(r))
        return most
    }

    fun steps(area: Rect): Int {
        val r = Rect(area)
        if (!r.intersect(all) || r.width() <= APART || r.height() <= APART) return 0
        val w = r.width()
        val points = IntArray(w * r.height()).also { picture.getPixels(it, 0, w, r.left, r.top, w, r.height()) }
        for (i in points.indices) points[i] = bright(points[i])
        val counts = IntArray(256)
        for (y in 0 until r.height()) for (x in 0 until w) {
            val i = y * w + x
            val across = if (x + APART < w) abs(points[i] - points[i + APART]) else 0
            val down = if (y + APART < r.height()) abs(points[i] - points[i + APART * w]) else 0
            counts[max(across, down)]++
        }
        // One or two odd points are no letter.
        var seen = 0
        for (step in 255 downTo 0) { seen += counts[step]; if (seen >= FEW) return step }
        return 0
    }

    private fun bright(p: Int) = ((p shr 16 and 255) * 299 + (p shr 8 and 255) * 587 + (p and 255) * 114) / 1000

    private companion object {
        const val GRID = 40
        /** Letters have soft edges, so the points compared are a little apart. */
        const val APART = 2
        const val FEW = 4
    }
}

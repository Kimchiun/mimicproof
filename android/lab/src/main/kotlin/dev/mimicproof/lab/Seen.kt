package dev.mimicproof.lab

import android.app.AlertDialog
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.PopupWindow
import android.widget.ScrollView
import android.widget.TextView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import android.app.Dialog as AppDialog
import androidx.compose.ui.graphics.Color as Ink

/**
 * One text, "Order complete", and something that may keep people from reading it. The names say what: seenPlain can be read, seenOpaque cannot.
 * Whether people can read it was decided by looking at the phone, not by a tool.
 */
class Seen(private val app: MainActivity, private val slot: FrameLayout) {
    private fun at(gravity: Int = Gravity.CENTER, width: Int = WRAP_CONTENT, height: Int = WRAP_CONTENT) = FrameLayout.LayoutParams(width, height, gravity)
    private fun text(s: String = "Order complete") = TextView(app).apply { text = s; textSize = 20f; setTextColor(Color.BLACK) }
    private fun message(v: TextView = text()) = v.also { slot.addView(it, at()) }
    private fun plain(color: Int) = View(app).apply { setBackgroundColor(color) }
    private fun over(v: View): View = v.also { slot.addView(it, at(Gravity.CENTER, MATCH_PARENT, MATCH_PARENT)) }
    private fun compose(content: @androidx.compose.runtime.Composable () -> Unit) = slot.addView(ComposeView(app).apply { setContent { content() } }, at(Gravity.TOP, MATCH_PARENT, MATCH_PARENT))

    fun show(screen: String) {
        when (screen) {
            "seenPlain" -> message()
            "seenOpaque" -> { message(); over(plain(Color.WHITE)) }
            // The words of the cover lie right over ours.
            "seenOpaqueText" -> { message(); over(text("Loading, please wait").apply { gravity = Gravity.CENTER; setBackgroundColor(Color.WHITE) }) }
            "seenShade" -> { message(); over(plain(Color.argb(140, 0, 0, 0))) }
            "seenHeavy" -> { message(); over(plain(Color.argb(250, 255, 255, 255))) }
            "seenClear" -> { message(); over(FrameLayout(app)) }
            "seenPicture" -> { message(); over(ImageView(app).apply { scaleType = ImageView.ScaleType.FIT_XY; setImageBitmap(photo()) }) }
            "seenGradient" -> { message(); over(View(app).apply { background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(Color.rgb(90, 120, 220), Color.rgb(200, 90, 160))) }) }
            "seenShadeText" -> { message(); over(text("Loading").apply { gravity = Gravity.CENTER_HORIZONTAL or Gravity.TOP; setBackgroundColor(Color.argb(140, 255, 255, 255)) }) }
            "seenDialog" -> { message(); dialog() }
            // Darker, but it can still be read.
            "seenDim" -> { slot.addView(text(), at(Gravity.TOP)); dialog() }
            "seenDimSecure" -> { app.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE); slot.addView(text(), at(Gravity.TOP)); dialog() }
            "seenDimCompose" -> compose { Box(Modifier.fillMaxSize(), Alignment.TopCenter) { Text("Order complete", fontSize = 20.sp); Dialog({}) { Text("Notice", Modifier.background(Ink.White), fontSize = 20.sp) } } }
            // A sheet at the bottom. Its window takes the whole screen, but the message can be read above it.
            "seenSheet" -> { slot.addView(text(), at(Gravity.TOP)); full { setBackgroundColor(Color.argb(90, 0, 0, 0)); addView(text("Choose a size").apply { setBackgroundColor(Color.WHITE) }, at(Gravity.BOTTOM, MATCH_PARENT, app.dp(200))) } }
            // Dialogs that hide all of the screen behind them. The first one says so to Android, the others do not.
            "fullPlain" -> { message(); AppDialog(app, android.R.style.Theme_Material_Light_NoActionBar).apply { setContentView(text("Edit profile")) }.show() }
            "fullClear" -> { message(); full { setBackgroundColor(Color.WHITE); addView(text("Edit profile")) } }
            "fullBar" -> { message(); full { setBackgroundColor(Color.WHITE); addView(plain(Color.rgb(40, 60, 160)), at(Gravity.TOP, MATCH_PARENT, app.dp(56))); addView(text("Edit profile"), at()) } }
            "fullCompose" -> compose { Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Order complete", fontSize = 20.sp); Dialog({}, DialogProperties(usePlatformDefaultWidth = false)) { Box(Modifier.fillMaxSize().background(Ink.White)) { Text("Edit profile", fontSize = 20.sp) } } } }
            "seenPopup" -> { message(); popup(true) }
            "seenBubble" -> { message(); popup(false) }
            "seenKeyboard" -> {
                slot.addView(text(), at(Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
                val field = EditText(app)
                slot.addView(field, at(Gravity.TOP, MATCH_PARENT))
                field.requestFocus()
                field.post { app.getSystemService(InputMethodManager::class.java).showSoftInput(field, 0) }
            }
            // It comes earlier in the tree, but its elevation puts it on top.
            "seenRaised" -> { over(plain(Color.WHITE).apply { elevation = 20f }); message() }
            // The other way around: it comes later, but the message lies higher.
            "seenLowered" -> { message().elevation = 20f; over(plain(Color.WHITE)) }
            "seenFaint" -> message().alpha = 0f
            "seenFaintAround" -> slot.addView(FrameLayout(app).apply { alpha = 0f; addView(text()) }, at())
            "seenFaintScroll" -> slot.addView(ScrollView(app).apply { addView(FrameLayout(app).apply { addView(text().apply { alpha = 0f }, at(Gravity.TOP)); addView(View(app), FrameLayout.LayoutParams(1, app.dp(2_000))) }) }, at(Gravity.TOP, MATCH_PARENT, MATCH_PARENT))
            "seenInvisible" -> message().visibility = View.INVISIBLE
            "seenSameColor" -> message().setTextColor(Color.rgb(250, 250, 250))
            "seenClipped" -> slot.addView(FrameLayout(app).apply { addView(text().apply { translationY = app.dp(80).toFloat() }, at()) }, at(width = app.dp(200), height = app.dp(60)))
            "seenPartly" -> { message(); slot.addView(plain(Color.WHITE), FrameLayout.LayoutParams(app.dp(200), app.dp(400), Gravity.CENTER_VERTICAL or Gravity.END)) }
            // Pictures of it come out black.
            "seenSecure" -> { app.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE); message() }
            "seenComposePlain" -> compose { Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Order complete", fontSize = 20.sp) } }
            "seenComposeOpaque" -> compose { Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Order complete", fontSize = 20.sp); Box(Modifier.fillMaxSize().background(Ink.White)) } }
            "seenComposeShade" -> compose { Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Order complete", fontSize = 20.sp); Box(Modifier.fillMaxSize().background(Ink(0x8C000000))) } }
            "seenComposeOpaqueText" -> compose { Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Order complete", fontSize = 20.sp); Box(Modifier.fillMaxSize().background(Ink.White), Alignment.Center) { Text("Loading, please wait", fontSize = 20.sp) } } }
            // Drawn by hand, so nothing about it is told to anyone.
            "seenComposePicture" -> compose { Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Order complete", fontSize = 20.sp); Canvas(Modifier.fillMaxSize()) { drawRect(Ink(0xFF3060A0)); for (i in 0..60) drawLine(Ink.White, Offset(0f, i * 40f), Offset(size.width, i * 40f + 300f), 6f) } } }
            "seenComposeFaint" -> compose { Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Order complete", Modifier.alpha(0f), fontSize = 20.sp) } }
            else -> error("unknown screen: $screen")
        }
    }

    /** A dialog as large as the screen, in a window that may let things show through. */
    private fun full(content: FrameLayout.() -> Unit) = AppDialog(app, android.R.style.Theme_Translucent_NoTitleBar).apply { setContentView(FrameLayout(app).apply(content)) }.show()
    private fun dialog() { AlertDialog.Builder(app).setTitle("Notice").setMessage("The shop closes at nine today.\n\nOrders after that are sent tomorrow.").setPositiveButton("Close", null).show() }

    private fun popup(touchable: Boolean) = slot.post {
        PopupWindow(text("New: gift wrapping").apply { setBackgroundColor(Color.rgb(255, 240, 180)); gravity = Gravity.CENTER }, app.dp(280), app.dp(160)).apply { isTouchable = touchable }.showAtLocation(slot, Gravity.CENTER, 0, 0)
    }

    /** Stripes stand in for a photo: many colors and sharp edges. */
    private fun photo(): Bitmap = Bitmap.createBitmap(270, 500, Bitmap.Config.ARGB_8888).also { b ->
        val c = android.graphics.Canvas(b)
        val p = Paint()
        p.shader = LinearGradient(0f, 0f, 270f, 500f, Color.rgb(40, 90, 60), Color.rgb(220, 200, 120), Shader.TileMode.CLAMP)
        c.drawPaint(p)
        p.shader = null
        p.strokeWidth = 5f
        for (i in 0..40) { p.color = if (i % 2 == 0) Color.WHITE else Color.rgb(30, 40, 30); c.drawLine(0f, i * 20f, 270f, i * 20f - 90f, p) }
    }
}

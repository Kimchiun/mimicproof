package dev.mimicproof.lab

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

/** The same situations made with Compose. */
@Composable
fun Composed(screen: String, ready: Long, hit: (String) -> Unit, note: (String) -> Unit) {
    if (screen == "composeForm") return Form(hit)
    var on by remember { mutableStateOf(screen != "composeDisabled" && screen != "composeDisabledThenOn") }
    if (screen == "composeDisabledThenOn") LaunchedEffect(Unit) { delay(ready); on = true; note("ready enabled") }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        if (screen == "composeGroupDisabled") Column(Modifier.background(Color.LightGray).clickable(enabled = false) { hit("pay") }.padding(24.dp)) { Text("Pay"); Text("$4.50") }
        else Button(onClick = { hit("pay") }, enabled = on) { Text("Pay") }
        if (screen == "composeVeil") Box(Modifier.fillMaxSize().background(Color(0x8C000000)).clickable { hit("veil") }) { Text("Loading", color = Color.White) }
        // It takes every tap, but says nothing about that to anyone.
        if (screen == "composeGlass") Box(Modifier.fillMaxSize().pointerInput(Unit) { awaitEachGesture { awaitFirstDown().consume(); hit("glass") } })
    }
}

/** Fields as most Compose apps have them: what was typed is in the field when the next frame is drawn. */
@Composable
private fun Form(hit: (String) -> Unit) {
    var email by remember { mutableStateOf("") }; var password by remember { mutableStateOf("") }; var code by remember { mutableStateOf("") }; var phone by remember { mutableStateOf("") }
    // What was typed goes to another thread first, as in apps that keep it apart from the screen.
    val go = rememberCoroutineScope(); val kept = remember { MutableStateFlow("") }; val city by kept.collectAsState()
    Column {
        TextField(city, { t -> go.launch(Dispatchers.Default) { kept.value = t } }, label = { Text("City") })
        TextField(email, { email = it }, label = { Text("Email") })
        TextField(password, { password = it }, label = { Text("Password") }, visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
        TextField(code, { code = it.take(3) }, label = { Text("Code") })
        TextField(phone, { t -> phone = t.filter(Char::isDigit).let { d -> listOf(d.take(3), d.drop(3).take(4), d.drop(7)).filter { it.isNotEmpty() }.joinToString("-") } }, label = { Text("Phone") })
        Button({ hit("login $email ${password.length}") }) { Text("Log in") }
    }
}

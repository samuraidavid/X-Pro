import type { AndroidProjectFile } from './types';

export const uiFiles: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/xpro/voice/ui/theme/Theme.kt',
    name: 'Theme.kt',
    category: 'Compose UI',
    language: 'kotlin',
    summary: 'Material 3 dark color scheme with sky blue (#38BDF8) accent matching the X Pro design.',
    content: `package com.xpro.voice.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val XProCanvas = Color(0xFF0A0E14)
val XProSurface = Color(0xFF111722)
val XProElevated = Color(0xFF17202E)
val XProHairline = Color(0xFF233044)
val XProSky = Color(0xFF38BDF8)
val XProSkyDim = Color(0xFF0C4A6E)
val XProDanger = Color(0xFFEF4444)
val XProTextPrimary = Color(0xFFF1F5F9)
val XProTextSecondary = Color(0xFF94A3B8)

private val XProColorScheme = darkColorScheme(
    primary = XProSky,
    onPrimary = Color(0xFF061523),
    secondary = Color(0xFF7DD3FC),
    background = XProCanvas,
    onBackground = XProTextPrimary,
    surface = XProSurface,
    onSurface = XProTextPrimary,
    surfaceVariant = XProElevated,
    onSurfaceVariant = XProTextSecondary,
    outline = XProHairline,
    error = XProDanger,
)

@Composable
fun XProTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = XProColorScheme,
        content = content,
    )
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/MainActivity.kt',
    name: 'MainActivity.kt',
    category: 'Compose UI',
    language: 'kotlin',
    summary: 'Jetpack Compose navigation host connecting Setup, Main Listening, and Settings screens.',
    content: `package com.xpro.voice

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.xpro.voice.data.XProSettings
import com.xpro.voice.ui.MainScreen
import com.xpro.voice.ui.SettingsScreen
import com.xpro.voice.ui.SetupScreen
import com.xpro.voice.ui.theme.XProTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val settingsRepo = (application as XProApplication).settingsRepository

        setContent {
            XProTheme {
                val navController = rememberNavController()
                val scope = rememberCoroutineScope()
                val settings by settingsRepo.settingsFlow.collectAsState(initial = XProSettings())
                val startRoute = if (settings.setupCompleted) "main" else "setup"

                NavHost(navController = navController, startDestination = startRoute) {
                    composable("setup") {
                        SetupScreen(
                            onFinished = {
                                scope.launch {
                                    settingsRepo.setSetupCompleted(true)
                                    navController.navigate("main") {
                                        popUpTo("setup") { inclusive = true }
                                    }
                                }
                            },
                        )
                    }
                    composable("main") {
                        MainScreen(
                            wakePhrase = settings.wakePhrase,
                            onOpenSettings = { navController.navigate("settings") },
                            onOpenSetup = { navController.navigate("setup") },
                        )
                    }
                    composable("settings") {
                        SettingsScreen(
                            settings = settings,
                            onSaveWakePhrase = { phrase ->
                                scope.launch { settingsRepo.setWakePhrase(phrase) }
                            },
                            onSaveAlias = { alias, app ->
                                scope.launch { settingsRepo.saveAlias(alias, app) }
                            },
                            onRemoveAlias = { alias ->
                                scope.launch { settingsRepo.removeAlias(alias) }
                            },
                            onSelectEngine = { engine ->
                                scope.launch { settingsRepo.setEngineType(engine) }
                            },
                            onBack = { navController.popBackStack() },
                        )
                    }
                }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/ui/SetupScreen.kt',
    name: 'SetupScreen.kt',
    category: 'Compose UI',
    language: 'kotlin',
    summary: 'First-launch step-by-step permission wizard asking for each permission one by one plus Accessibility and Notification Access buttons.',
    content: `package com.xpro.voice.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.xpro.voice.service.XProAccessibilityService
import com.xpro.voice.ui.theme.XProCanvas
import com.xpro.voice.ui.theme.XProHairline
import com.xpro.voice.ui.theme.XProSky
import com.xpro.voice.ui.theme.XProSurface
import com.xpro.voice.ui.theme.XProTextPrimary
import com.xpro.voice.ui.theme.XProTextSecondary

private data class SetupStep(
    val title: String,
    val description: String,
    val runtimePermission: String? = null,
    val actionLabel: String,
    val kind: StepKind,
)

private enum class StepKind { RUNTIME, ACCESSIBILITY, NOTIFICATION_ACCESS }

@Composable
fun SetupScreen(onFinished: () -> Unit) {
    val context = LocalContext.current
    var refreshTick by remember { mutableIntStateOf(0) }

    val steps = remember {
        buildList {
            add(
                SetupStep(
                    title = "Microphone",
                    description = "Listen offline for your wake phrase and voice commands.",
                    runtimePermission = Manifest.permission.RECORD_AUDIO,
                    actionLabel = "Allow Microphone",
                    kind = StepKind.RUNTIME,
                ),
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(
                    SetupStep(
                        title = "Notifications",
                        description = "Show the persistent listening notification with a Stop button.",
                        runtimePermission = Manifest.permission.POST_NOTIFICATIONS,
                        actionLabel = "Allow Notifications",
                        kind = StepKind.RUNTIME,
                    ),
                )
            }
            add(
                SetupStep(
                    title = "Contacts",
                    description = "Look up contact names when calling or messaging.",
                    runtimePermission = Manifest.permission.READ_CONTACTS,
                    actionLabel = "Allow Contacts",
                    kind = StepKind.RUNTIME,
                ),
            )
            add(
                SetupStep(
                    title = "Phone Calls",
                    description = "Place calls after you confirm the contact name aloud.",
                    runtimePermission = Manifest.permission.CALL_PHONE,
                    actionLabel = "Allow Phone Calls",
                    kind = StepKind.RUNTIME,
                ),
            )
            add(
                SetupStep(
                    title = "SMS Messaging",
                    description = "Send plain text messages after read-back confirmation.",
                    runtimePermission = Manifest.permission.SEND_SMS,
                    actionLabel = "Allow SMS",
                    kind = StepKind.RUNTIME,
                ),
            )
            add(
                SetupStep(
                    title = "Accessibility Service",
                    description = "Required for Home, Back, close app, scroll, screenshot, and WhatsApp/Messenger send.",
                    actionLabel = "Open Accessibility Settings",
                    kind = StepKind.ACCESSIBILITY,
                ),
            )
            add(
                SetupStep(
                    title = "Notification Access",
                    description = "Lets X Pro read your unread messages and reply by voice.",
                    actionLabel = "Open Notification Access",
                    kind = StepKind.NOTIFICATION_ACCESS,
                ),
            )
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { refreshTick++ }

    val nextIncomplete = remember(refreshTick) {
        steps.indexOfFirst { !isStepGranted(context, it) }.let { if (it == -1) steps.lastIndex else it }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(XProCanvas)
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
    ) {
        Spacer(Modifier.height(24.dp))
        Text("X Pro Setup", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = XProTextPrimary)
        Spacer(Modifier.height(8.dp))
        Text(
            "Grant each permission one by one. X Pro works offline and never requests internet access.",
            fontSize = 14.sp,
            color = XProTextSecondary,
        )
        Spacer(Modifier.height(24.dp))

        steps.forEachIndexed { index, step ->
            val granted = isStepGranted(context, step)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp)
                    .background(XProSurface, RoundedCornerShape(16.dp))
                    .border(
                        width = 1.dp,
                        color = if (index == nextIncomplete && !granted) XProSky else XProHairline,
                        shape = RoundedCornerShape(16.dp),
                    )
                    .padding(16.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        "\${index + 1}. \${step.title}",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = XProTextPrimary,
                    )
                    Text(
                        if (granted) "Granted" else "Needed",
                        fontSize = 12.sp,
                        color = if (granted) XProSky else XProTextSecondary,
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(step.description, fontSize = 13.sp, color = XProTextSecondary)
                if (!granted) {
                    Spacer(Modifier.height(12.dp))
                    OutlinedButton(
                        onClick = {
                            when (step.kind) {
                                StepKind.RUNTIME -> step.runtimePermission?.let(permissionLauncher::launch)
                                StepKind.ACCESSIBILITY -> context.startActivity(
                                    Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS),
                                )
                                StepKind.NOTIFICATION_ACCESS -> context.startActivity(
                                    Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS),
                                )
                            }
                            refreshTick++
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(step.actionLabel, color = XProSky)
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))
        Button(
            onClick = onFinished,
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp),
            colors = ButtonDefaults.buttonColors(containerColor = XProSky),
            shape = RoundedCornerShape(14.dp),
        ) {
            Text("Continue to X Pro", fontWeight = FontWeight.SemiBold)
        }
    }
}

private fun isStepGranted(context: Context, step: SetupStep): Boolean = when (step.kind) {
    StepKind.RUNTIME -> step.runtimePermission?.let {
        ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
    } ?: true
    StepKind.ACCESSIBILITY -> XProAccessibilityService.instance != null
    StepKind.NOTIFICATION_ACCESS -> {
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners",
        ).orEmpty()
        enabled.contains(context.packageName)
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/ui/MainScreen.kt',
    name: 'MainScreen.kt',
    category: 'Compose UI',
    language: 'kotlin',
    summary: 'Main listening screen with large round start/stop button, status line, big stop button, and scrolling command log.',
    content: `package com.xpro.voice.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xpro.voice.data.XProRuntimeState
import com.xpro.voice.service.VoiceControlService
import com.xpro.voice.ui.theme.XProCanvas
import com.xpro.voice.ui.theme.XProDanger
import com.xpro.voice.ui.theme.XProHairline
import com.xpro.voice.ui.theme.XProSky
import com.xpro.voice.ui.theme.XProSkyDim
import com.xpro.voice.ui.theme.XProSurface
import com.xpro.voice.ui.theme.XProTextPrimary
import com.xpro.voice.ui.theme.XProTextSecondary

@Composable
fun MainScreen(
    wakePhrase: String,
    onOpenSettings: () -> Unit,
    onOpenSetup: () -> Unit,
) {
    val context = LocalContext.current
    val isListening by XProRuntimeState.isListening.collectAsState()
    val status by XProRuntimeState.status.collectAsState()
    val logs by XProRuntimeState.logs.collectAsState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(XProCanvas)
            .padding(horizontal = 20.dp, vertical = 18.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(16.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("X Pro", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = XProTextPrimary)
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onOpenSetup) {
                    Text("Permissions", color = XProTextSecondary)
                }
                IconButton(onClick = onOpenSettings) {
                    Icon(Icons.Rounded.Settings, contentDescription = "Settings", tint = XProTextPrimary)
                }
            }
        }

        Spacer(Modifier.height(28.dp))

        // Large round start / stop listening button
        Box(
            modifier = Modifier
                .size(168.dp)
                .clip(CircleShape)
                .background(if (isListening) XProSkyDim else XProSurface)
                .border(
                    width = 3.dp,
                    color = if (isListening) XProSky else XProHairline,
                    shape = CircleShape,
                )
                .clickable {
                    if (isListening) {
                        VoiceControlService.stop(context)
                    } else {
                        VoiceControlService.start(context)
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(
                    imageVector = if (isListening) Icons.Rounded.Stop else Icons.Rounded.Mic,
                    contentDescription = if (isListening) "Stop listening" else "Start listening",
                    tint = XProSky,
                    modifier = Modifier.size(48.dp),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = if (isListening) "Listening" else "Start",
                    color = XProTextPrimary,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        Spacer(Modifier.height(18.dp))
        Text(
            text = status,
            color = XProTextPrimary,
            fontSize = 15.sp,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = "Wake phrase: \\"\$wakePhrase\\" · Say \\"X Pro stop\\" to halt",
            color = XProTextSecondary,
            fontSize = 12.sp,
            textAlign = TextAlign.Center,
        )

        Spacer(Modifier.height(18.dp))
        Button(
            onClick = { VoiceControlService.stop(context) },
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = if (isListening) XProDanger else XProSurface,
                contentColor = if (isListening) Color.White else XProTextSecondary,
            ),
            shape = RoundedCornerShape(14.dp),
            enabled = isListening,
        ) {
            Text("Stop Listening", fontWeight = FontWeight.SemiBold)
        }

        Spacer(Modifier.height(22.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Recent Commands", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = XProTextPrimary)
            if (logs.isNotEmpty()) {
                TextButton(onClick = { XProRuntimeState.clearLogs() }) {
                    Text("Clear", color = XProSky, fontSize = 12.sp)
                }
            }
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .background(XProSurface, RoundedCornerShape(16.dp))
                .border(1.dp, XProHairline, RoundedCornerShape(16.dp))
                .padding(horizontal = 14.dp),
        ) {
            if (logs.isEmpty()) {
                item {
                    Text(
                        "No commands yet. Tap Start and say \\"\$wakePhrase, open Spotify\\".",
                        color = XProTextSecondary,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(vertical = 24.dp),
                    )
                }
            } else {
                items(logs) { entry ->
                    Column(modifier = Modifier.padding(vertical = 12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                entry.command,
                                color = XProTextPrimary,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Medium,
                            )
                            Text(entry.timestamp, color = XProTextSecondary, fontSize = 11.sp)
                        }
                        Spacer(Modifier.height(3.dp))
                        Text(entry.reply, color = XProSky, fontSize = 13.sp)
                    }
                    HorizontalDivider(color = XProHairline)
                }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/ui/SettingsScreen.kt',
    name: 'SettingsScreen.kt',
    category: 'Compose UI',
    language: 'kotlin',
    summary: 'Settings screen to edit the wake phrase, manage custom app aliases, and toggle SpeechRecognizer vs Vosk.',
    content: `package com.xpro.voice.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xpro.voice.data.SpeechEngineType
import com.xpro.voice.data.XProSettings
import com.xpro.voice.ui.theme.XProCanvas
import com.xpro.voice.ui.theme.XProHairline
import com.xpro.voice.ui.theme.XProSky
import com.xpro.voice.ui.theme.XProSurface
import com.xpro.voice.ui.theme.XProTextPrimary
import com.xpro.voice.ui.theme.XProTextSecondary

@Composable
fun SettingsScreen(
    settings: XProSettings,
    onSaveWakePhrase: (String) -> Unit,
    onSaveAlias: (String, String) -> Unit,
    onRemoveAlias: (String) -> Unit,
    onSelectEngine: (SpeechEngineType) -> Unit,
    onBack: () -> Unit,
) {
    var wakeDraft by remember(settings.wakePhrase) { mutableStateOf(settings.wakePhrase) }
    var aliasWord by remember { mutableStateOf("") }
    var aliasTarget by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(XProCanvas)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
    ) {
        Spacer(Modifier.height(14.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(
                    Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = XProTextPrimary,
                )
            }
            Text("Settings", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = XProTextPrimary)
        }

        Spacer(Modifier.height(20.dp))
        Text("Wake Phrase", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = XProTextPrimary)
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = wakeDraft,
            onValueChange = { wakeDraft = it },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Spoken wake phrase") },
        )
        Spacer(Modifier.height(10.dp))
        Button(
            onClick = { onSaveWakePhrase(wakeDraft) },
            colors = ButtonDefaults.buttonColors(containerColor = XProSky),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text("Save Wake Phrase")
        }

        Spacer(Modifier.height(28.dp))
        Text("Offline Speech Engine", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = XProTextPrimary)
        Spacer(Modifier.height(8.dp))
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(XProSurface, RoundedCornerShape(14.dp))
                .border(1.dp, XProHairline, RoundedCornerShape(14.dp))
                .padding(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(
                    selected = settings.engineType == SpeechEngineType.SPEECH_RECOGNIZER,
                    onClick = { onSelectEngine(SpeechEngineType.SPEECH_RECOGNIZER) },
                )
                Column {
                    Text("Android SpeechRecognizer (Offline)", color = XProTextPrimary, fontSize = 14.sp)
                    Text("Uses downloaded on-device language pack", color = XProTextSecondary, fontSize = 12.sp)
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(
                    selected = settings.engineType == SpeechEngineType.VOSK,
                    onClick = { onSelectEngine(SpeechEngineType.VOSK) },
                )
                Column {
                    Text("Vosk Offline Model", color = XProTextPrimary, fontSize = 14.sp)
                    Text("Fallback when system SpeechRecognizer drops out", color = XProTextSecondary, fontSize = 12.sp)
                }
            }
        }

        Spacer(Modifier.height(28.dp))
        Text("Custom App Aliases", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = XProTextPrimary)
        Spacer(Modifier.height(4.dp))
        Text(
            "Example: saying \\"open music\\" opens Spotify.",
            color = XProTextSecondary,
            fontSize = 12.sp,
        )
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = aliasWord,
                onValueChange = { aliasWord = it },
                singleLine = true,
                modifier = Modifier.weight(1f),
                label = { Text("Spoken word") },
            )
            OutlinedTextField(
                value = aliasTarget,
                onValueChange = { aliasTarget = it },
                singleLine = true,
                modifier = Modifier.weight(1f),
                label = { Text("App name") },
            )
        }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = {
                if (aliasWord.isNotBlank() && aliasTarget.isNotBlank()) {
                    onSaveAlias(aliasWord, aliasTarget)
                    aliasWord = ""
                    aliasTarget = ""
                }
            },
        ) {
            Text("Add Alias", color = XProSky)
        }

        Spacer(Modifier.height(12.dp))
        settings.customAliases.forEach { (spoken, target) ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp)
                    .background(XProSurface, RoundedCornerShape(12.dp))
                    .border(1.dp, XProHairline, RoundedCornerShape(12.dp))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("\\"\$spoken\\" -> \$target", color = XProTextPrimary, fontSize = 14.sp)
                IconButton(onClick = { onRemoveAlias(spoken) }) {
                    Icon(
                        Icons.Rounded.Delete,
                        contentDescription = "Remove alias \$spoken",
                        tint = XProTextSecondary,
                    )
                }
            }
        }
    }
}
`,
  },
];

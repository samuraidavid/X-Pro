import type { AndroidProjectFile } from './types';

export const commandsFiles: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/xpro/voice/commands/CommandMatcher.kt',
    name: 'CommandMatcher.kt',
    category: 'Commands',
    language: 'kotlin',
    highlighted: true,
    summary: 'Single clear file for matching spoken text to fixed offline commands. Add new voice commands right here.',
    content: `package com.xpro.voice.commands

import java.util.Locale

/**
 * X Pro Command Matcher
 *
 * Every fixed voice command lives in this one file.
 * No LLM, no internet, no cloud lookup.
 *
 * How to add a command:
 *   1. Add a sealed variant in CommandModels.kt.
 *   2. Add a pattern rule in [matchCommand] below.
 *   3. Execute the action in ActionExecutor.kt.
 */
object CommandMatcher {

    fun normalize(raw: String): String =
        raw.lowercase(Locale.ROOT)
            .replace(Regex("[^a-z0-9'\\\\s]"), " ")
            .replace(Regex("\\\\s+"), " ")
            .trim()

    fun stripWakePhrase(transcript: String, wakePhrase: String): String? {
        val text = normalize(transcript)
        val wake = normalize(wakePhrase)
        if (wake.isEmpty()) return text
        val idx = text.indexOf(wake)
        if (idx == -1) return null
        return text.substring(idx + wake.length).trim()
    }

    fun matchConfirmation(transcript: String): ConfirmationReply {
        val t = normalize(transcript)
        return when {
            t in setOf("cancel", "stop", "no", "never mind", "nevermind", "abort") ||
                t.startsWith("cancel ") -> ConfirmationReply.CANCEL

            t in setOf("yes", "yeah", "yep", "confirm", "send", "send it", "go ahead", "ok", "okay", "call") ->
                ConfirmationReply.CONFIRM

            else -> ConfirmationReply.UNKNOWN
        }
    }

    fun matchCommand(
        transcript: String,
        customAliases: Map<String, String> = emptyMap(),
    ): VoiceCommand {
        val text = normalize(transcript)
        if (text.isEmpty()) return VoiceCommand.Unknown("")

        // Safety stop phrase
        if (text in setOf("x pro stop", "xpro stop", "stop listening", "stop x pro")) {
            return VoiceCommand.StopListening
        }

        // Cancel pending flow
        if (text in setOf("cancel", "never mind", "nevermind")) {
            return VoiceCommand.Cancel
        }

        // Read unread notifications aloud
        if (text in setOf("read my messages", "read messages", "check my messages", "any new messages")) {
            return VoiceCommand.ReadMessages
        }

        // Reply to a contact's latest unread message
        Regex("^(?:reply to|answer)\\\\s+(.+)\$").find(text)?.let { m ->
            return VoiceCommand.ReplyMessage(contactName = m.groupValues[1].trim())
        }

        // Send a message: WhatsApp, Messenger, or default SMS
        Regex("^send (?:a |an )?(whatsapp|messenger|sms|text)?\\\\s*(?:message|text)?\\\\s*to\\\\s+(.+)\$")
            .find(text)?.let { m ->
                val app = when (m.groupValues[1].trim()) {
                    "whatsapp" -> MessagingApp.WHATSAPP
                    "messenger" -> MessagingApp.MESSENGER
                    else -> MessagingApp.SMS
                }
                val contact = m.groupValues[2].trim()
                if (contact.isNotEmpty()) {
                    return VoiceCommand.SendMessage(app = app, contactName = contact)
                }
            }

        Regex("^(?:message|text)\\\\s+(.+?)\\\\s+on\\\\s+(whatsapp|messenger|sms)\$")
            .find(text)?.let { m ->
                val app = when (m.groupValues[2]) {
                    "whatsapp" -> MessagingApp.WHATSAPP
                    "messenger" -> MessagingApp.MESSENGER
                    else -> MessagingApp.SMS
                }
                return VoiceCommand.SendMessage(app = app, contactName = m.groupValues[1].trim())
            }

        Regex("^(?:message|text)\\\\s+(.+)\$").find(text)?.let { m ->
            return VoiceCommand.SendMessage(app = MessagingApp.SMS, contactName = m.groupValues[1].trim())
        }

        // Play song on Spotify (checked before generic "play")
        Regex("^play\\\\s+(.+?)\\\\s+on\\\\s+spotify\$").find(text)?.let { m ->
            return VoiceCommand.PlaySongOnSpotify(query = m.groupValues[1].trim())
        }

        // Search YouTube
        Regex("^search\\\\s+youtube\\\\s+for\\\\s+(.+)\$").find(text)?.let { m ->
            return VoiceCommand.SearchYouTube(query = m.groupValues[1].trim())
        }

        // Phone call (always requires confirmation)
        Regex("^(?:call|dial|phone)\\\\s+(.+)\$").find(text)?.let { m ->
            return VoiceCommand.CallContact(contactName = m.groupValues[1].trim())
        }

        // Open installed app (with custom alias lookup)
        Regex("^(?:open|launch|start)\\\\s+(.+)\$").find(text)?.let { m ->
            val spoken = m.groupValues[1].trim()
            val target = customAliases[spoken] ?: spoken
            return VoiceCommand.OpenApp(spokenName = spoken, targetName = target)
        }

        return when (text) {
            "close app", "close this app", "close the app", "clear app" -> VoiceCommand.CloseApp
            "go home", "home", "home screen" -> VoiceCommand.GoHome
            "go back", "back" -> VoiceCommand.GoBack
            "scroll down", "swipe down" -> VoiceCommand.ScrollDown
            "scroll up", "swipe up" -> VoiceCommand.ScrollUp
            "take screenshot", "take a screenshot", "screenshot" -> VoiceCommand.TakeScreenshot
            "turn on flashlight", "flashlight on", "torch on" -> VoiceCommand.SetFlashlight(true)
            "turn off flashlight", "flashlight off", "torch off" -> VoiceCommand.SetFlashlight(false)
            "what time is it", "what's the time", "tell me the time", "time" -> VoiceCommand.TellTime

            "play", "resume", "resume music" -> VoiceCommand.MediaControl(MediaAction.PLAY)
            "pause", "pause music" -> VoiceCommand.MediaControl(MediaAction.PAUSE)
            "next", "next song", "skip", "skip song" -> VoiceCommand.MediaControl(MediaAction.NEXT)
            "previous", "previous song", "last song" -> VoiceCommand.MediaControl(MediaAction.PREVIOUS)

            "volume up", "louder", "turn it up" -> VoiceCommand.VolumeControl(VolumeAction.UP)
            "volume down", "quieter", "turn it down" -> VoiceCommand.VolumeControl(VolumeAction.DOWN)
            "mute", "mute volume", "silence" -> VoiceCommand.VolumeControl(VolumeAction.MUTE)

            else -> VoiceCommand.Unknown(transcript)
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/commands/CommandModels.kt',
    name: 'CommandModels.kt',
    category: 'Commands',
    language: 'kotlin',
    summary: 'Sealed command variants, messaging apps, contact records, and multi-turn safety states.',
    content: `package com.xpro.voice.commands

enum class MessagingApp(val displayName: String, val packageName: String?) {
    SMS("SMS", null),
    WHATSAPP("WhatsApp", "com.whatsapp"),
    MESSENGER("Messenger", "com.facebook.orca"),
}

enum class MediaAction { PLAY, PAUSE, NEXT, PREVIOUS }
enum class VolumeAction { UP, DOWN, MUTE }
enum class ConfirmationReply { CONFIRM, CANCEL, UNKNOWN }

sealed interface VoiceCommand {
    data class OpenApp(val spokenName: String, val targetName: String) : VoiceCommand
    data object CloseApp : VoiceCommand
    data object GoHome : VoiceCommand
    data object GoBack : VoiceCommand
    data class CallContact(val contactName: String) : VoiceCommand
    data class MediaControl(val action: MediaAction) : VoiceCommand
    data class VolumeControl(val action: VolumeAction) : VoiceCommand
    data class SearchYouTube(val query: String) : VoiceCommand
    data class PlaySongOnSpotify(val query: String) : VoiceCommand
    data object ScrollDown : VoiceCommand
    data object ScrollUp : VoiceCommand
    data object TakeScreenshot : VoiceCommand
    data class SetFlashlight(val enabled: Boolean) : VoiceCommand
    data object TellTime : VoiceCommand
    data class SendMessage(val app: MessagingApp, val contactName: String) : VoiceCommand
    data object ReadMessages : VoiceCommand
    data class ReplyMessage(val contactName: String) : VoiceCommand
    data object Cancel : VoiceCommand
    data object StopListening : VoiceCommand
    data class Unknown(val rawText: String) : VoiceCommand
}

data class ContactMatch(
    val displayName: String,
    val phoneNumber: String,
)

data class PendingMessage(
    val app: MessagingApp,
    val contact: ContactMatch,
    val body: String = "",
    val isReply: Boolean = false,
)

sealed interface ContactChoiceAction {
    data object Call : ContactChoiceAction
    data class Message(val app: MessagingApp, val isReply: Boolean = false) : ContactChoiceAction
}

sealed interface DialogState {
    data object WaitingForWakeWord : DialogState
    data object WaitingForCommand : DialogState
    data class AwaitingCallConfirmation(val contact: ContactMatch) : DialogState
    data class AwaitingContactChoice(
        val candidates: List<ContactMatch>,
        val nextAction: ContactChoiceAction,
    ) : DialogState
    data class AwaitingMessageBody(val pending: PendingMessage) : DialogState
    data class AwaitingMessageConfirmation(val pending: PendingMessage) : DialogState
}
`,
  },
];

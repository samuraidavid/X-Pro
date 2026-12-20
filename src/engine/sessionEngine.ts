import {
  matchCommand,
  matchConfirmation,
  normalizeSpeech,
  stripWakePhrase,
  type MessagingApp,
} from './commandMatcher';

export interface SimContact {
  name: string;
  phone: string;
}

export interface SimUnreadMessage {
  id: string;
  sender: string;
  app: MessagingApp;
  text: string;
  time: string;
}

export interface SimSentMessage {
  id: string;
  recipient: string;
  app: MessagingApp;
  text: string;
  time: string;
  isReply: boolean;
}

export interface SimLogEntry {
  id: string;
  timestamp: string;
  input: string;
  reply: string;
  category: 'command' | 'prompt' | 'safety' | 'error';
}

export interface SimPendingMessage {
  app: MessagingApp;
  contact: SimContact;
  body: string;
  isReply: boolean;
}

export type DialogState =
  | { kind: 'WAITING_WAKE' }
  | { kind: 'WAITING_COMMAND' }
  | { kind: 'AWAITING_CALL_CONFIRM'; contact: SimContact }
  | {
      kind: 'AWAITING_CONTACT_CHOICE';
      candidates: SimContact[];
      next:
        | { kind: 'CALL' }
        | { kind: 'MESSAGE'; app: MessagingApp; isReply: boolean };
    }
  | { kind: 'AWAITING_MESSAGE_BODY'; pending: SimPendingMessage }
  | { kind: 'AWAITING_MESSAGE_CONFIRM'; pending: SimPendingMessage };

export interface SimPermissions {
  microphone: boolean;
  notifications: boolean;
  contacts: boolean;
  callPhone: boolean;
  sendSms: boolean;
  accessibility: boolean;
  notificationAccess: boolean;
}

export interface SimState {
  isListening: boolean;
  status: string;
  wakePhrase: string;
  engineType: 'SpeechRecognizer' | 'Vosk';
  customAliases: Record<string, string>;
  installedApps: string[];
  contacts: SimContact[];
  unreadMessages: SimUnreadMessage[];
  sentMessages: SimSentMessage[];
  activeApp: string;
  lastActionNote: string;
  flashlightOn: boolean;
  volume: number;
  muted: boolean;
  mediaState: 'playing' | 'paused';
  trackName: string;
  scrollOffset: number;
  dialogState: DialogState;
  logs: SimLogEntry[];
  lastCall: SimContact | null;
  screenshotCount: number;
}

export const DEFAULT_INSTALLED_APPS = [
  'Spotify',
  'YouTube',
  'Phone',
  'WhatsApp',
  'Messenger',
  'Messages',
  'Camera',
  'Maps',
  'Settings',
];

export const DEFAULT_CONTACTS: SimContact[] = [
  { name: 'Rahim Uddin', phone: '+1 555-0142' },
  { name: 'Tony Stark', phone: '+1 555-0199' },
  { name: 'Alex Rivera', phone: '+1 555-0104' },
  { name: 'Alex Kim', phone: '+1 555-0178' },
  { name: 'Maya Patel', phone: '+1 555-0165' },
];

export const DEFAULT_UNREAD: SimUnreadMessage[] = [
  {
    id: 'msg-1',
    sender: 'Tony Stark',
    app: 'WhatsApp',
    text: 'Are we still meeting at 6 PM?',
    time: '09:42',
  },
  {
    id: 'msg-2',
    sender: 'Maya Patel',
    app: 'SMS',
    text: 'I left the spare keys on the counter.',
    time: '09:18',
  },
];

export function createInitialSimState(): SimState {
  return {
    isListening: true,
    status: 'Waiting for "Hey X Pro"',
    wakePhrase: 'Hey X Pro',
    engineType: 'SpeechRecognizer',
    customAliases: { music: 'Spotify', videos: 'YouTube' },
    installedApps: [...DEFAULT_INSTALLED_APPS],
    contacts: [...DEFAULT_CONTACTS],
    unreadMessages: [...DEFAULT_UNREAD],
    sentMessages: [],
    activeApp: 'Home',
    lastActionNote: 'Ready for offline voice commands',
    flashlightOn: false,
    volume: 60,
    muted: false,
    mediaState: 'paused',
    trackName: 'Midnight Tape — Lo-Fi Session',
    scrollOffset: 0,
    dialogState: { kind: 'WAITING_WAKE' },
    logs: [],
    lastCall: null,
    screenshotCount: 0,
  };
}

function nowTimeString(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

function formatClockTime(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function findMatchingContacts(contacts: SimContact[], query: string): SimContact[] {
  const q = normalizeSpeech(query);
  if (!q) return [];
  return contacts.filter((c) => normalizeSpeech(c.name).includes(q));
}

function findInstalledApp(installedApps: string[], target: string): string | null {
  const wanted = normalizeSpeech(target);
  return (
    installedApps.find((a) => normalizeSpeech(a) === wanted) ??
    installedApps.find((a) => normalizeSpeech(a).includes(wanted)) ??
    null
  );
}

function pickCandidate(candidates: SimContact[], input: string): SimContact | null {
  const norm = normalizeSpeech(input);
  if (norm === '1' || norm === 'one' || norm.includes('first')) return candidates[0] ?? null;
  if (norm === '2' || norm === 'two' || norm.includes('second')) return candidates[1] ?? null;
  if (norm === '3' || norm === 'three' || norm.includes('third')) return candidates[2] ?? null;
  return candidates.find((c) => normalizeSpeech(c.name).includes(norm)) ?? null;
}

function appendLog(
  state: SimState,
  input: string,
  reply: string,
  category: SimLogEntry['category'] = 'command'
): SimLogEntry[] {
  const entry: SimLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowTimeString(),
    input,
    reply,
    category,
  };
  return [entry, ...state.logs].slice(0, 40);
}

export interface ProcessResult {
  state: SimState;
  spokenReply: string;
}

export function processTranscript(
  state: SimState,
  rawInput: string,
  options: { requireWakePhrase?: boolean; timestamp?: string } = {}
): ProcessResult {
  const text = rawInput.trim();
  if (!text) return { state, spokenReply: '' };

  if (!state.isListening) {
    const reply = 'Listening is stopped. Tap Start Listening first.';
    return {
      state: { ...state, status: reply, logs: appendLog(state, text, reply, 'error') },
      spokenReply: reply,
    };
  }

  // Global stop phrase always works immediately
  const maybeStop = matchCommand(text, state.customAliases);
  if (maybeStop.type === 'STOP_LISTENING') {
    const reply = 'Roger, stopping X Pro';
    return {
      state: {
        ...state,
        isListening: false,
        dialogState: { kind: 'WAITING_WAKE' },
        status: 'Stopped',
        lastActionNote: 'Listening halted by voice command',
        logs: appendLog(state, text, reply, 'safety'),
      },
      spokenReply: reply,
    };
  }

  const d = state.dialogState;

  if (d.kind === 'AWAITING_CALL_CONFIRM') {
    const conf = matchConfirmation(text);
    if (conf === 'CONFIRM') {
      const reply = `Roger, calling ${d.contact.name}`;
      return {
        state: {
          ...state,
          activeApp: 'Phone',
          lastCall: d.contact,
          dialogState: { kind: 'WAITING_WAKE' },
          status: reply,
          lastActionNote: `Calling ${d.contact.name} (${d.contact.phone})`,
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }
    if (conf === 'CANCEL') {
      const reply = 'Call cancelled';
      return {
        state: {
          ...state,
          dialogState: { kind: 'WAITING_WAKE' },
          status: `Waiting for "${state.wakePhrase}"`,
          lastActionNote: 'Call aborted safely',
          logs: appendLog(state, text, reply, 'safety'),
        },
        spokenReply: reply,
      };
    }
    const reply = `Say yes to call ${d.contact.name}, or cancel.`;
    return {
      state: { ...state, status: reply, logs: appendLog(state, text, reply, 'prompt') },
      spokenReply: reply,
    };
  }

  if (d.kind === 'AWAITING_CONTACT_CHOICE') {
    if (maybeStop.type === 'CANCEL') {
      const reply = 'Cancelled';
      return {
        state: {
          ...state,
          dialogState: { kind: 'WAITING_WAKE' },
          status: `Waiting for "${state.wakePhrase}"`,
          logs: appendLog(state, text, reply, 'safety'),
        },
        spokenReply: reply,
      };
    }
    const picked = pickCandidate(d.candidates, text);
    if (!picked) {
      const names = d.candidates.map((c) => c.name).join(' or ');
      const reply = `Which one: ${names}?`;
      return {
        state: { ...state, status: reply, logs: appendLog(state, text, reply, 'prompt') },
        spokenReply: reply,
      };
    }
    if (d.next.kind === 'CALL') {
      const reply = `Call ${picked.name}? Say yes to confirm or cancel.`;
      return {
        state: {
          ...state,
          dialogState: { kind: 'AWAITING_CALL_CONFIRM', contact: picked },
          status: reply,
          lastActionNote: 'Awaiting call confirmation',
          logs: appendLog(state, text, reply, 'safety'),
        },
        spokenReply: reply,
      };
    }
    const reply = `What should I say to ${picked.name}?`;
    return {
      state: {
        ...state,
        dialogState: {
          kind: 'AWAITING_MESSAGE_BODY',
          pending: { app: d.next.app, contact: picked, body: '', isReply: d.next.isReply },
        },
        status: reply,
        lastActionNote: `Dictating ${d.next.app} message for ${picked.name}`,
        logs: appendLog(state, text, reply, 'prompt'),
      },
      spokenReply: reply,
    };
  }

  if (d.kind === 'AWAITING_MESSAGE_BODY') {
    if (maybeStop.type === 'CANCEL') {
      const reply = 'Message cancelled';
      return {
        state: {
          ...state,
          dialogState: { kind: 'WAITING_WAKE' },
          status: `Waiting for "${state.wakePhrase}"`,
          lastActionNote: 'Draft discarded',
          logs: appendLog(state, text, reply, 'safety'),
        },
        spokenReply: reply,
      };
    }
    const pending: SimPendingMessage = { ...d.pending, body: text };
    const reply = `Message to ${pending.contact.name} on ${pending.app}: "${pending.body}". Say yes or send to deliver, or cancel.`;
    return {
      state: {
        ...state,
        dialogState: { kind: 'AWAITING_MESSAGE_CONFIRM', pending },
        status: 'Waiting for confirmation: say "send" or "cancel"',
        lastActionNote: `Read back ${pending.app} draft for ${pending.contact.name}`,
        logs: appendLog(state, text, reply, 'safety'),
      },
      spokenReply: reply,
    };
  }

  if (d.kind === 'AWAITING_MESSAGE_CONFIRM') {
    const conf = matchConfirmation(text);
    if (conf === 'CONFIRM') {
      const { pending } = d;
      const sent: SimSentMessage = {
        id: `sent-${Date.now()}`,
        recipient: pending.contact.name,
        app: pending.app,
        text: pending.body,
        time: options.timestamp || nowTimeString().slice(0, 5),
        isReply: pending.isReply,
      };
      const reply = pending.isReply
        ? `Roger, replied to ${pending.contact.name} on ${pending.app}`
        : `Roger, ${pending.app} message sent to ${pending.contact.name}`;
      const remainingUnread = pending.isReply
        ? state.unreadMessages.filter(
            (m) => normalizeSpeech(m.sender) !== normalizeSpeech(pending.contact.name)
          )
        : state.unreadMessages;
      return {
        state: {
          ...state,
          activeApp: pending.app === 'SMS' ? 'Messages' : pending.app,
          sentMessages: [sent, ...state.sentMessages],
          unreadMessages: remainingUnread,
          dialogState: { kind: 'WAITING_WAKE' },
          status: reply,
          lastActionNote: `Delivered via ${pending.app}`,
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }
    if (conf === 'CANCEL') {
      const reply = 'Message cancelled';
      return {
        state: {
          ...state,
          dialogState: { kind: 'WAITING_WAKE' },
          status: `Waiting for "${state.wakePhrase}"`,
          lastActionNote: 'Message cancelled before sending',
          logs: appendLog(state, text, reply, 'safety'),
        },
        spokenReply: reply,
      };
    }
    const reply = 'Say send to deliver this message, or cancel.';
    return {
      state: { ...state, status: reply, logs: appendLog(state, text, reply, 'prompt') },
      spokenReply: reply,
    };
  }

  // Wake phrase handling when waiting at top level
  let commandText = text;
  if (d.kind === 'WAITING_WAKE') {
    const stripped = stripWakePhrase(text, state.wakePhrase);
    if (stripped !== null) {
      if (!stripped) {
        const reply = 'Yes? Listening for one command.';
        return {
          state: {
            ...state,
            dialogState: { kind: 'WAITING_COMMAND' },
            status: 'Listening for command',
            logs: appendLog(state, text, reply, 'prompt'),
          },
          spokenReply: reply,
        };
      }
      commandText = stripped;
    } else if (options.requireWakePhrase) {
      const reply = `Wake phrase "${state.wakePhrase}" not heard.`;
      return {
        state: {
          ...state,
          status: `Waiting for "${state.wakePhrase}"`,
          logs: appendLog(state, text, reply, 'prompt'),
        },
        spokenReply: reply,
      };
    }
  }

  const command = matchCommand(commandText, state.customAliases);
  const resetDialog: DialogState = { kind: 'WAITING_WAKE' };

  switch (command.type) {
    case 'UNKNOWN': {
      const reply = 'Say again';
      return {
        state: {
          ...state,
          dialogState: resetDialog,
          status: reply,
          logs: appendLog(state, text, reply, 'error'),
        },
        spokenReply: reply,
      };
    }

    case 'CANCEL': {
      const reply = 'Cancelled';
      return {
        state: {
          ...state,
          dialogState: resetDialog,
          status: `Waiting for "${state.wakePhrase}"`,
          logs: appendLog(state, text, reply, 'safety'),
        },
        spokenReply: reply,
      };
    }

    case 'OPEN_APP': {
      const found = findInstalledApp(state.installedApps, command.targetName);
      if (!found) {
        const reply = `Could not find ${command.targetName}`;
        return {
          state: {
            ...state,
            dialogState: resetDialog,
            status: reply,
            logs: appendLog(state, text, reply, 'error'),
          },
          spokenReply: reply,
        };
      }
      const reply = `Roger, opening ${found}`;
      return {
        state: {
          ...state,
          activeApp: found,
          dialogState: resetDialog,
          status: reply,
          lastActionNote:
            command.spokenName !== normalizeSpeech(found)
              ? `Opened ${found} via alias "${command.spokenName}"`
              : `Launched ${found}`,
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'CLOSE_APP': {
      const reply = 'Roger, closing app';
      return {
        state: {
          ...state,
          activeApp: 'Home',
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Accessibility: cleared app via Recents',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'GO_HOME': {
      const reply = 'Roger, going home';
      return {
        state: {
          ...state,
          activeApp: 'Home',
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Accessibility: GLOBAL_ACTION_HOME',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'GO_BACK': {
      const reply = 'Roger, going back';
      return {
        state: {
          ...state,
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Accessibility: GLOBAL_ACTION_BACK',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'SCROLL_DOWN': {
      const reply = 'Roger, scrolling down';
      return {
        state: {
          ...state,
          scrollOffset: Math.min(state.scrollOffset + 120, 480),
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Accessibility swipe gesture (down)',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'SCROLL_UP': {
      const reply = 'Roger, scrolling up';
      return {
        state: {
          ...state,
          scrollOffset: Math.max(state.scrollOffset - 120, 0),
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Accessibility swipe gesture (up)',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'TAKE_SCREENSHOT': {
      const reply = 'Roger, taking screenshot';
      return {
        state: {
          ...state,
          screenshotCount: state.screenshotCount + 1,
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Accessibility: GLOBAL_ACTION_TAKE_SCREENSHOT',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'SET_FLASHLIGHT': {
      const reply = command.enabled ? 'Roger, flashlight on' : 'Roger, flashlight off';
      return {
        state: {
          ...state,
          flashlightOn: command.enabled,
          dialogState: resetDialog,
          status: reply,
          lastActionNote: command.enabled ? 'Torch enabled' : 'Torch disabled',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'TELL_TIME': {
      const reply = `It is ${formatClockTime()}`;
      return {
        state: {
          ...state,
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Spoke local device clock',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'MEDIA_CONTROL': {
      const tracks = [
        'Midnight Tape — Lo-Fi Session',
        'Shape of You — Ed Sheeran',
        'Blue Hour — Acoustic Mix',
      ];
      const idx = tracks.indexOf(state.trackName);
      if (command.action === 'PLAY') {
        const reply = 'Roger, playing';
        return {
          state: {
            ...state,
            mediaState: 'playing',
            dialogState: resetDialog,
            status: reply,
            lastActionNote: 'Sent KEYCODE_MEDIA_PLAY',
            logs: appendLog(state, text, reply, 'command'),
          },
          spokenReply: reply,
        };
      }
      if (command.action === 'PAUSE') {
        const reply = 'Roger, paused';
        return {
          state: {
            ...state,
            mediaState: 'paused',
            dialogState: resetDialog,
            status: reply,
            lastActionNote: 'Sent KEYCODE_MEDIA_PAUSE',
            logs: appendLog(state, text, reply, 'command'),
          },
          spokenReply: reply,
        };
      }
      const nextTrack =
        command.action === 'NEXT'
          ? tracks[(idx + 1) % tracks.length]
          : tracks[(idx - 1 + tracks.length) % tracks.length];
      const reply = command.action === 'NEXT' ? 'Roger, next track' : 'Roger, previous track';
      return {
        state: {
          ...state,
          mediaState: 'playing',
          trackName: nextTrack,
          dialogState: resetDialog,
          status: reply,
          lastActionNote: `Now playing ${nextTrack}`,
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'VOLUME_CONTROL': {
      if (command.action === 'UP') {
        const volume = Math.min(100, state.volume + 15);
        const reply = `Roger, volume up to ${volume}%`;
        return {
          state: {
            ...state,
            volume,
            muted: false,
            dialogState: resetDialog,
            status: reply,
            lastActionNote: `Media volume ${volume}%`,
            logs: appendLog(state, text, reply, 'command'),
          },
          spokenReply: reply,
        };
      }
      if (command.action === 'DOWN') {
        const volume = Math.max(0, state.volume - 15);
        const reply = `Roger, volume down to ${volume}%`;
        return {
          state: {
            ...state,
            volume,
            muted: volume === 0,
            dialogState: resetDialog,
            status: reply,
            lastActionNote: `Media volume ${volume}%`,
            logs: appendLog(state, text, reply, 'command'),
          },
          spokenReply: reply,
        };
      }
      const reply = 'Roger, muted';
      return {
        state: {
          ...state,
          muted: true,
          dialogState: resetDialog,
          status: reply,
          lastActionNote: 'Media stream muted',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'SEARCH_YOUTUBE': {
      const reply = `Roger, searching YouTube for ${command.query}`;
      return {
        state: {
          ...state,
          activeApp: 'YouTube',
          dialogState: resetDialog,
          status: reply,
          lastActionNote: `YouTube search: "${command.query}"`,
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'PLAY_SONG_SPOTIFY': {
      const reply = `Roger, playing ${command.query} on Spotify`;
      return {
        state: {
          ...state,
          activeApp: 'Spotify',
          mediaState: 'playing',
          trackName: command.query,
          dialogState: resetDialog,
          status: reply,
          lastActionNote: `Spotify intent: "${command.query}"`,
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'CALL_CONTACT': {
      const matches = findMatchingContacts(state.contacts, command.contactName);
      if (matches.length === 0) {
        const reply = `No contact found for ${command.contactName}`;
        return {
          state: {
            ...state,
            dialogState: resetDialog,
            status: reply,
            logs: appendLog(state, text, reply, 'error'),
          },
          spokenReply: reply,
        };
      }
      if (matches.length === 1) {
        const target = matches[0];
        const reply = `Call ${target.name}? Say yes to confirm or cancel.`;
        return {
          state: {
            ...state,
            dialogState: { kind: 'AWAITING_CALL_CONFIRM', contact: target },
            status: reply,
            lastActionNote: 'Safety hold before dialing',
            logs: appendLog(state, text, reply, 'safety'),
          },
          spokenReply: reply,
        };
      }
      const names = matches.map((m) => m.name).join(' or ');
      const reply = `I found ${matches.length} contacts: ${names}. Which one?`;
      return {
        state: {
          ...state,
          dialogState: { kind: 'AWAITING_CONTACT_CHOICE', candidates: matches, next: { kind: 'CALL' } },
          status: reply,
          lastActionNote: 'Waiting for contact disambiguation',
          logs: appendLog(state, text, reply, 'prompt'),
        },
        spokenReply: reply,
      };
    }

    case 'SEND_MESSAGE': {
      const matches = findMatchingContacts(state.contacts, command.contactName);
      if (matches.length === 0) {
        const reply = `No contact found for ${command.contactName}`;
        return {
          state: {
            ...state,
            dialogState: resetDialog,
            status: reply,
            logs: appendLog(state, text, reply, 'error'),
          },
          spokenReply: reply,
        };
      }
      if (matches.length === 1) {
        const target = matches[0];
        const reply = `What should I say?`;
        return {
          state: {
            ...state,
            dialogState: {
              kind: 'AWAITING_MESSAGE_BODY',
              pending: { app: command.app, contact: target, body: '', isReply: false },
            },
            status: `Dictate your ${command.app} message to ${target.name}`,
            lastActionNote: `Composing ${command.app} message to ${target.name}`,
            logs: appendLog(state, text, reply, 'prompt'),
          },
          spokenReply: reply,
        };
      }
      const names = matches.map((m) => m.name).join(' or ');
      const reply = `There are two contacts named ${command.contactName}: ${names}. Which one?`;
      return {
        state: {
          ...state,
          dialogState: {
            kind: 'AWAITING_CONTACT_CHOICE',
            candidates: matches,
            next: { kind: 'MESSAGE', app: command.app, isReply: false },
          },
          status: reply,
          lastActionNote: 'Waiting for contact disambiguation',
          logs: appendLog(state, text, reply, 'prompt'),
        },
        spokenReply: reply,
      };
    }

    case 'READ_MESSAGES': {
      if (state.unreadMessages.length === 0) {
        const reply = 'You have no unread messages';
        return {
          state: {
            ...state,
            dialogState: resetDialog,
            status: reply,
            logs: appendLog(state, text, reply, 'command'),
          },
          spokenReply: reply,
        };
      }
      const reply = state.unreadMessages
        .slice(0, 3)
        .map((m) => `${m.app} from ${m.sender}: ${m.text}`)
        .join('. ');
      return {
        state: {
          ...state,
          dialogState: resetDialog,
          status: `Read ${state.unreadMessages.length} unread messages`,
          lastActionNote: 'NotificationListener read inbox aloud',
          logs: appendLog(state, text, reply, 'command'),
        },
        spokenReply: reply,
      };
    }

    case 'REPLY_MESSAGE': {
      const q = normalizeSpeech(command.contactName);
      const unread = state.unreadMessages.find((m) => normalizeSpeech(m.sender).includes(q));
      if (!unread) {
        const reply = `No unread message from ${command.contactName}`;
        return {
          state: {
            ...state,
            dialogState: resetDialog,
            status: reply,
            logs: appendLog(state, text, reply, 'error'),
          },
          spokenReply: reply,
        };
      }
      const matchedContact =
        state.contacts.find((c) => normalizeSpeech(c.name) === normalizeSpeech(unread.sender)) ?? {
          name: unread.sender,
          phone: '',
        };
      const reply = `What should I say back to ${unread.sender} on ${unread.app}?`;
      return {
        state: {
          ...state,
          dialogState: {
            kind: 'AWAITING_MESSAGE_BODY',
            pending: { app: unread.app, contact: matchedContact, body: '', isReply: true },
          },
          status: reply,
          lastActionNote: `Replying to ${unread.sender} on ${unread.app}`,
          logs: appendLog(state, text, reply, 'prompt'),
        },
        spokenReply: reply,
      };
    }

    case 'STOP_LISTENING': {
      const reply = 'Roger, stopping X Pro';
      return {
        state: {
          ...state,
          isListening: false,
          dialogState: resetDialog,
          status: 'Stopped',
          logs: appendLog(state, text, reply, 'safety'),
        },
        spokenReply: reply,
      };
    }
  }
}

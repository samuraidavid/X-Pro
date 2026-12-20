export type MessagingApp = 'SMS' | 'WhatsApp' | 'Messenger';
export type MediaAction = 'PLAY' | 'PAUSE' | 'NEXT' | 'PREVIOUS';
export type VolumeAction = 'UP' | 'DOWN' | 'MUTE';
export type ConfirmationReply = 'CONFIRM' | 'CANCEL' | 'UNKNOWN';

export type VoiceCommand =
  | { type: 'OPEN_APP'; spokenName: string; targetName: string }
  | { type: 'CLOSE_APP' }
  | { type: 'GO_HOME' }
  | { type: 'GO_BACK' }
  | { type: 'CALL_CONTACT'; contactName: string }
  | { type: 'MEDIA_CONTROL'; action: MediaAction }
  | { type: 'VOLUME_CONTROL'; action: VolumeAction }
  | { type: 'SEARCH_YOUTUBE'; query: string }
  | { type: 'PLAY_SONG_SPOTIFY'; query: string }
  | { type: 'SCROLL_DOWN' }
  | { type: 'SCROLL_UP' }
  | { type: 'TAKE_SCREENSHOT' }
  | { type: 'SET_FLASHLIGHT'; enabled: boolean }
  | { type: 'TELL_TIME' }
  | { type: 'SEND_MESSAGE'; app: MessagingApp; contactName: string }
  | { type: 'READ_MESSAGES' }
  | { type: 'REPLY_MESSAGE'; contactName: string }
  | { type: 'CANCEL' }
  | { type: 'STOP_LISTENING' }
  | { type: 'UNKNOWN'; rawText: string };

export function normalizeSpeech(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripWakePhrase(transcript: string, wakePhrase: string): string | null {
  const text = normalizeSpeech(transcript);
  const wake = normalizeSpeech(wakePhrase);
  if (!wake) return text;
  const idx = text.indexOf(wake);
  if (idx === -1) return null;
  return text.slice(idx + wake.length).trim();
}

export function matchConfirmation(transcript: string): ConfirmationReply {
  const t = normalizeSpeech(transcript);
  const cancelPhrases = new Set(['cancel', 'stop', 'no', 'never mind', 'nevermind', 'abort']);
  const confirmPhrases = new Set([
    'yes',
    'yeah',
    'yep',
    'confirm',
    'send',
    'send it',
    'go ahead',
    'ok',
    'okay',
    'call',
  ]);
  if (cancelPhrases.has(t) || t.startsWith('cancel ')) return 'CANCEL';
  if (confirmPhrases.has(t)) return 'CONFIRM';
  return 'UNKNOWN';
}

export function matchCommand(
  transcript: string,
  customAliases: Record<string, string> = {}
): VoiceCommand {
  const text = normalizeSpeech(transcript);
  if (!text) return { type: 'UNKNOWN', rawText: transcript };

  if (
    text === 'x pro stop' ||
    text === 'xpro stop' ||
    text === 'stop listening' ||
    text === 'stop x pro'
  ) {
    return { type: 'STOP_LISTENING' };
  }

  if (text === 'cancel' || text === 'never mind' || text === 'nevermind') {
    return { type: 'CANCEL' };
  }

  if (
    text === 'read my messages' ||
    text === 'read messages' ||
    text === 'check my messages' ||
    text === 'any new messages'
  ) {
    return { type: 'READ_MESSAGES' };
  }

  const replyMatch = text.match(/^(?:reply to|answer)\s+(.+)$/);
  if (replyMatch) {
    return { type: 'REPLY_MESSAGE', contactName: replyMatch[1].trim() };
  }

  const sendMatch = text.match(
    /^send (?:a |an )?(whatsapp|messenger|sms|text)?\s*(?:message|text)?\s*to\s+(.+)$/
  );
  if (sendMatch) {
    const rawApp = (sendMatch[1] || '').trim();
    const app: MessagingApp =
      rawApp === 'whatsapp' ? 'WhatsApp' : rawApp === 'messenger' ? 'Messenger' : 'SMS';
    const contactName = sendMatch[2].trim();
    if (contactName) return { type: 'SEND_MESSAGE', app, contactName };
  }

  const msgOnApp = text.match(/^(?:message|text)\s+(.+?)\s+on\s+(whatsapp|messenger|sms)$/);
  if (msgOnApp) {
    const app: MessagingApp =
      msgOnApp[2] === 'whatsapp' ? 'WhatsApp' : msgOnApp[2] === 'messenger' ? 'Messenger' : 'SMS';
    return { type: 'SEND_MESSAGE', app, contactName: msgOnApp[1].trim() };
  }

  const plainMsg = text.match(/^(?:message|text)\s+(.+)$/);
  if (plainMsg) {
    return { type: 'SEND_MESSAGE', app: 'SMS', contactName: plainMsg[1].trim() };
  }

  const spotifySong = text.match(/^play\s+(.+?)\s+on\s+spotify$/);
  if (spotifySong) {
    return { type: 'PLAY_SONG_SPOTIFY', query: spotifySong[1].trim() };
  }

  const ytSearch = text.match(/^search\s+youtube\s+for\s+(.+)$/);
  if (ytSearch) {
    return { type: 'SEARCH_YOUTUBE', query: ytSearch[1].trim() };
  }

  const callMatch = text.match(/^(?:call|dial|phone)\s+(.+)$/);
  if (callMatch) {
    return { type: 'CALL_CONTACT', contactName: callMatch[1].trim() };
  }

  const openMatch = text.match(/^(?:open|launch|start)\s+(.+)$/);
  if (openMatch) {
    const spokenName = openMatch[1].trim();
    const normalizedAliases: Record<string, string> = {};
    for (const [k, v] of Object.entries(customAliases)) {
      normalizedAliases[normalizeSpeech(k)] = v;
    }
    const targetName = normalizedAliases[spokenName] || spokenName;
    return { type: 'OPEN_APP', spokenName, targetName };
  }

  switch (text) {
    case 'close app':
    case 'close this app':
    case 'close the app':
    case 'clear app':
      return { type: 'CLOSE_APP' };
    case 'go home':
    case 'home':
    case 'home screen':
      return { type: 'GO_HOME' };
    case 'go back':
    case 'back':
      return { type: 'GO_BACK' };
    case 'scroll down':
    case 'swipe down':
      return { type: 'SCROLL_DOWN' };
    case 'scroll up':
    case 'swipe up':
      return { type: 'SCROLL_UP' };
    case 'take screenshot':
    case 'take a screenshot':
    case 'screenshot':
      return { type: 'TAKE_SCREENSHOT' };
    case 'turn on flashlight':
    case 'flashlight on':
    case 'torch on':
      return { type: 'SET_FLASHLIGHT', enabled: true };
    case 'turn off flashlight':
    case 'flashlight off':
    case 'torch off':
      return { type: 'SET_FLASHLIGHT', enabled: false };
    case 'what time is it':
    case "what's the time":
    case 'tell me the time':
    case 'time':
      return { type: 'TELL_TIME' };
    case 'play':
    case 'resume':
    case 'resume music':
      return { type: 'MEDIA_CONTROL', action: 'PLAY' };
    case 'pause':
    case 'pause music':
      return { type: 'MEDIA_CONTROL', action: 'PAUSE' };
    case 'next':
    case 'next song':
    case 'skip':
    case 'skip song':
      return { type: 'MEDIA_CONTROL', action: 'NEXT' };
    case 'previous':
    case 'previous song':
    case 'last song':
      return { type: 'MEDIA_CONTROL', action: 'PREVIOUS' };
    case 'volume up':
    case 'louder':
    case 'turn it up':
      return { type: 'VOLUME_CONTROL', action: 'UP' };
    case 'volume down':
    case 'quieter':
    case 'turn it down':
      return { type: 'VOLUME_CONTROL', action: 'DOWN' };
    case 'mute':
    case 'mute volume':
    case 'silence':
      return { type: 'VOLUME_CONTROL', action: 'MUTE' };
    default:
      return { type: 'UNKNOWN', rawText: transcript };
  }
}

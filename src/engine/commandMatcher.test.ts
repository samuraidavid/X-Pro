import test from 'node:test';
import assert from 'node:assert/strict';
import { matchCommand, matchConfirmation, stripWakePhrase } from './commandMatcher';
import { createInitialSimState, processTranscript } from './sessionEngine';

test('stripWakePhrase extracts trailing command accurately', () => {
  assert.equal(stripWakePhrase('Hey X Pro, open Spotify', 'Hey X Pro'), 'open spotify');
  assert.equal(stripWakePhrase('Hey X Pro', 'Hey X Pro'), '');
  assert.equal(stripWakePhrase('open Spotify', 'Hey X Pro'), null);
});

test('matchCommand handles all fixed voice commands and custom aliases', () => {
  assert.deepEqual(matchCommand('open music', { music: 'Spotify' }), {
    type: 'OPEN_APP',
    spokenName: 'music',
    targetName: 'Spotify',
  });
  assert.deepEqual(matchCommand('play Shape of You on Spotify'), {
    type: 'PLAY_SONG_SPOTIFY',
    query: 'shape of you',
  });
  assert.deepEqual(matchCommand('search YouTube for lo-fi music'), {
    type: 'SEARCH_YOUTUBE',
    query: 'lo fi music',
  });
  assert.deepEqual(matchCommand('send a WhatsApp message to Tony'), {
    type: 'SEND_MESSAGE',
    app: 'WhatsApp',
    contactName: 'tony',
  });
  assert.deepEqual(matchCommand('send a message to Tony'), {
    type: 'SEND_MESSAGE',
    app: 'SMS',
    contactName: 'tony',
  });
  assert.deepEqual(matchCommand('X Pro stop'), { type: 'STOP_LISTENING' });
  assert.deepEqual(matchCommand('turn on flashlight'), { type: 'SET_FLASHLIGHT', enabled: true });
  assert.deepEqual(matchCommand('take screenshot'), { type: 'TAKE_SCREENSHOT' });
  assert.deepEqual(matchCommand('something completely unknown'), {
    type: 'UNKNOWN',
    rawText: 'something completely unknown',
  });
});

test('matchConfirmation distinguishes confirm, cancel, and unknown', () => {
  assert.equal(matchConfirmation('yes'), 'CONFIRM');
  assert.equal(matchConfirmation('send it'), 'CONFIRM');
  assert.equal(matchConfirmation('cancel'), 'CANCEL');
  assert.equal(matchConfirmation('maybe later'), 'UNKNOWN');
});

test('WhatsApp message flow requires dictation and explicit confirmation', () => {
  const s0 = createInitialSimState();
  const r1 = processTranscript(s0, 'Hey X Pro, send a WhatsApp message to Tony');
  assert.equal(r1.state.dialogState.kind, 'AWAITING_MESSAGE_BODY');
  assert.equal(r1.spokenReply, 'What should I say?');
  assert.equal(r1.state.sentMessages.length, 0);

  const r2 = processTranscript(r1.state, 'Hi, Tony');
  assert.equal(r2.state.dialogState.kind, 'AWAITING_MESSAGE_CONFIRM');
  assert.equal(r2.state.sentMessages.length, 0);

  const r3 = processTranscript(r2.state, 'send', { timestamp: '10:05' });
  assert.equal(r3.state.dialogState.kind, 'WAITING_WAKE');
  assert.equal(r3.state.sentMessages.length, 1);
  assert.equal(r3.state.sentMessages[0].text, 'Hi, Tony');
  assert.equal(r3.state.sentMessages[0].app, 'WhatsApp');
});

test('Cancel aborts pending message without sending', () => {
  const s0 = createInitialSimState();
  const r1 = processTranscript(s0, 'send a message to Tony');
  const r2 = processTranscript(r1.state, 'On my way');
  const r3 = processTranscript(r2.state, 'cancel');
  assert.equal(r3.state.sentMessages.length, 0);
  assert.equal(r3.state.dialogState.kind, 'WAITING_WAKE');
});

test('Duplicate contact asks which one before composing or calling', () => {
  const s0 = createInitialSimState();
  const r1 = processTranscript(s0, 'send a message to Alex');
  assert.equal(r1.state.dialogState.kind, 'AWAITING_CONTACT_CHOICE');
  assert.match(r1.spokenReply, /Alex Rivera/);
  assert.match(r1.spokenReply, /Alex Kim/);

  const r2 = processTranscript(r1.state, 'Alex Kim');
  assert.equal(r2.state.dialogState.kind, 'AWAITING_MESSAGE_BODY');
});

test('Call requires confirmation before dialing', () => {
  const s0 = createInitialSimState();
  const r1 = processTranscript(s0, 'call Rahim');
  assert.equal(r1.state.dialogState.kind, 'AWAITING_CALL_CONFIRM');
  assert.equal(r1.state.lastCall, null);

  const r2 = processTranscript(r1.state, 'yes');
  assert.equal(r2.state.lastCall?.name, 'Rahim Uddin');
  assert.equal(r2.state.activeApp, 'Phone');
});

test('Stop phrase immediately disables listening', () => {
  const s0 = createInitialSimState();
  const r1 = processTranscript(s0, 'X Pro stop');
  assert.equal(r1.state.isListening, false);
  assert.equal(r1.spokenReply, 'Roger, stopping X Pro');
});

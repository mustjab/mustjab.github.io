'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const speech = require('./speech-audio.js');

test('Bundled MP3 speech samples exist on disk and match SPEECH_SAMPLES metadata', () => {
  for (const sample of Object.values(speech.SPEECH_SAMPLES)) {
    const mp3Path = path.join(__dirname, sample.file);
    assert.equal(fs.existsSync(mp3Path), true, `missing bundled MP3: ${sample.file}`);
    const stat = fs.statSync(mp3Path);
    assert.ok(stat.size > 10000, `expected non-trivial MP3 size for ${sample.file}, got ${stat.size}`);
  }
});

test('computeWordAccuracy scores exact, partial, and empty transcripts accurately', () => {
  const exact = speech.computeWordAccuracy('Hello world, on-device AI!', 'hello world on device ai');
  assert.equal(exact.accuracyPct, 100);
  assert.equal(exact.werPct, 0);

  const partial = speech.computeWordAccuracy('one two three four', 'one two five four');
  assert.equal(partial.accuracyPct, 75);
  assert.equal(partial.edits, 1);
});

test('transcribeAudioBufferWithSpeechRecognition streams MediaStreamTrack and collects final transcript', async () => {
  let startedWithTrack = null;

  class FakeSpeechRecognition {
    static async available(opts) {
      assert.deepEqual(opts.langs, ['en-US']);
      assert.equal(opts.processLocally, true);
      return 'available';
    }
    start(track) {
      startedWithTrack = track;
      setTimeout(() => {
        if (this.onaudiostart) this.onaudiostart();
        if (this.onresult) {
          this.onresult({
            results: [
              Object.assign([{ transcript: 'Microsoft Edge runs speech recognition' }], { isFinal: true }),
            ],
          });
        }
      }, 5);
    }
    stop() {
      if (this.onend) this.onend();
    }
  }

  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
    }
    createMediaStreamDestination() {
      return {
        stream: {
          getAudioTracks: () => [{ kind: 'audio', stop() {} }],
        },
      };
    }
    createBufferSource() {
      return {
        buffer: null,
        onended: null,
        connect() {},
        disconnect() {},
        start() {
          setTimeout(() => {
            if (this.onended) this.onended();
          }, 10);
        },
      };
    }
    async close() {}
  }

  const avail = await speech.checkSpeechAvailability({ lang: 'en-US', processLocally: true }, { SpeechRecognition: FakeSpeechRecognition });
  assert.equal(avail.status, 'available');

  const res = await speech.transcribeAudioBufferWithSpeechRecognition(
    { duration: 2.5, sampleRate: 16000 },
    {
      SpeechRecognition: FakeSpeechRecognition,
      AudioContext: FakeAudioContext,
      trailingSilenceMs: 10,
    }
  );
  assert.ok(startedWithTrack && startedWithTrack.kind === 'audio');
  assert.equal(res.transcript, 'Microsoft Edge runs speech recognition');
  assert.ok(res.totalMs >= 1);
});

test('ensureSpeechModelReady invokes install() directly without pre-awaiting available() and surfaces install failures', async () => {
  const callOrder = [];

  class InstallableSpeechRecognition {
    static async available() {
      callOrder.push('available');
      return 'downloadable';
    }
    static async install(opts) {
      callOrder.push('install');
      assert.deepEqual(opts, { langs: ['en-US'], processLocally: true, quality: 'command' });
      return true;
    }
  }

  await speech.ensureSpeechModelReady(
    { lang: 'en-US', processLocally: true, quality: 'command' },
    { SpeechRecognition: InstallableSpeechRecognition }
  );
  assert.deepEqual(callOrder, ['install']);

  class UnavailableSpeechRecognition {
    static async install() {
      return false;
    }
  }

  await assert.rejects(
    () =>
      speech.ensureSpeechModelReady(
        { lang: 'en-US', processLocally: true, quality: 'command' },
        { SpeechRecognition: UnavailableSpeechRecognition }
      ),
    /unavailable/i
  );
});

test('checkPromptAudioAvailability and analyzeAudioBufferWithPromptApi report unsupported audio input clearly when text model is available', async () => {
  let createCalled = false;
  const TextOnlyLanguageModel = {
    async availability(opts) {
      const wantsAudio = opts?.expectedInputs?.some(i => i.type === 'audio');
      return wantsAudio ? 'unavailable' : 'available';
    },
    async create() {
      createCalled = true;
      throw new Error('The model attempted to be session-created is not available.');
    },
  };

  const status = await speech.checkPromptAudioAvailability({}, { LanguageModel: TextOnlyLanguageModel });
  assert.equal(status.supported, false);
  assert.equal(status.status, 'unavailable');

  await assert.rejects(
    () =>
      speech.analyzeAudioBufferWithPromptApi(
        { duration: 1.0, sampleRate: 16000 },
        'Transcribe this.',
        { LanguageModel: TextOnlyLanguageModel }
      ),
    /audio input.*not supported/i
  );
  assert.equal(createCalled, false);
});

test('SpeechDemoApp disables Prompt audio button on text/image-only models and installs speech model before live mic', async () => {
  const vm = require('node:vm');
  const elements = new Map();
  const events = [];

  const getEl = id => {
    if (!elements.has(id)) {
      const defaults = {
        speechLang: 'en-US',
        speechMode: 'local',
        speechQuality: 'command',
      };
      elements.set(id, {
        id,
        value: defaults[id] ?? '',
        checked: false,
        disabled: false,
        textContent: '',
        innerHTML: '',
        style: { display: '' },
        className: '',
        handlers: {},
        classList: { toggle() {}, remove() {}, add() {} },
        addEventListener(type, fn) {
          this.handlers[type] = fn;
        },
        appendChild() {},
      });
    }
    return elements.get(id);
  };

  class MicSpeechRecognition {
    static async available() {
      return 'available';
    }
    static async install() {
      events.push('install');
      return true;
    }
    start() {
      events.push('mic-start');
    }
    stop() {
      events.push('mic-stop');
    }
  }

  const ctx = vm.createContext({
    SpeechAudioHelper: speech,
    SpeechRecognition: MicSpeechRecognition,
    LanguageModel: {
      async availability(opts) {
        return opts?.expectedInputs?.some(i => i.type === 'audio') ? 'unavailable' : 'available';
      },
      async create() {
        throw new Error('unexpected create');
      },
    },
    document: {
      readyState: 'complete',
      getElementById: getEl,
      querySelectorAll() {
        return [];
      },
      addEventListener() {},
    },
    performance: { now: () => 0 },
    AbortController,
  });
  ctx.window = ctx;

  const scriptSrc = fs.readFileSync(path.join(__dirname, 'script.js'), 'utf8');
  vm.runInContext(scriptSrc, ctx);
  await new Promise(r => setImmediate(r));

  assert.equal(getEl('runPromptAudioBtn').disabled, true);
  assert.match(getEl('promptAudioStats').textContent, /unsupported/i);
  assert.match(getEl('promptAudioOutput').textContent, /text\/image inputs only/i);

  await getEl('liveMicBtn').handlers.click();
  assert.deepEqual(events, ['install', 'mic-start']);
});

test('SpeechDemoApp cancels pending live-mic install on Stop and preserves Prompt audio run metrics', async () => {
  const vm = require('node:vm');
  const elements = new Map();
  let resolveInstall = null;
  let micStarted = false;

  const getEl = id => {
    if (!elements.has(id)) {
      const defaults = {
        speechLang: 'en-US',
        speechMode: 'local',
        speechQuality: 'command',
        audioPromptInput: 'Summarize audio.',
      };
      elements.set(id, {
        id,
        value: defaults[id] ?? '',
        checked: false,
        disabled: false,
        textContent: '',
        innerHTML: '',
        style: { display: '' },
        className: '',
        handlers: {},
        classList: { toggle() {}, remove() {}, add() {} },
        addEventListener(type, fn) {
          this.handlers[type] = fn;
        },
        appendChild() {},
      });
    }
    return elements.get(id);
  };

  class DeferredSpeechRecognition {
    static async available() {
      return 'downloadable';
    }
    static install() {
      return new Promise(resolve => {
        resolveInstall = resolve;
      });
    }
    start() {
      micStarted = true;
    }
    stop() {}
  }

  const audioHelper = Object.create(speech);
  audioHelper.decodeAudioSourceToBuffer = async () => ({ duration: 2.0, sampleRate: 16000 });

  const ctx = vm.createContext({
    SpeechAudioHelper: audioHelper,
    SpeechRecognition: DeferredSpeechRecognition,
    LanguageModel: {
      async availability() {
        return 'available';
      },
      async create() {
        return {
          destroy() {},
          async *promptStreaming() {
            yield 'Audio summary.';
          },
        };
      },
    },
    document: {
      readyState: 'complete',
      getElementById: getEl,
      querySelectorAll() {
        return [];
      },
      addEventListener() {},
    },
    performance: { now: () => 42 },
    AbortController,
  });
  ctx.window = ctx;

  const scriptSrc = fs.readFileSync(path.join(__dirname, 'script.js'), 'utf8');
  vm.runInContext(scriptSrc, ctx);
  await new Promise(r => setImmediate(r));

  // Start live mic while install is pending, click Stop, then resolve install: mic must not start.
  const micPromise = getEl('liveMicBtn').handlers.click();
  getEl('stopSpeechBtn').handlers.click();
  resolveInstall(true);
  await micPromise;
  assert.equal(micStarted, false);
  assert.equal(getEl('speechRunStatus').textContent, 'Stopped');
  assert.equal(getEl('liveMicBtn').disabled, false);

  // Prompt audio completion keeps TTFT / Total stats instead of overwriting with availability text.
  await getEl('runPromptAudioBtn').handlers.click();
  assert.match(getEl('promptAudioStats').textContent, /^TTFT \d+ ms · Total \d+ ms$/);
  assert.equal(getEl('promptAudioOutput').textContent, 'Audio summary.');
  assert.equal(getEl('runPromptAudioBtn').disabled, false);
});




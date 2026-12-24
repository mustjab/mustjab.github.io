/* On-Device Speech & Audio Playground controller (/ai/speech/) */
(function () {
  'use strict';

  const helper = window.SpeechAudioHelper;
  const $ = id => document.getElementById(id);

  class SpeechDemoApp {
    constructor() {
      this.selectedSampleKey = 'overview';
      this.customFile = null;
      this.speechAbort = null;
      this.speechRunId = 0;
      this.micRecognition = null;
      this.promptAbort = null;
      this.promptRunId = 0;
      this.promptTextSupported = true;
      this.lastTranscript = '';
      this.lastTranscriptSourceKey = null;
      this.init();
    }

    init() {
      document.querySelectorAll('.preset-pill').forEach(btn => {
        btn.addEventListener('click', () => this.selectPreset(btn.dataset.sample));
      });

      $('audioUploadInput')?.addEventListener('change', e => {
        const file = e.target.files?.[0];
        if (file) this.selectCustomFile(file);
      });

      $('speechLang')?.addEventListener('change', () => {
        this.invalidateCachedTranscript();
        this.refreshAvailability();
      });
      $('speechMode')?.addEventListener('change', () => {
        this.invalidateCachedTranscript();
        this.refreshAvailability();
      });
      $('speechQuality')?.addEventListener('change', () => {
        this.invalidateCachedTranscript();
        this.refreshAvailability();
      });

      $('installModelBtn')?.addEventListener('click', () => this.handleInstallModel());
      $('transcribeMp3Btn')?.addEventListener('click', () => this.transcribeSelectedAudio());
      $('liveMicBtn')?.addEventListener('click', () => this.startLiveMic());
      $('stopSpeechBtn')?.addEventListener('click', () => this.stopSpeech());
      $('copyTranscriptBtn')?.addEventListener('click', () => {
        if (this.lastTranscript) navigator.clipboard?.writeText(this.lastTranscript);
      });

      $('runPromptAudioBtn')?.addEventListener('click', () => this.runPromptAudio());
      $('stopPromptAudioBtn')?.addEventListener('click', () => {
        const controller = this.promptAbort;
        if (controller) {
          controller.abort();
          if (this.speechAbort === controller) {
            this.stopSpeech();
          }
        }
      });

      this.refreshAvailability();
      this.refreshPromptAvailability();
    }

    invalidateCachedTranscript() {
      this.lastTranscript = '';
      this.lastTranscriptSourceKey = null;
      if ($('copyTranscriptBtn')) $('copyTranscriptBtn').disabled = true;
    }

    getCurrentSourceKey(opts = this.getSpeechOptions()) {
      const base = this.customFile
        ? `custom:${this.customFile.name}:${this.customFile.size}:${this.customFile.lastModified}`
        : `preset:${this.selectedSampleKey || 'overview'}`;
      return `${base}|${opts.lang}|${opts.processLocally}|${opts.quality}`;
    }

    selectPreset(key) {
      const sample = helper.SPEECH_SAMPLES[key];
      if (!sample) return;
      this.stopSpeech();
      this.promptAbort?.abort();
      this.selectedSampleKey = key;
      this.customFile = null;
      this.invalidateCachedTranscript();
      document.querySelectorAll('.preset-pill').forEach(btn => {
        btn.classList.toggle('is-selected', btn.dataset.sample === key);
      });
      if ($('activeSourceLabel')) $('activeSourceLabel').textContent = sample.file;
      if ($('audioPreview')) $('audioPreview').src = `./${sample.file}`;
      if ($('referenceBox')) $('referenceBox').style.display = '';
      if ($('referenceText')) $('referenceText').textContent = sample.reference;
    }

    selectCustomFile(file) {
      this.stopSpeech();
      this.promptAbort?.abort();
      this.customFile = file;
      this.selectedSampleKey = null;
      this.invalidateCachedTranscript();
      document.querySelectorAll('.preset-pill').forEach(btn => btn.classList.remove('is-selected'));
      if ($('activeSourceLabel')) $('activeSourceLabel').textContent = file.name;
      if ($('audioPreview')) $('audioPreview').src = URL.createObjectURL(file);
      if ($('referenceBox')) $('referenceBox').style.display = 'none';
    }

    getSpeechOptions() {
      return {
        lang: $('speechLang')?.value || 'en-US',
        processLocally: ($('speechMode')?.value || 'local') === 'local',
        quality: $('speechQuality')?.value || 'command',
      };
    }

    async refreshAvailability() {
      const ind = $('statusIndicator');
      const txt = $('statusText');
      const installBtn = $('installModelBtn');
      const opts = this.getSpeechOptions();
      const res = await helper.checkSpeechAvailability(opts, window);

      if (!res.supported) {
        if (ind) ind.className = 'status-indicator unavailable';
        if (txt) txt.textContent = 'SpeechRecognition unavailable';
        if (installBtn) installBtn.style.display = 'none';
        return;
      }

      if (res.status === 'available' || res.status === 'browser-default') {
        if (ind) ind.className = 'status-indicator available';
        if (txt) {
          txt.textContent =
            res.status === 'available'
              ? `On-Device Speech ready (${opts.lang})`
              : `Web Speech available (${opts.lang})`;
        }
        if (installBtn) installBtn.style.display = 'none';
      } else if (res.status === 'downloadable' || res.status === 'downloading') {
        if (ind) ind.className = 'status-indicator checking';
        if (txt) txt.textContent = `On-Device model ${res.status} (${opts.lang})`;
        if (installBtn) installBtn.style.display = res.status === 'downloadable' ? '' : 'none';
      } else {
        if (ind) ind.className = 'status-indicator unavailable';
        if (txt) txt.textContent = `On-Device Speech: ${res.status} (${opts.lang})`;
        if (installBtn) installBtn.style.display = 'none';
      }
    }

    async refreshPromptAvailability() {
      if (typeof helper.checkPromptTextAvailability !== 'function') return;
      const runBtn = $('runPromptAudioBtn');
      const stats = $('promptAudioStats');
      const output = $('promptAudioOutput');
      if (runBtn) runBtn.disabled = true;
      const res = await helper.checkPromptTextAvailability({}, window);
      this.promptTextSupported = Boolean(res.supported);
      if (this.promptAbort) {
        return;
      }
      if (!res.supported) {
        if (runBtn) runBtn.disabled = true;
        if (stats) stats.textContent = 'Prompt API unavailable';
        if (output) {
          output.textContent =
            'Prompt API (LanguageModel) is unavailable in this browser or device configuration.';
        }
        return;
      }
      if (runBtn) runBtn.disabled = false;
      if (stats) {
        stats.textContent = res.status === 'available' ? 'Prompt API ready' : `Model ${res.status}`;
      }
    }

    async handleInstallModel() {
      const btn = $('installModelBtn');
      const opts = this.getSpeechOptions();
      if (btn) btn.disabled = true;
      if ($('speechRunStatus')) $('speechRunStatus').textContent = 'Installing on-device speech model...';
      try {
        const ok = await helper.installSpeechModel(opts, window);
        if ($('speechRunStatus')) {
          $('speechRunStatus').textContent = ok ? 'On-device speech model installed' : 'Model install returned false';
        }
      } catch (err) {
        if ($('speechRunStatus')) $('speechRunStatus').textContent = `Install failed: ${err.message || err}`;
      } finally {
        if (btn) btn.disabled = false;
        await this.refreshAvailability();
      }
    }

    async loadSelectedAudioBuffer(customFile = this.customFile, sampleKey = this.selectedSampleKey) {
      if (customFile) {
        return helper.decodeAudioSourceToBuffer(customFile, { window });
      }
      const sample = helper.SPEECH_SAMPLES[sampleKey || 'overview'];
      return helper.decodeAudioSourceToBuffer(`./${sample.file}`, { window });
    }

    setSpeechBusy(busy, statusMsg) {
      if ($('transcribeMp3Btn')) $('transcribeMp3Btn').disabled = busy;
      if ($('liveMicBtn')) $('liveMicBtn').disabled = busy;
      if ($('stopSpeechBtn')) $('stopSpeechBtn').disabled = !busy;
      if ($('speechRunStatus') && statusMsg) $('speechRunStatus').textContent = statusMsg;
    }

    async runTranscriptionPass(signal, runId) {
      const opts = this.getSpeechOptions();
      const capturedCustomFile = this.customFile;
      const capturedSampleKey = this.selectedSampleKey;
      const sourceKey = this.getCurrentSourceKey(opts);
      const isCurrent = () => !signal.aborted && this.speechRunId === runId;

      // Run model readiness/install immediately while transient user activation is active.
      await helper.ensureSpeechModelReady(
        {
          ...opts,
          onStatus: msg => {
            if (isCurrent() && $('speechRunStatus')) $('speechRunStatus').textContent = msg;
          },
        },
        window
      );
      if (!isCurrent()) {
        throw new DOMException('Aborted', 'AbortError');
      }
      this.refreshAvailability();
      if ($('speechRunStatus')) $('speechRunStatus').textContent = 'Decoding MP3...';
      const audioBuffer = await this.loadSelectedAudioBuffer(capturedCustomFile, capturedSampleKey);
      if (!isCurrent()) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if ($('metricDuration')) $('metricDuration').textContent = `${audioBuffer.duration.toFixed(1)}s`;
      if ($('speechRunStatus')) $('speechRunStatus').textContent = 'Streaming MP3 into SpeechRecognition...';
      const result = await helper.transcribeAudioBufferWithSpeechRecognition(audioBuffer, {
        ...opts,
        skipModelReadyCheck: true,
        playAudio: Boolean($('playOutLoudToggle')?.checked),
        signal,
        onStatus: msg => {
          if (isCurrent() && $('speechRunStatus')) $('speechRunStatus').textContent = msg;
        },
        onProgress: prog => {
          if (!isCurrent()) return;
          if ($('metricFirstMs') && prog.firstResultMs !== null) {
            $('metricFirstMs').textContent = `${prog.firstResultMs} ms`;
          }
          if ($('speechTranscript')) {
            $('speechTranscript').innerHTML = '';
            const finalSpan = document.createElement('span');
            finalSpan.textContent = prog.finalTranscript || '';
            $('speechTranscript').appendChild(finalSpan);
            if (prog.interimTranscript) {
              const interimSpan = document.createElement('span');
              interimSpan.className = 'transcript-interim';
              interimSpan.textContent = (prog.finalTranscript ? ' ' : '') + prog.interimTranscript;
              $('speechTranscript').appendChild(interimSpan);
            }
          }
        },
      });

      if (!isCurrent()) {
        throw new DOMException('Aborted', 'AbortError');
      }

      this.lastTranscript = result.transcript;
      this.lastTranscriptSourceKey = result.transcript ? sourceKey : null;
      if ($('speechTranscript')) {
        $('speechTranscript').textContent = result.transcript || '(No speech detected)';
      }
      if ($('copyTranscriptBtn')) $('copyTranscriptBtn').disabled = !result.transcript;
      if ($('metricFirstMs')) {
        $('metricFirstMs').textContent = result.firstResultMs !== null ? `${result.firstResultMs} ms` : '-';
      }
      if ($('metricTotalMs')) $('metricTotalMs').textContent = `${result.totalMs} ms`;
      if ($('metricRtf')) $('metricRtf').textContent = result.rtf !== null ? `${result.rtf}x` : '-';

      if (!capturedCustomFile && capturedSampleKey && helper.SPEECH_SAMPLES[capturedSampleKey]) {
        const acc = helper.computeWordAccuracy(
          helper.SPEECH_SAMPLES[capturedSampleKey].reference,
          result.transcript
        );
        if ($('metricAccuracy')) $('metricAccuracy').textContent = `${acc.accuracyPct}%`;
      } else if ($('metricAccuracy')) {
        $('metricAccuracy').textContent = 'N/A';
      }
      return result.transcript;
    }

    async transcribeSelectedAudio() {
      this.stopSpeech();
      const runId = ++this.speechRunId;
      const abortController = new AbortController();
      this.speechAbort = abortController;
      const signal = abortController.signal;
      this.setSpeechBusy(true, 'Decoding MP3...');
      if ($('speechTranscript')) $('speechTranscript').textContent = '';

      try {
        await this.runTranscriptionPass(signal, runId);
        if (this.speechRunId === runId) {
          this.setSpeechBusy(false, 'Done');
        }
      } catch (err) {
        if (this.speechRunId !== runId) {
          return;
        }
        if (err?.name === 'AbortError' || signal.aborted) {
          this.setSpeechBusy(false, 'Stopped');
          return;
        }
        if ($('speechTranscript')) $('speechTranscript').textContent = `Error: ${err.message || err}`;
        this.setSpeechBusy(false, 'Error');
      } finally {
        if (this.speechAbort === abortController) {
          this.speechAbort = null;
        }
      }
    }

    async startLiveMic() {
      this.stopSpeech();
      const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor) {
        if ($('speechTranscript')) $('speechTranscript').textContent = 'SpeechRecognition is not supported.';
        return;
      }
      const runId = ++this.speechRunId;
      const abortController = new AbortController();
      this.speechAbort = abortController;
      const signal = abortController.signal;
      const opts = this.getSpeechOptions();
      this.setSpeechBusy(true, 'Preparing speech model...');
      try {
        await helper.ensureSpeechModelReady(
          {
            ...opts,
            onStatus: msg => {
              if (!signal.aborted && this.speechRunId === runId && $('speechRunStatus')) {
                $('speechRunStatus').textContent = msg;
              }
            },
          },
          window
        );
        if (signal.aborted || this.speechRunId !== runId) {
          if (this.speechRunId === runId) {
            this.setSpeechBusy(false, 'Stopped');
          }
          return;
        }
        this.refreshAvailability();

        const rec = new Ctor();
        this.micRecognition = rec;
        rec.lang = opts.lang;
        rec.continuous = true;
        rec.interimResults = true;
        if ('processLocally' in rec) rec.processLocally = opts.processLocally;
        if ('quality' in rec) {
          try {
            rec.quality = opts.quality;
          } catch {}
        }

        const t0 = performance.now();
        let firstMs = null;
        this.setSpeechBusy(true, 'Listening on microphone...');
        if ($('speechTranscript')) $('speechTranscript').textContent = 'Speak into your microphone...';
        if ($('metricDuration')) $('metricDuration').textContent = 'Live Mic';
        if ($('metricAccuracy')) $('metricAccuracy').textContent = 'N/A';
        if ($('metricRtf')) $('metricRtf').textContent = 'Live';

        rec.onresult = event => {
          if (this.speechRunId !== runId) return;
          if (firstMs === null) {
            firstMs = Math.round(performance.now() - t0);
            if ($('metricFirstMs')) $('metricFirstMs').textContent = `${firstMs} ms`;
          }
          let finals = '';
          let interims = '';
          for (let i = 0; i < event.results.length; i++) {
            const r = event.results[i];
            if (r.isFinal) finals += (finals ? ' ' : '') + r[0].transcript.trim();
            else interims += (interims ? ' ' : '') + r[0].transcript.trim();
          }
          this.lastTranscript = (finals + (interims ? ` ${interims}` : '')).trim();
          this.lastTranscriptSourceKey = this.lastTranscript ? 'mic' : null;
          if ($('speechTranscript')) $('speechTranscript').textContent = this.lastTranscript;
          if ($('copyTranscriptBtn')) $('copyTranscriptBtn').disabled = !this.lastTranscript;
        };

        rec.onerror = e => {
          if (this.speechRunId !== runId) return;
          if ($('speechTranscript')) $('speechTranscript').textContent = `Microphone error: ${e.error}`;
          this.micRecognition = null;
          this.setSpeechBusy(false, 'Error');
        };

        rec.onend = () => {
          if (this.speechRunId !== runId) return;
          if ($('metricTotalMs')) $('metricTotalMs').textContent = `${Math.round(performance.now() - t0)} ms`;
          this.micRecognition = null;
          this.setSpeechBusy(false, 'Done');
        };

        rec.start();
      } catch (err) {
        this.micRecognition = null;
        if (this.speechRunId !== runId) {
          return;
        }
        if (err?.name === 'AbortError' || signal.aborted) {
          this.setSpeechBusy(false, 'Stopped');
          return;
        }
        if ($('speechTranscript')) $('speechTranscript').textContent = `Error: ${err.message || err}`;
        this.setSpeechBusy(false, 'Error');
      } finally {
        if (this.speechAbort === abortController) {
          this.speechAbort = null;
        }
      }
    }

    stopSpeech() {
      if (this.speechAbort) {
        this.speechAbort.abort();
        this.speechAbort = null;
      }
      if (this.micRecognition) {
        try {
          this.micRecognition.stop();
        } catch {}
        this.micRecognition = null;
      }
    }

    async runPromptAudio() {
      if (this.promptAbort) this.promptAbort.abort();
      const promptId = ++this.promptRunId;
      const abortController = new AbortController();
      this.promptAbort = abortController;
      const signal = abortController.signal;
      if ($('runPromptAudioBtn')) $('runPromptAudioBtn').disabled = true;
      if ($('stopPromptAudioBtn')) $('stopPromptAudioBtn').disabled = false;
      if ($('promptAudioOutput')) $('promptAudioOutput').textContent = '';

      let speechRunId = 0;
      try {
        const currentSourceKey = this.getCurrentSourceKey();
        const canReuseTranscript =
          Boolean(this.lastTranscript) &&
          (this.lastTranscriptSourceKey === currentSourceKey || this.lastTranscriptSourceKey === 'mic');

        let transcript = this.lastTranscript;
        if (!canReuseTranscript) {
          this.stopSpeech();
          speechRunId = ++this.speechRunId;
          this.speechAbort = abortController;
          this.setSpeechBusy(true, 'Transcribing audio...');
          if ($('speechTranscript')) $('speechTranscript').textContent = '';
          if ($('promptAudioStats')) {
            $('promptAudioStats').textContent = 'Step 1/2: Transcribing audio with On-Device Speech...';
          }
          transcript = await this.runTranscriptionPass(signal, speechRunId);
          if (this.speechRunId === speechRunId) {
            this.setSpeechBusy(false, 'Done');
          }
          if (this.speechAbort === abortController) {
            this.speechAbort = null;
          }
          speechRunId = 0;
        }

        if (signal.aborted || this.promptRunId !== promptId) {
          throw new DOMException('Aborted', 'AbortError');
        }
        if (!transcript) {
          throw new Error('No speech transcript was detected in the selected audio.');
        }

        if ($('promptAudioStats')) {
          $('promptAudioStats').textContent = canReuseTranscript
            ? 'Analyzing transcript with LanguageModel...'
            : 'Step 2/2: Analyzing transcript with LanguageModel...';
        }
        const promptText =
          $('audioPromptInput')?.value ||
          'Summarize the key takeaway in one bullet and list any numbers, dates, or action items.';
        const res = await helper.analyzeTranscriptWithPromptApi(transcript, promptText, {
          window,
          signal,
          onChunk: partial => {
            if (this.promptRunId === promptId && $('promptAudioOutput')) {
              $('promptAudioOutput').textContent = partial;
            }
          },
        });
        if (this.promptRunId !== promptId) return;
        if ($('promptAudioOutput')) $('promptAudioOutput').textContent = res.output || '(Empty response)';
        if ($('promptAudioStats')) {
          $('promptAudioStats').textContent = `TTFT ${res.ttftMs} ms · Total ${res.totalMs} ms`;
        }
      } catch (err) {
        if (speechRunId && this.speechRunId === speechRunId) {
          if (err?.name === 'AbortError' || signal.aborted) {
            this.setSpeechBusy(false, 'Stopped');
          } else {
            if ($('speechTranscript')) $('speechTranscript').textContent = `Error: ${err.message || err}`;
            this.setSpeechBusy(false, 'Error');
          }
        }
        if (this.promptRunId !== promptId) return;
        if (err?.name === 'AbortError' || signal.aborted) {
          if ($('promptAudioStats')) $('promptAudioStats').textContent = 'Stopped';
        } else {
          if ($('promptAudioOutput')) $('promptAudioOutput').textContent = `Error: ${err.message || err}`;
          if ($('promptAudioStats')) $('promptAudioStats').textContent = 'Unavailable / Error';
        }
      } finally {
        if (this.speechAbort === abortController) {
          this.speechAbort = null;
        }
        if (this.promptAbort === abortController) {
          this.promptAbort = null;
          if ($('runPromptAudioBtn')) $('runPromptAudioBtn').disabled = !this.promptTextSupported;
          if ($('stopPromptAudioBtn')) $('stopPromptAudioBtn').disabled = true;
        }
      }
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => new SpeechDemoApp());
    } else {
      new SpeechDemoApp();
    }
  }
})();

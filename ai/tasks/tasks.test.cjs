'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const TASKS_DIR = __dirname;

function makeMockPlaygroundDom(search = '?api=proofreader') {
  const listeners = {};
  const elements = {};

  function makeEl(id, initial = {}) {
    const el = {
      id,
      value: '',
      textContent: '',
      checked: false,
      style: { display: '' },
      className: '',
      _innerHTML: '',
      listeners: {},
      closest() {
        return { style: { display: '' } };
      },
      addEventListener(evt, fn) {
        this.listeners[evt] = this.listeners[evt] || [];
        this.listeners[evt].push(fn);
      },
      trigger(evt) {
        for (const fn of this.listeners[evt] || []) fn();
      },
      ...initial,
    };
    Object.defineProperty(el, 'innerHTML', {
      get() {
        return this._innerHTML;
      },
      set(html) {
        this._innerHTML = html;
        const selectedMatch =
          html.match(/<option value="([^"]+)"\s+selected>/i) ||
          html.match(/<option value="([^"]+)"[^>]*>/i);
        if (selectedMatch) {
          this.value = selectedMatch[1];
        }
      },
    });
    elements[id] = el;
    return el;
  }

  [
    'taskSelector',
    'optGroup1',
    'optGroup2',
    'optGroup3',
    'opt1',
    'opt2',
    'opt3',
    'opt1Label',
    'opt2Label',
    'streamingToggleLabel',
    'useStreaming',
    'processBtn',
    'runAllLangsBtn',
    'copyBtn',
    'clearBtn',
    'inputText',
    'outputContent',
    'proofCorrectionsPanel',
    'statusIndicator',
    'statusText',
    'statTtft',
    'statTotalMs',
    'statChars',
    'statCps',
  ].forEach(id => makeEl(id));

  elements.taskSelector.value = 'summarizer';
  elements.useStreaming.checked = true;

  const h1 = { textContent: '' };
  const document = {
    title: '',
    getElementById(id) {
      return elements[id] || null;
    },
    querySelector(sel) {
      return sel === 'header h1' ? h1 : null;
    },
    addEventListener(evt, fn) {
      listeners[evt] = listeners[evt] || [];
      listeners[evt].push(fn);
    },
  };

  return { document, elements, listeners, search };
}

test('Proofreader Playground exposes all 8 supported languages, switches native samples, and passes expectedInputLanguages', async () => {
  const src = fs.readFileSync(path.join(TASKS_DIR, 'script.js'), 'utf8');
  const { document, elements, listeners, search } = makeMockPlaygroundDom('?api=proofreader&lang=de');

  const availabilityCalls = [];
  const createCalls = [];

  const mockProofreader = {
    async availability(opts) {
      availabilityCalls.push(opts);
      return 'available';
    },
    async create(opts) {
      createCalls.push(opts);
      return {
        async proofread(input) {
          return {
            correctedInput: input + ' [fixed]',
            corrections: [{ startIndex: 0, endIndex: 2, correction: 'XX', types: ['grammar', 'spelling'] }],
          };
        },
        destroy() {},
      };
    },
  };

  const windowObj = {
    location: { search },
    Proofreader: mockProofreader,
  };

  let copiedText = '';
  const sandbox = {
    window: windowObj,
    document,
    navigator: {
      userAgent: 'Mozilla/5.0 Edg/160.0.4438.0',
      clipboard: {
        async writeText(t) {
          copiedText = t;
        },
      },
    },
    setTimeout,
    URLSearchParams,
    performance: { now: () => 42 },
  };
  vm.runInNewContext(src, sandbox);

  for (const fn of listeners.DOMContentLoaded || []) fn();
  await new Promise(r => setTimeout(r, 20));

  assert.equal(elements.taskSelector.value, 'proofreader');
  assert.equal(elements.optGroup1.style.display, '');
  assert.equal(elements.optGroup2.style.display, '');
  assert.equal(elements.optGroup3.style.display, 'none');
  assert.equal(elements.streamingToggleLabel.style.display, 'none');
  assert.equal(elements.opt1.value, 'de');

  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'zh', 'auto', 'all']) {
    assert.ok(
      elements.opt1.innerHTML.includes(`value="${lang}"`),
      `missing Proofreader language option ${lang}`
    );
  }
  assert.equal(elements.runAllLangsBtn.style.display, '');
  assert.equal(elements.copyBtn.disabled, true);
  assert.match(elements.inputText.value, /Bibliothek/);
  assert.deepEqual(JSON.parse(JSON.stringify(availabilityCalls.at(-1))), { expectedInputLanguages: ['de'] });
  assert.equal(elements.statusText.textContent, 'proofreader (de): available');

  // Switch language to Japanese -> sample and availability update to ja.
  elements.opt1.value = 'ja';
  elements.opt1.trigger('change');
  await new Promise(r => setTimeout(r, 20));
  assert.match(elements.inputText.value, /昨日の会議/);
  assert.deepEqual(JSON.parse(JSON.stringify(availabilityCalls.at(-1))), { expectedInputLanguages: ['ja'] });

  // Switch back to German with includeCorrectionTypes=true and run proofread().
  elements.opt1.value = 'de';
  elements.opt1.trigger('change');
  elements.opt2.value = 'true';
  await elements.processBtn.listeners.click[0]();

  assert.deepEqual(JSON.parse(JSON.stringify(createCalls.at(-1))), {
    expectedInputLanguages: ['de'],
    includeCorrectionTypes: true,
  });
  assert.match(elements.outputContent.textContent, /\[fixed\]/);
  assert.equal(elements.proofCorrectionsPanel.style.display, 'block');
  assert.match(elements.proofCorrectionsPanel.innerHTML, /Corrections \(1\)/);
  assert.match(elements.proofCorrectionsPanel.innerHTML, /grammar/);
  assert.match(elements.proofCorrectionsPanel.innerHTML, /spelling/);

  // Run all 8 languages in one shot via Run All 8 Languages button.
  createCalls.length = 0;
  elements.opt2.value = 'false';
  await elements.runAllLangsBtn.listeners.click[0]();

  assert.deepEqual(
    createCalls.map(c => c.expectedInputLanguages[0]),
    ['en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'zh']
  );
  assert.match(elements.proofCorrectionsPanel.innerHTML, /All 8 Languages Summary: 8 \/ 8 languages produced corrections/);
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'zh']) {
    assert.ok(
      elements.outputContent.textContent.includes(`[${lang}]`),
      `missing [${lang}] line in batch output`
    );
  }
  assert.equal(elements.copyBtn.disabled, false);
  await elements.copyBtn.listeners.click[0]();
  assert.match(copiedText, /Proofreader API - All 8 Languages \(Edge 160\.0\.4438\.0\)/);
  assert.match(copiedText, /Summary: 8\/8 corrected/);
  assert.match(copiedText, /- We -> XX \(grammar, spelling\) \[0\.\.2\]/);

  elements.clearBtn.listeners.click[0]();
  assert.equal(elements.copyBtn.disabled, true);
});

test('Proofreader Quality suite covers all 8 languages (en, de, es, fr, it, pt, ja, zh)', () => {
  const qualitySrc = fs.readFileSync(path.join(TASKS_DIR, 'quality', 'quality.js'), 'utf8');
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'zh']) {
    assert.ok(
      qualitySrc.includes(`expectedInputLanguages: ['${lang}']`),
      `missing expectedInputLanguages: ['${lang}'] in tasks/quality/quality.js`
    );
  }
});

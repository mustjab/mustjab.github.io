// Task APIs Playground (Summarizer, Writer, Rewriter, Proofreader)
(function () {
  'use strict';

  const WEBPAGE_SUMMARIZE_PREFIX = 'Summarize content of this webpage to main points:\n\n';

  const SUPPORTED_PROOFREADER_CODES = ['en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'zh'];

  const PROOFREADER_LANGUAGES = [
    { code: 'en', label: 'English (en)' },
    { code: 'de', label: 'Deutsch (de)' },
    { code: 'es', label: 'Español (es)' },
    { code: 'fr', label: 'Français (fr)' },
    { code: 'it', label: 'Italiano (it)' },
    { code: 'pt', label: 'Português (pt)' },
    { code: 'ja', label: '日本語 (ja)' },
    { code: 'zh', label: '中文 (zh)' },
    { code: 'auto', label: 'Auto-detect (LID)' },
    { code: 'all', label: 'All 8 languages (Batch)' },
  ];

  const PROOFREADER_SAMPLES = {
    en: `We are thrilled to anounce that the neighborhood library has acheived a 35% increase in weekend visitors becuase of the new Saturday storytime program.`,
    de: `Wir freuen uns bekannt zu geben, das die neue Bibliothek am Samstag viele Besucher empfangen hat und ein grosser Erfolg wahr.`,
    es: `Estamos muy contentos de anunciar que el equipo a logrado reducir la latencia un 35% gracias a la nueva memoria cache.`,
    fr: `Nous somme ravis d'annoncer que la bibliothèque du quartier a accueilli beaucoup de visiteur ce samedi matin.`,
    it: `Siamo lieti di annunciare che il nostro gruppo a raggiunto un risultato straordinario grazie ha questo nuovo sistema.`,
    pt: `Estamos muito felizes em anunciar que a equipe consiguio reduzir o tempo de resposta por causa do novo sistema.`,
    ja: `昨日の会議で新しい計画を議論し、来週からテストを開始する予定でず。`,
    zh: `我们很高兴地宣布，由于采用了新的缓存技术，系统的响应时间己经缩短了百分之三十五。`,
  };

  const ALL_LANGUAGES_PREVIEW = SUPPORTED_PROOFREADER_CODES
    .map(code => `[${code}] ${PROOFREADER_SAMPLES[code]}`)
    .join('\n\n');

  const SAMPLE_INPUTS = {
    summarizer: `Scientists aboard the autonomous research vessel Nautilus mapped 4,200 square kilometers of hydrothermal vents along the Mid-Atlantic Ridge this week, discovering three bioluminescent shrimp species that thrive at 380°C without sunlight.\n\nUsing compact onboard sensors, the expedition compressed 18 terabytes of raw bathymetry into 12-kilobyte daily telemetry bursts over satellite links while keeping raw field logs stored aboard the ship.`,
    writer: `Write a friendly weekend newsletter note inviting neighborhood readers to a Saturday rooftop stargazing night with hot cider and telescopes.`,
    rewriter: `Hey everyone, the trail shuttle is running 15 mins late cuz the main gate was blocked by a delivery truck. Grab a coffee at the visitor center and we'll roll out at 9:15 AM!`,
    proofreader: PROOFREADER_SAMPLES.en,
  };

  const ALL_PRESET_INPUTS = new Set([
    ...Object.values(SAMPLE_INPUTS),
    ...Object.values(PROOFREADER_SAMPLES),
    ALL_LANGUAGES_PREVIEW.trim(),
  ]);

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getInitialProofreaderLangFromUrl() {
    const params = new URLSearchParams(window.location.search || '');
    const lang = (params.get('lang') || '').toLowerCase();
    return PROOFREADER_LANGUAGES.some(l => l.code === lang) ? lang : 'en';
  }

  async function detectInputLanguage(text) {
    const lid = window.LanguageDetector || window.ai?.languageDetector || null;
    if (!lid || typeof lid.create !== 'function') return 'en';
    let detector = null;
    try {
      detector = await lid.create();
      const results = await detector.detect(text);
      const raw = results?.[0]?.detectedLanguage || results?.[0]?.language || '';
      const base = raw.split('-')[0].toLowerCase();
      if (PROOFREADER_SAMPLES[base]) return base;
    } catch (_) {
      // Fall back to English if LanguageDetector is unavailable.
    } finally {
      if (detector && typeof detector.destroy === 'function') detector.destroy();
    }
    return 'en';
  }

  let lastCopyableReport = '';

  function getBrowserLabel() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    if (ua.includes('Edg/')) return `Edge ${(ua.match(/Edg\/([\d.]+)/) || [])[1] || ''}`.trim();
    if (ua.includes('Chrome/')) return `Chrome ${(ua.match(/Chrome\/([\d.]+)/) || [])[1] || ''}`.trim();
    return 'Browser';
  }

  function setCopyableReport(text) {
    lastCopyableReport = text || '';
    const copyBtn = document.getElementById('copyBtn');
    if (copyBtn) copyBtn.disabled = !lastCopyableReport;
  }

  function formatCorrectionSpanPlain(input, c) {
    const start = Number.isInteger(c.startIndex) ? c.startIndex : null;
    const end = Number.isInteger(c.endIndex) ? c.endIndex : null;
    const original = start !== null && end !== null ? input.slice(start, end) : '';
    const replacement = c.correction ?? '';
    const typesList = Array.isArray(c.types) && c.types.length ? c.types : (c.type ? [c.type] : []);
    const typesTag = typesList.length ? ` (${typesList.join(', ')})` : '';
    const spanTag = start !== null && end !== null ? ` [${start}..${end}]` : '';
    return `${original || '∅'} -> ${replacement || '∅'}${typesTag}${spanTag}`;
  }

  function formatCorrectionItemHtml(input, c) {
    const start = Number.isInteger(c.startIndex) ? c.startIndex : null;
    const end = Number.isInteger(c.endIndex) ? c.endIndex : null;
    const original = start !== null && end !== null ? input.slice(start, end) : '';
    const replacement = c.correction ?? '';
    const spanInfo = start !== null && end !== null ? ` <span style="color: var(--text-muted);">[${start}..${end}]</span>` : '';
    const typesList = Array.isArray(c.types) && c.types.length ? c.types : (c.type ? [c.type] : []);
    const typeBadges = typesList
      .map(t => ` <span class="badge">${escapeHtml(t)}</span>`)
      .join('');
    return `<li style="margin-bottom: 0.25rem;"><code>${escapeHtml(original || '∅')}</code> → <code>${escapeHtml(replacement || '∅')}</code>${typeBadges}${spanInfo}</li>`;
  }

  function renderProofreaderCorrections(input, res, langUsed) {
    const panel = document.getElementById('proofCorrectionsPanel');
    if (!panel) return;
    const corrections = Array.isArray(res?.corrections) ? res.corrections : null;
    if (!corrections) {
      panel.style.display = 'none';
      panel.innerHTML = '';
      return;
    }
    panel.style.display = 'block';
    const langBadge = langUsed ? ` · <code>${escapeHtml(langUsed)}</code>` : '';
    if (corrections.length === 0) {
      panel.innerHTML = `<div style="font-size: 0.82rem; color: var(--text-muted);"><strong>Corrections (0)${langBadge}:</strong> Input text had no detected errors.</div>`;
      return;
    }
    const itemsHtml = corrections.map(c => formatCorrectionItemHtml(input, c)).join('');
    panel.innerHTML = `
      <div style="background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.75rem 1rem; font-size: 0.83rem;">
        <div style="font-weight: 600; margin-bottom: 0.4rem;">Corrections (${corrections.length})${langBadge}</div>
        <ul style="margin: 0; padding-left: 1.2rem;">${itemsHtml}</ul>
      </div>
    `;
  }

  function renderBatchProofreaderResults(results) {
    const panel = document.getElementById('proofCorrectionsPanel');
    if (!panel) return;
    panel.style.display = 'block';
    const okCount = results.filter(r => !r.error && r.corrected && r.corrected !== r.input).length;
    const cardsHtml = results
      .map(r => {
        const langMeta = PROOFREADER_LANGUAGES.find(l => l.code === r.code);
        const label = langMeta ? langMeta.label : r.code;
        if (r.error) {
          return `
            <div style="background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.7rem 0.9rem; margin-bottom: 0.55rem; font-size: 0.83rem;">
              <div style="display: flex; justify-content: space-between; gap: 0.5rem; font-weight: 600;">
                <span>${escapeHtml(label)}</span>
                <span style="color: #ef4444;">Error · ${r.ms.toFixed(1)} ms</span>
              </div>
              <div style="margin-top: 0.3rem; color: #ef4444;">${escapeHtml(r.error)}</div>
            </div>`;
        }
        const editsCount = Array.isArray(r.corrections)
          ? r.corrections.length
          : (r.corrected !== r.input ? 1 : 0);
        const itemsHtml = Array.isArray(r.corrections) && r.corrections.length
          ? `<ul style="margin: 0.35rem 0 0; padding-left: 1.2rem;">${r.corrections.map(c => formatCorrectionItemHtml(r.input, c)).join('')}</ul>`
          : '';
        return `
          <div style="background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.7rem 0.9rem; margin-bottom: 0.55rem; font-size: 0.83rem;">
            <div style="display: flex; justify-content: space-between; gap: 0.5rem; font-weight: 600;">
              <span>${escapeHtml(label)}</span>
              <span style="color: var(--text-muted);">${editsCount} edit${editsCount === 1 ? '' : 's'} · ${r.ms.toFixed(1)} ms</span>
            </div>
            <div style="margin-top: 0.3rem;">${escapeHtml(r.corrected)}</div>
            ${itemsHtml}
          </div>`;
      })
      .join('');
    panel.innerHTML = `
      <div>
        <div style="font-size: 0.84rem; font-weight: 600; margin-bottom: 0.5rem;">
          All 8 Languages Summary: ${okCount} / ${results.length} languages produced corrections
        </div>
        ${cardsHtml}
      </div>
    `;
  }

  function getTaskApi(task) {
    if (task === 'summarizer') return window.Summarizer || window.ai?.summarizer || null;
    if (task === 'writer') return window.Writer || window.ai?.writer || null;
    if (task === 'rewriter') return window.Rewriter || window.ai?.rewriter || null;
    if (task === 'proofreader') return window.Proofreader || window.ai?.proofreader || null;
    return null;
  }

  const TASK_TITLES = {
    summarizer: 'Summarizer API',
    writer: 'Writer API',
    rewriter: 'Rewriter API',
    proofreader: 'Proofreader API',
  };

  function getActiveTaskFromUrl() {
    const params = new URLSearchParams(window.location.search || '');
    const t = (params.get('api') || '').toLowerCase();
    return ['summarizer', 'writer', 'rewriter', 'proofreader'].includes(t) ? t : null;
  }

  function updateTaskOptionsUI() {
    const task = document.getElementById('taskSelector').value;
    const titlePrefix = TASK_TITLES[task] || 'Task APIs';
    document.title = `${titlePrefix} - Playground`;
    const h1 = document.querySelector('header h1');
    if (h1) h1.textContent = `${titlePrefix} Playground`;
    const g1 = document.getElementById('optGroup1');
    const g2 = document.getElementById('optGroup2');
    const g3 = document.getElementById('optGroup3');
    const opt1 = document.getElementById('opt1');
    const opt2 = document.getElementById('opt2');
    const l1 = document.getElementById('opt1Label');
    const l2 = document.getElementById('opt2Label');
    const streamLabel = document.getElementById('streamingToggleLabel');
    const runAllBtn = document.getElementById('runAllLangsBtn');
    const inputEl = document.getElementById('inputText');
    const proofPanel = document.getElementById('proofCorrectionsPanel');
    if (proofPanel) {
      proofPanel.style.display = 'none';
      proofPanel.innerHTML = '';
    }
    setCopyableReport('');
    if (streamLabel) {
      streamLabel.style.display = task === 'proofreader' ? 'none' : 'inline-flex';
    }
    if (runAllBtn) {
      const initialLangForBtn = task === 'proofreader' ? getInitialProofreaderLangFromUrl() : '';
      runAllBtn.style.display = task === 'proofreader' && initialLangForBtn !== 'all' ? '' : 'none';
    }
    if (inputEl) {
      inputEl.readOnly = false;
    }

    document.getElementById('inputText').value = SAMPLE_INPUTS[task] || SAMPLE_INPUTS.summarizer;

    if (task === 'summarizer') {
      g1.style.display = '';
      g2.style.display = '';
      g3.style.display = '';
      l1.textContent = 'Type';
      opt1.innerHTML = `<option value="webpage" selected>webpage (Main Points)</option><option value="key-points">key-points</option><option value="tldr">tldr</option><option value="teaser">teaser</option><option value="headline">headline</option>`;
      l2.textContent = 'Length';
      opt2.innerHTML = `<option value="short">short</option><option value="medium" selected>medium</option><option value="long">long</option>`;
    } else if (task === 'writer') {
      g1.style.display = '';
      g2.style.display = '';
      g3.style.display = '';
      l1.textContent = 'Tone';
      opt1.innerHTML = `<option value="neutral" selected>neutral</option><option value="formal">formal</option><option value="casual">casual</option>`;
      l2.textContent = 'Length';
      opt2.innerHTML = `<option value="short" selected>short</option><option value="medium">medium</option><option value="long">long</option>`;
    } else if (task === 'rewriter') {
      g1.style.display = '';
      g2.style.display = '';
      g3.style.display = '';
      l1.textContent = 'Tone';
      opt1.innerHTML = `<option value="more-formal" selected>more-formal</option><option value="as-is">as-is</option><option value="more-casual">more-casual</option>`;
      l2.textContent = 'Length';
      opt2.innerHTML = `<option value="as-is" selected>as-is</option><option value="shorter">shorter</option><option value="longer">longer</option>`;
    } else {
      const initialLang = getInitialProofreaderLangFromUrl();
      g1.style.display = '';
      g2.style.display = '';
      g3.style.display = 'none';
      l1.textContent = 'Input Language';
      opt1.innerHTML = PROOFREADER_LANGUAGES.map(
        l => `<option value="${l.code}"${l.code === initialLang ? ' selected' : ''}>${l.label}</option>`
      ).join('');
      l2.textContent = 'Correction Types';
      opt2.innerHTML = `<option value="false" selected>Off (Fast)</option><option value="true">Include types (Experimental)</option>`;
      if (initialLang === 'all') {
        document.getElementById('inputText').value = ALL_LANGUAGES_PREVIEW;
        document.getElementById('inputText').readOnly = true;
      } else {
        document.getElementById('inputText').value = PROOFREADER_SAMPLES[initialLang] || PROOFREADER_SAMPLES.en;
      }
    }
    checkAvailability();
  }

  function handleOption1Change() {
    const task = document.getElementById('taskSelector').value;
    if (task === 'proofreader') {
      const lang = document.getElementById('opt1')?.value || 'en';
      const inputEl = document.getElementById('inputText');
      const runAllBtn = document.getElementById('runAllLangsBtn');
      if (runAllBtn) runAllBtn.style.display = lang === 'all' ? 'none' : '';
      if (lang === 'all') {
        inputEl.readOnly = true;
        const current = inputEl.value.trim();
        if (!current || ALL_PRESET_INPUTS.has(current)) {
          inputEl.value = ALL_LANGUAGES_PREVIEW;
        }
      } else {
        inputEl.readOnly = false;
        if (lang !== 'auto' && PROOFREADER_SAMPLES[lang]) {
          const current = inputEl.value.trim();
          if (!current || ALL_PRESET_INPUTS.has(current)) {
            inputEl.value = PROOFREADER_SAMPLES[lang];
          }
        }
      }
    }
    checkAvailability();
  }

  async function checkAvailability() {
    const task = document.getElementById('taskSelector').value;
    const opt1Val = document.getElementById('opt1')?.value || '';
    const opt2Val = document.getElementById('opt2')?.value || '';
    const usesLmAdapter =
      task === 'summarizer' && opt1Val === 'webpage' && Boolean(window.LanguageModel);
    const api = usesLmAdapter ? window.LanguageModel : getTaskApi(task);
    const ind = document.getElementById('statusIndicator');
    const txt = document.getElementById('statusText');
    if (!api) {
      ind.className = 'status-indicator unavailable';
      txt.textContent = `${task} API not detected in this browser`;
      return;
    }
    try {
      const isAllLangs = task === 'proofreader' && opt1Val === 'all';
      const proofLang = opt1Val && opt1Val !== 'auto' && opt1Val !== 'all' ? opt1Val : 'en';
      const includeTypes = task === 'proofreader' && opt2Val === 'true';
      const expectedProofLangs = isAllLangs ? SUPPORTED_PROOFREADER_CODES : [proofLang];
      const langOpts = usesLmAdapter
        ? { expectedOutputs: [{ type: 'text', languages: ['en'] }] }
        : task === 'proofreader'
          ? { expectedInputLanguages: expectedProofLangs, ...(includeTypes ? { includeCorrectionTypes: true } : {}) }
          : { outputLanguage: 'en', expectedInputLanguages: ['en'] };
      const avail = typeof api.availability === 'function' ? await api.availability(langOpts) : 'available';
      ind.className = 'status-indicator ' + (avail === 'available' || avail === 'readily' ? 'available' : '');
      const langStatusLabel = isAllLangs ? 'all 8 langs' : proofLang;
      txt.textContent = task === 'proofreader' ? `${task} (${langStatusLabel}): ${avail}` : `${task}: ${avail}`;
    } catch (e) {
      ind.className = 'status-indicator unavailable';
      txt.textContent = e.message;
    }
  }

  async function runAllProofreaderLanguages() {
    const api = getTaskApi('proofreader');
    const outEl = document.getElementById('outputContent');
    const proofPanel = document.getElementById('proofCorrectionsPanel');
    const includeCorrectionTypes = document.getElementById('opt2')?.value === 'true';
    if (!api) {
      outEl.textContent = 'proofreader API is not available in this browser.';
      return;
    }
    if (proofPanel) {
      proofPanel.style.display = 'none';
      proofPanel.innerHTML = '';
    }

    const batchStart = performance.now();
    let firstLangMs = 0;
    let totalChars = 0;
    const results = [];
    const summaryLines = [];

    for (let i = 0; i < SUPPORTED_PROOFREADER_CODES.length; i++) {
      const code = SUPPORTED_PROOFREADER_CODES[i];
      const sample = PROOFREADER_SAMPLES[code];
      outEl.textContent =
        (summaryLines.length ? summaryLines.join('\n') + '\n\n' : '') +
        `Running ${i + 1}/${SUPPORTED_PROOFREADER_CODES.length} (${code})...`;

      const t0 = performance.now();
      let instance = null;
      try {
        instance = await api.create({
          expectedInputLanguages: [code],
          ...(includeCorrectionTypes ? { includeCorrectionTypes: true } : {}),
        });
        const res = await instance.proofread(sample);
        const ms = performance.now() - t0;
        if (i === 0) firstLangMs = ms;
        const corrected = typeof res === 'string'
          ? res
          : (res?.correctedInput ?? res?.corrected ?? '');
        const corrections = Array.isArray(res?.corrections) ? res.corrections : null;
        totalChars += corrected.length;
        results.push({ code, input: sample, corrected, corrections, ms });
        const editsCount = corrections ? corrections.length : (corrected !== sample ? 1 : 0);
        summaryLines.push(`[${code}] (${ms.toFixed(0)} ms, ${editsCount} edit${editsCount === 1 ? '' : 's'}) ${corrected}`);
      } catch (err) {
        const ms = performance.now() - t0;
        if (i === 0) firstLangMs = ms;
        const msg = err?.message || String(err);
        results.push({ code, input: sample, corrected: '', corrections: null, ms, error: msg });
        summaryLines.push(`[${code}] ERROR (${ms.toFixed(0)} ms): ${msg}`);
      } finally {
        if (instance && typeof instance.destroy === 'function') instance.destroy();
      }
    }

    const totalMs = performance.now() - batchStart;
    const cps = ((totalChars * 1000) / Math.max(1, totalMs)).toFixed(1);
    outEl.textContent = summaryLines.join('\n');
    renderBatchProofreaderResults(results);
    document.getElementById('statTtft').textContent = firstLangMs.toFixed(1);
    document.getElementById('statTotalMs').textContent = totalMs.toFixed(1);
    document.getElementById('statChars').textContent = String(totalChars);
    document.getElementById('statCps').textContent = cps;

    const okCount = results.filter(r => !r.error && r.corrected && r.corrected !== r.input).length;
    const reportBlocks = [
      `Proofreader API - All 8 Languages (${getBrowserLabel()})`,
      `Summary: ${okCount}/${results.length} corrected | Total: ${totalMs.toFixed(1)} ms | First: ${firstLangMs.toFixed(1)} ms | Throughput: ${cps} chars/s`,
      '',
      ...results.map(r => {
        if (r.error) return `[${r.code}] ERROR (${r.ms.toFixed(1)} ms): ${r.error}`;
        const editsCount = Array.isArray(r.corrections) ? r.corrections.length : (r.corrected !== r.input ? 1 : 0);
        const spanLines = Array.isArray(r.corrections) && r.corrections.length
          ? r.corrections.map(c => `  - ${formatCorrectionSpanPlain(r.input, c)}`)
          : [];
        return [`[${r.code}] (${r.ms.toFixed(1)} ms, ${editsCount} edit${editsCount === 1 ? '' : 's'}) ${r.corrected}`, ...spanLines].join('\n');
      }),
    ];
    setCopyableReport(reportBlocks.join('\n'));
  }

  async function runTask() {
    const task = document.getElementById('taskSelector').value;
    const outEl = document.getElementById('outputContent');
    const input = document.getElementById('inputText').value.trim();
    const useStreaming = document.getElementById('useStreaming').checked;
    const opt1 = document.getElementById('opt1').value;
    const opt2 = document.getElementById('opt2').value;
    const opt3 = document.getElementById('opt3').value;

    if (task === 'proofreader' && opt1 === 'all') {
      await runAllProofreaderLanguages();
      return;
    }

    const useWebpageSummarizerLora = task === 'summarizer' && opt1 === 'webpage' && Boolean(window.LanguageModel);

    if (useWebpageSummarizerLora) {
      outEl.textContent = 'Running...';
      const start = performance.now();
      let ttft = 0;
      let output = '';
      try {
        const session = await window.LanguageModel.create({
          expectedInputs: [{ type: 'text', languages: ['en'] }],
          expectedOutputs: [{ type: 'text', languages: ['en'] }],
        });
        const userPrompt = `${WEBPAGE_SUMMARIZE_PREFIX}${input}`;
        try {
          if (useStreaming && typeof session.promptStreaming === 'function') {
            let first = true;
            for await (const chunk of session.promptStreaming(userPrompt)) {
              if (!chunk) continue;
              if (first) {
                first = false;
                ttft = performance.now() - start;
              }
              output += chunk;
              outEl.textContent = output;
            }
          } else {
            output = await session.prompt(userPrompt);
            ttft = performance.now() - start;
          }
        } finally {
          session.destroy?.();
        }
        const totalMs = performance.now() - start;
        const cps = ((output.length * 1000) / Math.max(1, totalMs)).toFixed(1);
        outEl.textContent = output;
        document.getElementById('statTtft').textContent = (ttft || totalMs).toFixed(1);
        document.getElementById('statTotalMs').textContent = totalMs.toFixed(1);
        document.getElementById('statChars').textContent = String(output.length);
        document.getElementById('statCps').textContent = cps;
        setCopyableReport(
          [
            `Summarizer API (webpage) - ${getBrowserLabel()}`,
            `TTFT: ${(ttft || totalMs).toFixed(1)} ms | Total: ${totalMs.toFixed(1)} ms | Throughput: ${cps} chars/s | Length: ${output.length} chars`,
            '',
            output,
          ].join('\n')
        );
      } catch (e) {
        outEl.textContent = `Error: ${e.message || e}`;
      }
      return;
    }

    const api = getTaskApi(task);
    if (!api) {
      outEl.textContent = `${task} API is not available in this browser.`;
      return;
    }
    const effectiveSummaryType = opt1 === 'webpage' ? 'key-points' : opt1;
    const proofPanel = document.getElementById('proofCorrectionsPanel');
    if (proofPanel) {
      proofPanel.style.display = 'none';
      proofPanel.innerHTML = '';
    }

    let proofLang = 'en';
    if (task === 'proofreader') {
      proofLang = opt1 === 'auto' ? await detectInputLanguage(input) : (opt1 || 'en');
    }
    const includeCorrectionTypes = task === 'proofreader' && opt2 === 'true';

    let createOpts = task === 'proofreader'
      ? {
          expectedInputLanguages: [proofLang],
          ...(includeCorrectionTypes ? { includeCorrectionTypes: true } : {}),
        }
      : { outputLanguage: 'en', expectedInputLanguages: ['en'] };
    if (task === 'summarizer') createOpts = { ...createOpts, type: effectiveSummaryType, length: opt2, format: opt3 };
    else if (task === 'writer' || task === 'rewriter') createOpts = { ...createOpts, tone: opt1, length: opt2, format: opt3 };

    outEl.textContent = 'Running...';
    const start = performance.now();
    let ttft = 0;
    let output = '';
    let proofResult = null;

    try {
      const instance = await api.create(createOpts);
      try {
        if (task === 'proofreader') {
          const res = await instance.proofread(input);
          proofResult = res;
          ttft = performance.now() - start;
          output = typeof res === 'string' ? res : (res?.correctedInput ?? res?.corrected ?? JSON.stringify(res, null, 2));
        } else {
          const method = task === 'summarizer' ? 'summarize' : task === 'writer' ? 'write' : 'rewrite';
          const streamMethod = `${method}Streaming`;
          if (useStreaming && typeof instance[streamMethod] === 'function') {
            const stream = instance[streamMethod](input);
            let first = true;
            for await (const chunk of stream) {
              if (first) {
                first = false;
                ttft = performance.now() - start;
              }
              output = chunk.startsWith(output) ? chunk : output + chunk;
              outEl.textContent = output;
            }
          } else {
            output = await instance[method](input);
            ttft = performance.now() - start;
          }
        }
      } finally {
        if (typeof instance.destroy === 'function') instance.destroy();
      }
      const totalMs = performance.now() - start;
      const cps = ((output.length * 1000) / Math.max(1, totalMs)).toFixed(1);
      const langDisplay = opt1 === 'auto' ? `auto -> ${proofLang}` : proofLang;
      outEl.textContent = output;
      if (task === 'proofreader' && proofResult && typeof proofResult === 'object') {
        renderProofreaderCorrections(input, proofResult, opt1 === 'auto' ? `auto → ${proofLang}` : proofLang);
      }
      document.getElementById('statTtft').textContent = (ttft || totalMs).toFixed(1);
      document.getElementById('statTotalMs').textContent = totalMs.toFixed(1);
      document.getElementById('statChars').textContent = String(output.length);
      document.getElementById('statCps').textContent = cps;

      const reportHeader = task === 'proofreader'
        ? `Proofreader API (${langDisplay}) - ${getBrowserLabel()}`
        : `${TASK_TITLES[task] || task} - ${getBrowserLabel()}`;
      const corrLines = task === 'proofreader' && Array.isArray(proofResult?.corrections) && proofResult.corrections.length
        ? ['', `Corrections (${proofResult.corrections.length}):`, ...proofResult.corrections.map(c => `- ${formatCorrectionSpanPlain(input, c)}`)]
        : [];
      setCopyableReport(
        [
          reportHeader,
          `TTFT: ${(ttft || totalMs).toFixed(1)} ms | Total: ${totalMs.toFixed(1)} ms | Throughput: ${cps} chars/s | Length: ${output.length} chars`,
          '',
          output,
          ...corrLines,
        ].join('\n')
      );
    } catch (e) {
      outEl.textContent = `Error: ${e.message || e}`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const urlTask = getActiveTaskFromUrl();
    const sel = document.getElementById('taskSelector');
    if (urlTask && sel) {
      sel.value = urlTask;
      const wrapper = sel.closest('.bench-label-group');
      if (wrapper) wrapper.style.display = 'none';
    }
    updateTaskOptionsUI();
    sel.addEventListener('change', updateTaskOptionsUI);
    document.getElementById('opt1')?.addEventListener('change', handleOption1Change);
    document.getElementById('opt2')?.addEventListener('change', checkAvailability);
    document.getElementById('processBtn').addEventListener('click', runTask);
    document.getElementById('runAllLangsBtn')?.addEventListener('click', runAllProofreaderLanguages);
    document.getElementById('copyBtn')?.addEventListener('click', async () => {
      if (!lastCopyableReport || !navigator?.clipboard?.writeText) return;
      await navigator.clipboard.writeText(lastCopyableReport);
      const copyBtn = document.getElementById('copyBtn');
      if (copyBtn) {
        copyBtn.textContent = '✓ Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy Results'; }, 2000);
      }
    });
    document.getElementById('clearBtn').addEventListener('click', () => {
      document.getElementById('outputContent').textContent = 'Output will appear here...';
      setCopyableReport('');
      const proofPanel = document.getElementById('proofCorrectionsPanel');
      if (proofPanel) {
        proofPanel.style.display = 'none';
        proofPanel.innerHTML = '';
      }
    });
  });
})();

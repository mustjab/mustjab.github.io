// WebMCP Latency & Scale Speed Benchmark (/mcp/speed/)
(function () {
  'use strict';

  const RT = window.WebMcpDemoRuntime;
  const { escapeHtml } = RT;
  const BASELINE_KEY = 'webmcp-speed-baselines-v1';

  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const benchBtn = document.getElementById('benchBtn');
  const copyTsvBtn = document.getElementById('copyTsvBtn');
  const saveBaselineBtn = document.getElementById('saveBaselineBtn');
  const clearBaselinesBtn = document.getElementById('clearBaselinesBtn');
  const buildLabelInput = document.getElementById('buildLabel');
  const progressTrack = document.getElementById('progressTrack');
  const progressBar = document.getElementById('progressBar');
  const runsTableBody = document.getElementById('runsTableBody');
  const baselineSection = document.getElementById('baselineSection');
  const baselinesBody = document.getElementById('baselinesBody');
  const fixtureHost = document.getElementById('speedFixtureHost');

  let lastSummary = null;
  let autoDetectedBuildLabel = '';

  function detectSyncBuildLabel() {
    const edg = navigator.userAgent.match(/Edg\/([\d.]+)/);
    if (edg) return `Edge ${edg[1]}`;
    const chr = navigator.userAgent.match(/Chrome\/([\d.]+)/);
    return chr ? `Chrome ${chr[1]}` : 'Current Browser';
  }

  function mean(arr) {
    return arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
  }

  async function measureSingleRun(mc) {
    // 1. Warm JS executeTool (40 calls)
    const ac1 = new AbortController();
    await mc.registerTool(
      {
        name: 'bench_fast_js',
        description: 'Warm dispatch latency probe.',
        inputSchema: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'] },
        async execute({ n }) {
          return { n2: n * 2 };
        },
      },
      { signal: ac1.signal }
    );
    const jsHandle = (await mc.getTools()).find((t) => t.name === 'bench_fast_js');
    await mc.executeTool(jsHandle, { n: 1 });
    const tJs0 = performance.now();
    for (let i = 0; i < 40; i++) {
      await mc.executeTool(jsHandle, { n: i });
    }
    const jsPerCallMs = (performance.now() - tJs0) / 40;
    ac1.abort();

    // 2. Batch register 25 tools + getTools()
    const acBatch = new AbortController();
    const tBatch0 = performance.now();
    for (let i = 0; i < 25; i++) {
      await mc.registerTool(
        {
          name: `bench_batch_${i}`,
          description: `Batch benchmark tool #${i}`,
          inputSchema: { type: 'object', properties: { q: { type: 'string' }, limit: { type: 'integer' } } },
          async execute() { return 'ok'; },
        },
        { signal: acBatch.signal }
      );
    }
    await mc.getTools();
    const batchMs = performance.now() - tBatch0;
    acBatch.abort();

    // 3. Declarative HTML <form toolautosubmit> round-trip (20 calls)
    const form = document.createElement('form');
    form.setAttribute('toolname', 'bench_form_tool');
    form.setAttribute('tooldescription', 'Form speed probe.');
    form.setAttribute('toolautosubmit', '');
    form.innerHTML = `<input name="city" value="SEA" required /><input type="number" name="guests" value="2" required /><button type="submit">Go</button>`;
    fixtureHost.appendChild(form);
    const acForm = new AbortController();
    await RT.wireDeclarativeForm(form, (v) => v, { signal: acForm.signal });
    const formHandle = (await mc.getTools()).find((t) => t.name === 'bench_form_tool');
    const tForm0 = performance.now();
    for (let i = 0; i < 20; i++) {
      await mc.executeTool(formHandle, { city: 'NRT', guests: (i % 4) + 1 });
    }
    const formPerCallMs = (performance.now() - tForm0) / 20;
    acForm.abort();
    form.remove();

    // 4. Dynamic contextual churn (10 register + abort cycles)
    const tChurn0 = performance.now();
    for (let i = 0; i < 10; i++) {
      const c = new AbortController();
      await mc.registerTool(
        { name: 'bench_churn', description: 'Churn probe.', inputSchema: { type: 'object', properties: {} }, async execute() { return '1'; } },
        { signal: c.signal }
      );
      c.abort();
    }
    const churnMs = performance.now() - tChurn0;

    return { jsPerCallMs, batchMs, formPerCallMs, churnMs };
  }

  function renderBaselines() {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(BASELINE_KEY) || '[]'); } catch {}
    if (!list.length) {
      baselineSection.style.display = 'none';
      return;
    }
    baselineSection.style.display = 'block';
    baselinesBody.innerHTML = list
      .map(
        (b) =>
          `<tr>` +
          `<td><strong>${escapeHtml(b.label)}</strong></td>` +
          `<td>${escapeHtml(b.mode)}</td>` +
          `<td>${b.jsMean}</td>` +
          `<td>${b.batchMean}</td>` +
          `<td>${b.formMean}</td>` +
          `<td>${b.churnMean}</td>` +
          `</tr>`
      )
      .join('');
  }

  async function runBenchmark() {
    benchBtn.disabled = true;
    copyTsvBtn.disabled = true;
    saveBaselineBtn.disabled = true;
    progressTrack.style.display = 'block';
    progressBar.style.width = '0%';

    const { mc, isNative } = RT.getActiveModelContext();
    const runs = [];
    for (let r = 0; r < 5; r++) {
      runs.push(await measureSingleRun(mc));
      progressBar.style.width = `${((r + 1) / 5) * 100}%`;
      await new Promise((res) => setTimeout(res, 20));
    }

    const fmt = (n, digits = 2) => n.toFixed(digits);
    const jsVals = runs.map((x) => x.jsPerCallMs);
    const batchVals = runs.map((x) => x.batchMs);
    const formVals = runs.map((x) => x.formPerCallMs);
    const churnVals = runs.map((x) => x.churnMs);

    const resolvedBuild = autoDetectedBuildLabel || (await RT.detectFullBrowserVersion());
    autoDetectedBuildLabel = resolvedBuild;
    const currentInput = (buildLabelInput.value || '').trim();
    const effectiveLabel =
      !currentInput || /\.0\.0\.0\b/.test(currentInput) ? resolvedBuild : currentInput;
    buildLabelInput.value = effectiveLabel;

    const summary = {
      label: effectiveLabel,
      mode: isNative ? 'Native' : 'Preview Shim',
      jsMean: fmt(mean(jsVals), 3),
      batchMean: fmt(mean(batchVals), 2),
      formMean: fmt(mean(formVals), 3),
      churnMean: fmt(mean(churnVals), 2),
      rows: [
        { name: 'JS executeTool() per call', vals: jsVals.map((v) => fmt(v, 3)), avg: fmt(mean(jsVals), 3) },
        { name: '25-Tool Batch + getTools()', vals: batchVals.map((v) => fmt(v, 2)), avg: fmt(mean(batchVals), 2) },
        { name: 'HTML <form> Round-Trip per call', vals: formVals.map((v) => fmt(v, 3)), avg: fmt(mean(formVals), 3) },
        { name: '10× Abort + Re-register Churn', vals: churnVals.map((v) => fmt(v, 2)), avg: fmt(mean(churnVals), 2) },
      ],
    };
    lastSummary = summary;

    document.getElementById('heroExecMs').textContent = summary.jsMean;
    document.getElementById('heroBatchMs').textContent = summary.batchMean;
    document.getElementById('heroFormMs').textContent = summary.formMean;
    document.getElementById('heroChurnMs').textContent = summary.churnMean;

    runsTableBody.innerHTML = summary.rows
      .map(
        (row) =>
          `<tr>` +
          `<th>${escapeHtml(row.name)}</th>` +
          row.vals.map((v) => `<td>${v}</td>`).join('') +
          `<td><strong>${row.avg}</strong></td>` +
          `</tr>`
      )
      .join('');

    copyTsvBtn.disabled = false;
    saveBaselineBtn.disabled = false;
    benchBtn.disabled = false;
  }

  function init() {
    const isNative = RT.hasNativeModelContext();
    statusIndicator.className = isNative ? 'status-indicator available' : 'status-indicator preview';
    statusText.textContent = isNative ? 'Native document.modelContext' : 'Preview shim (native flag off)';
    const initialSyncLabel = detectSyncBuildLabel();
    buildLabelInput.value = initialSyncLabel;
    RT.detectFullBrowserVersion().then((fullLabel) => {
      autoDetectedBuildLabel = fullLabel;
      if (!buildLabelInput.value || buildLabelInput.value === initialSyncLabel) {
        buildLabelInput.value = fullLabel;
      }
      if (isNative) {
        statusText.textContent = `Native · ${fullLabel}`;
      }
    });
    renderBaselines();

    benchBtn.addEventListener('click', runBenchmark);

    copyTsvBtn.addEventListener('click', async () => {
      if (!lastSummary || !navigator.clipboard?.writeText) return;
      const lines = [
        ['Metric', 'Run1', 'Run2', 'Run3', 'Run4', 'Run5', 'Mean', 'Build', 'Mode'].join('\t'),
        ...lastSummary.rows.map((r) => [r.name, ...r.vals, r.avg, lastSummary.label, lastSummary.mode].join('\t')),
      ];
      await navigator.clipboard.writeText(lines.join('\n'));
      copyTsvBtn.textContent = 'Copied ✓';
      setTimeout(() => { copyTsvBtn.textContent = 'Copy TSV'; }, 1400);
    });

    saveBaselineBtn.addEventListener('click', () => {
      if (!lastSummary) return;
      let list = [];
      try { list = JSON.parse(localStorage.getItem(BASELINE_KEY) || '[]'); } catch {}
      list.unshift({
        label: (buildLabelInput.value || '').trim() || lastSummary.label,
        mode: lastSummary.mode,
        jsMean: lastSummary.jsMean,
        batchMean: lastSummary.batchMean,
        formMean: lastSummary.formMean,
        churnMean: lastSummary.churnMean,
      });
      try { localStorage.setItem(BASELINE_KEY, JSON.stringify(list.slice(0, 10))); } catch {}
      renderBaselines();
    });

    clearBaselinesBtn.addEventListener('click', () => {
      try { localStorage.removeItem(BASELINE_KEY); } catch {}
      renderBaselines();
    });
  }

  init();
})();

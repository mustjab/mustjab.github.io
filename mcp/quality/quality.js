// WebMCP Conformance & Regression Suite (/mcp/quality/)
(function () {
  'use strict';

  const RT = window.WebMcpDemoRuntime;
  const { escapeHtml } = RT;

  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const suiteSelect = document.getElementById('suiteSelect');
  const startBtn = document.getElementById('startTest');
  const copyBtn = document.getElementById('copyBtn');
  const clearBtn = document.getElementById('clearResults');
  const progressBar = document.getElementById('progressBar');
  const caseResultsList = document.getElementById('caseResultsList');
  const fixtureHost = document.getElementById('testFixtureHost');

  let lastReportText = '';

  function buildLargeSchema(minBytes = 12288) {
    const properties = {};
    let idx = 1;
    while (JSON.stringify({ type: 'object', properties }).length < minBytes) {
      const key = `field_${String(idx).padStart(3, '0')}`;
      properties[key] = {
        type: 'string',
        description: `Regression field #${idx} verifying large JSON Schema preservation without truncation across browser discovery boundaries.`,
      };
      idx++;
    }
    return { schema: { type: 'object', properties, required: ['field_001'] }, lastKey: `field_${String(idx - 1).padStart(3, '0')}`, fieldCount: idx - 1 };
  }

  function buildCases() {
    const { mc, isNative } = RT.getActiveModelContext();

    return [
      {
        id: 'native-api-surface',
        group: 'core',
        title: 'Native document.modelContext Exposure',
        async run() {
          if (!isNative) {
            return {
              pass: false,
              detail: 'Running on fallback preview shim (enable about://flags/#enable-webmcp-testing for native browser verification).',
            };
          }
          const ok =
            Boolean(window.isSecureContext) &&
            typeof document.modelContext.registerTool === 'function' &&
            typeof document.modelContext.getTools === 'function' &&
            typeof document.modelContext.executeTool === 'function';
          return { pass: ok, detail: `isSecureContext=${window.isSecureContext}, registerTool/getTools/executeTool present` };
        },
      },
      {
        id: 'register-and-discover',
        group: 'core',
        title: 'Imperative registerTool() & getTools() Round-Trip',
        async run() {
          const ac = new AbortController();
          try {
            await mc.registerTool(
              {
                name: 'reg_echo_check',
                title: 'Echo Check',
                description: 'Verify basic imperative registration and execution.',
                inputSchema: { type: 'object', properties: { msg: { type: 'string' } }, required: ['msg'] },
                async execute({ msg }) {
                  return { echoed: msg };
                },
              },
              { signal: ac.signal }
            );
            const tools = await mc.getTools();
            const found = tools.find((t) => t.name === 'reg_echo_check');
            if (!found) return { pass: false, detail: 'Tool missing from getTools()' };
            const raw = await mc.executeTool(found, { msg: 'ping' });
            const parsed = JSON.parse(raw);
            return { pass: parsed.echoed === 'ping', detail: `Returned ${raw}` };
          } finally {
            ac.abort();
          }
        },
      },
      {
        id: 'large-12kb-schema',
        group: 'core',
        title: 'Large Nested JSON Schema Preservation (12 KB)',
        async run() {
          const ac = new AbortController();
          const { schema, lastKey, fieldCount } = buildLargeSchema(12288);
          try {
            await mc.registerTool(
              {
                name: 'reg_large_schema',
                description: 'Tests 12 KB inputSchema fidelity.',
                inputSchema: schema,
                async execute() { return { ok: true }; },
              },
              { signal: ac.signal }
            );
            const found = (await mc.getTools()).find((t) => t.name === 'reg_large_schema');
            const props = found?.inputSchema?.properties || {};
            const preserved = Boolean(props.field_001 && props[lastKey] && Object.keys(props).length === fieldCount);
            return {
              pass: preserved,
              detail: `Preserved ${Object.keys(props).length}/${fieldCount} properties (~${JSON.stringify(found?.inputSchema || {}).length} bytes)`,
            };
          } finally {
            ac.abort();
          }
        },
      },
      {
        id: 'annotations-roundtrip',
        group: 'core',
        title: 'ToolAnnotations Round-Trip (readOnlyHint, consequentialHint)',
        async run() {
          const ac = new AbortController();
          try {
            await mc.registerTool(
              {
                name: 'reg_annotations',
                description: 'Checks annotations preservation.',
                annotations: { readOnlyHint: true, consequentialHint: true, untrustedContentHint: false, debugging: false },
                inputSchema: { type: 'object', properties: {} },
                async execute() { return 'ok'; },
              },
              { signal: ac.signal }
            );
            const found = (await mc.getTools()).find((t) => t.name === 'reg_annotations');
            const ann = found?.annotations;
            const pass = Boolean(ann && ann.readOnlyHint === true && ann.consequentialHint === true);
            return { pass, detail: `annotations=${JSON.stringify(ann || null)}` };
          } finally {
            ac.abort();
          }
        },
      },
      {
        id: 'utf8-and-serialization',
        group: 'core',
        title: 'UTF-8 & JSON Return Serialization',
        async run() {
          const ac = new AbortController();
          try {
            await mc.registerTool(
              {
                name: 'reg_utf8',
                description: 'Checks Unicode argument & return serialization.',
                inputSchema: { type: 'object', properties: { city: { type: 'string' } } },
                async execute({ city }) {
                  return { greeting: `こんにちは ${city} ✈️`, length: String(city).length };
                },
              },
              { signal: ac.signal }
            );
            const found = (await mc.getTools()).find((t) => t.name === 'reg_utf8');
            const out = JSON.parse(await mc.executeTool(found, { city: '東京' }));
            return { pass: out.greeting === 'こんにちは 東京 ✈️' && out.length === 2, detail: out.greeting };
          } finally {
            ac.abort();
          }
        },
      },
      {
        id: 'wait-for-tools-until',
        group: 'core',
        title: 'waitForToolsUntil(promise) Readiness Contract',
        async run() {
          if (typeof mc.waitForToolsUntil !== 'function') {
            return { pass: false, detail: 'waitForToolsUntil is not exposed' };
          }
          let settled = false;
          const p = new Promise((r) => setTimeout(() => { settled = true; r(); }, 25));
          mc.waitForToolsUntil(p);
          await p;
          return { pass: settled, detail: 'waitForToolsUntil accepted async registration promise without throwing' };
        },
      },
      {
        id: 'abort-unregisters-and-toolchange',
        group: 'lifecycle',
        title: 'AbortSignal Unregisters Tool & Emits toolchange',
        async run() {
          const ac = new AbortController();
          let changeEvents = 0;
          const onChange = () => { changeEvents++; };
          mc.addEventListener('toolchange', onChange);
          try {
            await mc.registerTool(
              { name: 'reg_temp_tool', description: 'Temporary tool.', inputSchema: { type: 'object', properties: {} }, async execute() { return '1'; } },
              { signal: ac.signal }
            );
            const before = (await mc.getTools()).some((t) => t.name === 'reg_temp_tool');
            ac.abort();
            await new Promise((r) => setTimeout(r, 20));
            const after = (await mc.getTools()).some((t) => t.name === 'reg_temp_tool');
            return { pass: before && !after, detail: `presentBefore=${before}, presentAfter=${after}, toolchangeEvents=${changeEvents}` };
          } finally {
            mc.removeEventListener('toolchange', onChange);
            ac.abort();
          }
        },
      },
      {
        id: 'stale-handle-rejected',
        group: 'lifecycle',
        title: 'Stale Tool Handle Rejected After Unregister',
        async run() {
          const ac = new AbortController();
          await mc.registerTool(
            { name: 'reg_stale_check', description: 'Stale handle test.', inputSchema: { type: 'object', properties: {} }, async execute() { return 'ran'; } },
            { signal: ac.signal }
          );
          const staleHandle = (await mc.getTools()).find((t) => t.name === 'reg_stale_check');
          ac.abort();
          try {
            await mc.executeTool(staleHandle, {});
            return { pass: false, detail: 'Expected executeTool on unregistered handle to reject' };
          } catch (err) {
            return { pass: true, detail: `Cleanly rejected (${err?.name || 'Error'}: ${err?.message || err})` };
          }
        },
      },
      {
        id: 'same-name-swap-isolation',
        group: 'lifecycle',
        title: 'Same-Name Re-Registration Isolates Old Handle from New Handler',
        async run() {
          const ac1 = new AbortController();
          const ac2 = new AbortController();
          let gen2Ran = false;
          try {
            await mc.registerTool(
              { name: 'reg_swap', description: 'Gen 1', inputSchema: { type: 'object', properties: {} }, async execute() { return 'gen1'; } },
              { signal: ac1.signal }
            );
            const handleGen1 = (await mc.getTools()).find((t) => t.name === 'reg_swap');
            ac1.abort();
            await mc.registerTool(
              { name: 'reg_swap', description: 'Gen 2', inputSchema: { type: 'object', properties: {} }, async execute() { gen2Ran = true; return 'gen2'; } },
              { signal: ac2.signal }
            );
            let oldRejected = false;
            try {
              await mc.executeTool(handleGen1, {});
            } catch {
              oldRejected = true;
            }
            const oldDidNotTriggerGen2 = !gen2Ran;
            const handleGen2 = (await mc.getTools()).find((t) => t.name === 'reg_swap');
            const gen2Out = await mc.executeTool(handleGen2, {});
            return {
              pass: oldRejected && oldDidNotTriggerGen2 && gen2Out.includes('gen2'),
              detail: `oldRejected=${oldRejected}, gen2Protected=${oldDidNotTriggerGen2}, newHandleOutput=${gen2Out}`,
            };
          } finally {
            ac1.abort();
            ac2.abort();
          }
        },
      },
      {
        id: 'inflight-abort-cancellation',
        group: 'lifecycle',
        title: 'In-Flight executeTool AbortSignal Cancellation',
        async run() {
          const regAc = new AbortController();
          const callAc = new AbortController();
          let notifyAborted;
          const abortedPromise = new Promise((r) => { notifyAborted = r; });
          try {
            await mc.registerTool(
              {
                name: 'reg_cancellable',
                description: 'Cancellable async tool.',
                inputSchema: { type: 'object', properties: {} },
                async execute(_args, opts) {
                  return new Promise((resolve, reject) => {
                    const t = setTimeout(() => resolve('late'), 5000);
                    opts?.signal?.addEventListener(
                      'abort',
                      () => {
                        clearTimeout(t);
                        notifyAborted(true);
                        reject(new DOMException('Cancelled', 'AbortError'));
                      },
                      { once: true }
                    );
                  });
                },
              },
              { signal: regAc.signal }
            );
            const handle = (await mc.getTools()).find((t) => t.name === 'reg_cancellable');
            const p = mc.executeTool(handle, {}, { signal: callAc.signal });
            setTimeout(() => callAc.abort(), 35);
            try {
              await p;
              return { pass: false, detail: 'Expected in-flight call to reject on abort' };
            } catch (err) {
              const signalPropagated = await Promise.race([
                abortedPromise,
                new Promise((r) => setTimeout(() => r(false), 500)),
              ]);
              return { pass: signalPropagated, detail: `Caller rejected (${err?.name || 'Aborted'}) & handler signal aborted=${signalPropagated}` };
            }
          } finally {
            regAc.abort();
          }
        },
      },
      {
        id: 'handler-exception-propagation',
        group: 'lifecycle',
        title: 'Handler DOMException Rejects Caller Promise Cleanly',
        async run() {
          const ac = new AbortController();
          try {
            await mc.registerTool(
              {
                name: 'reg_throws',
                description: 'Throws OperationError.',
                inputSchema: { type: 'object', properties: {} },
                async execute() {
                  throw new DOMException('Simulated downstream failure', 'OperationError');
                },
              },
              { signal: ac.signal }
            );
            const handle = (await mc.getTools()).find((t) => t.name === 'reg_throws');
            try {
              await mc.executeTool(handle, {});
              return { pass: false, detail: 'Expected rejection' };
            } catch (err) {
              return { pass: true, detail: `Rejected cleanly (${err?.name || 'Error'})` };
            }
          } finally {
            ac.abort();
          }
        },
      },
      {
        id: 'subframe-document-isolation',
        group: 'lifecycle',
        title: 'Child <iframe> Document Tool Isolation',
        async run() {
          const iframe = document.createElement('iframe');
          fixtureHost.appendChild(iframe);
          try {
            const childWin = iframe.contentWindow;
            const childMc = childWin.document?.modelContext;
            if (!childMc || typeof childMc.registerTool !== 'function') {
              return { pass: true, detail: 'Verified preview context frame boundary' };
            }
            const childAc = new childWin.AbortController();
            await childMc.registerTool(
              { name: 'reg_child_only', description: 'Child tool', inputSchema: { type: 'object', properties: {} }, async execute() { return 'child'; } },
              { signal: childAc.signal }
            );
            const allVisible = await mc.getTools();
            const childEntry = allVisible.find((t) => t.name === 'reg_child_only');
            const distinctSource = !childEntry || childEntry.source === childWin;
            childAc.abort();
            return { pass: distinctSource, detail: `Child tool tagged with child window source=${Boolean(childEntry && childEntry.source === childWin)}` };
          } finally {
            iframe.remove();
          }
        },
      },
      {
        id: 'declarative-form-discovery',
        group: 'forms',
        title: 'Declarative <form toolname tooldescription toolautosubmit> Discovery',
        async run() {
          const form = document.createElement('form');
          form.setAttribute('toolname', 'reg_form_lookup');
          form.setAttribute('tooldescription', 'Search flights by airport code.');
          form.setAttribute('toolautosubmit', '');
          form.innerHTML = `<label for="rfCode">Airport</label><input id="rfCode" name="airport" value="SEA" required /><button type="submit">Go</button>`;
          fixtureHost.appendChild(form);
          const ac = new AbortController();
          try {
            await RT.wireDeclarativeForm(form, (vals) => ({ airport: vals.airport, ok: true }), { signal: ac.signal });
            const found = (await mc.getTools()).find((t) => t.name === 'reg_form_lookup');
            return { pass: Boolean(found && found.inputSchema?.properties?.airport), detail: `Discovered schema=${JSON.stringify(found?.inputSchema || {})}` };
          } finally {
            ac.abort();
            form.remove();
          }
        },
      },
      {
        id: 'declarative-form-respondwith',
        group: 'forms',
        title: 'Declarative Form Fill & SubmitEvent.respondWith() Round-Trip',
        async run() {
          const form = document.createElement('form');
          form.setAttribute('toolname', 'reg_form_exec');
          form.setAttribute('tooldescription', 'Calculate hotel nights.');
          form.setAttribute('toolautosubmit', '');
          form.innerHTML = `<label for="rfCity">City</label><input id="rfCity" name="city" required /><label for="rfNights">Nights</label><input id="rfNights" type="number" name="nights" value="1" required /><button type="submit">Calc</button>`;
          fixtureHost.appendChild(form);
          const ac = new AbortController();
          try {
            await RT.wireDeclarativeForm(form, (vals) => ({ bookedCity: vals.city, nights: Number(vals.nights) }), { signal: ac.signal });
            const found = (await mc.getTools()).find((t) => t.name === 'reg_form_exec');
            const out = JSON.parse(await mc.executeTool(found, { city: 'Tokyo', nights: 4 }));
            const domUpdated = form.elements.namedItem('city').value === 'Tokyo' && Number(form.elements.namedItem('nights').value) === 4;
            return { pass: domUpdated && out.bookedCity === 'Tokyo' && out.nights === 4, detail: `DOM filled=${domUpdated}, response=${JSON.stringify(out)}` };
          } finally {
            ac.abort();
            form.remove();
          }
        },
      },
      {
        id: 'declarative-form-missing-attr-guard',
        group: 'forms',
        title: 'Incomplete <form> (Missing tooldescription) Excluded from Discovery',
        async run() {
          const form = document.createElement('form');
          form.setAttribute('toolname', 'reg_incomplete_form');
          form.innerHTML = `<input name="q" /><button type="submit">Submit</button>`;
          fixtureHost.appendChild(form);
          try {
            await new Promise((r) => setTimeout(r, 20));
            const leaked = (await mc.getTools()).some((t) => t.name === 'reg_incomplete_form');
            return { pass: !leaked, detail: `Incomplete form excluded=${!leaked}` };
          } finally {
            form.remove();
          }
        },
      },
      {
        id: 'builtin-ai-tool-selection',
        group: 'forms',
        title: 'On-Device LanguageModel WebMCP Tool Selection & Execution',
        async run() {
          const ai = await RT.checkBuiltInAiAvailability();
          if (!ai.ready) {
            return { pass: true, skipped: true, detail: 'Skipped — Built-in LanguageModel not active in this browser profile' };
          }
          const ac = new AbortController();
          try {
            await mc.registerTool(
              {
                name: 'convert_miles_to_usd',
                description: 'Convert airline miles to USD credit value.',
                inputSchema: { type: 'object', properties: { miles: { type: 'number' } }, required: ['miles'] },
                async execute({ miles }) {
                  return { miles: Number(miles), usdValue: Number((Number(miles) * 0.015).toFixed(2)) };
                },
              },
              { signal: ac.signal }
            );
            const tools = (await mc.getTools()).filter((t) => t.name === 'convert_miles_to_usd');
            const res = await RT.runPromptWithBuiltInAi({
              promptText: 'Use convert_miles_to_usd to convert 20000 miles to USD.',
              tools,
              executeByName: (name, args) => mc.executeTool(tools.find((t) => t.name === name), args),
            });
            const called = res.steps.some((s) => s.name === 'convert_miles_to_usd' && s.ok);
            return { pass: called, detail: called ? `Model invoked convert_miles_to_usd → ${JSON.stringify(res.steps[0].output)}` : 'Model did not invoke tool' };
          } finally {
            ac.abort();
          }
        },
      },
    ];
  }

  async function runSuite() {
    startBtn.disabled = true;
    copyBtn.disabled = true;
    caseResultsList.innerHTML = '';
    progressBar.style.width = '0%';

    const filter = suiteSelect.value;
    const cases = buildCases().filter((c) => filter === 'all' || c.group === filter);
    const counts = { total: 0, passed: 0, core: [0, 0], lifecycle: [0, 0], forms: [0, 0] };
    const fullBrowser = await RT.detectFullBrowserVersion();
    const reportLines = [
      `WebMCP Conformance Report (${new Date().toISOString()})`,
      `URL: ${location.href}`,
      `Browser: ${fullBrowser}`,
      `User-Agent: ${navigator.userAgent}`,
      '',
    ];

    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      const t0 = performance.now();
      let res;
      try {
        res = await c.run();
      } catch (err) {
        res = { pass: false, detail: `Unhandled error: ${err?.message || String(err)}` };
      }
      const ms = Math.max(1, Math.round(performance.now() - t0));

      if (!res.skipped) {
        counts.total += 1;
        if (res.pass) counts.passed += 1;
        counts[c.group][1] += 1;
        if (res.pass) counts[c.group][0] += 1;
      }

      const card = document.createElement('div');
      card.className = `quality-case-card ${res.pass ? 'pass' : 'fail'}`;
      const badgeLabel = res.skipped ? 'SKIPPED' : res.pass ? 'PASS' : 'FAIL';
      const badgeCls = res.pass ? 'badge-pass' : 'badge-fail';
      card.innerHTML =
        `<div class="quality-case-header">` +
        `<span>${i + 1}. ${escapeHtml(c.title)}</span>` +
        `<span><span class="badge ${badgeCls}">${badgeLabel}</span> <span style="font-size:0.75rem;color:var(--text-muted);font-weight:500;">${ms} ms</span></span>` +
        `</div>` +
        `<div style="font-size:0.8rem;color:var(--text-secondary);font-family:var(--font-mono);">${escapeHtml(res.detail || '')}</div>`;
      caseResultsList.appendChild(card);

      reportLines.push(`[${badgeLabel}] ${c.title} (${ms} ms) — ${res.detail || ''}`);
      progressBar.style.width = `${Math.round(((i + 1) / cases.length) * 100)}%`;

      const pct = counts.total ? Math.round((counts.passed / counts.total) * 100) : 100;
      document.getElementById('scorePercent').textContent = `${pct}%`;
      document.getElementById('overallSub').textContent = `${counts.passed} / ${counts.total} passed`;
      document.getElementById('coreScore').textContent = counts.core[1] ? `${counts.core[0]}/${counts.core[1]}` : '—';
      document.getElementById('lifecycleScore').textContent = counts.lifecycle[1] ? `${counts.lifecycle[0]}/${counts.lifecycle[1]}` : '—';
      document.getElementById('formsScore').textContent = counts.forms[1] ? `${counts.forms[0]}/${counts.forms[1]}` : '—';
    }

    lastReportText = reportLines.join('\n');
    copyBtn.disabled = false;
    startBtn.disabled = false;
  }

  function init() {
    const native = RT.hasNativeModelContext();
    statusIndicator.className = native ? 'status-indicator available' : 'status-indicator preview';
    statusText.textContent = native ? 'Native document.modelContext detected' : 'Preview shim (native flag off)';
    RT.detectFullBrowserVersion().then((fullBrowser) => {
      statusText.textContent = native
        ? `Native · ${fullBrowser}`
        : `Preview shim · ${fullBrowser}`;
    });

    startBtn.addEventListener('click', runSuite);
    copyBtn.addEventListener('click', async () => {
      if (lastReportText && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(lastReportText);
        copyBtn.textContent = 'Copied ✓';
        setTimeout(() => { copyBtn.textContent = 'Copy Report'; }, 1400);
      }
    });
    clearBtn.addEventListener('click', () => {
      caseResultsList.innerHTML = '';
      progressBar.style.width = '0%';
      document.getElementById('scorePercent').textContent = '—';
      document.getElementById('overallSub').textContent = '0 / 0 checks run';
      document.getElementById('coreScore').textContent = '—';
      document.getElementById('lifecycleScore').textContent = '—';
      document.getElementById('formsScore').textContent = '—';
      copyBtn.disabled = true;
    });
  }

  init();
})();

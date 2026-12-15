/* Shared WebMCP runtime helper for /mcp/* interactive demos.
 * - Uses native `document.modelContext` when available in Chromium-based browsers.
 * - Falls back to an in-page preview shim when opened without browser flags so
 *   every interactive task, form tool, and inspector works in any browser.
 * - Bridges declarative `<form toolname="..." tooldescription="...">` forms when
 *   native DeclarativeWebMCP is not enabled, and hooks `SubmitEvent.respondWith`
 *   when native DeclarativeWebMCP is active.
 * - Connects to Built-in AI (`window.LanguageModel`) when available for freeform
 *   natural-language tool calling against the page's live WebMCP tools.
 */
(function () {
  'use strict';

  function hasNativeModelContext() {
    return Boolean(
      typeof document !== 'undefined' &&
        document.modelContext &&
        typeof document.modelContext.registerTool === 'function' &&
        typeof document.modelContext.getTools === 'function'
    );
  }

  function createPreviewModelContext() {
    const target = new EventTarget();
    const entries = [];

    function emitChange() {
      target.dispatchEvent(new Event('toolchange'));
      if (typeof mc.ontoolchange === 'function') {
        try { mc.ontoolchange(new Event('toolchange')); } catch {}
      }
    }

    const mc = {
      __isPreviewShim: true,
      ontoolchange: null,
      ontoolactivated: null,
      ontoolcancel: null,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
      waitForToolsUntil() {},
      async registerTool(def, options = {}) {
        if (!def || !def.name || typeof def.execute !== 'function') {
          throw new TypeError('Invalid WebMCP tool definition');
        }
        const signal = options?.signal;
        if (signal?.aborted) return;

        const idx = entries.findIndex((e) => e.name === def.name);
        if (idx !== -1) entries.splice(idx, 1);

        const handle = {
          name: String(def.name),
          title: def.title ? String(def.title) : '',
          description: String(def.description || ''),
          inputSchema: def.inputSchema || { type: 'object', properties: {} },
          outputSchema: def.outputSchema || null,
          annotations: def.annotations || null,
          source: window,
          __execute: def.execute,
        };
        entries.push(handle);
        emitChange();

        if (signal && typeof signal.addEventListener === 'function') {
          signal.addEventListener(
            'abort',
            () => {
              const cur = entries.indexOf(handle);
              if (cur !== -1) {
                entries.splice(cur, 1);
                emitChange();
              }
            },
            { once: true }
          );
        }
      },
      async getTools() {
        return entries.slice();
      },
      async executeTool(tool, inputObject = {}, options = {}) {
        const isHandle = Boolean(tool && typeof tool === 'object' && '__execute' in tool);
        const found = isHandle ? entries.find((e) => e === tool) : entries.find((e) => e.name === tool?.name);
        if (!found) {
          throw new DOMException(`Tool "${tool?.name || 'unknown'}" is no longer registered.`, 'InvalidStateError');
        }
        const controller = new AbortController();
        if (options?.signal) {
          if (options.signal.aborted) controller.abort();
          else options.signal.addEventListener('abort', () => controller.abort(), { once: true });
        }
        const actEv = new CustomEvent('toolactivated', { detail: { toolName: found.name } });
        actEv.toolName = found.name;
        target.dispatchEvent(actEv);
        if (typeof mc.ontoolactivated === 'function') {
          try { mc.ontoolactivated(actEv); } catch {}
        }
        const out = await found.__execute(inputObject || {}, { signal: controller.signal });
        if (out === undefined || out === null) return null;
        return typeof out === 'string' ? out : JSON.stringify(out);
      },
    };
    return mc;
  }

  let sharedPreviewContext = null;
  function getActiveModelContext() {
    if (hasNativeModelContext()) {
      return { mc: document.modelContext, isNative: true };
    }
    if (!sharedPreviewContext) {
      sharedPreviewContext = createPreviewModelContext();
    }
    return { mc: sharedPreviewContext, isNative: false };
  }

  function getContextForWindow(targetWin) {
    if (!targetWin || targetWin.closed) return null;
    try {
      if (
        targetWin.document?.modelContext &&
        typeof targetWin.document.modelContext.getTools === 'function'
      ) {
        return { mc: targetWin.document.modelContext, isNative: true };
      }
      if (targetWin.WebMcpDemoRuntime?.getActiveModelContext) {
        return targetWin.WebMcpDemoRuntime.getActiveModelContext();
      }
    } catch {}
    return null;
  }

  function extractFormSchema(formEl) {
    const properties = {};
    const required = [];
    const controls = formEl.querySelectorAll('input[name], select[name], textarea[name]');
    controls.forEach((ctrl) => {
      const name = ctrl.getAttribute('name');
      if (!name || ctrl.type === 'submit' || ctrl.type === 'button' || ctrl.type === 'hidden') return;
      const id = ctrl.id;
      const labelEl = id ? formEl.querySelector(`label[for="${CSS.escape(id)}"]`) : ctrl.closest('label');
      const labelText = (labelEl ? labelEl.textContent : name).replace(/\s+/g, ' ').trim();
      const desc = ctrl.getAttribute('data-tool-param-description') || labelText;

      if (ctrl.tagName === 'SELECT') {
        const enumVals = Array.from(ctrl.options)
          .map((o) => o.value)
          .filter((v) => v !== '');
        properties[name] = { type: 'string', enum: enumVals, description: desc };
      } else if (ctrl.type === 'number' || ctrl.type === 'range') {
        const prop = { type: 'number', description: desc };
        if (ctrl.min !== '') prop.minimum = Number(ctrl.min);
        if (ctrl.max !== '') prop.maximum = Number(ctrl.max);
        properties[name] = prop;
      } else if (ctrl.type === 'checkbox') {
        properties[name] = { type: 'boolean', description: desc };
      } else {
        properties[name] = { type: 'string', description: desc };
      }
      if (ctrl.required) required.push(name);
    });
    const schema = { type: 'object', properties };
    if (required.length) schema.required = required;
    return schema;
  }

  function fillFormFromArgs(formEl, args = {}) {
    if (!args || typeof args !== 'object') return;
    Object.entries(args).forEach(([key, val]) => {
      if (val === undefined || val === null) return;
      const ctrl = formEl.elements.namedItem(key);
      if (!ctrl) return;
      if (ctrl.type === 'checkbox') {
        ctrl.checked = Boolean(val);
      } else {
        ctrl.value = String(val);
      }
      ctrl.dispatchEvent(new Event('input', { bubbles: true }));
      ctrl.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function readFormValues(formEl) {
    const data = {};
    const fd = new FormData(formEl);
    for (const [k, v] of fd.entries()) {
      const ctrl = formEl.elements.namedItem(k);
      if (ctrl && (ctrl.type === 'number' || ctrl.type === 'range')) {
        data[k] = Number(v);
      } else {
        data[k] = String(v);
      }
    }
    formEl.querySelectorAll('input[type="checkbox"][name]').forEach((cb) => {
      data[cb.name] = Boolean(cb.checked);
    });
    return data;
  }

  /**
   * Wires a declarative `<form toolname="..." tooldescription="...">` element:
   * 1. Handles human & native DeclarativeWebMCP submit events (`e.respondWith`).
   * 2. If native DeclarativeWebMCP did not already expose the form in `getTools()`,
   *    registers a bridge tool on the active ModelContext so both imperative-only
   *    `WebMCP` and Preview Mode discover and execute the exact HTML form.
   */
  async function wireDeclarativeForm(formEl, onSubmitValues, options = {}) {
    if (!formEl) return null;
    const toolName = formEl.getAttribute('toolname');
    const toolDescription = formEl.getAttribute('tooldescription') || '';
    const toolTitle = formEl.getAttribute('tooltitle') || toolName;
    const autoSubmit = formEl.hasAttribute('toolautosubmit');
    if (!toolName) return null;

    let pendingReviewResolve = null;

    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      formEl.classList.remove('tool-form-waiting-review');
      const submitBtn = formEl.querySelector('[type="submit"], button:not([type="button"])');
      if (submitBtn) submitBtn.classList.remove('tool-submit-waiting-review');

      const values = readFormValues(formEl);
      const source = pendingReviewResolve
        ? 'human-reviewed-submit'
        : window.__webMcpInPageExecuting
          ? 'in-page-tool'
          : e.agentInvoked
            ? 'browser-agent'
            : 'form-submit';
      const resultPromise = Promise.resolve(onSubmitValues(values, { source, event: e }));
      if (pendingReviewResolve) {
        const resolveFn = pendingReviewResolve;
        pendingReviewResolve = null;
        resultPromise.then(resolveFn);
      }
      if (typeof e.respondWith === 'function') {
        e.respondWith(resultPromise.then((res) => (typeof res === 'string' ? res : JSON.stringify(res))));
      }
    });

    const { mc } = getActiveModelContext();
    await new Promise((r) => setTimeout(r, 0));
    const existing = await mc.getTools();
    let alreadyExposedByBlink = existing.some((t) => t.name === toolName);

    const schema = extractFormSchema(formEl);
    if (!alreadyExposedByBlink) {
      try {
        await mc.registerTool(
          {
            name: toolName,
            title: toolTitle,
            description: toolDescription,
            inputSchema: schema,
            annotations: options.annotations || { readOnlyHint: false, consequentialHint: !autoSubmit },
            async execute(args) {
              fillFormFromArgs(formEl, args);
              flashElement(formEl);
              if (!autoSubmit) {
                formEl.classList.add('tool-form-waiting-review');
                const submitBtn = formEl.querySelector('[type="submit"], button:not([type="button"])');
                if (submitBtn) {
                  submitBtn.classList.add('tool-submit-waiting-review');
                  try { submitBtn.focus({ preventScroll: false }); } catch {}
                }
                if (typeof options.onFilledAwaitingReview === 'function') {
                  options.onFilledAwaitingReview(readFormValues(formEl));
                }
                const res = await new Promise((resolve) => {
                  pendingReviewResolve = resolve;
                });
                return typeof res === 'string' ? res : JSON.stringify(res);
              }
              const values = readFormValues(formEl);
              const res = await onSubmitValues(values, { source: 'webmcp-tool', args });
              return typeof res === 'string' ? res : JSON.stringify(res);
            },
          },
          options.signal ? { signal: options.signal } : {}
        );
      } catch (err) {
        if (String(err?.message || '').includes('Duplicate')) {
          alreadyExposedByBlink = true;
        } else {
          throw err;
        }
      }
    }

    if (alreadyExposedByBlink && !autoSubmit && typeof options.onFilledAwaitingReview === 'function' && typeof mc.addEventListener === 'function') {
      mc.addEventListener('toolactivated', (ev) => {
        const activatedName = ev?.toolName || ev?.detail?.toolName;
        if (activatedName === toolName) {
          options.onFilledAwaitingReview(readFormValues(formEl));
        }
      });
    }

    return {
      name: toolName,
      title: toolTitle,
      description: toolDescription,
      inputSchema: schema,
      autoSubmit,
      nativeDeclarative: alreadyExposedByBlink,
    };
  }

  function flashElement(el) {
    if (!el) return;
    el.classList.remove('agent-pulse');
    // Force reflow so rapid consecutive tool calls retrigger the animation
    void el.offsetWidth;
    el.classList.add('agent-pulse');
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function classifyToolKind(meta) {
    if (meta?.kind) return meta.kind;
    if (meta?.annotations?.consequentialHint) return 'sensitive';
    if (meta?.annotations?.readOnlyHint) return 'answer';
    return 'action';
  }

  function kindLabel(kind) {
    if (kind === 'answer') return 'Answer';
    if (kind === 'sensitive') return 'Sensitive Action';
    return 'Action';
  }

  // --- Built-in AI (`window.LanguageModel`) integration ---
  function getLanguageModelNamespace() {
    if (typeof window !== 'undefined' && 'LanguageModel' in window) return window.LanguageModel;
    if (typeof self !== 'undefined' && 'LanguageModel' in self) return self.LanguageModel;
    return null;
  }

  async function checkBuiltInAiAvailability() {
    const lm = getLanguageModelNamespace();
    if (!lm || typeof lm.availability !== 'function') {
      return { available: false, status: 'unavailable' };
    }
    try {
      const status = await lm.availability({
        expectedInputs: [{ type: 'tool-response' }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }, { type: 'tool-call' }],
      });
      return {
        available: status === 'available' || status === 'readily' || status === 'downloadable' || status === 'downloading',
        ready: status === 'available' || status === 'readily',
        status,
      };
    } catch {
      return { available: false, status: 'unsupported' };
    }
  }

  function normalizeLmResult(result) {
    if (typeof result === 'string') return { text: result, toolCalls: [] };
    const parts = Array.isArray(result) ? result : [];
    const textParts = [];
    const toolCalls = [];
    for (const part of parts) {
      if (part?.type === 'text') {
        textParts.push(String(part.value ?? ''));
      } else if (part?.type === 'tool-call' && part.value) {
        toolCalls.push({
          callId: part.value.callId || `call-${toolCalls.length + 1}`,
          name: part.value.name,
          arguments: part.value.arguments || {},
        });
      }
    }
    return { text: textParts.join(''), toolCalls };
  }

  function buildLmToolResponse(callId, name, payload, isError) {
    if (!isError && typeof window.LanguageModelToolSuccess === 'function') {
      return new window.LanguageModelToolSuccess({
        callId,
        name,
        result: [{ type: 'object', value: payload }],
      });
    }
    if (isError && typeof window.LanguageModelToolError === 'function') {
      return new window.LanguageModelToolError({
        callId,
        name,
        errorMessage: String(payload),
      });
    }
    return isError
      ? { callId, name, errorMessage: String(payload) }
      : { callId, name, result: [{ type: 'object', value: payload }] };
  }

  async function runPromptWithBuiltInAi({ promptText, systemPrompt, tools, executeByName, maxRounds = 4 }) {
    const lm = getLanguageModelNamespace();
    if (!lm) {
      throw new Error('Built-in LanguageModel API is not enabled in this browser. Click any preset task above to run the multi-tool agent simulation.');
    }
    const toolDecls = tools.map((t) => ({
      name: t.name,
      description: t.description || '',
      inputSchema: t.inputSchema || { type: 'object', properties: {} },
    }));

    const session = await lm.create({
      temperature: 0.001,
      topK: 1,
      tools: toolDecls,
      expectedInputs: [{ type: 'tool-response' }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }, { type: 'tool-call' }],
      initialPrompts: systemPrompt ? [{ role: 'system', content: systemPrompt }] : undefined,
    });

    try {
      let currentInput = promptText;
      const steps = [];
      let finalAnswer = '';

      for (let round = 0; round < maxRounds; round++) {
        const res = await session.prompt(currentInput);
        const norm = normalizeLmResult(res);
        if (norm.text) finalAnswer = norm.text;
        if (!norm.toolCalls.length) break;

        const responses = [];
        for (const tc of norm.toolCalls) {
          try {
            const out = await executeByName(tc.name, tc.arguments, 'built-in-ai');
            const parsed = typeof out === 'string' ? JSON.parse(out) : out;
            steps.push({ name: tc.name, args: tc.arguments, output: parsed, ok: true });
            responses.push({
              type: 'tool-response',
              value: buildLmToolResponse(tc.callId, tc.name, parsed, false),
            });
          } catch (err) {
            const msg = err?.message || String(err);
            steps.push({ name: tc.name, args: tc.arguments, error: msg, ok: false });
            responses.push({
              type: 'tool-response',
              value: buildLmToolResponse(tc.callId, tc.name, msg, true),
            });
          }
        }
        currentInput = [{ role: 'user', content: responses }];
      }

      return { steps, finalAnswer };
    } finally {
      if (typeof session.destroy === 'function') {
        try { session.destroy(); } catch {}
      }
    }
  }

  async function detectFullBrowserVersion() {
    try {
      const uad = navigator.userAgentData;
      if (uad && typeof uad.getHighEntropyValues === 'function') {
        const info = await uad.getHighEntropyValues(['fullVersionList', 'architecture', 'bitness']);
        const list = Array.isArray(info?.fullVersionList) ? info.fullVersionList : [];
        const nonGrease = list.filter((b) => b?.brand && !/not.?a.?brand/i.test(b.brand));
        const preferred = nonGrease.find((b) => !/^chromium$/i.test(b.brand)) || nonGrease[0];
        if (preferred?.version) {
          const shortBrand = preferred.brand.replace(/^Microsoft\s+/i, '').replace(/^Google\s+/i, '');
          let archLabel = '';
          if (info.architecture === 'arm' && info.bitness === '64') archLabel = ' (arm64)';
          else if (info.architecture === 'x86' && info.bitness === '64') archLabel = ' (x64)';
          else if (info.architecture) archLabel = ` (${info.architecture})`;
          return `${shortBrand} ${preferred.version}${archLabel}`;
        }
      }
    } catch {}
    const edg = navigator.userAgent.match(/Edg\/([\d.]+)/);
    if (edg) return `Edge ${edg[1]}`;
    const chr = navigator.userAgent.match(/Chrome\/([\d.]+)/);
    if (chr) return `Chrome ${chr[1]}`;
    return 'Current Browser';
  }

  window.WebMcpDemoRuntime = {
    hasNativeModelContext,
    getActiveModelContext,
    getContextForWindow,
    wireDeclarativeForm,
    extractFormSchema,
    fillFormFromArgs,
    readFormValues,
    flashElement,
    escapeHtml,
    classifyToolKind,
    kindLabel,
    checkBuiltInAiAvailability,
    runPromptWithBuiltInAi,
    detectFullBrowserVersion,
  };
})();

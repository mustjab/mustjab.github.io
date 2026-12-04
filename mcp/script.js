// WebMCP Imperative Playground (/mcp/)
(function () {
  'use strict';

  const SAMPLE_INPUTS = {
    searchWorkspaceDocs: { query: 'WebMCP fence reconciliation', limit: 3 },
    createTaskItem: { title: 'Ship Edge PageWebMcp PR stack', priority: 'P0', owner: 'Mustapha' },
    calculateBudget: { engineeringDays: 4, dailyRateUsd: 950, contingencyPct: 15 },
    updatePageBanner: { message: 'Updated by native WebMCP agent execution!', level: 'success' },
  };

  const DOCS = [
    { id: 'DOC-101', title: 'Document-Bound ScriptToolToken Architecture', tags: ['webmcp', 'content', 'mojo'] },
    { id: 'DOC-102', title: 'PageWebMcpFence Atomic Replay Protection', tags: ['webmcp', 'fence', 'cowork'] },
    { id: 'DOC-103', title: 'Tab DLP & Real Entra Identity Gate', tags: ['dlp', 'security', 'cowork'] },
    { id: 'DOC-104', title: 'Blink NaturalLanguageProperties Migration', tags: ['blink', 'schema', 'upstream'] },
  ];

  const state = {
    controller: null,
    discoveredTools: [],
    invocations: 0,
    tasks: [
      { id: 'TASK-1', title: 'Verify content ScriptTool bindings', priority: 'P0', owner: 'Mustapha', done: true },
      { id: 'TASK-2', title: 'Validate live browser E2E with Playwright', priority: 'P0', owner: 'Mustapha', done: false },
    ],
    auditLog: [],
  };

  window.__webMcpPlaygroundState = state;

  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const registeredCountEl = document.getElementById('registeredCount');
  const toolCatalogGrid = document.getElementById('toolCatalogGrid');
  const selectedToolSelect = document.getElementById('selectedToolSelect');
  const toolInputJson = document.getElementById('toolInputJson');
  const lastExecutionOutput = document.getElementById('lastExecutionOutput');
  const workspaceTaskList = document.getElementById('workspaceTaskList');
  const auditLogList = document.getElementById('auditLogList');
  const pageBanner = document.getElementById('pageBanner');
  const pageBannerText = document.getElementById('pageBannerText');
  const invocationCounter = document.getElementById('invocationCounter');

  function recordAudit(kind, detail) {
    const entry = {
      timestamp: new Date().toISOString(),
      kind,
      detail,
    };
    state.auditLog.unshift(entry);
    renderAudit();
  }

  function renderTasks() {
    workspaceTaskList.innerHTML = state.tasks
      .map(
        (t) =>
          `<li class="task-item" data-task-id="${t.id}">` +
          `<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">` +
          `<strong>[${t.id}] ${escapeHtml(t.title)}</strong>` +
          `<span class="badge ${t.done ? 'live' : ''}">${escapeHtml(t.priority)} · ${escapeHtml(t.owner)}</span>` +
          `</div>` +
          `</li>`
      )
      .join('');
  }

  function renderAudit() {
    if (!state.auditLog.length) {
      auditLogList.innerHTML = `<li class="audit-item">No events recorded yet.</li>`;
      return;
    }
    auditLogList.innerHTML = state.auditLog
      .slice(0, 20)
      .map(
        (item) =>
          `<li class="audit-item">` +
          `<div class="audit-item__meta"><span>${escapeHtml(item.kind)}</span><span>${escapeHtml(item.timestamp)}</span></div>` +
          `<div class="mono-input">${escapeHtml(typeof item.detail === 'string' ? item.detail : JSON.stringify(item.detail))}</div>` +
          `</li>`
      )
      .join('');
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function bumpInvocation(toolName, args, result) {
    state.invocations += 1;
    invocationCounter.textContent = `${state.invocations} invocation${state.invocations === 1 ? '' : 's'}`;
    recordAudit(`execute:${toolName}`, { args, result });
  }

  function buildToolDefinitions() {
    return [
      {
        name: 'searchWorkspaceDocs',
        title: 'Search Workspace Docs',
        description: 'Search engineering architecture documents in this workspace by keyword.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Keyword or phrase to search for.' },
            limit: { type: 'integer', minimum: 1, maximum: 10, description: 'Maximum documents to return.' },
          },
          required: ['query'],
        },
        async execute(args) {
          const q = String(args?.query || '').toLowerCase();
          const limit = Math.max(1, Math.min(10, Number(args?.limit || 5)));
          const matches = DOCS.filter(
            (d) => d.title.toLowerCase().includes(q) || d.tags.some((t) => q.includes(t) || t.includes(q))
          ).slice(0, limit);
          const result = { query: args?.query || '', count: matches.length, matches };
          bumpInvocation('searchWorkspaceDocs', args, result);
          return JSON.stringify(result);
        },
      },
      {
        name: 'createTaskItem',
        title: 'Create Workspace Task',
        description: 'Add a new engineering task item to the live workspace task board on this page.',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Short actionable task title.' },
            priority: { type: 'string', enum: ['P0', 'P1', 'P2'], description: 'Priority level.' },
            owner: { type: 'string', description: 'Owner name or alias.' },
          },
          required: ['title'],
        },
        async execute(args) {
          const item = {
            id: `TASK-${state.tasks.length + 1}`,
            title: String(args?.title || 'Untitled Task'),
            priority: String(args?.priority || 'P1'),
            owner: String(args?.owner || 'Unassigned'),
            done: false,
          };
          state.tasks.push(item);
          renderTasks();
          const result = { created: item, totalTasks: state.tasks.length };
          bumpInvocation('createTaskItem', args, result);
          return JSON.stringify(result);
        },
      },
      {
        name: 'calculateBudget',
        title: 'Calculate Project Budget',
        description: 'Compute engineering cost and contingency total in USD.',
        inputSchema: {
          type: 'object',
          properties: {
            engineeringDays: { type: 'number', minimum: 0 },
            dailyRateUsd: { type: 'number', minimum: 0 },
            contingencyPct: { type: 'number', minimum: 0, maximum: 100 },
          },
          required: ['engineeringDays', 'dailyRateUsd'],
        },
        async execute(args) {
          const days = Number(args?.engineeringDays || 0);
          const rate = Number(args?.dailyRateUsd || 0);
          const pct = Number(args?.contingencyPct || 0);
          const subtotalUsd = Number((days * rate).toFixed(2));
          const totalUsd = Number((subtotalUsd * (1 + pct / 100)).toFixed(2));
          const result = { engineeringDays: days, dailyRateUsd: rate, contingencyPct: pct, subtotalUsd, totalUsd };
          bumpInvocation('calculateBudget', args, result);
          return JSON.stringify(result);
        },
      },
      {
        name: 'updatePageBanner',
        title: 'Update Live Page Banner',
        description: 'Update the visible status banner at the top of the workspace page.',
        inputSchema: {
          type: 'object',
          properties: {
            message: { type: 'string', description: 'Banner text to display on the page.' },
            level: { type: 'string', enum: ['info', 'success', 'warning'], description: 'Visual banner status level.' },
          },
          required: ['message'],
        },
        async execute(args) {
          const message = String(args?.message || '');
          const level = String(args?.level || 'info');
          pageBannerText.textContent = message;
          pageBanner.dataset.bannerLevel = level;
          const result = { updated: true, message, level };
          bumpInvocation('updatePageBanner', args, result);
          return JSON.stringify(result);
        },
      },
    ];
  }

  async function refreshDiscoveredTools() {
    const mc = document.modelContext;
    if (!mc || typeof mc.getTools !== 'function') return;
    const tools = await mc.getTools();
    state.discoveredTools = tools;
    registeredCountEl.textContent = String(tools.length);

    toolCatalogGrid.innerHTML = tools
      .map(
        (tool) =>
          `<div class="tool-card" data-tool-name="${escapeHtml(tool.name)}">` +
          `<div class="tool-card__head">` +
          `<span class="tool-card__name">${escapeHtml(tool.name)}</span>` +
          `<span class="badge live">bound</span>` +
          `</div>` +
          `<div style="font-size:0.82rem;color:var(--text-secondary);">${escapeHtml(tool.description || '')}</div>` +
          `<pre class="code-block" style="font-size:0.74rem !important;">${escapeHtml(JSON.stringify(tool.inputSchema || {}, null, 2))}</pre>` +
          `</div>`
      )
      .join('');

    const previous = selectedToolSelect.value;
    selectedToolSelect.innerHTML = tools
      .map((tool) => `<option value="${escapeHtml(tool.name)}">${escapeHtml(tool.name)}</option>`)
      .join('');
    if (tools.some((t) => t.name === previous)) {
      selectedToolSelect.value = previous;
    }
    syncSampleInput();
  }

  function syncSampleInput() {
    const name = selectedToolSelect.value;
    const sample = SAMPLE_INPUTS[name] || {};
    toolInputJson.value = JSON.stringify(sample, null, 2);
  }

  async function registerAllTools() {
    const mc = document.modelContext;
    if (!mc || typeof mc.registerTool !== 'function') {
      statusIndicator.className = 'status-indicator unavailable';
      statusText.innerHTML = 'Unavailable — enable <code>--enable-features=WebMCP</code> or WebMCP Origin Trial in Edge';
      return;
    }

    if (state.controller) {
      state.controller.abort();
    }
    const controller = new AbortController();
    state.controller = controller;

    const defs = buildToolDefinitions();
    const registrationPromise = (async () => {
      for (const def of defs) {
        await mc.registerTool(def, { signal: controller.signal });
      }
    })();

    if (typeof mc.waitForToolsUntil === 'function') {
      mc.waitForToolsUntil(registrationPromise);
    }
    await registrationPromise;

    statusIndicator.className = 'status-indicator available';
    statusText.innerHTML = `Available — ${defs.length} document-bound tools registered on <code>${escapeHtml(window.location.origin)}</code>`;
    recordAudit('register', `Registered ${defs.length} imperative tools on document.modelContext`);
    await refreshDiscoveredTools();
  }

  async function executeSelectedTool() {
    const mc = document.modelContext;
    if (!mc) return;
    const name = selectedToolSelect.value;
    const tool = state.discoveredTools.find((t) => t.name === name);
    if (!tool) {
      lastExecutionOutput.textContent = `Tool "${name}" is not in current getTools() snapshot.`;
      return;
    }
    try {
      const parsed = JSON.parse(toolInputJson.value || '{}');
      const output = await mc.executeTool(tool, parsed);
      lastExecutionOutput.textContent = typeof output === 'string' ? output : JSON.stringify(output, null, 2);
    } catch (err) {
      lastExecutionOutput.textContent = `Error: ${err?.message || String(err)}`;
    }
  }

  renderTasks();
  renderAudit();

  selectedToolSelect.addEventListener('change', syncSampleInput);
  document.getElementById('refreshToolsBtn').addEventListener('click', () => refreshDiscoveredTools());
  document.getElementById('reregisterBtn').addEventListener('click', () => registerAllTools());
  document.getElementById('executeToolBtn').addEventListener('click', () => executeSelectedTool());
  document.getElementById('clearAuditBtn').addEventListener('click', () => {
    state.auditLog.length = 0;
    renderAudit();
  });

  if (document.modelContext && typeof document.modelContext.addEventListener === 'function') {
    document.modelContext.addEventListener('toolchange', () => {
      recordAudit('event:toolchange', 'document.modelContext fired toolchange');
    });
    document.modelContext.addEventListener('toolactivated', (e) => {
      recordAudit('event:toolactivated', `toolactivated (${e?.toolName || 'tool'})`);
    });
  }

  registerAllTools().catch((err) => {
    statusIndicator.className = 'status-indicator unavailable';
    statusText.textContent = `Registration failed: ${err?.message || String(err)}`;
  });
})();

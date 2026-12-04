// WebMCP Binding & Security Harness (/mcp/security/)
(function () {
  'use strict';

  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const outputEl = document.getElementById('harnessStateOutput');

  let activeController = null;
  let generation = 0;

  const modeButtons = {
    'valid-baseline': document.getElementById('modeValidBtn'),
    'same-name-swapped': document.getElementById('swapSameNameBtn'),
    'same-document-hash-navigation': document.getElementById('sameDocHashBtn'),
    'oversized-33-tools': document.getElementById('oversizedCatalogBtn'),
  };

  function setActiveButton(mode) {
    for (const [key, btn] of Object.entries(modeButtons)) {
      if (!btn) continue;
      const isActive = key === mode;
      btn.classList.toggle('btn-primary', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    }
  }

  async function reportState(mode) {
    setActiveButton(mode);
    const tools = document.modelContext?.getTools ? await document.modelContext.getTools() : [];
    const ownTools = tools.filter((t) => !t.source || t.source === window);
    const summary = {
      mode,
      generation,
      url: window.location.href,
      topFrameToolCount: ownTools.length,
      visibleFrameTreeToolCount: tools.length,
      toolNames: ownTools.map((t) => t.name),
    };
    window.__webMcpSecurityHarness = summary;
    outputEl.textContent = JSON.stringify(summary, null, 2);
  }

  async function installBaseline(mode = 'valid-baseline') {
    const mc = document.modelContext;
    if (!mc?.registerTool) {
      statusIndicator.className = 'status-indicator unavailable';
      statusText.textContent = 'document.modelContext unavailable';
      return;
    }
    if (activeController) activeController.abort();
    activeController = new AbortController();
    generation += 1;
    const gen = generation;

    await mc.registerTool(
      {
        name: 'verifyOrder',
        description: `Verify order status (generation ${gen}).`,
        inputSchema: {
          type: 'object',
          properties: { orderId: { type: 'string' } },
          required: ['orderId'],
        },
        async execute(args) {
          return JSON.stringify({ verified: true, generation: gen, orderId: args?.orderId });
        },
      },
      { signal: activeController.signal }
    );

    await mc.registerTool(
      {
        name: 'readAuditChecksum',
        description: 'Return a deterministic checksum for binding verification.',
        inputSchema: { type: 'object', properties: {} },
        async execute() {
          return JSON.stringify({ checksum: `sha256-gen-${gen}`, url: window.location.href });
        },
      },
      { signal: activeController.signal }
    );

    statusIndicator.className = 'status-indicator available';
    statusText.textContent =
      mode === 'same-name-swapped'
        ? `Available — swapped verifyOrder to generation ${gen}`
        : `Available — generation ${gen} active`;
    await reportState(mode);
  }

  async function installOversizedCatalog() {
    const mc = document.modelContext;
    if (!mc?.registerTool) return;
    if (activeController) activeController.abort();
    activeController = new AbortController();
    generation += 1;

    for (let i = 1; i <= 33; i++) {
      await mc.registerTool(
        {
          name: `bulkTool_${String(i).padStart(2, '0')}`,
          description: `Bulk registration #${i} for large-catalog discovery testing.`,
          inputSchema: { type: 'object', properties: { index: { type: 'integer' } } },
          async execute() {
            return JSON.stringify({ index: i });
          },
        },
        { signal: activeController.signal }
      );
    }
    statusText.textContent = 'Registered 33 tools for large-catalog discovery testing';
    await reportState('oversized-33-tools');
  }

  document.getElementById('modeValidBtn').addEventListener('click', () => installBaseline('valid-baseline'));
  document.getElementById('swapSameNameBtn').addEventListener('click', () => installBaseline('same-name-swapped'));
  document.getElementById('sameDocHashBtn').addEventListener('click', async () => {
    window.location.hash = `step-${Date.now()}`;
    await reportState('same-document-hash-navigation');
  });
  document.getElementById('oversizedCatalogBtn').addEventListener('click', () => installOversizedCatalog());

  const initialMode = new URLSearchParams(window.location.search).get('mode');
  if (initialMode === 'oversized') {
    installOversizedCatalog();
  } else {
    installBaseline();
  }
})();

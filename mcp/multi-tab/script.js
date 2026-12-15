// Cross-Tab Assistant — Split View & Multi-Tab WebMCP Orchestration (/mcp/multi-tab/)
(function () {
  'use strict';

  const RT = window.WebMcpDemoRuntime;
  const { escapeHtml } = RT;

  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('webmcp-split-companion-v1') : null;
  const externalPeers = new Map(); // peerId -> { lastSeen, tools }
  const pendingCalls = new Map(); // callId -> { resolve, reject, timer }
  let directSplitWin = null; // WindowProxy from window.open(..., '_blank', 'split')

  let remoteCalls = 0;
  let seq = 1;
  const logs = [];

  const supportsWindowOpenSplit =
    typeof HTMLAnchorElement !== 'undefined' && 'windowFeatures' in HTMLAnchorElement.prototype;

  const els = {
    statusText: document.getElementById('statusText'),
    splitHintText: document.getElementById('splitHintText'),
    openSplitLink: document.getElementById('openSplitLink'),
    xtabMainLayout: document.getElementById('xtabMainLayout'),
    pairedSplitNotice: document.getElementById('pairedSplitNotice'),
    inlineCompanionWrap: document.getElementById('inlineCompanionWrap'),
    inlineFrame: document.getElementById('inlineCompanionFrame'),
    remoteToolChips: document.getElementById('remoteToolChips'),
    xtabCallBadge: document.getElementById('xtabCallBadge'),
    xtabLogList: document.getElementById('xtabLogList'),
  };

  function hasLiveDirectSplitWin() {
    return Boolean(directSplitWin && !directSplitWin.closed);
  }

  const defaultOpenLabel = supportsWindowOpenSplit ? 'Open in Split View ◫' : 'Pop Out Companion Window ↗';

  function getActiveExternalPeer() {
    if (directSplitWin && directSplitWin.closed) {
      directSplitWin = null;
    }
    const entries = Array.from(externalPeers.entries());
    return entries.length ? { peerId: entries[entries.length - 1][0], ...entries[entries.length - 1][1] } : null;
  }

  let lastRenderedSignature = '';
  function syncLayoutAndTools(toolsList, isExternalTab) {
    const sig = `${isExternalTab}:${toolsList.map((t) => t.name).join(',')}`;
    if (sig === lastRenderedSignature) return;
    lastRenderedSignature = sig;

    els.pairedSplitNotice.style.display = isExternalTab ? 'block' : 'none';
    els.inlineCompanionWrap.style.display = isExternalTab ? 'none' : 'block';
    els.xtabMainLayout.style.gridTemplateColumns = isExternalTab
      ? 'minmax(0, 1fr)'
      : 'minmax(0, 1fr) minmax(0, 1.25fr)';
    els.openSplitLink.textContent = isExternalTab ? '✓ Companion Paired' : defaultOpenLabel;
    els.statusText.textContent = isExternalTab
      ? `Paired with Companion · ${toolsList.length} tools`
      : `Inline preview · ${toolsList.length} tools`;

    els.remoteToolChips.innerHTML = toolsList
      .map((t) => `<span class="tool-chip" title="${escapeHtml(t.description || '')}">${escapeHtml(t.name)}</span>`)
      .join('');
  }

  async function refreshDiscoveredTools() {
    if (hasLiveDirectSplitWin()) {
      const ctx = RT.getContextForWindow(directSplitWin);
      if (ctx) {
        const tools = await ctx.mc.getTools();
        if (tools.length) {
          syncLayoutAndTools(tools, true);
          return tools;
        }
      }
    }
    const ext = getActiveExternalPeer();
    if (ext) {
      syncLayoutAndTools(ext.tools || [], true);
      return ext.tools || [];
    }
    const win = els.inlineFrame?.contentWindow;
    const ctx = RT.getContextForWindow(win);
    if (!ctx) return [];
    const tools = await ctx.mc.getTools();
    syncLayoutAndTools(tools, false);
    return tools;
  }

  function addLog(summary, toolName, payload, ms, viaExternal) {
    remoteCalls += 1;
    els.xtabCallBadge.textContent = `${remoteCalls} remote call${remoteCalls === 1 ? '' : 's'}`;
    logs.unshift({
      summary,
      toolName,
      payload,
      ms,
      mode: viaExternal ? 'Remote Tab/Window' : 'Inline Preview',
    });
    renderLogs();
  }

  function renderLogs() {
    if (!logs.length) {
      els.xtabLogList.innerHTML = `<li class="audit-item" style="color:var(--text-muted);">Open the Companion Tab in Split View (or use the inline preview), then click a workflow above.</li>`;
      return;
    }
    els.xtabLogList.innerHTML = logs
      .slice(0, 14)
      .map(
        (l) =>
          `<li class="activity-step">` +
          `<div class="activity-step__head"><strong>✓ ${escapeHtml(l.summary)}</strong><span class="badge ${l.mode.startsWith('Remote') ? 'live' : ''}">${escapeHtml(l.mode)} · ${l.ms} ms</span></div>` +
          `<details style="font-size:0.73rem;color:var(--text-muted);">` +
          `<summary style="cursor:pointer;">Remote tool: <code>${escapeHtml(l.toolName)}</code></summary>` +
          `<pre class="code-block" style="margin-top:0.3rem;padding:0.45rem 0.6rem;">${escapeHtml(JSON.stringify(l.payload, null, 2))}</pre>` +
          `</details>` +
          `</li>`
      )
      .join('');
  }

  async function callCompanionTool(name, args = {}) {
    if (hasLiveDirectSplitWin()) {
      const ctx = RT.getContextForWindow(directSplitWin);
      if (ctx) {
        const tools = await ctx.mc.getTools();
        const handle = tools.find((t) => t.name === name);
        if (handle) {
          const t0 = performance.now();
          const raw = await ctx.mc.executeTool(handle, args);
          const ms = Math.max(1, Math.round(performance.now() - t0));
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          return { parsed, ms, viaExternal: true };
        }
      }
    }

    const ext = getActiveExternalPeer();
    if (ext && channel) {
      const callId = `xcall-${seq++}`;
      const res = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pendingCalls.delete(callId);
          reject(new Error(`Timed out waiting for Companion Tab response on ${name}`));
        }, 4000);
        pendingCalls.set(callId, { resolve, reject, timer });
        channel.postMessage({ type: 'execute-tool', callId, targetPeerId: ext.peerId, name, args });
      });
      return { parsed: res.output, ms: res.elapsedMs, viaExternal: true };
    }

    const win = els.inlineFrame?.contentWindow;
    const ctx = RT.getContextForWindow(win);
    if (!ctx) throw new Error('Companion preview is still loading.');
    const tools = await ctx.mc.getTools();
    const handle = tools.find((t) => t.name === name);
    if (!handle) throw new Error(`Remote tool "${name}" not found.`);
    const t0 = performance.now();
    const raw = await ctx.mc.executeTool(handle, args);
    const ms = Math.max(1, Math.round(performance.now() - t0));
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return { parsed, ms, viaExternal: false };
  }

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  async function runWorkflow(kind) {
    await refreshDiscoveredTools();
    if (kind === 'findAndBlockDates') {
      const r1 = await callCompanionTool('get_open_days', {});
      addLog(`Found open days on Calendar tab: ${(r1.parsed.openDays || []).join(', ')}`, 'get_open_days', r1.parsed, r1.ms, r1.viaExternal);
      await pause(280);
      const pick = (r1.parsed.openDays || []).slice(-2);
      const r2 = await callCompanionTool('block_calendar_days', {
        days: pick.length ? pick : ['Thursday', 'Friday'],
        eventTitle: 'Tokyo Summit Trip',
      });
      addLog(`Reserved ${r2.parsed.bookedDays.join(' & ')} on Calendar tab`, 'block_calendar_days', r2.parsed, r2.ms, r2.viaExternal);
    } else if (kind === 'checkAndLogExpenses') {
      const b = await callCompanionTool('get_expense_budget', {});
      addLog(`Checked Q4 remaining budget ($${b.parsed.remainingUsd.toLocaleString()})`, 'get_expense_budget', b.parsed, b.ms, b.viaExternal);
      await pause(260);
      const e1 = await callCompanionTool('log_trip_expense', { item: 'ANA Flight NH107', category: 'Flight', amountUsd: 890 });
      addLog(`Logged $890 flight to Expense Ledger ($${e1.parsed.remainingUsd.toLocaleString()} left)`, 'log_trip_expense', e1.parsed, e1.ms, e1.viaExternal);
      await pause(260);
      const e2 = await callCompanionTool('log_trip_expense', { item: 'Shibuya Hotel (2 nights)', category: 'Hotel', amountUsd: 530 });
      addLog(`Logged $530 hotel to Expense Ledger ($${e2.parsed.remainingUsd.toLocaleString()} left)`, 'log_trip_expense', e2.parsed, e2.ms, e2.viaExternal);
    } else if (kind === 'fullCrossTabSync') {
      const r1 = await callCompanionTool('get_open_days', {});
      addLog(`Read free dates from Calendar (${(r1.parsed.openDays || []).join(', ')})`, 'get_open_days', r1.parsed, r1.ms, r1.viaExternal);
      await pause(140);
      const b = await callCompanionTool('get_expense_budget', {});
      addLog(`Verified $${b.parsed.remainingUsd.toLocaleString()} available in Q4 budget`, 'get_expense_budget', b.parsed, b.ms, b.viaExternal);
      await pause(140);
      const daysToBook = (r1.parsed.openDays || ['Thursday', 'Friday']).slice(-2);
      const r2 = await callCompanionTool('block_calendar_days', { days: daysToBook, eventTitle: 'Lisbon Partner Offsite' });
      addLog(`Blocked ${r2.parsed.bookedDays.join(' & ')} on Calendar tab`, 'block_calendar_days', r2.parsed, r2.ms, r2.viaExternal);
      await pause(140);
      const e1 = await callCompanionTool('log_trip_expense', { item: 'Lisbon Flight + Alfama Stay', category: 'Flight', amountUsd: 930 });
      addLog(`Recorded $930 offsite package ($${e1.parsed.remainingUsd.toLocaleString()} remaining)`, 'log_trip_expense', e1.parsed, e1.ms, e1.viaExternal);
    }
  }

  if (channel) {
    channel.addEventListener('message', (ev) => {
      const msg = ev.data || {};
      if (msg.type === 'companion-online' && msg.peerId) {
        externalPeers.set(msg.peerId, { lastSeen: Date.now(), tools: msg.tools || [] });
        refreshDiscoveredTools();
      } else if (msg.type === 'companion-offline' && msg.peerId) {
        externalPeers.delete(msg.peerId);
        refreshDiscoveredTools();
      } else if (msg.type === 'tool-result' && msg.callId && pendingCalls.has(msg.callId)) {
        const entry = pendingCalls.get(msg.callId);
        pendingCalls.delete(msg.callId);
        clearTimeout(entry.timer);
        if (msg.ok) entry.resolve(msg);
        else entry.reject(new Error(msg.error || 'Companion tool failed'));
      }
    });
    channel.postMessage({ type: 'ping-companions' });
  }

  window.addEventListener('message', (ev) => {
    if (ev.data?.type === 'companion-height' && typeof ev.data.height === 'number' && els.inlineFrame) {
      els.inlineFrame.style.height = `${Math.max(430, ev.data.height + 6)}px`;
    }
    if (ev.data?.type === 'companion-ready') {
      refreshDiscoveredTools();
    }
  });

  if (supportsWindowOpenSplit && els.splitHintText) {
    els.splitHintText.innerHTML =
      'Click <strong>Open in Split View ◫</strong> to split this tab 50/50 via <code>window.open(url, "_blank", "split")</code> — both panes pair automatically.';
  }

  els.openSplitLink.addEventListener('click', (e) => {
    // Let modifier clicks (Ctrl+Alt+Click, middle-click, etc.) use native browser handling
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (hasLiveDirectSplitWin()) {
      directSplitWin.focus();
      return;
    }
    const features = supportsWindowOpenSplit ? 'split' : 'width=540,height=740';
    directSplitWin = window.open('companion.html', '_blank', features);
    if (directSplitWin) {
      setTimeout(() => refreshDiscoveredTools(), 350);
      setTimeout(() => refreshDiscoveredTools(), 900);
    }
  });

  document.getElementById('resetCrossTabBtn').addEventListener('click', () => {
    if (hasLiveDirectSplitWin() && typeof directSplitWin.__resetCompanionState === 'function') {
      directSplitWin.__resetCompanionState();
    }
    if (channel) channel.postMessage({ type: 'reset-companion' });
    const win = els.inlineFrame?.contentWindow;
    if (win && typeof win.__resetCompanionState === 'function') {
      win.__resetCompanionState();
    }
    logs.length = 0;
    remoteCalls = 0;
    els.xtabCallBadge.textContent = '0 remote calls';
    renderLogs();
  });

  document.querySelectorAll('[data-xtab-task]').forEach((btn) => {
    btn.addEventListener('click', () => runWorkflow(btn.getAttribute('data-xtab-task')));
  });

  renderLogs();
  setTimeout(refreshDiscoveredTools, 300);
})();

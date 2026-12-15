// Wayfarer Travel Planner — Dynamic JS Tools & Contextual Lifecycle (/mcp/)
(function () {
  'use strict';

  const RT = window.WebMcpDemoRuntime;
  const { escapeHtml, flashElement, classifyToolKind, kindLabel } = RT;

  const CITIES = ['Tokyo', 'Lisbon', 'Reykjavik', 'New York'];

  const FLIGHTS = [
    { id: 'NH107', city: 'Tokyo', airline: 'ANA', route: 'SEA → HND', duration: '10h 15m', nonstop: true, cabin: 'Economy Plus', priceUsd: 890 },
    { id: 'JL067', city: 'Tokyo', airline: 'JAL', route: 'SEA → NRT', duration: '10h 35m', nonstop: true, cabin: 'Economy', priceUsd: 780 },
    { id: 'KE042', city: 'Tokyo', airline: 'Korean Air', route: 'SEA → ICN → NRT', duration: '14h 20m', nonstop: false, cabin: 'Economy', priceUsd: 640 },
    { id: 'TP204', city: 'Lisbon', airline: 'TAP Portugal', route: 'BOS → LIS', duration: '6h 35m', nonstop: true, cabin: 'Economy', priceUsd: 540 },
    { id: 'LH423', city: 'Lisbon', airline: 'Lufthansa', route: 'BOS → FRA → LIS', duration: '10h 10m', nonstop: false, cabin: 'Economy', priceUsd: 465 },
    { id: 'FI680', city: 'Reykjavik', airline: 'Icelandair', route: 'SEA → KEF', duration: '7h 25m', nonstop: true, cabin: 'Saga Economy', priceUsd: 610 },
    { id: 'DL144', city: 'New York', airline: 'Delta', route: 'SEA → JFK', duration: '5h 18m', nonstop: true, cabin: 'Comfort+', priceUsd: 360 },
  ];

  const STAYS = [
    { id: 'STAY-SHIBUYA', city: 'Tokyo', name: 'Trunk Boutique Shibuya', area: 'Shibuya · 4 min to metro', rating: 4.9, nightlyUsd: 265, tags: ['boutique', 'shibuya', 'wifi'] },
    { id: 'STAY-GINZA', city: 'Tokyo', name: 'Muji Hotel Ginza', area: 'Ginza · Minimalist loft', rating: 4.7, nightlyUsd: 225, tags: ['ginza', 'design'] },
    { id: 'STAY-ALFAMA', city: 'Lisbon', name: 'Solar de Alfama Terrace', area: 'Alfama · River view', rating: 4.9, nightlyUsd: 195, tags: ['alfama', 'boutique', 'terrace'] },
    { id: 'STAY-BAIXA', city: 'Lisbon', name: 'Baixa Townhouse Suites', area: 'Baixa · Walkable core', rating: 4.6, nightlyUsd: 155, tags: ['baixa', 'budget'] },
    { id: 'STAY-HARPA', city: 'Reykjavik', name: 'Edition Harbor Reykjavik', area: 'Old Harbour · Geothermal spa', rating: 4.9, nightlyUsd: 280, tags: ['harbor', 'spa'] },
    { id: 'STAY-SOHO', city: 'New York', name: 'Crosby Street Studio', area: 'SoHo · Quiet cobblestone block', rating: 4.8, nightlyUsd: 340, tags: ['soho', 'boutique'] },
  ];

  const PERKS = {
    MILES15: { code: 'MILES15', pct: 0.15, label: '15% Alliance Miles Saver' },
    CORP10: { code: 'CORP10', pct: 0.10, label: '10% Team Offsite Rate' },
  };

  const TOOL_META = {
    search_flights: {
      kind: 'answer',
      sample: { city: 'Tokyo', nonstopOnly: true, maxPriceUsd: 950 },
      codeSnippet: `document.modelContext.registerTool({\n  name: "search_flights",\n  description: "Search flights by city and nonstop filter.",\n  annotations: { readOnlyHint: true },\n  inputSchema: { type: "object", properties: { city: { type: "string" }, nonstopOnly: { type: "boolean" } }, required: ["city"] },\n  async execute({ city, nonstopOnly }) { ... }\n});`,
    },
    search_stays: {
      kind: 'answer',
      sample: { city: 'Tokyo', areaOrKeyword: 'Shibuya' },
      codeSnippet: `document.modelContext.registerTool({\n  name: "search_stays",\n  description: "Search hotels in a destination city.",\n  annotations: { readOnlyHint: true },\n  inputSchema: { type: "object", properties: { city: { type: "string" }, areaOrKeyword: { type: "string" } }, required: ["city"] },\n  async execute({ city, areaOrKeyword }) { ... }\n});`,
    },
    get_itinerary: {
      kind: 'answer',
      sample: {},
      codeSnippet: `document.modelContext.registerTool({\n  name: "get_itinerary",\n  description: "Read active flight, hotel stay, and budget total.",\n  annotations: { readOnlyHint: true },\n  inputSchema: { type: "object", properties: {} },\n  async execute() { return JSON.stringify(computeItinerary()); }\n});`,
    },
    add_to_itinerary: {
      kind: 'action',
      sample: { flightId: 'NH107', stayId: 'STAY-SHIBUYA', nights: 4 },
      codeSnippet: `document.modelContext.registerTool({\n  name: "add_to_itinerary",\n  description: "Select a flight and/or hotel stay on the trip.",\n  inputSchema: { type: "object", properties: { flightId: { type: "string" }, stayId: { type: "string" }, nights: { type: "integer" } } },\n  async execute({ flightId, stayId, nights }) { ... }\n});`,
    },
    apply_loyalty_perk: {
      kind: 'action',
      contextual: true,
      sample: { code: 'MILES15' },
      codeSnippet: `// Registered dynamically with { signal: tripSignal } once a trip has items\ndocument.modelContext.registerTool({\n  name: "apply_loyalty_perk",\n  description: "Apply MILES15 or CORP10 discount to active trip.",\n  inputSchema: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },\n  async execute({ code }) { ... }\n}, { signal: tripController.signal });`,
    },
    hold_itinerary_quote: {
      kind: 'sensitive',
      contextual: true,
      sample: { travelerEmail: 'alex@example.com', holdHours: 24 },
      codeSnippet: `// Registered dynamically with { signal: tripSignal } + consequentialHint\ndocument.modelContext.registerTool({\n  name: "hold_itinerary_quote",\n  description: "Lock active itinerary pricing for 24 hours.",\n  annotations: { consequentialHint: true },\n  inputSchema: { type: "object", properties: { travelerEmail: { type: "string" }, holdHours: { type: "integer" } } },\n  async execute({ travelerEmail, holdHours }) { ... }\n}, { signal: tripController.signal });`,
    },
  };

  const HUMAN_TOOL_TITLE = {
    search_flights: 'Search Flights',
    search_stays: 'Search Hotels',
    get_itinerary: 'Check Trip Summary',
    add_to_itinerary: 'Update Trip',
    apply_loyalty_perk: 'Apply Discount (Contextual)',
    hold_itinerary_quote: 'Hold Price 24h (Contextual)',
  };

  const state = {
    city: 'Tokyo',
    nonstopOnly: false,
    budgetCapUsd: 2200,
    selectedFlightId: null,
    selectedStayId: null,
    nights: 3,
    perkCode: null,
    fareHold: null,
    invocations: 0,
    discoveredTools: [],
    auditLog: [],
    builtInAiReady: false,
    pendingConfirmationResolver: null,
    requireUiConfirmation: false,
    contextualController: null,
    isNative: false,
  };
  window.__webMcpPlaygroundState = state;

  const els = {
    statusIndicator: document.getElementById('statusIndicator'),
    statusText: document.getElementById('statusText'),
    cityPillBar: document.getElementById('cityPillBar'),
    nonstopOnlyToggle: document.getElementById('nonstopOnlyToggle'),
    flightsGrid: document.getElementById('flightsGrid'),
    staysGrid: document.getElementById('staysGrid'),
    itineraryList: document.getElementById('itineraryList'),
    itineraryTotalBadge: document.getElementById('itineraryTotalBadge'),
    holdStatusBadge: document.getElementById('holdStatusBadge'),
    budgetSummaryLabel: document.getElementById('budgetSummaryLabel'),
    budgetMeterFill: document.getElementById('budgetMeterFill'),
    contextualToolsText: document.getElementById('contextualToolsText'),
    contextualToolsBadge: document.getElementById('contextualToolsBadge'),
    searchSectionCard: document.getElementById('searchSectionCard'),
    itinerarySectionCard: document.getElementById('itinerarySectionCard'),
    registeredCount: document.getElementById('registeredCount'),
    invocationCounter: document.getElementById('invocationCounter'),
    traceCount: document.getElementById('traceCount'),
    toolMapContainer: document.getElementById('toolMapContainer'),
    auditLogList: document.getElementById('auditLogList'),
    inspectorToolsPane: document.getElementById('inspectorToolsPane'),
    inspectorTracePane: document.getElementById('inspectorTracePane'),
    tabBtnTools: document.getElementById('tabBtnTools'),
    tabBtnTrace: document.getElementById('tabBtnTrace'),
    stepRibbon: document.getElementById('stepRibbon'),
    stepPills: document.getElementById('stepPills'),
    stepSummaryText: document.getElementById('stepSummaryText'),
    sensitiveConfirmBanner: document.getElementById('sensitiveConfirmBanner'),
    sensitiveConfirmText: document.getElementById('sensitiveConfirmText'),
    approveSensitiveBtn: document.getElementById('approveSensitiveBtn'),
    cancelSensitiveBtn: document.getElementById('cancelSensitiveBtn'),
  };

  function computeItinerary() {
    const flight = FLIGHTS.find((f) => f.id === state.selectedFlightId) || null;
    const stay = STAYS.find((s) => s.id === state.selectedStayId) || null;
    const flightCost = flight ? flight.priceUsd : 0;
    const stayCost = stay ? stay.nightlyUsd * state.nights : 0;
    const subtotalUsd = flightCost + stayCost;
    const perk = state.perkCode ? PERKS[state.perkCode] : null;
    const discountUsd = perk ? Math.round(subtotalUsd * perk.pct) : 0;
    const totalUsd = subtotalUsd - discountUsd;
    return {
      destination: state.city,
      flight: flight ? { id: flight.id, airline: flight.airline, route: flight.route, priceUsd: flight.priceUsd } : null,
      stay: stay ? { id: stay.id, name: stay.name, nights: state.nights, nightlyUsd: stay.nightlyUsd, subtotalUsd: stayCost } : null,
      loyaltyPerk: perk ? perk.code : null,
      subtotalUsd,
      discountUsd,
      totalUsd,
      budgetCapUsd: state.budgetCapUsd,
      remainingBudgetUsd: state.budgetCapUsd - totalUsd,
      fareHold: state.fareHold,
    };
  }

  function describeCallPlainly(toolName, args, out) {
    if (toolName === 'search_flights') {
      return `Searched ${args?.nonstopOnly ? 'nonstop ' : ''}flights to ${out?.city || args?.city || 'destination'} (${out?.count ?? 0} options)`;
    }
    if (toolName === 'search_stays') {
      return `Searched hotels in ${out?.city || args?.city || 'destination'}${args?.areaOrKeyword ? ` near ${args.areaOrKeyword}` : ''} (${out?.count ?? 0} found)`;
    }
    if (toolName === 'add_to_itinerary') {
      const it = out?.itinerary;
      const parts = [];
      if (it?.flight) parts.push(`Flight ${it.flight.id}`);
      if (it?.stay) parts.push(`${it.stay.nights} nights at ${it.stay.name}`);
      return `Added ${parts.join(' + ') || 'items'} to trip`;
    }
    if (toolName === 'apply_loyalty_perk') {
      if (out?.applied) return `Applied ${args?.code} — saved $${out?.itinerary?.discountUsd ?? 0}`;
      return `Checked discount code ${args?.code || ''}`;
    }
    if (toolName === 'hold_itinerary_quote') {
      if (out?.held) return `Locked $${out.fareHold.lockedTotalUsd.toLocaleString()} price quote (${out.fareHold.holdRef})`;
      return 'Price hold cancelled by user';
    }
    if (toolName === 'get_itinerary') {
      return `Checked current trip total ($${out?.totalUsd?.toLocaleString?.() ?? 0})`;
    }
    return `Ran ${toolName}`;
  }

  function recordTrace(toolName, caller, args, output, elapsedMs, isError = false) {
    state.invocations += 1;
    els.invocationCounter.textContent = `${state.invocations} action${state.invocations === 1 ? '' : 's'}`;
    state.auditLog.unshift({
      time: new Date().toLocaleTimeString(),
      toolName,
      summary: isError ? `Error: ${output?.error || 'failed'}` : describeCallPlainly(toolName, args, output),
      caller,
      args,
      output,
      elapsedMs,
      isError,
    });
    els.traceCount.textContent = String(state.auditLog.length);
    renderTrace();
  }

  function renderTrace() {
    if (!state.auditLog.length) {
      els.auditLogList.innerHTML = `<li class="audit-item" style="color:var(--text-muted);">Pick any AI task above to watch each step happen here in real time.</li>`;
      return;
    }
    els.auditLogList.innerHTML = state.auditLog
      .slice(0, 20)
      .map(
        (item) =>
          `<li class="activity-step">` +
          `<div class="activity-step__head">` +
          `<strong>✓ ${escapeHtml(item.summary)}</strong>` +
          `<span style="font-size:0.72rem;color:var(--text-muted);white-space:nowrap;">${item.elapsedMs} ms</span>` +
          `</div>` +
          `<details style="font-size:0.73rem;color:var(--text-muted);">` +
          `<summary style="cursor:pointer;">Tool: <code>${escapeHtml(item.toolName)}</code></summary>` +
          `<pre class="code-block" style="margin-top:0.3rem;padding:0.45rem 0.6rem;">${escapeHtml(JSON.stringify({ input: item.args, output: item.output }, null, 2))}</pre>` +
          `</details>` +
          `</li>`
      )
      .join('');
  }

  function wrapWithExternalTrace(defs) {
    return defs.map((def) => ({
      ...def,
      async execute(args, options) {
        const t0 = performance.now();
        const out = await def.execute(args, options);
        if (!window.__webMcpInPageExecuting) {
          let parsed = out;
          try { parsed = typeof out === 'string' ? JSON.parse(out) : out; } catch {}
          recordTrace(def.name, 'browser-agent', args || {}, parsed, Math.max(1, Math.round(performance.now() - t0)), false);
        }
        return out;
      },
    }));
  }
  async function syncContextualTools() {
    const { mc } = RT.getActiveModelContext();
    const hasTripItems = Boolean(state.selectedFlightId || state.selectedStayId);

    if (hasTripItems && !state.contextualController) {
      const ctrl = new AbortController();
      state.contextualController = ctrl;
      for (const def of wrapWithExternalTrace(buildContextualTools())) {
        await mc.registerTool(def, { signal: ctrl.signal });
      }
    } else if (!hasTripItems && state.contextualController) {
      state.contextualController.abort();
      state.contextualController = null;
    }

    state.discoveredTools = await mc.getTools();
    renderToolMap();

    const count = state.discoveredTools.length;
    els.statusText.textContent = state.isNative
      ? `${count} page tools active`
      : `Interactive demo · ${count} page tools`;

    if (hasTripItems) {
      els.contextualToolsBadge.className = 'badge live';
      els.contextualToolsBadge.textContent = `${count} tools active (+2 contextual)`;
      els.contextualToolsText.innerHTML = `<strong>Contextual tools unlocked:</strong> <code>apply_loyalty_perk</code> and <code>hold_itinerary_quote</code> are now registered for this trip.`;
    } else {
      els.contextualToolsBadge.className = 'badge';
      els.contextualToolsBadge.textContent = `${count} base tools`;
      els.contextualToolsText.innerHTML = `Select a flight or hotel to dynamically register checkout tools (<code>apply_loyalty_perk</code>, <code>hold_itinerary_quote</code>).`;
    }
  }

  function renderApp() {
    els.cityPillBar.innerHTML = CITIES.map(
      (c) =>
        `<button type="button" class="filter-pill${c === state.city ? ' is-active' : ''}" data-city="${escapeHtml(c)}">${escapeHtml(c)}</button>`
    ).join('');
    els.cityPillBar.querySelectorAll('[data-city]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.city = btn.getAttribute('data-city');
        renderApp();
      });
    });

    els.nonstopOnlyToggle.checked = state.nonstopOnly;

    const visibleFlights = FLIGHTS.filter(
      (f) => f.city.toLowerCase() === state.city.toLowerCase() && (!state.nonstopOnly || f.nonstop)
    );
    els.flightsGrid.innerHTML = visibleFlights
      .map((f) => {
        const selected = f.id === state.selectedFlightId;
        return (
          `<div class="option-card${selected ? ' is-selected' : ''}" data-flight-id="${escapeHtml(f.id)}">` +
          `<div>` +
          `<div class="option-card__top">` +
          `<span class="badge">${escapeHtml(f.id)} · ${escapeHtml(f.airline)}</span>` +
          `<span class="badge ${f.nonstop ? 'live' : ''}">${f.nonstop ? 'Nonstop' : '1 stop'}</span>` +
          `</div>` +
          `<div class="option-card__title">${escapeHtml(f.route)}</div>` +
          `<div class="option-card__meta">${escapeHtml(f.duration)} · ${escapeHtml(f.cabin)}</div>` +
          `</div>` +
          `<div class="option-card__foot">` +
          `<span class="price-tag">$${f.priceUsd}</span>` +
          `<button type="button" class="btn btn-small ${selected ? 'btn-primary' : ''}" data-pick-flight="${escapeHtml(f.id)}">${selected ? 'Selected ✓' : 'Select Flight'}</button>` +
          `</div>` +
          `</div>`
        );
      })
      .join('');
    els.flightsGrid.querySelectorAll('[data-pick-flight]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-pick-flight');
        state.selectedFlightId = state.selectedFlightId === id ? null : id;
        renderApp();
        await syncContextualTools();
      });
    });

    const visibleStays = STAYS.filter((s) => s.city.toLowerCase() === state.city.toLowerCase());
    els.staysGrid.innerHTML = visibleStays
      .map((s) => {
        const selected = s.id === state.selectedStayId;
        return (
          `<div class="option-card${selected ? ' is-selected' : ''}" data-stay-id="${escapeHtml(s.id)}">` +
          `<div>` +
          `<div class="option-card__top">` +
          `<span class="badge">★ ${s.rating.toFixed(1)}</span>` +
          `<span style="font-size:0.72rem;color:var(--text-muted);font-family:var(--font-mono);">${escapeHtml(s.id)}</span>` +
          `</div>` +
          `<div class="option-card__title">${escapeHtml(s.name)}</div>` +
          `<div class="option-card__meta">${escapeHtml(s.area)}</div>` +
          `</div>` +
          `<div class="option-card__foot">` +
          `<span class="price-tag">$${s.nightlyUsd}<span style="font-size:0.74rem;font-weight:400;color:var(--text-muted);">/nt</span></span>` +
          `<button type="button" class="btn btn-small ${selected ? 'btn-primary' : ''}" data-pick-stay="${escapeHtml(s.id)}">${selected ? `Selected (${state.nights}n) ✓` : 'Select Stay'}</button>` +
          `</div>` +
          `</div>`
        );
      })
      .join('');
    els.staysGrid.querySelectorAll('[data-pick-stay]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-pick-stay');
        state.selectedStayId = state.selectedStayId === id ? null : id;
        renderApp();
        await syncContextualTools();
      });
    });

    document.querySelectorAll('[data-perk-code]').forEach((btn) => {
      const code = btn.getAttribute('data-perk-code');
      btn.classList.toggle('is-active', state.perkCode === code);
    });

    const summary = computeItinerary();
    els.itineraryTotalBadge.textContent = `$${summary.totalUsd.toLocaleString()}`;
    const pct = Math.min(100, Math.round((summary.totalUsd / state.budgetCapUsd) * 100));
    els.budgetMeterFill.style.width = `${pct}%`;
    els.budgetMeterFill.classList.toggle('over-budget', summary.totalUsd > state.budgetCapUsd);
    els.budgetSummaryLabel.textContent =
      summary.remainingBudgetUsd >= 0
        ? `$${summary.totalUsd.toLocaleString()} of $${state.budgetCapUsd.toLocaleString()} budget ($${summary.remainingBudgetUsd.toLocaleString()} remaining)`
        : `$${summary.totalUsd.toLocaleString()} — $${Math.abs(summary.remainingBudgetUsd).toLocaleString()} over budget`;

    if (state.fareHold) {
      els.holdStatusBadge.className = 'badge kind-sensitive';
      els.holdStatusBadge.textContent = `Hold #${state.fareHold.holdRef} (${state.fareHold.holdHours}h)`;
    } else {
      els.holdStatusBadge.className = 'badge';
      els.holdStatusBadge.textContent = 'No price hold';
    }

    const rows = [];
    if (summary.flight) {
      rows.push(
        `<li class="task-item" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">` +
          `<div><strong>Flight ${escapeHtml(summary.flight.id)}</strong> · ${escapeHtml(summary.flight.airline)} (${escapeHtml(summary.flight.route)})</div>` +
          `<div class="button-group"><strong>$${summary.flight.priceUsd}</strong><button type="button" class="btn btn-small" data-remove-part="flight">×</button></div>` +
          `</li>`
      );
    }
    if (summary.stay) {
      rows.push(
        `<li class="task-item" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">` +
          `<div><strong>${escapeHtml(summary.stay.name)}</strong> · $${summary.stay.nightlyUsd}/night</div>` +
          `<div class="button-group">` +
          `<button type="button" class="btn btn-small" data-nights-delta="-1">−</button>` +
          `<span style="font-size:0.78rem;min-width:2.4rem;text-align:center;">${summary.stay.nights}n</span>` +
          `<button type="button" class="btn btn-small" data-nights-delta="1">+</button>` +
          `<strong>$${summary.stay.subtotalUsd}</strong>` +
          `<button type="button" class="btn btn-small" data-remove-part="stay">×</button>` +
          `</div>` +
          `</li>`
      );
    }
    if (summary.discountUsd > 0) {
      rows.push(
        `<li class="task-item" style="display:flex;justify-content:space-between;align-items:center;color:var(--success-color);">` +
          `<span>Discount <code>${escapeHtml(summary.loyaltyPerk)}</code> applied</span>` +
          `<strong>−$${summary.discountUsd}</strong>` +
          `</li>`
      );
    }

    if (!rows.length) {
      els.itineraryList.innerHTML = `<li class="task-item" style="color:var(--text-muted);">Trip is empty — click any AI task above or pick a flight/hotel on the left.</li>`;
    } else {
      els.itineraryList.innerHTML = rows.join('');
    }

    els.itineraryList.querySelectorAll('[data-remove-part]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const part = btn.getAttribute('data-remove-part');
        if (part === 'flight') state.selectedFlightId = null;
        if (part === 'stay') state.selectedStayId = null;
        if (!state.selectedFlightId && !state.selectedStayId) {
          state.perkCode = null;
          state.fareHold = null;
        }
        renderApp();
        await syncContextualTools();
      });
    });
    els.itineraryList.querySelectorAll('[data-nights-delta]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.getAttribute('data-nights-delta'));
        state.nights = Math.max(1, Math.min(14, state.nights + delta));
        renderApp();
      });
    });
  }

  function findCityMatch(input) {
    const q = String(input || '').trim().toLowerCase();
    return CITIES.find((c) => c.toLowerCase().includes(q) || q.includes(c.toLowerCase())) || null;
  }

  function requestSensitiveConfirmation(summary, holdHours) {
    if (!state.requireUiConfirmation) {
      return Promise.resolve(true);
    }
    els.sensitiveConfirmText.textContent = `Lock $${summary.totalUsd.toLocaleString()} ${summary.destination} trip for ${holdHours} hours?`;
    els.sensitiveConfirmBanner.style.display = 'flex';
    flashElement(els.sensitiveConfirmBanner);
    return new Promise((resolve) => {
      state.pendingConfirmationResolver = resolve;
    });
  }

  function buildBaseTools() {
    return [
      {
        name: 'search_flights',
        title: 'Search Flights',
        description: 'Search flights to a destination city (Tokyo, Lisbon, Reykjavik, New York), optionally filtering to nonstop flights and a maximum USD fare.',
        annotations: { readOnlyHint: true },
        inputSchema: {
          type: 'object',
          properties: {
            city: { type: 'string', enum: CITIES, description: 'Destination city.' },
            nonstopOnly: { type: 'boolean', description: 'Only return nonstop flights.' },
            maxPriceUsd: { type: 'number', minimum: 100, description: 'Optional max ticket price in USD.' },
          },
          required: ['city'],
        },
        async execute(args) {
          const matchedCity = findCityMatch(args?.city) || state.city;
          state.city = matchedCity;
          if (typeof args?.nonstopOnly === 'boolean') {
            state.nonstopOnly = args.nonstopOnly;
          }
          renderApp();
          flashElement(els.searchSectionCard);
          const maxP = args?.maxPriceUsd ? Number(args.maxPriceUsd) : Infinity;
          const results = FLIGHTS.filter(
            (f) => f.city === matchedCity && (!state.nonstopOnly || f.nonstop) && f.priceUsd <= maxP
          );
          return JSON.stringify({ city: matchedCity, nonstopOnly: state.nonstopOnly, count: results.length, flights: results });
        },
      },
      {
        name: 'search_stays',
        title: 'Search Hotels',
        description: 'Search hotels in a destination city with an optional neighborhood or vibe keyword (e.g. Shibuya, Alfama, spa).',
        annotations: { readOnlyHint: true },
        inputSchema: {
          type: 'object',
          properties: {
            city: { type: 'string', enum: CITIES, description: 'Destination city.' },
            areaOrKeyword: { type: 'string', description: 'Optional area or tag filter.' },
          },
          required: ['city'],
        },
        async execute(args) {
          const matchedCity = findCityMatch(args?.city) || state.city;
          state.city = matchedCity;
          renderApp();
          flashElement(els.searchSectionCard);
          const kw = String(args?.areaOrKeyword || '').trim().toLowerCase();
          let stays = STAYS.filter((s) => s.city === matchedCity);
          if (kw) {
            const filtered = stays.filter(
              (s) =>
                s.name.toLowerCase().includes(kw) ||
                s.area.toLowerCase().includes(kw) ||
                s.tags.some((t) => t.includes(kw))
            );
            if (filtered.length) stays = filtered;
          }
          return JSON.stringify({ city: matchedCity, count: stays.length, stays });
        },
      },
      {
        name: 'get_itinerary',
        title: 'Get Trip Summary',
        description: 'Read the active flight, hotel stay, applied discount, and remaining trip budget.',
        annotations: { readOnlyHint: true },
        inputSchema: { type: 'object', properties: {} },
        async execute() {
          return JSON.stringify(computeItinerary());
        },
      },
      {
        name: 'add_to_itinerary',
        title: 'Update Trip',
        description: 'Select a flight ID (e.g. NH107, TP204, FI680) and/or hotel stay ID (e.g. STAY-SHIBUYA, STAY-ALFAMA, STAY-HARPA) with number of nights.',
        annotations: { readOnlyHint: false },
        inputSchema: {
          type: 'object',
          properties: {
            flightId: { type: 'string', description: 'Flight ID from search_flights.' },
            stayId: { type: 'string', description: 'Stay ID from search_stays.' },
            nights: { type: 'integer', minimum: 1, maximum: 14, description: 'Number of hotel nights (1-14).' },
          },
        },
        async execute(args) {
          if (args?.flightId) {
            const flight = FLIGHTS.find((f) => f.id.toLowerCase() === String(args.flightId).toLowerCase());
            if (!flight) throw new Error(`Unknown flightId: ${args.flightId}`);
            state.selectedFlightId = flight.id;
            state.city = flight.city;
          }
          if (args?.stayId) {
            const stay = STAYS.find((s) => s.id.toLowerCase() === String(args.stayId).toLowerCase());
            if (!stay) throw new Error(`Unknown stayId: ${args.stayId}`);
            state.selectedStayId = stay.id;
            state.city = stay.city;
          }
          if (args?.nights !== undefined) {
            state.nights = Math.max(1, Math.min(14, Number(args.nights) || 3));
          }
          state.fareHold = null;
          renderApp();
          await syncContextualTools();
          flashElement(els.itinerarySectionCard);
          return JSON.stringify({ updated: true, itinerary: computeItinerary() });
        },
      },
    ];
  }

  function buildContextualTools() {
    return [
      {
        name: 'apply_loyalty_perk',
        title: 'Apply Discount',
        description: 'Apply a loyalty or corporate discount code (MILES15 for 15% off, CORP10 for 10% off) to the active trip.',
        annotations: { readOnlyHint: false },
        inputSchema: {
          type: 'object',
          properties: {
            code: { type: 'string', enum: ['MILES15', 'CORP10'], description: 'Discount code.' },
          },
          required: ['code'],
        },
        async execute(args) {
          const code = String(args?.code || '').trim().toUpperCase();
          const perk = PERKS[code];
          if (!perk) {
            return JSON.stringify({ applied: false, reason: 'unknown-code', validCodes: Object.keys(PERKS) });
          }
          state.perkCode = perk.code;
          renderApp();
          flashElement(els.itinerarySectionCard);
          return JSON.stringify({ applied: true, perk: perk.label, itinerary: computeItinerary() });
        },
      },
      {
        name: 'hold_itinerary_quote',
        title: 'Hold Price 24h',
        description: 'Lock the current trip price with a 24-hour reservation hold. Consequential action requiring user confirmation.',
        annotations: { readOnlyHint: false, consequentialHint: true },
        inputSchema: {
          type: 'object',
          properties: {
            travelerEmail: { type: 'string', description: 'Traveler email.' },
            holdHours: { type: 'integer', minimum: 12, maximum: 72, description: 'Hours to hold price (default 24).' },
          },
        },
        async execute(args) {
          const summary = computeItinerary();
          const holdHours = Math.max(12, Math.min(72, Number(args?.holdHours || 24)));
          const approved = await requestSensitiveConfirmation(summary, holdHours);
          els.sensitiveConfirmBanner.style.display = 'none';
          if (!approved) {
            return JSON.stringify({ held: false, reason: 'user-declined-confirmation' });
          }
          state.fareHold = {
            holdRef: `WF-${Math.floor(1000 + Math.random() * 9000)}`,
            travelerEmail: String(args?.travelerEmail || 'traveler@example.com'),
            holdHours,
            lockedTotalUsd: summary.totalUsd,
          };
          renderApp();
          flashElement(els.itinerarySectionCard);
          return JSON.stringify({ held: true, fareHold: state.fareHold, itinerary: computeItinerary() });
        },
      },
    ];
  }

  async function invokeToolByName(name, args = {}, caller = 'manual') {
    const { mc } = RT.getActiveModelContext();
    const tools = await mc.getTools();
    const handle = tools.find((t) => t.name === name);
    if (!handle) {
      throw new Error(`Tool "${name}" is not currently registered.`);
    }
    const t0 = performance.now();
    window.__webMcpInPageExecuting = true;
    try {
      const out = await mc.executeTool(handle, args);
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      let parsed = out;
      try { parsed = JSON.parse(out); } catch {}
      recordTrace(name, caller, args, parsed, elapsed, false);
      return out;
    } catch (err) {
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      recordTrace(name, caller, args, { error: err?.message || String(err) }, elapsed, true);
      throw err;
    } finally {
      window.__webMcpInPageExecuting = false;
    }
  }

  function buildSchemaInputsHtml(toolName, schema, sample) {
    const props = schema?.properties || {};
    const req = new Set(schema?.required || []);
    const keys = Object.keys(props);
    if (!keys.length) {
      return `<div style="font-size:0.75rem;color:var(--text-muted);">No input parameters required.</div>`;
    }
    return keys
      .map((key) => {
        const p = props[key] || {};
        const val = sample && sample[key] !== undefined ? sample[key] : '';
        const reqBadge = req.has(key) ? `<span style="color:var(--primary-color);">required</span>` : `<span>optional</span>`;
        const fieldId = `param-${toolName}-${key}`;
        if (Array.isArray(p.enum)) {
          const opts = p.enum
            .map((v) => `<option value="${escapeHtml(v)}"${String(v) === String(val) ? ' selected' : ''}>${escapeHtml(v)}</option>`)
            .join('');
          return `<div class="mini-field"><label for="${escapeHtml(fieldId)}"><span>${escapeHtml(key)}</span>${reqBadge}</label><select id="${escapeHtml(fieldId)}" data-param-key="${escapeHtml(key)}" data-param-type="${escapeHtml(p.type || 'string')}">${opts}</select></div>`;
        }
        if (p.type === 'boolean') {
          return `<div class="mini-field"><label style="justify-content:flex-start;gap:0.4rem;cursor:pointer;"><input type="checkbox" id="${escapeHtml(fieldId)}" data-param-key="${escapeHtml(key)}" data-param-type="boolean"${val ? ' checked' : ''} /><span>${escapeHtml(key)}</span></label></div>`;
        }
        const inputType = p.type === 'number' || p.type === 'integer' ? 'number' : 'text';
        return `<div class="mini-field"><label for="${escapeHtml(fieldId)}"><span>${escapeHtml(key)}</span>${reqBadge}</label><input type="${inputType}" id="${escapeHtml(fieldId)}" data-param-key="${escapeHtml(key)}" data-param-type="${escapeHtml(p.type || 'string')}" value="${escapeHtml(val)}" placeholder="${escapeHtml(p.description || '')}" /></div>`;
      })
      .join('');
  }

  function renderToolMap() {
    els.registeredCount.textContent = String(state.discoveredTools.length);
    els.toolMapContainer.innerHTML = state.discoveredTools
      .map((tool) => {
        const meta = TOOL_META[tool.name] || {};
        const kind = classifyToolKind({ ...meta, annotations: tool.annotations || meta.annotations });
        const humanTitle = HUMAN_TOOL_TITLE[tool.name] || tool.title || tool.name;
        const badgeHtml = meta.contextual
          ? `<span class="badge live">Contextual</span>`
          : `<span class="badge">${escapeHtml(kindLabel(kind))}</span>`;
        const schema = tool.inputSchema || { type: 'object', properties: {} };
        const sample = meta.sample || {};
        return (
          `<details class="tool-node" data-tool-node="${escapeHtml(tool.name)}">` +
          `<summary>` +
          `<div class="tool-node__row">` +
          `<span style="font-weight:600;font-size:0.83rem;">▸ ${escapeHtml(humanTitle)}</span>` +
          `${badgeHtml}` +
          `</div>` +
          `<div class="tool-node__desc">${escapeHtml(tool.description || '')}</div>` +
          `</summary>` +
          `<div class="tool-node__body">` +
          `<div class="tool-params-box">${buildSchemaInputsHtml(tool.name, schema, sample)}</div>` +
          `<div class="button-group">` +
          `<button type="button" class="btn btn-primary btn-small" data-run-tool="${escapeHtml(tool.name)}">Try Action</button>` +
          `</div>` +
          `<pre class="code-block" data-tool-output="${escapeHtml(tool.name)}" style="display:none;"></pre>` +
          `<details style="font-size:0.74rem;color:var(--text-secondary);">` +
          `<summary style="cursor:pointer;">View Code</summary>` +
          `<pre class="code-block" style="margin-top:0.35rem;">${escapeHtml(meta.codeSnippet || JSON.stringify(schema, null, 2))}</pre>` +
          `</details>` +
          `</div>` +
          `</details>`
        );
      })
      .join('');

    els.toolMapContainer.querySelectorAll('[data-run-tool]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = btn.getAttribute('data-run-tool');
        const node = btn.closest('[data-tool-node]');
        const args = {};
        node.querySelectorAll('[data-param-key]').forEach((ctrl) => {
          const k = ctrl.getAttribute('data-param-key');
          const t = ctrl.getAttribute('data-param-type');
          if (t === 'boolean') args[k] = ctrl.checked;
          else if (t === 'number' || t === 'integer') { if (ctrl.value !== '') args[k] = Number(ctrl.value); }
          else if (ctrl.value !== '') args[k] = ctrl.value;
        });
        const outEl = node.querySelector(`[data-tool-output="${CSS.escape(name)}"]`);
        outEl.style.display = 'block';
        state.requireUiConfirmation = name === 'hold_itinerary_quote';
        try {
          const res = await invokeToolByName(name, args, 'inspector');
          outEl.textContent = typeof res === 'string' ? JSON.stringify(JSON.parse(res), null, 2) : JSON.stringify(res, null, 2);
        } catch (err) {
          outEl.textContent = `Error: ${err?.message || String(err)}`;
        } finally {
          state.requireUiConfirmation = false;
        }
      });
    });
  }

  const PRESET_TASKS = {
    tokyoOffsite: {
      steps: [
        { tool: 'search_flights', args: { city: 'Tokyo', nonstopOnly: true, maxPriceUsd: 950 } },
        { tool: 'search_stays', args: { city: 'Tokyo', areaOrKeyword: 'Shibuya' } },
        { tool: 'add_to_itinerary', args: { flightId: 'NH107', stayId: 'STAY-SHIBUYA', nights: 4 } },
        { tool: 'apply_loyalty_perk', args: { code: 'MILES15' } },
      ],
    },
    lisbonEscape: {
      steps: [
        { tool: 'search_flights', args: { city: 'Lisbon', nonstopOnly: true } },
        { tool: 'search_stays', args: { city: 'Lisbon', areaOrKeyword: 'Alfama' } },
        { tool: 'add_to_itinerary', args: { flightId: 'TP204', stayId: 'STAY-ALFAMA', nights: 3 } },
      ],
    },
    reykjavikSpa: {
      steps: [
        { tool: 'search_flights', args: { city: 'Reykjavik', nonstopOnly: true } },
        { tool: 'search_stays', args: { city: 'Reykjavik', areaOrKeyword: 'spa' } },
        { tool: 'add_to_itinerary', args: { flightId: 'FI680', stayId: 'STAY-HARPA', nights: 3 } },
        { tool: 'apply_loyalty_perk', args: { code: 'CORP10' } },
      ],
    },
    holdQuoteSensitive: {
      steps: [
        {
          tool: 'get_itinerary',
          args: {},
          before: async () => {
            if (!state.selectedFlightId && !state.selectedStayId) {
              await invokeToolByName('add_to_itinerary', { flightId: 'NH107', stayId: 'STAY-SHIBUYA', nights: 3 }, 'agent-setup');
            }
          },
        },
        { tool: 'hold_itinerary_quote', args: { travelerEmail: 'alex@example.com', holdHours: 24 }, confirmUi: true },
      ],
    },
  };

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  async function runStepSequence(steps, cardBtn) {
    if (cardBtn) cardBtn.classList.add('is-running');
    els.stepRibbon.style.display = 'flex';
    const statuses = steps.map((s) => ({ name: HUMAN_TOOL_TITLE[s.tool] || s.tool, state: 'pending' }));
    const renderRibbon = (note) => {
      els.stepPills.innerHTML = statuses
        .map((st) => `<span class="step-pill ${st.state}">${escapeHtml(st.name)}${st.state === 'done' ? ' ✓' : st.state === 'active' ? ' …' : ''}</span>`)
        .join('');
      els.stepSummaryText.textContent = note || '';
    };

    const tStart = performance.now();
    try {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        if (step.before) await step.before();
        statuses[i].state = 'active';
        renderRibbon('Working…');
        const args = typeof step.args === 'function' ? step.args() : step.args;
        state.requireUiConfirmation = Boolean(step.confirmUi);
        await invokeToolByName(step.tool, args, 'agent-task');
        state.requireUiConfirmation = false;
        statuses[i].state = 'done';
        renderRibbon(`Step ${i + 1} of ${steps.length}`);
        if (i + 1 < steps.length) await pause(240);
      }
      const totalMs = Math.max(1, Math.round(performance.now() - tStart));
      const it = computeItinerary();
      renderRibbon(`Done in ${totalMs} ms · Trip total $${it.totalUsd.toLocaleString()}`);
    } catch (err) {
      renderRibbon(`Stopped: ${err?.message || String(err)}`);
    } finally {
      state.requireUiConfirmation = false;
      if (cardBtn) cardBtn.classList.remove('is-running');
    }
  }

  function buildFallbackPlanFromPrompt(promptText) {
    const q = promptText.toLowerCase();
    const city = CITIES.find((c) => q.includes(c.toLowerCase())) || state.city;
    const nonstop = q.includes('nonstop') || q.includes('direct');
    const nightsMatch = q.match(/(\d+)\s*(?:night|nt)/);
    const nights = nightsMatch ? Math.max(1, Math.min(14, Number(nightsMatch[1]))) : 3;
    const steps = [{ tool: 'search_flights', args: { city, nonstopOnly: nonstop } }];

    const flightPool = FLIGHTS.filter((f) => f.city === city && (!nonstop || f.nonstop));
    const bestFlight = flightPool.sort((a, b) => a.priceUsd - b.priceUsd)[0] || FLIGHTS.find((f) => f.city === city);
    const stayPool = STAYS.filter((s) => s.city === city);
    const bestStay = stayPool[0];
    steps.push({ tool: 'search_stays', args: { city } });
    if (bestFlight || bestStay) {
      steps.push({ tool: 'add_to_itinerary', args: { flightId: bestFlight?.id, stayId: bestStay?.id, nights } });
    }
    if (q.includes('miles15')) {
      steps.push({ tool: 'apply_loyalty_perk', args: { code: 'MILES15' } });
    } else if (q.includes('corp10') || q.includes('discount') || q.includes('perk') || q.includes('promo')) {
      steps.push({ tool: 'apply_loyalty_perk', args: { code: 'CORP10' } });
    }
    if (q.includes('hold') || q.includes('lock')) {
      steps.push({ tool: 'hold_itinerary_quote', args: { travelerEmail: 'traveler@example.com', holdHours: 24 }, confirmUi: true });
    }
    return steps;
  }

  async function init() {
    renderApp();
    renderTrace();

    const { mc, isNative } = RT.getActiveModelContext();
    state.isNative = isNative;
    const defs = wrapWithExternalTrace(buildBaseTools());
    const regPromise = (async () => {
      for (const def of defs) {
        await mc.registerTool(def);
      }
    })();
    if (isNative && typeof mc.waitForToolsUntil === 'function') {
      mc.waitForToolsUntil(regPromise);
    }
    await regPromise;

    els.statusIndicator.className = 'status-indicator available';
    await syncContextualTools();

    const aiInfo = await RT.checkBuiltInAiAvailability();
    state.builtInAiReady = aiInfo.ready;

    els.nonstopOnlyToggle.addEventListener('change', () => {
      state.nonstopOnly = els.nonstopOnlyToggle.checked;
      renderApp();
    });

    document.querySelectorAll('[data-perk-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-perk-code');
        state.perkCode = state.perkCode === code ? null : code;
        renderApp();
      });
    });

    document.querySelectorAll('[data-task-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const task = PRESET_TASKS[btn.getAttribute('data-task-id')];
        if (task) runStepSequence(task.steps, btn);
      });
    });

    document.getElementById('resetTripBtn').addEventListener('click', async () => {
      state.city = 'Tokyo';
      state.nonstopOnly = false;
      state.selectedFlightId = null;
      state.selectedStayId = null;
      state.nights = 3;
      state.perkCode = null;
      state.fareHold = null;
      els.stepRibbon.style.display = 'none';
      els.sensitiveConfirmBanner.style.display = 'none';
      renderApp();
      await syncContextualTools();
    });

    els.approveSensitiveBtn.addEventListener('click', () => {
      if (state.pendingConfirmationResolver) {
        const fn = state.pendingConfirmationResolver;
        state.pendingConfirmationResolver = null;
        fn(true);
      }
    });
    els.cancelSensitiveBtn.addEventListener('click', () => {
      if (state.pendingConfirmationResolver) {
        const fn = state.pendingConfirmationResolver;
        state.pendingConfirmationResolver = null;
        fn(false);
      }
    });

    document.getElementById('freeformAgentForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputEl = document.getElementById('freeformPromptInput');
      const promptText = (inputEl.value || '').trim();
      if (!promptText) return;
      const runBtn = document.getElementById('runPromptBtn');
      runBtn.disabled = true;
      try {
        if (state.builtInAiReady) {
          els.stepRibbon.style.display = 'flex';
          els.stepPills.innerHTML = `<span class="step-pill active">Planning with Built-in AI…</span>`;
          els.stepSummaryText.textContent = '';
          const out = await RT.runPromptWithBuiltInAi({
            promptText,
            systemPrompt: 'You are Wayfarer Travel Planner. Use the registered WebMCP tools to search flights/stays and update the live trip on this page.',
            tools: state.discoveredTools,
            executeByName: (name, args, caller) => invokeToolByName(name, args, caller),
          });
          els.stepPills.innerHTML = out.steps.map((s) => `<span class="step-pill done">${escapeHtml(HUMAN_TOOL_TITLE[s.name] || s.name)} ✓</span>`).join('');
          els.stepSummaryText.textContent = out.finalAnswer || `Ran ${out.steps.length} action(s).`;
        } else {
          await runStepSequence(buildFallbackPlanFromPrompt(promptText), null);
        }
      } catch {
        await runStepSequence(buildFallbackPlanFromPrompt(promptText), null);
      } finally {
        runBtn.disabled = false;
      }
    });

    const switchInspectorTab = (tab) => {
      const showTools = tab === 'tools';
      els.inspectorToolsPane.style.display = showTools ? 'block' : 'none';
      els.inspectorTracePane.style.display = showTools ? 'none' : 'block';
      els.tabBtnTools.classList.toggle('is-active', showTools);
      els.tabBtnTrace.classList.toggle('is-active', !showTools);
    };
    els.tabBtnTools.addEventListener('click', () => switchInspectorTab('tools'));
    els.tabBtnTrace.addEventListener('click', () => switchInspectorTab('trace'));

    document.getElementById('clearAuditBtn').addEventListener('click', () => {
      state.auditLog.length = 0;
      els.traceCount.textContent = '0';
      renderTrace();
    });
  }

  init();
})();

// HTML Forms Studio — Declarative WebMCP Demo (/mcp/forms/)
(function () {
  'use strict';

  const RT = window.WebMcpDemoRuntime;
  const { escapeHtml, flashElement } = RT;

  const CLINICS = [
    { name: 'Dr. Maya Patel (Dermatology)', specialty: 'Dermatology', city: 'Seattle', nextSlot: 'Thursday · 9:30 AM', clinic: 'Bellvue-SLU Skin Center' },
    { name: 'Dr. Noah Kim (Dermatology)', specialty: 'Dermatology', city: 'Bellevue', nextSlot: 'Friday · 10:45 AM', clinic: 'Eastside Dermatology' },
    { name: 'Dr. Liam Chen (Sports Medicine)', specialty: 'Sports Medicine', city: 'Seattle', nextSlot: 'Thursday · 2:15 PM', clinic: 'Cascade Ortho & Sports' },
    { name: 'Dr. Elena Rossi (Primary Care)', specialty: 'Primary Care', city: 'Seattle', nextSlot: 'Friday · 10:45 AM', clinic: 'Harborview Family Clinic' },
    { name: 'Dr. Elena Rossi (Primary Care)', specialty: 'Primary Care', city: 'Portland', nextSlot: 'Thursday · 9:30 AM', clinic: 'Pearl District Care' },
  ];

  let calls = 0;
  const activity = [];

  const els = {
    statusText: document.getElementById('statusText'),
    clinicSearchForm: document.getElementById('clinicSearchForm'),
    clinicResultsGrid: document.getElementById('clinicResultsGrid'),
    appointmentForm: document.getElementById('appointmentForm'),
    appointmentSavedBadge: document.getElementById('appointmentSavedBadge'),
    copayForm: document.getElementById('copayForm'),
    copayOutput: document.getElementById('copayOutput'),
    reviewNoticeBanner: document.getElementById('reviewNoticeBanner'),
    formCallCounter: document.getElementById('formCallCounter'),
    formsTraceCount: document.getElementById('formsTraceCount'),
    formsActivityList: document.getElementById('formsActivityList'),
    derivedSchemasList: document.getElementById('derivedSchemasList'),
    formsActivityPane: document.getElementById('formsActivityPane'),
    formsSchemasPane: document.getElementById('formsSchemasPane'),
    tabFormsActivity: document.getElementById('tabFormsActivity'),
    tabFormsSchemas: document.getElementById('tabFormsSchemas'),
  };

  function logActivity(summary, toolName, payload, badgeKind = 'live', badgeLabel = 'Auto-Submit') {
    calls += 1;
    els.formCallCounter.textContent = `${calls} action${calls === 1 ? '' : 's'}`;
    activity.unshift({ summary, toolName, payload, badgeKind, badgeLabel });
    els.formsTraceCount.textContent = String(activity.length);
    renderActivity();
  }

  function renderActivity() {
    if (!activity.length) {
      els.formsActivityList.innerHTML = `<li class="audit-item" style="color:var(--text-muted);">Click a form task above to compare instant Auto-Submit vs. Human-Reviewed Submit.</li>`;
      return;
    }
    els.formsActivityList.innerHTML = activity
      .slice(0, 16)
      .map(
        (a) =>
          `<li class="activity-step">` +
          `<div class="activity-step__head">` +
          `<strong>${escapeHtml(a.summary)}</strong>` +
          `<span class="badge ${escapeHtml(a.badgeKind)}">${escapeHtml(a.badgeLabel)}</span>` +
          `</div>` +
          `<details style="font-size:0.73rem;color:var(--text-muted);">` +
          `<summary style="cursor:pointer;">Form tool: <code>${escapeHtml(a.toolName)}</code></summary>` +
          `<pre class="code-block" style="margin-top:0.3rem;padding:0.45rem 0.6rem;">${escapeHtml(JSON.stringify(a.payload, null, 2))}</pre>` +
          `</details>` +
          `</li>`
      )
      .join('');
  }

  function renderClinics(specialty, city) {
    const matches = CLINICS.filter(
      (c) =>
        (!specialty || c.specialty === specialty) &&
        (!city || c.city === city || CLINICS.every((x) => x.specialty !== specialty || x.city !== city))
    );
    els.clinicResultsGrid.innerHTML = matches
      .map(
        (m) =>
          `<div class="option-card">` +
          `<div>` +
          `<div class="option-card__top"><span class="badge live">${escapeHtml(m.nextSlot)}</span><span class="badge">${escapeHtml(m.city)}</span></div>` +
          `<div class="option-card__title">${escapeHtml(m.name)}</div>` +
          `<div class="option-card__meta">${escapeHtml(m.clinic)}</div>` +
          `</div>` +
          `</div>`
      )
      .join('');
    return matches;
  }

  async function invokeFormTool(name, args) {
    const { mc } = RT.getActiveModelContext();
    const tools = await mc.getTools();
    const tool = tools.find((t) => t.name === name);
    if (!tool) throw new Error(`Form tool ${name} not found`);
    return mc.executeTool(tool, args);
  }

  async function init() {
    renderClinics('Dermatology', 'Seattle');
    renderActivity();

    const { isNative } = RT.getActiveModelContext();
    els.statusText.textContent = isNative ? '3 HTML form tools active' : 'Interactive demo · 3 form tools';

    const f1 = await RT.wireDeclarativeForm(els.clinicSearchForm, (values) => {
      const matches = renderClinics(values.specialty, values.city);
      flashElement(document.getElementById('clinicSearchCard'));
      const res = { specialty: values.specialty, city: values.city, count: matches.length, clinics: matches };
      logActivity(`Searched ${values.specialty} in ${values.city} (${matches.length} open)`, 'find_open_clinics', res, 'live', 'Auto-Submitted');
      return res;
    });

    const f2 = await RT.wireDeclarativeForm(
      els.appointmentForm,
      (values) => {
        els.reviewNoticeBanner.style.display = 'none';
        const ref = `APT-${Math.floor(100 + Math.random() * 900)}`;
        els.appointmentSavedBadge.textContent = `✓ Confirmed #${ref} for ${values.patientName} (${values.timeWindow})`;
        flashElement(document.getElementById('bookingFormCard'));
        const res = { confirmed: true, reference: ref, ...values };
        logActivity(`Human confirmed appointment #${ref} for ${values.patientName}`, 'request_appointment', res, 'live', 'Human Confirmed');
        return res;
      },
      {
        onFilledAwaitingReview(values) {
          els.appointmentSavedBadge.textContent = 'Review fields above and click Confirm Appointment →';
          els.reviewNoticeBanner.style.display = 'flex';
          flashElement(els.reviewNoticeBanner);
          logActivity(`Filled request for ${values.patientName} — paused for your click`, 'request_appointment', values, 'kind-sensitive', 'Paused for User');
        },
      }
    );

    const f3 = await RT.wireDeclarativeForm(els.copayForm, (values) => {
      const isGeneric = String(values.tier).includes('Generic');
      const days = Number(values.supplyDays) || 90;
      const copayUsd = isGeneric ? (days === 90 ? 12 : 8) : (days === 90 ? 65 : 35);
      els.copayOutput.innerHTML = `Estimated copay: <strong>$${copayUsd}</strong> for ${days}-day ${escapeHtml(values.tier)} (${days === 90 ? 'saves 1 month vs. retail' : 'switch to 90-day mail order to save'}).`;
      flashElement(document.getElementById('copayCard'));
      const res = { ...values, estimatedCopayUsd: copayUsd };
      logActivity(`Estimated $${copayUsd} copay (${days}-day ${values.tier})`, 'estimate_rx_copay', res, 'live', 'Auto-Submitted');
      return res;
    });

    els.derivedSchemasList.innerHTML = [f1, f2, f3]
      .filter(Boolean)
      .map(
        (f) =>
          `<details class="tool-node" open>` +
          `<summary><div class="tool-node__row"><span class="tool-node__name">▸ ${escapeHtml(f.name)}</span><span class="badge ${f.autoSubmit ? 'live' : 'kind-sensitive'}">${f.autoSubmit ? 'toolautosubmit' : 'human review'}</span></div></summary>` +
          `<div class="tool-node__body"><pre class="code-block">${escapeHtml(JSON.stringify(f.inputSchema, null, 2))}</pre></div>` +
          `</details>`
      )
      .join('');

    document.querySelectorAll('[data-form-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-form-task');
        if (id === 'searchDerma') {
          await invokeFormTool('find_open_clinics', { specialty: 'Dermatology', city: 'Seattle' });
        } else if (id === 'draftBooking') {
          invokeFormTool('request_appointment', {
            patientName: 'Jordan Lee',
            clinician: 'Dr. Maya Patel (Dermatology)',
            timeWindow: 'Thursday · 9:30 AM',
            reason: 'Annual skin screening',
          });
        } else if (id === 'RxRefill') {
          await invokeFormTool('estimate_rx_copay', { tier: 'Generic (Tier 1)', supplyDays: '90' });
        } else if (id === 'fullCareFlow') {
          await invokeFormTool('find_open_clinics', { specialty: 'Sports Medicine', city: 'Seattle' });
          await new Promise((r) => setTimeout(r, 320));
          invokeFormTool('request_appointment', {
            patientName: 'Jordan Lee',
            clinician: 'Dr. Liam Chen (Sports Medicine)',
            timeWindow: 'Thursday · 2:15 PM',
            reason: 'Runner knee follow-up',
          });
        }
      });
    });

    document.getElementById('resetFormsBtn').addEventListener('click', () => {
      els.appointmentForm.reset();
      els.appointmentForm.classList.remove('tool-form-waiting-review');
      document.getElementById('confirmAppointmentBtn').classList.remove('tool-submit-waiting-review');
      els.appointmentSavedBadge.textContent = '';
      els.copayOutput.textContent = '';
      els.reviewNoticeBanner.style.display = 'none';
      renderClinics('Dermatology', 'Seattle');
    });

    const switchTab = (showActivity) => {
      els.formsActivityPane.style.display = showActivity ? 'block' : 'none';
      els.formsSchemasPane.style.display = showActivity ? 'none' : 'block';
      els.tabFormsActivity.classList.toggle('is-active', showActivity);
      els.tabFormsSchemas.classList.toggle('is-active', !showActivity);
    };
    els.tabFormsActivity.addEventListener('click', () => switchTab(true));
    els.tabFormsSchemas.addEventListener('click', () => switchTab(false));
  }

  init();
})();

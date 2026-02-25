/* ===================================================
   app.js  --  Main application controller
   =================================================== */

let telemetryData = [];
let statsData = {};
let columnsInfo = [];
let missionEvents = {};

/* ---------- INITIALISATION ---------- */

async function initApp() {
  try {
    const [statusRes, colsRes, eventsRes] = await Promise.all([
      fetch('/api/status'),
      fetch('/api/telemetry/columns'),
      fetch('/api/mission-events')
    ]);
    const status = await statusRes.json();
    columnsInfo = await colsRes.json();
    missionEvents = await eventsRes.json();

    if (!status.loaded) {
      showNotification('No data loaded yet. Upload a CSV to begin.', 'info');
      return;
    }

    document.getElementById('current-file').textContent = status.filename || 'N/A';

    await Promise.all([
      AnomalyModule.loadAnomalies(),
      loadTelemetryData(),
      loadStats()
    ]);

    renderDashboard();
    populateParamSelect();
    updateEngineStatus();
    updateBadge();

    showNotification('SpaceX CRS-16 telemetry loaded -- ' + status.records + ' records', 'success');
  } catch (e) {
    console.error('Init error:', e);
    showNotification('Failed to connect to the server.', 'error');
  }
}

async function loadTelemetryData() {
  const res = await fetch('/api/telemetry');
  telemetryData = await res.json();
}

async function loadStats() {
  const res = await fetch('/api/stats');
  statsData = await res.json();
}

function updateBadge() {
  const anomalies = AnomalyModule.getAnomalies();
  const badge = document.getElementById('anomaly-badge');
  if (badge) badge.textContent = anomalies.length;
}

/* ---------- VIEW SWITCHING ---------- */

function switchView(view) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));

  const el = document.getElementById('view-' + view);
  if (el) el.classList.add('active');

  const pill = document.querySelector(`.pill[data-view="${view}"]`);
  if (pill) pill.classList.add('active');

  if (view === 'dashboard') renderDashboard();
  if (view === 'telemetry') populateParamSelect();
  if (view === 'anomalies') renderAnomaliesView();
  if (view === 'analysis') renderAnalysisView();
  if (view === 'events') renderEventsView();
  if (view === 'settings') SettingsModule.loadStatus();
}

/* ---------- DASHBOARD ---------- */

function renderDashboard() {
  const anomalies = AnomalyModule.getAnomalies();
  const events = AnomalyModule.getEvents();

  /* KPIs */
  document.getElementById('kpi-records').textContent = telemetryData.length || '--';
  document.getElementById('kpi-anomalies').textContent = anomalies.length;
  document.getElementById('kpi-critical').textContent = anomalies.filter(a => a.severity === 'CRITICAL').length;
  document.getElementById('kpi-events').textContent = events.length;

  if (telemetryData.length > 0) {
    const last = telemetryData[telemetryData.length - 1];
    document.getElementById('kpi-duration').textContent = Number(last.mission_time_s).toFixed(0);
  }
  document.getElementById('kpi-params').textContent = columnsInfo.filter(c => c.isNumeric).length;

  /* Dashboard charts */
  if (telemetryData.length > 0) {
    const labels = telemetryData.map(r => Number(r.mission_time_s).toFixed(0));
    const regions = AnomalyModule.getAnomalyRegions();
    const annotations = ChartModule.buildAnnotations(regions);

    /* Add mission event lines */
    if (missionEvents) {
      const eventColors = { maxq: '#f59e0b', meco: '#ef4444', ses1: '#10b981', throttle_down_start: '#8b5cf6', throttle_down_end: '#8b5cf6' };
      const eventLabels = { maxq: 'Max Q', meco: 'MECO', ses1: 'SES-1', throttle_down_start: 'Throttle Down', throttle_down_end: 'Throttle Up' };
      for (const [key, time] of Object.entries(missionEvents)) {
        annotations['event_' + key] = {
          type: 'line',
          xMin: String(time),
          xMax: String(time),
          borderColor: eventColors[key] || '#94a3b8',
          borderWidth: 1,
          borderDash: [4, 4],
          label: {
            display: true,
            content: eventLabels[key] || key,
            position: 'start',
            backgroundColor: (eventColors[key] || '#94a3b8') + '33',
            color: eventColors[key] || '#94a3b8',
            font: { size: 9 }
          }
        };
      }
    }

    ChartModule.createLineChart('dash-velocity-chart', labels,
      [{ label: 'Velocity', data: telemetryData.map(r => r.velocity_ms), color: '#3b82f6' }],
      { xTitle: 'Mission Time (s)', yTitle: 'Velocity (m/s)', annotations }
    );

    ChartModule.createLineChart('dash-altitude-chart', labels,
      [{ label: 'Altitude', data: telemetryData.map(r => r.altitude_km), color: '#06b6d4' }],
      { xTitle: 'Mission Time (s)', yTitle: 'Altitude (km)', annotations }
    );

    ChartModule.createLineChart('dash-q-chart', labels,
      [{ label: 'Dynamic Pressure', data: telemetryData.map(r => r.dynamic_pressure_pa), color: '#f59e0b' }],
      { xTitle: 'Mission Time (s)', yTitle: 'Dynamic Pressure (Pa)', annotations }
    );
  }

  /* Anomaly distribution doughnut */
  const critCount = anomalies.filter(a => a.severity === 'CRITICAL').length;
  const warnCount = anomalies.filter(a => a.severity === 'WARNING').length;
  const cautCount = anomalies.filter(a => a.severity === 'CAUTION').length;
  ChartModule.createDoughnutChart('dash-anomaly-chart',
    ['Critical', 'Warning', 'Caution'],
    [critCount, warnCount, cautCount],
    ['#ef4444', '#f59e0b', '#3b82f6']
  );

  /* Recent events list */
  const evtList = document.getElementById('dash-events-list');
  if (evtList && events.length) {
    const top3 = events.slice(0, 3);
    evtList.innerHTML = top3.map(evt => `
      <div class="event-card ${evt.severity}">
        <div class="event-header">
          <span class="event-id">Event #${evt.id || '-'}</span>
          <span><span class="severity-badge ${evt.severity}">${evt.severity}</span></span>
          <span class="event-time">T+${Number(evt.startTime).toFixed(1)}s - T+${Number(evt.endTime).toFixed(1)}s</span>
        </div>
        <div class="event-params">${[...new Set((evt.anomalies || []).map(a => a.parameter))].map(p => `<span class="event-param-tag">${p}</span>`).join('')}</div>
      </div>
    `).join('');
  } else if (evtList) {
    evtList.innerHTML = '<p style="color:var(--text-muted);padding:16px">No anomaly events detected.</p>';
  }
}

/* ---------- TELEMETRY ---------- */

function populateParamSelect() {
  const sel = document.getElementById('telemetry-param-select');
  if (!sel || !columnsInfo.length) return;
  sel.innerHTML = '';
  const numericCols = columnsInfo.filter(c => c.isNumeric && c.name !== 'mission_time_s');
  numericCols.forEach(col => {
    const opt = document.createElement('option');
    opt.value = col.name;
    opt.textContent = col.label + (col.unit ? ` (${col.unit})` : '');
    sel.appendChild(opt);
  });
  /* Default select first 3 */
  for (let i = 0; i < Math.min(3, sel.options.length); i++) sel.options[i].selected = true;

  renderParamCards(numericCols);
}

function getSelectedParams() {
  const sel = document.getElementById('telemetry-param-select');
  return Array.from(sel?.selectedOptions || []).map(o => o.value);
}

function getTimeRange() {
  const s = parseFloat(document.getElementById('time-start')?.value) || 0;
  const e = parseFloat(document.getElementById('time-end')?.value) || 528;
  return { start: Math.min(s, e), end: Math.max(s, e) };
}

function updateTimeRange() {
  const { start, end } = getTimeRange();
  const label = document.getElementById('time-range-label');
  if (label) label.textContent = `${start}s - ${end}s`;
}

async function loadTelemetryChart() {
  const params = getSelectedParams();
  if (!params.length) { showNotification('Select at least one parameter.', 'info'); return; }
  const { start, end } = getTimeRange();

  try {
    const res = await fetch(`/api/telemetry?params=${params.join(',')}&startTime=${start}&endTime=${end}`);
    const data = await res.json();
    if (!data.length) return;

    const labels = data.map(r => Number(r.mission_time_s).toFixed(1));
    const datasets = params.map(p => ({
      label: (columnsInfo.find(c => c.name === p)?.label || p),
      data: data.map(r => parseFloat(r[p]) || 0)
    }));

    const regions = AnomalyModule.getAnomalyRegions();
    const annotations = ChartModule.buildAnnotations(regions);

    if (params.length === 2) {
      ChartModule.createLineChart('telemetry-main-chart', labels, datasets, {
        xTitle: 'Mission Time (s)',
        yTitle: datasets[0].label,
        y1: true,
        y1Title: datasets[1].label,
        annotations
      });
    } else {
      ChartModule.createLineChart('telemetry-main-chart', labels, datasets, {
        xTitle: 'Mission Time (s)',
        annotations
      });
    }
  } catch (e) {
    showNotification('Failed to load telemetry data.', 'error');
  }
}

function plotAllParams() {
  const keyParams = ['velocity_ms', 'altitude_km', 'acceleration_ms2', 'dynamic_pressure_pa'];
  const sel = document.getElementById('telemetry-param-select');
  if (sel) {
    Array.from(sel.options).forEach(o => { o.selected = keyParams.includes(o.value); });
  }
  loadTelemetryChart();
}

function renderParamCards(cols) {
  const container = document.getElementById('param-cards');
  if (!container) return;
  const numericCols = cols || columnsInfo.filter(c => c.isNumeric && c.name !== 'mission_time_s');

  container.innerHTML = numericCols.map(col => {
    const s = statsData[col.name];
    if (!s) return '';
    return `
      <div class="param-card" onclick="selectParam('${col.name}')">
        <div class="param-name">${col.label} ${col.unit ? '(' + col.unit + ')' : ''}</div>
        <div class="param-stats">
          <span>Min:</span><strong>${Number(s.min).toFixed(2)}</strong>
          <span>Max:</span><strong>${Number(s.max).toFixed(2)}</strong>
          <span>Mean:</span><strong>${Number(s.mean).toFixed(2)}</strong>
          <span>Std:</span><strong>${Number(s.stdDev).toFixed(2)}</strong>
        </div>
      </div>`;
  }).join('');
}

function selectParam(name) {
  const sel = document.getElementById('telemetry-param-select');
  if (!sel) return;
  Array.from(sel.options).forEach(o => { o.selected = (o.value === name); });
  loadTelemetryChart();
}

/* ---------- ANOMALIES VIEW ---------- */

function renderAnomaliesView() {
  const anomalies = AnomalyModule.getAnomalies();

  /* Summary bar */
  const summaryBar = document.getElementById('anomaly-summary-bar');
  if (summaryBar) {
    const total = anomalies.length;
    const crit = anomalies.filter(a => a.severity === 'CRITICAL').length;
    const warn = anomalies.filter(a => a.severity === 'WARNING').length;
    const caut = anomalies.filter(a => a.severity === 'CAUTION').length;

    summaryBar.innerHTML = `
      <div class="summary-card"><div class="icon" style="color:var(--accent-cyan)">#</div><div class="info"><h4>${total}</h4><span>Total</span></div></div>
      <div class="summary-card"><div class="icon" style="color:var(--accent-red)">!</div><div class="info"><h4>${crit}</h4><span>Critical</span></div></div>
      <div class="summary-card"><div class="icon" style="color:var(--accent-yellow)">W</div><div class="info"><h4>${warn}</h4><span>Warning</span></div></div>
      <div class="summary-card"><div class="icon" style="color:var(--accent-blue)">C</div><div class="info"><h4>${caut}</h4><span>Caution</span></div></div>
    `;
  }

  /* Timeline chart */
  renderAnomalyTimeline(anomalies);

  /* Table */
  renderAnomalyTableBody(anomalies);
}

function renderAnomalyTimeline(anomalies) {
  if (!anomalies.length || !telemetryData.length) return;

  const labels = telemetryData.map(r => Number(r.mission_time_s).toFixed(0));
  const critData = labels.map(() => 0);
  const warnData = labels.map(() => 0);
  const cautData = labels.map(() => 0);

  anomalies.forEach(a => {
    const idx = labels.findIndex(t => Math.abs(Number(t) - a.time) < 1);
    if (idx >= 0) {
      if (a.severity === 'CRITICAL') critData[idx]++;
      else if (a.severity === 'WARNING') warnData[idx]++;
      else cautData[idx]++;
    }
  });

  ChartModule.createBarChart('anomaly-timeline-chart', labels, [
    { label: 'Critical', data: critData, color: '#ef4444' },
    { label: 'Warning', data: warnData, color: '#f59e0b' },
    { label: 'Caution', data: cautData, color: '#3b82f6' }
  ], { stacked: true, xTitle: 'Mission Time (s)', yTitle: 'Count' });
}

function renderAnomalyTableBody(anomalies, filter) {
  const tbody = document.getElementById('anomaly-table-body');
  if (!tbody) return;
  const list = filter && filter !== 'all' ? anomalies.filter(a => a.severity === filter) : anomalies;

  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px">No anomalies match this filter.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(a => `
    <tr>
      <td><span class="severity-badge ${a.severity}">${a.severity}</span></td>
      <td>${a.type || '-'}</td>
      <td>${a.parameter || '-'}</td>
      <td style="font-family:'JetBrains Mono',monospace">${typeof a.value === 'number' ? a.value.toFixed(4) : a.value || '-'}</td>
      <td style="font-family:'JetBrains Mono',monospace">T+${Number(a.time).toFixed(1)}s</td>
      <td style="max-width:260px;font-size:12px;color:var(--text-secondary)">${a.message || '-'}</td>
      <td><button class="btn-view-chart" onclick="AnomalyModule.viewAnomalyChart('${a.parameter}',${a.time})">View</button></td>
    </tr>
  `).join('');
}

function filterAnomalies(filter, btn) {
  /* Update pills */
  document.querySelectorAll('#view-anomalies .filter-pill').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');

  const anomalies = AnomalyModule.getAnomalies();
  renderAnomalyTableBody(anomalies, filter);
}

/* ---------- ANALYSIS VIEW ---------- */

function renderAnalysisView() {
  if (!telemetryData.length) return;

  const labels = telemetryData.map(r => Number(r.mission_time_s).toFixed(0));
  const regions = AnomalyModule.getAnomalyRegions();
  const ann = ChartModule.buildAnnotations(regions);

  /* Scatter: velocity vs altitude */
  const scatterData = telemetryData.map(r => ({ x: parseFloat(r.velocity_ms) || 0, y: parseFloat(r.altitude_km) || 0 }));
  ChartModule.createScatterChart('analysis-scatter-chart',
    [{ label: 'Velocity vs Altitude', data: scatterData, color: '#06b6d4', pointRadius: 2 }],
    { xTitle: 'Velocity (m/s)', yTitle: 'Altitude (km)' }
  );

  /* Acceleration profile */
  ChartModule.createLineChart('analysis-accel-chart', labels,
    [{ label: 'Acceleration', data: telemetryData.map(r => r.acceleration_ms2), color: '#ef4444' }],
    { xTitle: 'Mission Time (s)', yTitle: 'Acceleration (m/s2)', annotations: ann }
  );

  /* Mach & Q */
  ChartModule.createLineChart('analysis-mach-chart', labels, [
    { label: 'Mach Number', data: telemetryData.map(r => r.mach_number), color: '#8b5cf6' },
    { label: 'Dynamic Pressure (Pa)', data: telemetryData.map(r => r.dynamic_pressure_pa), color: '#f59e0b', yAxisID: 'y1' }
  ], { xTitle: 'Mission Time (s)', yTitle: 'Mach', y1: true, y1Title: 'Q (Pa)', annotations: ann });

  /* Flight angle */
  ChartModule.createLineChart('analysis-angle-chart', labels,
    [{ label: 'Flight Angle', data: telemetryData.map(r => r.angle_deg), color: '#10b981' }],
    { xTitle: 'Mission Time (s)', yTitle: 'Angle (deg)', annotations: ann }
  );

  /* Stats table */
  renderStatsTable();
}

function renderStatsTable() {
  const tbody = document.getElementById('stats-table-body');
  if (!tbody || !Object.keys(statsData).length) return;

  tbody.innerHTML = Object.entries(statsData).map(([param, s]) => {
    const col = columnsInfo.find(c => c.name === param);
    const label = col?.label || param;
    let status = 'OK', statusClass = 'status-ok';

    return `<tr>
      <td style="font-weight:600">${label}</td>
      <td style="font-family:'JetBrains Mono',monospace">${Number(s.min).toFixed(4)}</td>
      <td style="font-family:'JetBrains Mono',monospace">${Number(s.max).toFixed(4)}</td>
      <td style="font-family:'JetBrains Mono',monospace">${Number(s.mean).toFixed(4)}</td>
      <td style="font-family:'JetBrains Mono',monospace">${Number(s.stdDev).toFixed(4)}</td>
      <td style="font-family:'JetBrains Mono',monospace">${s.median !== undefined ? Number(s.median).toFixed(4) : '-'}</td>
      <td>-</td>
      <td>-</td>
      <td class="${statusClass}">${status}</td>
    </tr>`;
  }).join('');

  /* Fetch redlines and update status column */
  loadRedlinesForStats();
}

async function loadRedlinesForStats() {
  try {
    const res = await fetch('/api/redlines');
    const redlines = await res.json();
    const tbody = document.getElementById('stats-table-body');
    if (!tbody) return;

    const rows = tbody.querySelectorAll('tr');
    const paramNames = Object.keys(statsData);
    rows.forEach((row, i) => {
      const param = paramNames[i];
      const rl = redlines[param];
      const s = statsData[param];
      if (!rl || !s) return;

      const cells = row.querySelectorAll('td');
      cells[6].textContent = rl.min !== undefined ? rl.min : '-';
      cells[7].textContent = rl.max !== undefined ? rl.max : '-';

      let status = 'OK', cls = 'status-ok';
      if (s.max > rl.max || s.min < rl.min) { status = 'EXCEEDED'; cls = 'status-crit'; }
      else if (s.max > rl.max * 0.9 || s.min < rl.min * 1.1) { status = 'NEAR LIMIT'; cls = 'status-warn'; }

      cells[8].textContent = status;
      cells[8].className = cls;
    });
  } catch (e) { /* redlines unavailable */ }
}

/* ---------- EVENTS VIEW ---------- */

function renderEventsView() {
  const container = document.getElementById('events-container');
  if (!container) return;
  AnomalyModule.renderEventsList(container);
}

/* ---------- UPLOAD ---------- */

async function uploadCSV(input) {
  const file = input.files?.[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);

  try {
    showNotification('Uploading ' + file.name + '...', 'info');
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.error) { showNotification('Upload failed: ' + data.error, 'error'); return; }

    showNotification('Loaded ' + data.records + ' records from ' + data.filename, 'success');
    document.getElementById('current-file').textContent = data.filename;

    /* Reload everything */
    await Promise.all([
      AnomalyModule.loadAnomalies(),
      loadTelemetryData(),
      loadStats()
    ]);
    const colsRes = await fetch('/api/telemetry/columns');
    columnsInfo = await colsRes.json();

    renderDashboard();
    updateBadge();
    updateEngineStatus();
  } catch (e) {
    showNotification('Upload failed.', 'error');
  }
  input.value = '';
}

/* ---------- ENGINE STATUS ---------- */

function updateEngineStatus() {
  const el = document.getElementById('engine-status');
  if (!el) return;
  const anomalies = AnomalyModule.getAnomalies();
  const crit = anomalies.filter(a => a.severity === 'CRITICAL').length;

  if (crit > 0) {
    el.innerHTML = '<span class="status-dot red"></span><span>Anomalies Detected (' + crit + ' critical)</span>';
  } else if (anomalies.length > 0) {
    el.innerHTML = '<span class="status-dot yellow"></span><span>Warnings Present (' + anomalies.length + ')</span>';
  } else {
    el.innerHTML = '<span class="status-dot green"></span><span>System Nominal</span>';
  }
}

/* ---------- CHATBOT BRIDGES ---------- */

function sendMessage() { ChatModule.sendMessage(); }
function sendSuggestion(text) { ChatModule.sendSuggestion(text); }
function resetChat() { ChatModule.resetChat(); }

/* ---------- NOTIFICATIONS ---------- */

function showNotification(msg, type = 'info') {
  const n = document.createElement('div');
  n.className = 'notification ' + type;
  n.textContent = msg;
  document.body.appendChild(n);
  setTimeout(() => { n.style.opacity = '0'; n.style.transform = 'translateX(100%)'; setTimeout(() => n.remove(), 300); }, 4000);
}

/* ---------- START ---------- */

document.addEventListener('DOMContentLoaded', initApp);

/* ===================================================
   anomaly.js  --  Anomaly display module
   =================================================== */

const AnomalyModule = (() => {
  let anomalies = [];
  let events = [];
  let activeFilter = 'all';

  async function loadAnomalies() {
    try {
      const [anomRes, evtRes] = await Promise.all([
        fetch('/api/anomalies'),
        fetch('/api/anomalies/events')
      ]);
      const anomData = await anomRes.json();
      const evtData = await evtRes.json();
      anomalies = Array.isArray(anomData) ? anomData : (anomData.anomalies || []);
      events = Array.isArray(evtData) ? evtData : (evtData.events || []);
    } catch (e) {
      console.error('Failed to load anomalies:', e);
      anomalies = [];
      events = [];
    }
  }

  function getSeverityLabel(severity) {
    return severity || 'CAUTION';
  }

  function renderAnomalySummaryBar(container) {
    const total = anomalies.length;
    const critical = anomalies.filter(a => a.severity === 'CRITICAL').length;
    const warning = anomalies.filter(a => a.severity === 'WARNING').length;
    const caution = anomalies.filter(a => a.severity === 'CAUTION').length;
    const evtCount = events.length;

    container.innerHTML = `
      <div class="anomaly-summary-bar">
        <div class="summary-card">
          <div class="icon" style="color:var(--accent-cyan)">#</div>
          <div class="info"><h4>${total}</h4><span>Total Anomalies</span></div>
        </div>
        <div class="summary-card">
          <div class="icon" style="color:var(--accent-red)">!</div>
          <div class="info"><h4>${critical}</h4><span>Critical</span></div>
        </div>
        <div class="summary-card">
          <div class="icon" style="color:var(--accent-yellow)">W</div>
          <div class="info"><h4>${warning}</h4><span>Warning</span></div>
        </div>
        <div class="summary-card">
          <div class="icon" style="color:var(--accent-blue)">C</div>
          <div class="info"><h4>${caution}</h4><span>Caution</span></div>
        </div>
        <div class="summary-card">
          <div class="icon" style="color:var(--accent-purple)">E</div>
          <div class="info"><h4>${evtCount}</h4><span>Events</span></div>
        </div>
      </div>

      <div class="filter-pills" style="margin-bottom:16px">
        <button class="filter-pill ${activeFilter === 'all' ? 'active' : ''}" onclick="AnomalyModule.filterAnomalies('all',this)">All (${total})</button>
        <button class="filter-pill critical ${activeFilter === 'CRITICAL' ? 'active' : ''}" onclick="AnomalyModule.filterAnomalies('CRITICAL',this)">Critical (${critical})</button>
        <button class="filter-pill warning ${activeFilter === 'WARNING' ? 'active' : ''}" onclick="AnomalyModule.filterAnomalies('WARNING',this)">Warning (${warning})</button>
        <button class="filter-pill caution ${activeFilter === 'CAUTION' ? 'active' : ''}" onclick="AnomalyModule.filterAnomalies('CAUTION',this)">Caution (${caution})</button>
      </div>
    `;
  }

  function renderAnomalyTable(container, filter) {
    const list = filter && filter !== 'all' ? anomalies.filter(a => a.severity === filter) : anomalies;

    if (list.length === 0) {
      container.innerHTML = '<p style="color:var(--text-muted);padding:20px;text-align:center;">No anomalies detected for this filter.</p>';
      return;
    }

    let rows = '';
    list.forEach((a, i) => {
      rows += `<tr>
        <td style="font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--text-muted)">${i + 1}</td>
        <td style="font-family:'JetBrains Mono',monospace">${Number(a.time).toFixed(1)}s</td>
        <td>${a.parameter || '-'}</td>
        <td><span class="severity-badge ${a.severity}">${getSeverityLabel(a.severity)}</span></td>
        <td>${a.type || '-'}</td>
        <td style="font-family:'JetBrains Mono',monospace">${typeof a.value === 'number' ? a.value.toFixed(4) : a.value || '-'}</td>
        <td style="max-width:240px;font-size:12px;color:var(--text-secondary)">${a.message || '-'}</td>
        <td><button class="btn-view-chart" onclick="AnomalyModule.viewAnomalyChart('${a.parameter}',${a.time})">View</button></td>
      </tr>`;
    });

    container.innerHTML = `
      <div class="anomaly-table-container">
        <table class="anomaly-table">
          <thead><tr>
            <th>#</th><th>Time</th><th>Parameter</th><th>Severity</th><th>Type</th><th>Value</th><th>Description</th><th></th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function filterAnomalies(filter) {
    activeFilter = filter;
    const summaryEl = document.getElementById('anomaly-summary');
    const tableEl = document.getElementById('anomaly-table');
    if (summaryEl) renderAnomalySummaryBar(summaryEl);
    if (tableEl) renderAnomalyTable(tableEl, filter);
  }

  async function viewAnomalyChart(param, time) {
    try {
      const res = await fetch('/api/telemetry');
      const data = await res.json();
      if (!data || !data.length) return;

      const labels = data.map(r => r.mission_time_s);
      const values = data.map(r => parseFloat(r[param]) || 0);
      const windowSize = 60;
      const startT = Math.max(0, time - windowSize);
      const endT = time + windowSize;
      const startIdx = labels.findIndex(t => parseFloat(t) >= startT);
      const endIdx = labels.findIndex(t => parseFloat(t) >= endT);
      const sliceEnd = endIdx === -1 ? labels.length : endIdx;

      const slicedLabels = labels.slice(startIdx, sliceEnd).map(t => Number(t).toFixed(1));
      const slicedData = values.slice(startIdx, sliceEnd);

      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.8);z-index:1000;display:flex;align-items:center;justify-content:center;padding:40px;';
      modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

      const card = document.createElement('div');
      card.style.cssText = 'background:#1a2235;border:1px solid #1e293b;border-radius:16px;padding:24px;width:100%;max-width:900px;max-height:80vh;';
      modal.id = 'anomaly-zoom-modal';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
          <h3 style="color:#e2e8f0;font-size:16px">${param} around T+${Number(time).toFixed(1)}s</h3>
          <button onclick="document.getElementById('anomaly-zoom-modal').remove()" style="background:none;border:1px solid #1e293b;border-radius:50%;width:32px;height:32px;color:#94a3b8;cursor:pointer;font-size:16px">X</button>
        </div>
        <div style="height:350px"><canvas id="anomaly-zoom-chart"></canvas></div>
      `;
      modal.appendChild(card);
      document.body.appendChild(modal);

      const annotations = {
        anomalyLine: {
          type: 'line',
          xMin: Number(time).toFixed(1),
          xMax: Number(time).toFixed(1),
          borderColor: '#ef4444',
          borderWidth: 2,
          label: { display: true, content: `Anomaly T+${Number(time).toFixed(1)}s`, position: 'start', backgroundColor: 'rgba(239,68,68,0.8)', color: '#fff', font: { size: 11 } }
        }
      };

      ChartModule.createLineChart('anomaly-zoom-chart', slicedLabels, [{ label: param, data: slicedData, color: '#06b6d4' }], {
        xTitle: 'Mission Time (s)',
        yTitle: param,
        annotations
      });
    } catch (e) {
      console.error('Error viewing anomaly chart:', e);
    }
  }

  function renderEventsList(container) {
    if (!events.length) {
      container.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:20px">No anomaly events clustered.</p>';
      return;
    }

    let html = '<div class="events-container">';
    events.forEach(evt => {
      const anomalyItems = (evt.anomalies || []).map(a =>
        `<div class="event-anomaly-item"><span class="severity-badge ${a.severity}">${a.severity}</span> <strong>${a.parameter}</strong>: ${a.message || a.type}</div>`
      ).join('');

      const paramTags = [...new Set((evt.anomalies || []).map(a => a.parameter))].map(p =>
        `<span class="event-param-tag">${p}</span>`
      ).join('');

      html += `
        <div class="event-card ${evt.severity}">
          <div class="event-header">
            <span class="event-id">Event #${evt.id || '-'}</span>
            <span class="event-time">T+${Number(evt.startTime).toFixed(1)}s - T+${Number(evt.endTime).toFixed(1)}s</span>
          </div>
          <div><span class="severity-badge ${evt.severity}">${evt.severity}</span></div>
          <div class="event-params">${paramTags}</div>
          <div class="event-details">${anomalyItems || '<em>No details available</em>'}</div>
        </div>
      `;
    });
    html += '</div>';
    container.innerHTML = html;
  }

  function getAnomalyRegions() {
    const regions = [];
    events.forEach(evt => {
      regions.push({
        start: evt.startTime,
        end: evt.endTime,
        severity: evt.severity
      });
    });
    return regions;
  }

  function getAnomalies() { return anomalies; }
  function getEvents() { return events; }

  return { loadAnomalies, renderAnomalySummaryBar, renderAnomalyTable, filterAnomalies, viewAnomalyChart, renderEventsList, getAnomalyRegions, getAnomalies, getEvents };
})();

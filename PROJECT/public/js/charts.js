/* ===================================================
   charts.js  --  Chart.js wrapper module
   =================================================== */

const ChartModule = (() => {
  const instances = {};

  const COLORS = [
    '#3b82f6', '#06b6d4', '#10b981', '#f59e0b',
    '#ef4444', '#8b5cf6', '#f97316', '#ec4899',
    '#14b8a6', '#6366f1', '#84cc16', '#e11d48'
  ];

  const gridColor = 'rgba(255,255,255,0.04)';
  const tickColor = '#64748b';
  const fontFamily = "'Inter', sans-serif";

  const baseOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 600, easing: 'easeOutQuart' },
    plugins: {
      legend: {
        display: true,
        position: 'top',
        labels: { color: tickColor, font: { family: fontFamily, size: 11 }, boxWidth: 12, padding: 16, usePointStyle: true }
      },
      tooltip: {
        backgroundColor: '#1a2235',
        titleColor: '#e2e8f0',
        bodyColor: '#94a3b8',
        borderColor: '#1e293b',
        borderWidth: 1,
        cornerRadius: 8,
        padding: 12,
        titleFont: { family: fontFamily, weight: '600' },
        bodyFont: { family: fontFamily }
      }
    },
    scales: {
      x: { grid: { color: gridColor }, ticks: { color: tickColor, font: { family: fontFamily, size: 11 }, maxTicksLimit: 15 } },
      y: { grid: { color: gridColor }, ticks: { color: tickColor, font: { family: fontFamily, size: 11 } } }
    }
  };

  function destroyChart(id) {
    if (instances[id]) {
      instances[id].destroy();
      delete instances[id];
    }
  }

  function getColor(i) { return COLORS[i % COLORS.length]; }

  function createLineChart(canvasId, labels, datasets, options = {}) {
    destroyChart(canvasId);
    const el = document.getElementById(canvasId);
    if (!el) return null;
    const ctx = el.getContext('2d');

    const ds = datasets.map((d, i) => ({
      label: d.label || `Series ${i + 1}`,
      data: d.data,
      borderColor: d.color || getColor(i),
      backgroundColor: (d.color || getColor(i)) + '18',
      borderWidth: d.borderWidth || 2,
      pointRadius: d.pointRadius !== undefined ? d.pointRadius : 0,
      pointHoverRadius: 4,
      tension: 0.3,
      fill: d.fill || false,
      yAxisID: d.yAxisID || 'y',
      hidden: d.hidden || false,
      ...d.extra
    }));

    const cfg = {
      type: 'line',
      data: { labels, datasets: ds },
      options: structuredClone(baseOptions)
    };

    if (options.xTitle) cfg.options.scales.x.title = { display: true, text: options.xTitle, color: tickColor, font: { family: fontFamily, size: 12 } };
    if (options.yTitle) cfg.options.scales.y.title = { display: true, text: options.yTitle, color: tickColor, font: { family: fontFamily, size: 12 } };
    if (options.y1) {
      cfg.options.scales.y1 = {
        position: 'right',
        grid: { drawOnChartArea: false, color: gridColor },
        ticks: { color: tickColor, font: { family: fontFamily, size: 11 } },
        title: options.y1Title ? { display: true, text: options.y1Title, color: tickColor, font: { family: fontFamily, size: 12 } } : undefined
      };
    }
    if (options.annotations) cfg.options.plugins.annotation = { annotations: options.annotations };
    if (options.hideLegend) cfg.options.plugins.legend.display = false;
    if (options.maxTicksX) cfg.options.scales.x.ticks.maxTicksLimit = options.maxTicksX;
    if (options.plugins) Object.assign(cfg.options.plugins, options.plugins);

    instances[canvasId] = new Chart(ctx, cfg);
    return instances[canvasId];
  }

  function createBarChart(canvasId, labels, datasets, options = {}) {
    destroyChart(canvasId);
    const el = document.getElementById(canvasId);
    if (!el) return null;
    const ctx = el.getContext('2d');

    const ds = datasets.map((d, i) => ({
      label: d.label || `Series ${i + 1}`,
      data: d.data,
      backgroundColor: d.colors || d.color || getColor(i),
      borderColor: d.borderColor || 'transparent',
      borderWidth: d.borderWidth || 0,
      borderRadius: 4,
      barPercentage: 0.7,
      ...d.extra
    }));

    const cfg = {
      type: 'bar',
      data: { labels, datasets: ds },
      options: structuredClone(baseOptions)
    };
    if (options.horizontal) {
      cfg.options.indexAxis = 'y';
    }
    if (options.stacked) {
      cfg.options.scales.x.stacked = true;
      cfg.options.scales.y.stacked = true;
    }
    if (options.hideLegend) cfg.options.plugins.legend.display = false;
    if (options.xTitle) cfg.options.scales.x.title = { display: true, text: options.xTitle, color: tickColor, font: { family: fontFamily, size: 12 } };
    if (options.yTitle) cfg.options.scales.y.title = { display: true, text: options.yTitle, color: tickColor, font: { family: fontFamily, size: 12 } };

    instances[canvasId] = new Chart(ctx, cfg);
    return instances[canvasId];
  }

  function createScatterChart(canvasId, datasets, options = {}) {
    destroyChart(canvasId);
    const el = document.getElementById(canvasId);
    if (!el) return null;
    const ctx = el.getContext('2d');

    const ds = datasets.map((d, i) => ({
      label: d.label || `Series ${i + 1}`,
      data: d.data,
      backgroundColor: (d.color || getColor(i)) + '80',
      borderColor: d.color || getColor(i),
      borderWidth: 1,
      pointRadius: d.pointRadius || 3,
      pointHoverRadius: 6,
      ...d.extra
    }));

    const cfg = {
      type: 'scatter',
      data: { datasets: ds },
      options: structuredClone(baseOptions)
    };
    if (options.xTitle) cfg.options.scales.x.title = { display: true, text: options.xTitle, color: tickColor, font: { family: fontFamily, size: 12 } };
    if (options.yTitle) cfg.options.scales.y.title = { display: true, text: options.yTitle, color: tickColor, font: { family: fontFamily, size: 12 } };

    instances[canvasId] = new Chart(ctx, cfg);
    return instances[canvasId];
  }

  function createDoughnutChart(canvasId, labels, data, colors, options = {}) {
    destroyChart(canvasId);
    const el = document.getElementById(canvasId);
    if (!el) return null;
    const ctx = el.getContext('2d');

    const cfg = {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors || labels.map((_, i) => getColor(i)),
          borderColor: '#0a0e1a',
          borderWidth: 3,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        animation: { duration: 600 },
        plugins: {
          legend: {
            position: 'right',
            labels: { color: tickColor, font: { family: fontFamily, size: 11 }, boxWidth: 12, padding: 12, usePointStyle: true }
          },
          tooltip: baseOptions.plugins.tooltip
        }
      }
    };
    if (options.hideLegend) cfg.options.plugins.legend.display = false;

    instances[canvasId] = new Chart(ctx, cfg);
    return instances[canvasId];
  }

  function buildAnnotations(anomalyRegions, redlines) {
    const annotations = {};
    if (anomalyRegions) {
      anomalyRegions.forEach((r, i) => {
        const color = r.severity === 'CRITICAL' ? 'rgba(239,68,68,0.08)' : r.severity === 'WARNING' ? 'rgba(245,158,11,0.08)' : 'rgba(59,130,246,0.08)';
        annotations['region_' + i] = {
          type: 'box',
          xMin: r.start,
          xMax: r.end,
          backgroundColor: color,
          borderWidth: 0,
          label: { display: false }
        };
      });
    }
    if (redlines) {
      Object.entries(redlines).forEach(([key, val]) => {
        annotations['redline_' + key] = {
          type: 'line',
          yMin: val,
          yMax: val,
          borderColor: 'rgba(239,68,68,0.5)',
          borderWidth: 1,
          borderDash: [5, 5],
          label: {
            display: true,
            content: key,
            position: 'end',
            color: '#ef4444',
            backgroundColor: 'rgba(239,68,68,0.1)',
            font: { size: 9, family: fontFamily }
          }
        };
      });
    }
    return annotations;
  }

  function getInstances() { return instances; }

  return { createLineChart, createBarChart, createScatterChart, createDoughnutChart, destroyChart, buildAnnotations, getInstances, COLORS };
})();

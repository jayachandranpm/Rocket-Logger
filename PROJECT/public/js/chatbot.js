/* ===================================================
   chatbot.js  --  AI chatbot UI module
   =================================================== */

const ChatModule = (() => {
  const messagesEl = () => document.getElementById('chat-messages');
  const inputEl = () => document.getElementById('chat-input');
  let chartCounter = 0;

  async function sendMessage() {
    const input = inputEl();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';

    addChatMessage('user', text);
    addTypingIndicator();

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const data = await res.json();
      removeTypingIndicator();

      if (data.text) {
        addChatMessage('ai', data.text);
      }
      if (data.chartRequest) {
        renderChatChart(data.chartRequest);
      }
    } catch (e) {
      removeTypingIndicator();
      addChatMessage('ai', 'Unable to process your request right now. Please try again.');
      console.error('Chat error:', e);
    }
  }

  function sendSuggestion(text) {
    const input = inputEl();
    input.value = text;
    sendMessage();
  }

  function addChatMessage(role, content) {
    const container = messagesEl();
    if (!container) return;

    const div = document.createElement('div');
    div.className = `chat-message ${role}`;

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.textContent = role === 'user' ? 'You' : 'AI';

    const msgContent = document.createElement('div');
    msgContent.className = 'msg-content';
    const msgText = document.createElement('div');
    msgText.className = 'msg-text';

    if (role === 'ai' && typeof marked !== 'undefined') {
      msgText.innerHTML = marked.parse(content);
    } else {
      msgText.textContent = content;
    }

    msgContent.appendChild(msgText);
    div.appendChild(avatar);
    div.appendChild(msgContent);
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function addTypingIndicator() {
    const container = messagesEl();
    if (!container) return;

    const existing = container.querySelector('.typing-msg');
    if (existing) existing.remove();

    const div = document.createElement('div');
    div.className = 'chat-message ai typing-msg';
    div.innerHTML = `
      <div class="msg-avatar">AI</div>
      <div class="msg-content">
        <div class="msg-text">
          <div class="typing-indicator"><span></span><span></span><span></span></div>
        </div>
      </div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function removeTypingIndicator() {
    const container = messagesEl();
    if (!container) return;
    const el = container.querySelector('.typing-msg');
    if (el) el.remove();
  }

  function renderChatChart(chartReq) {
    const container = messagesEl();
    if (!container || !chartReq) return;

    /* chartReq can be a full chart config OR a {type, params, title, ...} request */
    chartCounter++;
    const chartId = 'chat-chart-' + chartCounter;

    const wrapper = document.createElement('div');
    wrapper.className = 'chat-chart-area';
    wrapper.innerHTML = `<div class="chart-container" style="height:260px"><canvas id="${chartId}"></canvas></div>`;
    container.appendChild(wrapper);

    setTimeout(async () => {
      try {
        /* If it's a param-request from the fallback, fetch telemetry and build chart */
        if (chartReq.params && Array.isArray(chartReq.params)) {
          const qs = `params=${chartReq.params.join(',')}` +
            (chartReq.timeRange ? `&startTime=${chartReq.timeRange[0]}&endTime=${chartReq.timeRange[1]}` : '');
          const res = await fetch(`/api/telemetry?${qs}`);
          const data = await res.json();
          if (!data.length) return;

          const labels = data.map(r => Number(r.mission_time_s).toFixed(0));
          const datasets = chartReq.params.map(p => ({
            label: p.replace(/_/g, ' '),
            data: data.map(r => parseFloat(r[p]) || 0)
          }));
          ChartModule.createLineChart(chartId, labels, datasets, {
            xTitle: 'Mission Time (s)',
            yTitle: chartReq.title || ''
          });
        } else if (chartReq.type === 'scatter') {
          ChartModule.createScatterChart(chartId, chartReq.datasets, chartReq.options || {});
        } else if (chartReq.type === 'bar') {
          ChartModule.createBarChart(chartId, chartReq.labels, chartReq.datasets, chartReq.options || {});
        } else if (chartReq.type === 'doughnut') {
          ChartModule.createDoughnutChart(chartId, chartReq.labels, chartReq.data, chartReq.colors, chartReq.options || {});
        } else if (chartReq.labels && chartReq.datasets) {
          ChartModule.createLineChart(chartId, chartReq.labels, chartReq.datasets, chartReq.options || {});
        }
      } catch (e) {
        console.error('Chat chart error:', e);
      }
      container.scrollTop = container.scrollHeight;
    }, 100);
  }

  function resetChat() {
    const container = messagesEl();
    if (!container) return;
    container.innerHTML = '';
    addChatMessage('ai', 'Chat session cleared. Ask me anything about the SpaceX CRS-16 telemetry data.');
  }

  function handleInputKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  return { sendMessage, sendSuggestion, addChatMessage, addTypingIndicator, renderChatChart, resetChat, handleInputKeydown };
})();

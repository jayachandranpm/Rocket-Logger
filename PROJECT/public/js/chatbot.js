/* =======================================================
   chatbot.js — Chat Module (ApexCharts version)
   ======================================================= */
const ChatModule = (() => {
  let chartCounter=0;

  async function sendMessage(){
    const input=document.getElementById('chat-input');
    const msg=input.value.trim(); if(!msg) return;
    input.value='';
    addBubble('user',msg);
    showTyping();
    try{
      const res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:msg})});
      const data=await res.json();
      hideTyping();
      if(data.error){ addBubble('ai','⚠️ '+data.error); return; }
      addBubble('ai',data.text||data.response||data.message||'No response received.');
      if(data.chartRequest) renderChatChart(data.chartRequest);
    }catch(e){ hideTyping(); addBubble('ai','⚠️ Connection error. Please try again.'); }
  }

  function sendSuggestion(text){
    document.getElementById('chat-input').value=text;
    sendMessage();
  }

  function addBubble(role, content){
    const wrap=document.getElementById('chat-messages');
    const div=document.createElement('div');
    div.className=`chat-msg ${role}`;
    const avatar=role==='ai'?'AI':'You';
    // Parse markdown for AI responses
    const body = role==='ai' ? (typeof marked!=='undefined'?marked.parse(content):content) : escapeHtml(content);
    div.innerHTML=`<div class="msg-avatar">${avatar}</div><div class="msg-bubble">${body}</div>`;
    wrap.appendChild(div);
    wrap.scrollTop=wrap.scrollHeight;
  }

  function renderChatChart(chartData){
    chartCounter++;
    const id='chat-chart-'+chartCounter;
    const wrap=document.getElementById('chat-messages');
    const box=document.createElement('div');
    box.className='chat-chart-box';
    box.innerHTML=`<div id="${id}" class="chart-area"></div>`;
    wrap.appendChild(box);
    wrap.scrollTop=wrap.scrollHeight;

    setTimeout(()=>{
      if(chartData.type==='line'||chartData.type==='area'){
        ChartModule.createLineChart(id, chartData.labels||[], chartData.datasets||[], {xTitle:chartData.xTitle||'',yTitle:chartData.yTitle||'',hideLegend:false});
      } else if(chartData.type==='bar'){
        ChartModule.createBarChart(id, chartData.labels||[], chartData.datasets||[], {xTitle:chartData.xTitle||'',yTitle:chartData.yTitle||''});
      } else if(chartData.type==='scatter'){
        ChartModule.createScatterChart(id, chartData.datasets||[], {xTitle:chartData.xTitle||'',yTitle:chartData.yTitle||''});
      } else if(chartData.type==='doughnut'||chartData.type==='pie'){
        ChartModule.createDoughnutChart(id, chartData.labels||[], chartData.data||[], chartData.colors);
      }
    },100);
  }

  function showTyping(){
    const wrap=document.getElementById('chat-messages');
    let el=document.getElementById('typing-bubble');
    if(!el){
      el=document.createElement('div');
      el.id='typing-bubble';
      el.className='chat-msg ai';
      el.innerHTML='<div class="msg-avatar">AI</div><div class="msg-bubble"><div class="typing-indicator"><span></span><span></span><span></span></div></div>';
    }
    wrap.appendChild(el);
    wrap.scrollTop=wrap.scrollHeight;
  }
  function hideTyping(){
    const el=document.getElementById('typing-bubble');
    if(el) el.remove();
  }

  async function resetChat(){
    try{ await fetch('/api/chat/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})}); }catch(e){}
    const wrap=document.getElementById('chat-messages');
    wrap.innerHTML='<div class="chat-msg ai"><div class="msg-avatar">AI</div><div class="msg-bubble"><p>Chat history cleared. How can I help?</p></div></div>';
  }

  function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  return {sendMessage,sendSuggestion,resetChat};
})();

/* Global helpers called from HTML */
function sendMessage(){ ChatModule.sendMessage(); }
function sendSuggestion(t){ ChatModule.sendSuggestion(t); }

/**
 * Chatbot Routes  -  Gemini-powered rocket analyst
 */

const express = require('express');
const router = express.Router();
const GeminiService = require('../services/geminiService');

let geminiService = null;
let getDataContext = null;

router.initialize = (apiKey, dataContextGetter) => {
  if (apiKey && apiKey !== 'YOUR_GEMINI_API_KEY_HERE') {
    geminiService = new GeminiService(apiKey);
    console.log('  [chat] Gemini chatbot initialised');
  } else {
    console.log('  [chat] No Gemini API key. Chatbot runs in fallback mode.');
  }
  getDataContext = dataContextGetter;
};

router.post('/', async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) return res.status(400).json({ error: 'Message is required' });
    const ctx = getDataContext ? getDataContext() : {};
    if (!geminiService) return res.json(fallback(message, ctx));
    const response = await geminiService.chat(message, ctx.stats, ctx.summary);
    res.json(response);
  } catch (e) { res.status(500).json({ text: `Error: ${e.message}`, chartRequest: null }); }
});

router.post('/reset', (_, res) => { if (geminiService) geminiService.resetChat(); res.json({ success: true }); });

function fallback(msg, ctx) {
  const m = msg.toLowerCase();
  const s = ctx.summary;

  if (m.includes('anomal') || m.includes('issue') || m.includes('problem')) {
    if (s) return { text: `## Anomaly Summary\n\nDetected **${s.totalAnomalies} anomalies** in **${s.totalEvents} events**.\n\n**By Severity:**\n- CRITICAL: ${s.bySeverity.CRITICAL}\n- WARNING: ${s.bySeverity.WARNING}\n- CAUTION: ${s.bySeverity.CAUTION}\n\n**By Type:**\n${Object.entries(s.byType).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\n**Most Affected:**\n${Object.entries(s.byParameter).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\n> Connect your Gemini API key for full AI analysis.`, chartRequest: null };
  }
  if (m.includes('velocity') || m.includes('speed')) {
    return { text: '## Velocity Profile\n\nDisplaying velocity over mission time:', chartRequest: { type:'line', params:['velocity_ms'], title:'Velocity', highlightAnomalies:true } };
  }
  if (m.includes('altitude') || m.includes('height')) {
    return { text: '## Altitude Profile\n\nDisplaying altitude over mission time:', chartRequest: { type:'line', params:['altitude_km'], title:'Altitude', highlightAnomalies:true } };
  }
  if (m.includes('pressure') || m.includes('max q') || m.includes('dynamic')) {
    return { text: '## Dynamic Pressure (Q)\n\nShowing dynamic pressure profile:', chartRequest: { type:'line', params:['dynamic_pressure_pa'], title:'Dynamic Pressure', highlightAnomalies:true } };
  }
  if (m.includes('accel')) {
    return { text: '## Acceleration Profile\n\nDisplaying acceleration:', chartRequest: { type:'line', params:['acceleration_ms2'], title:'Acceleration', highlightAnomalies:true } };
  }
  if (m.includes('angle') || m.includes('pitch') || m.includes('gravity turn')) {
    return { text: '## Flight Angle\n\nShowing pitch angle over time:', chartRequest: { type:'line', params:['angle_deg'], title:'Flight Angle', highlightAnomalies:true } };
  }
  if (m.includes('overview') || m.includes('summary') || m.includes('hello') || m.includes('hi')) {
    return { text: `## SpaceX CRS-16 Telemetry Analysis\n\nWelcome. I am your flight data analyst.\n\n${s ? `**Dataset:** ${ctx.data?.length||0} samples\n**Anomalies:** ${s.totalAnomalies} (${s.totalEvents} events)\n**Critical:** ${s.bySeverity.CRITICAL}` : 'Load data to begin.'}\n\nAsk me about:\n- "Show anomalies"\n- "Analyse velocity profile"\n- "What happened at Max Q?"\n- "Show acceleration"\n\n> Add your Gemini API key in .env for full AI analysis.`, chartRequest: null };
  }
  return { text: 'I can help analyse SpaceX CRS-16 telemetry. Try asking about:\n- **Anomalies** - "Show all anomalies"\n- **Velocity** - "Analyse velocity"\n- **Altitude** - "Show altitude profile"\n- **Dynamic Pressure** - "Show Max Q"\n- **Acceleration** - "Check acceleration"\n- **Overview** - "Give me a summary"\n\n> Add your Gemini API key to .env for full analysis.', chartRequest: null };
}

module.exports = router;

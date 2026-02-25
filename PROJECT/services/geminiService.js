/**
 * Google Gemini AI Service
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');

class GeminiService {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    this.chatHistory = [];
  }

  _buildContext(telemetryStats, anomalySummary) {
    return `You are an expert aerospace engineer and flight data analyst AI assistant embedded in a Rocket Data Logger & Analyzer application. You analyze SpaceX Falcon 9 CRS-16 launch telemetry and help engineers understand anomalies and flight behaviour.

CURRENT DATASET:
- Source: SpaceX CRS-16 mission (Falcon 9 Block 5, ISS resupply)
- Orbit: ISS  |  Landing: RTLS  |  Payload: 2573 kg
- Sample rate: 1 Hz  |  Duration: ~528 seconds
- Parameters: velocity (m/s), altitude (km), vertical/horizontal velocity, acceleration (m/s2),
  downrange distance (km), flight angle (deg), dynamic pressure Q (Pa),
  jerk (m/s3), altitude rate, velocity rate, angle rate, Mach number

KEY MISSION EVENTS:
- Throttle-down: T+48 s to T+68 s
- Max Q: T+54 s
- MECO: T+145 s
- SES-1 (Stage 2 ignition): T+156 s

ANOMALY SUMMARY:
${JSON.stringify(anomalySummary, null, 2)}

STATISTICS:
${JSON.stringify(telemetryStats, null, 2)}

RULES:
1. Answer questions about this flight data, anomalies, and vehicle behaviour.
2. Use proper aerospace terminology and SI units.
3. When asked to visualise, return a JSON chart config inside <chart> tags:
   <chart>{"type":"line","params":["velocity_ms"],"timeRange":[0,150],"title":"Velocity","highlightAnomalies":true}</chart>
4. Reference anomaly event IDs (EVT-XXX) when relevant.
5. Be concise and technical.`;
  }

  async chat(message, telemetryStats, anomalySummary) {
    try {
      const ctx = this._buildContext(telemetryStats, anomalySummary);
      const prompt = `${ctx}\n\nHISTORY:\n${this.chatHistory.map(h => `${h.role}: ${h.content}`).join('\n')}\n\nUSER: ${message}\n\nRespond technically. If the user asks for a chart include a <chart>{...}</chart> JSON block.`;

      const result = await this.model.generateContent(prompt);
      const response = result.response.text();

      this.chatHistory.push({ role: 'User', content: message });
      this.chatHistory.push({ role: 'Assistant', content: response });
      if (this.chatHistory.length > 20) this.chatHistory = this.chatHistory.slice(-14);

      const chartMatch = response.match(/<chart>([\s\S]*?)<\/chart>/);
      let chartRequest = null;
      let cleanResponse = response;
      if (chartMatch) {
        try { chartRequest = JSON.parse(chartMatch[1]); } catch (_) {}
        cleanResponse = response.replace(/<chart>[\s\S]*?<\/chart>/, '').trim();
      }

      return { text: cleanResponse, chartRequest };
    } catch (error) {
      console.error('Gemini API Error:', error.message);
      return { text: `AI Service Error: ${error.message}. Check your GEMINI_API_KEY in .env.`, chartRequest: null };
    }
  }

  resetChat() { this.chatHistory = []; }
}

module.exports = GeminiService;

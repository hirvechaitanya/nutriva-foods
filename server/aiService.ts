import { GoogleGenAI, Type } from '@google/genai';
import type { AiAnalysisResponse } from '../src/types/erp';

const MODEL_NAME = 'gemini-4-hydrogen';

function createClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface BusinessSnapshotContext {
  asOfDate: string;
  companyName: string;
  financialSummary: Record<string, unknown>;
  inventoryValuation: Record<string, unknown>;
  monthlySalesTrend: Array<Record<string, unknown>>;
  topProducts: Array<Record<string, unknown>>;
  lowStockRawMaterials: Array<Record<string, unknown>>;
  lowStockSkus: Array<Record<string, unknown>>;
  expiringAndExpiredBatches: Array<Record<string, unknown>>;
  productionStatus: Array<Record<string, unknown>>;
  qualityMetrics: Record<string, unknown>;
  hrAndAttendance: Record<string, unknown>;
  activeAlertCounts: Record<string, unknown>;
  supplierPerformance: Array<Record<string, unknown>>;
  customerReceivables: Array<Record<string, unknown>>;
  departmentBudgetsVsSpend: Array<Record<string, unknown>>;
}

export async function runAiBusinessIntelligence(params: {
  mode: 'performance' | 'forecast' | 'inventory_production' | 'risks' | 'qa' | 'what_if';
  question?: string;
  whatIfScenario?: {
    demandGrowthPct?: number;
    rawMaterialCostDeltaPct?: number;
    wastageReductionPct?: number;
    targetCategory?: string;
  };
  snapshot: BusinessSnapshotContext;
}): Promise<AiAnalysisResponse> {
  const ai = createClient();

  const systemInstruction = `You are the Business Intelligence Analyst for NUTRIVA Foods (Pune, Maharashtra), a packaged food manufacturing and distribution company.
CRITICAL INTEGRITY RULES:
1. Use ONLY the authorized database snapshot JSON supplied in the user prompt. NEVER invent figures, SKUs, dates, or financial metrics not present in the snapshot.
2. Distinguish invoiced revenue from cash received. Inventory is valued strictly at recorded cost, never selling price.
3. If historical data is insufficient for a statistically strong forecast (e.g., fewer than 12 months of history), explicitly state this limitation and mark confidence accordingly.
4. Every recommendation MUST include supportingEvidence (citing exact numbers/codes from the snapshot), expectedImpact, confidence (High, Medium, or Low), limitations, and requiresHumanApproval=true for any consequential action.
5. Keep language clear, executive, concise, and practical for a Pune packaged-snacks manufacturer. Use Indian Rupee (₹) formatting.`;

  const modePromptMap: Record<typeof params.mode, string> = {
    performance:
      'Provide an Executive Business Performance Analysis covering revenue vs cash collection, margin health, top categories, operational efficiency, and 4 prioritized business improvement recommendations.',
    forecast:
      'Analyze the 4-month historical sales trend (Sep-Dec 2026) and provide a careful Sales & Demand Forecast by product category for the next 30-60 days. Explicitly note the 4-month sample size limitation and seasonal Pune/Maharashtra retail factors without fabricating unseen history.',
    inventory_production:
      'Generate concrete Inventory & Production Recommendations addressing low raw materials, low finished SKUs, slow-moving stock, expiring FEFO batches, BOM shortages, and delayed work orders.',
    risks:
      'Identify unusual trends, operational bottlenecks, financial risks (overdue receivables/payables, budget overruns, unusual expenses), QC wastage/rejections, and attendance anomalies.',
    qa: `Answer this specific natural-language question strictly using the authorized NUTRIVA Foods database snapshot: "${params.question ?? ''}". Provide a direct executive summary and supporting structured insights.`,
    what_if: `Run a transparent What-If Sensitivity Analysis on NUTRIVA Foods using these user-supplied parameters: ${JSON.stringify(params.whatIfScenario ?? {})}. Show step-by-step arithmetic impact grounded in the snapshot's real revenue, COGS, operating expenses, and raw material stock. Clearly state model assumptions and limitations.`,
  };

  const prompt = `${modePromptMap[params.mode]}

AUTHORIZED DATABASE SNAPSHOT (As of ${params.snapshot.asOfDate}):
${JSON.stringify(params.snapshot, null, 2)}`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: 'Concise 2-4 sentence executive answer or overview grounded in snapshot data.',
          },
          metricsDisclaimer: {
            type: Type.STRING,
            description: 'Explicit statement of data period, calculation basis, and limitations.',
          },
          insights: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                recommendation: { type: Type.STRING },
                supportingEvidence: { type: Type.STRING },
                expectedImpact: { type: Type.STRING },
                confidence: { type: Type.STRING },
                limitations: { type: Type.STRING },
                requiresHumanApproval: { type: Type.BOOLEAN },
              },
              required: [
                'title',
                'category',
                'recommendation',
                'supportingEvidence',
                'expectedImpact',
                'confidence',
                'limitations',
                'requiresHumanApproval',
              ],
            },
          },
        },
        required: ['summary', 'metricsDisclaimer', 'insights'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('The AI service returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as {
    summary: string;
    metricsDisclaimer: string;
    insights: AiAnalysisResponse['insights'];
  };

  const normalizedInsights = (parsed.insights ?? []).map((item) => ({
    ...item,
    confidence:
      item.confidence === 'High' || item.confidence === 'Medium' || item.confidence === 'Low'
        ? item.confidence
        : ('Medium' as const),
    requiresHumanApproval: true,
  }));

  return {
    summary: parsed.summary,
    metricsDisclaimer: parsed.metricsDisclaimer,
    insights: normalizedInsights,
    generatedAt: new Date().toISOString(),
    dataScope: `Authorized NUTRIVA Foods SQLite Snapshot (Sep–Dec 2026, as of ${params.snapshot.asOfDate})`,
    modelUsed: 'Gemini 4 Flash',
  };
}

import { runAiBusinessIntelligence, type BusinessSnapshotContext } from '../../server/aiService';

interface VercelReq {
  method?: string;
  body?: Record<string, unknown>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const { mode, question, whatIfScenario, snapshot } = (req.body ?? {}) as {
      mode?: 'performance' | 'forecast' | 'inventory_production' | 'risks' | 'qa' | 'what_if';
      question?: string;
      whatIfScenario?: {
        demandGrowthPct?: number;
        rawMaterialCostDeltaPct?: number;
        wastageReductionPct?: number;
        targetCategory?: string;
      };
      snapshot?: BusinessSnapshotContext;
    };

    const allowedModes = ['performance', 'forecast', 'inventory_production', 'risks', 'qa', 'what_if'] as const;
    if (!mode || !allowedModes.includes(mode)) {
      res.status(400).json({ error: 'Invalid AI analysis mode.' });
      return;
    }

    if (mode === 'qa' && (!question || String(question).trim().length < 3)) {
      res.status(400).json({ error: 'Please enter a specific business question.' });
      return;
    }

    if (!snapshot || typeof snapshot !== 'object') {
      res.status(400).json({ error: 'Business snapshot context is required.' });
      return;
    }

    const result = await runAiBusinessIntelligence({
      mode,
      question: question ? String(question).trim().slice(0, 500) : undefined,
      whatIfScenario,
      snapshot,
    });

    res.status(200).json(result);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const isMissingKey = rawMsg.includes('GEMINI_API_KEY');
    const isBusy = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('429');
    const safeMessage = isMissingKey
      ? 'Server AI key is not configured. Set GEMINI_API_KEY in Vercel Environment Variables.'
      : isBusy
        ? 'The AI service is temporarily experiencing high demand. Please retry in a moment.'
        : 'AI analysis could not be completed right now. Please try again.';
    res.status(502).json({ error: safeMessage });
  }
}

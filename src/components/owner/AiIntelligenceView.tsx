import React, { useState } from 'react';
import { Loader2, Send, ShieldCheck, Sliders, Sparkles } from 'lucide-react';
import { runAiAnalysis, type BootstrapPayload } from '../../lib/api';
import type { AiAnalysisResponse } from '../../types/erp';
import { PRODUCT_CATEGORIES } from '../../types/erp';
import { Button, FieldLabel, InlineBanner, Input, Panel, PanelHeader, Select, StatusText } from '../ui/primitives';

interface Props {
  data: BootstrapPayload;
}

type AnalysisMode = 'performance' | 'forecast' | 'inventory_production' | 'risks' | 'qa' | 'what_if';

export function AiIntelligenceView({ data }: Props) {
  const [activeMode, setActiveMode] = useState<AnalysisMode>('performance');
  const [question, setQuestion] = useState('');
  const [demandGrowthPct, setDemandGrowthPct] = useState(15);
  const [rawMaterialCostDeltaPct, setRawMaterialCostDeltaPct] = useState(8);
  const [wastageReductionPct, setWastageReductionPct] = useState(1.5);
  const [targetCategory, setTargetCategory] = useState('All Categories');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiAnalysisResponse | null>(null);

  const executeAnalysis = async (mode: AnalysisMode, customQuestion?: string) => {
    setActiveMode(mode);
    setError(null);
    setLoading(true);
    try {
      const response = await runAiAnalysis({
        mode,
        question: mode === 'qa' ? (customQuestion ?? question) : undefined,
        whatIfScenario:
          mode === 'what_if'
            ? {
                demandGrowthPct,
                rawMaterialCostDeltaPct,
                wastageReductionPct,
                targetCategory,
              }
            : undefined,
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete AI analysis.');
    } finally {
      setLoading(false);
    }
  };

  const quickQuestions = [
    'Which finished products generate the highest revenue and which SKUs are below minimum stock?',
    'How much cash is still pending from customers compared to our invoiced revenue?',
    'Which raw materials and expiring FEFO batches need urgent attention this week?',
    'Why is the Production department over monthly budget?',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">AI Business Intelligence</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Server-side Gemini analysis grounded strictly in authorized NUTRIVA Foods database records. Human approval required for all actions.
          </p>
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
          <span>Authorized Snapshot · No Auto-Execution</span>
        </div>
      </div>

      {/* Mode Selection Bar */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-lg border border-slate-200">
        {(
          [
            { id: 'performance', label: 'Business Performance' },
            { id: 'forecast', label: 'Sales & Demand Forecast' },
            { id: 'inventory_production', label: 'Inventory & Production Recs' },
            { id: 'risks', label: 'Trends & Risk Detection' },
            { id: 'qa', label: 'Natural-Language Q&A' },
            { id: 'what_if', label: 'What-If Simulator' },
          ] as Array<{ id: AnalysisMode; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveMode(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeMode === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Mode-Specific Control Panel */}
      <Panel>
        {activeMode === 'qa' ? (
          <div className="p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Ask Authorized Business Records</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Query sales, cash collection, inventory valuation at cost, FEFO expiry, suppliers, HR, and production metrics in plain English.
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (question.trim()) executeAnalysis('qa');
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <Input
                aria-label="Ask a business question"
                placeholder="e.g., Which batches are expiring soon and how much raw material stock do we hold?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                className="flex-1"
              />
              <Button type="submit" disabled={loading || !question.trim()}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Ask AI Analyst
              </Button>
            </form>
            <div className="flex flex-wrap gap-2 pt-1">
              {quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setQuestion(q);
                    executeAnalysis('qa', q);
                  }}
                  className="text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md px-2.5 py-1.5 text-left transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : activeMode === 'what_if' ? (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">What-If Financial & Capacity Scenario</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Model sensitivity against live NUTRIVA Foods revenue, COGS, operating expenses, and raw material stock.
                </p>
              </div>
              <Button onClick={() => executeAnalysis('what_if')} disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sliders className="w-4 h-4" />}
                Run What-If Analysis
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <FieldLabel htmlFor="wi-growth">Demand Volume Change (%)</FieldLabel>
                <Input
                  id="wi-growth"
                  type="number"
                  value={demandGrowthPct}
                  onChange={(e) => setDemandGrowthPct(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="wi-rm">Raw Material Cost Change (%)</FieldLabel>
                <Input
                  id="wi-rm"
                  type="number"
                  value={rawMaterialCostDeltaPct}
                  onChange={(e) => setRawMaterialCostDeltaPct(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="wi-waste">Target Wastage Reduction (%)</FieldLabel>
                <Input
                  id="wi-waste"
                  type="number"
                  step="0.5"
                  value={wastageReductionPct}
                  onChange={(e) => setWastageReductionPct(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="wi-cat">Scope Category</FieldLabel>
                <Select id="wi-cat" value={targetCategory} onChange={(e) => setTargetCategory(e.target.value)}>
                  <option value="All Categories">All Categories</option>
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-base font-semibold text-slate-900">
                {activeMode === 'performance' && 'Executive Business Performance Analysis'}
                {activeMode === 'forecast' && 'Sales & Demand Forecasting (Sep–Dec Historical Base)'}
                {activeMode === 'inventory_production' && 'Inventory, FEFO & Production Planning Recommendations'}
                {activeMode === 'risks' && 'Anomaly, Financial & Operational Risk Audit'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Sends an authorized, server-assembled snapshot ({data.salesOrders.length} orders, {data.skus.length} SKUs,{' '}
                {data.rawMaterials.length} raw materials, {data.workOrders.length} work orders) to Gemini on the server.
              </p>
            </div>
            <Button onClick={() => executeAnalysis(activeMode)} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? 'Analyzing Live Records...' : 'Generate AI Report'}
            </Button>
          </div>
        )}
      </Panel>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}

      {/* Structured AI Output */}
      {result && (
        <div className="space-y-4">
          <Panel>
            <PanelHeader
              title="Executive Summary"
              subtitle={`${result.dataScope} · Generated ${new Date(result.generatedAt).toLocaleTimeString()}`}
              action={<StatusText label={`Engine: ${result.modelUsed}`} tone="info" />}
            />
            <div className="p-5 space-y-3">
              <p className="text-sm text-slate-800 leading-relaxed">{result.summary}</p>
              <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                <strong className="text-slate-700">Data Scope & Limitations:</strong> {result.metricsDisclaimer}
              </p>
            </div>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.insights.map((ins, idx) => (
              <Panel key={idx} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">{ins.category}</div>
                    <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{ins.title}</h3>
                  </div>
                  <StatusText
                    label={`Confidence: ${ins.confidence}`}
                    tone={ins.confidence === 'High' ? 'success' : ins.confidence === 'Medium' ? 'warning' : 'neutral'}
                  />
                </div>
                <p className="text-sm text-slate-800 leading-relaxed">{ins.recommendation}</p>
                <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div>
                    <span className="font-medium text-slate-800">Supporting Evidence: </span>
                    {ins.supportingEvidence}
                  </div>
                  <div>
                    <span className="font-medium text-slate-800">Expected Impact: </span>
                    {ins.expectedImpact}
                  </div>
                  <div>
                    <span className="font-medium text-slate-800">Limitations: </span>
                    {ins.limitations}
                  </div>
                  <div className="text-slate-500 pt-1">
                    Governance: Requires Owner / Manager approval prior to execution.
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

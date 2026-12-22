'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Send, UserPlus, TrendingUp } from 'lucide-react';

interface ScoredLead {
  id: string;
  name: string;
  status: string;
  source: string;
  score: number;
  category: 'Hot' | 'Warm' | 'Cold';
  factors: string[];
  conversionProbability: number;
  confidence: string;
}

interface OverviewData {
  scoredLeads: ScoredLead[];
  assignment: {
    recommendedAgent: { id: string; full_name: string; open_leads: number } | null;
    workload: { id: string; full_name: string; open_leads: number }[];
  };
  forecast: {
    historicalConversionRate: number;
    projectedNextMonthConversions: number;
    note: string;
  };
}

export function AiInsightsClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<{ q: string; a: string }[]>([]);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/ai/overview');
      if (res.ok && active) {
        setData(await res.json());
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    const q = question.trim();
    setQuestion('');

    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q }),
    });
    const d = await res.json();
    setChatHistory((prev) => [...prev, { q, a: d.answer || d.error || 'No response' }]);
    setAsking(false);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-blue-600" />
          AI-Powered CRM Intelligence
        </h1>
        <p className="text-sm text-slate-500">
          Explainable lead scoring, smart assignment recommendations, forecasts, and controlled AI chat.
        </p>
      </div>

      {/* Forecast & Smart Assignment */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            Conversion Forecast
          </h2>
          {data ? (
            <div className="space-y-1 text-sm">
              <div>
                Historical Conversion Rate:{' '}
                <strong className="text-emerald-700">
                  {data.forecast.historicalConversionRate}%
                </strong>
              </div>
              <div>
                Projected Conversions:{' '}
                <strong>{data.forecast.projectedNextMonthConversions}</strong>
              </div>
              <p className="text-xs text-slate-400">{data.forecast.note}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Loading forecast...</p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-600" />
            Smart Assignment Recommendation
          </h2>
          {data?.assignment.recommendedAgent ? (
            <div className="text-sm">
              Recommended next agent:{' '}
              <strong className="text-blue-700">
                {data.assignment.recommendedAgent.full_name}
              </strong>{' '}
              ({data.assignment.recommendedAgent.open_leads} open leads)
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No active agents available or restricted to Managers/Admins.
            </p>
          )}
        </div>
      </div>

      {/* AI Chat Assistant */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="font-semibold text-slate-900">CRM AI Chat Assistant</h2>
        <form onSubmit={handleAsk} className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask e.g. 'How many leads came this month?' or 'Which leads have overdue follow-up?'"
            className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
          <button
            type="submit"
            disabled={asking}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            Ask
          </button>
        </form>
        {chatHistory.length > 0 && (
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {chatHistory.map((item, i) => (
              <div key={i} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1">
                <div className="font-semibold text-slate-700">Q: {item.q}</div>
                <div className="text-slate-900">A: {item.a}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Explainable Lead Scores */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h2 className="font-semibold text-slate-900">Explainable Lead Scores & Predictions</h2>
        <div className="space-y-3">
          {data?.scoredLeads.map((l) => (
            <div key={l.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <Link href={`/leads/${l.id}`} className="font-semibold text-blue-600 hover:underline text-sm">
                  {l.name}
                </Link>
                <span className="font-bold">
                  {l.category} ({l.score}/100) • {l.conversionProbability}% est. conversion
                </span>
              </div>
              <div className="text-slate-600">
                Factors: {l.factors.length > 0 ? l.factors.join(' • ') : 'No scoring factors yet'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

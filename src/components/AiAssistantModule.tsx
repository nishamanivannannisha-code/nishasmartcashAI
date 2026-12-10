import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  Bot,
  Calculator,
  Loader2,
  RotateCcw,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ChatMessage } from '../types/finance';

const SUGGESTED_QUESTIONS = [
  'What is my total income?',
  'What is my total expense?',
  'What is my net profit?',
  'Why did my expenses increase?',
  'Which category has the highest spending?',
  'What is my total monthly profit?',
  'What is my expected profit next month?',
  'Which expenses can be reduced?',
  'How much cash is currently available?',
  'Show my monthly financial summary.',
];

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function FormattedAnswer({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1.5" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-display text-base font-semibold text-cyan-300 pt-1">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('#### ')) {
          return (
            <h5 key={idx} className="text-xs font-semibold text-violet-300 pt-1">
              {trimmed.slice(5)}
            </h5>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-cyan-400 mt-1">•</span>
              <span>{renderInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

export function AiAssistantModule() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string>('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getAiHistory()
      .then((res) => {
        if (!active) return;
        setMessages(res.messages);
        setGeminiConfigured(res.geminiConfigured);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to connect to the AI Finance Assistant service.'
        );
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const submitQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;

    setErrorMsg('');
    setLastFailedQuestion('');
    setSending(true);
    setInput('');

    const optimisticUserMsg: ChatMessage = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      mode: 'gemini',
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await api.sendAiChat(trimmed);
      setGeminiConfigured(res.geminiConfigured);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        res.userMessage,
        res.assistantMessage,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      setLastFailedQuestion(trimmed);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to reach the SmartCash AI Assistant endpoint.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitQuestion(input);
    }
  };

  const handleClear = async () => {
    try {
      await api.clearAiHistory();
      setMessages([]);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to clear chat history.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            AI Finance Assistant
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Ask questions grounded in your live SmartCash AI ledger, cash flow, and anomaly telemetry.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-300 bg-slate-900/90 border border-white/10 rounded-xl px-3 py-2 flex items-center gap-2">
            {geminiConfigured === null ? (
              <span>Checking AI engine...</span>
            ) : geminiConfigured ? (
              <>
                <Bot className="h-4 w-4 text-cyan-400" />
                <span>Gemini AI + Verified Ledger</span>
              </>
            ) : (
              <>
                <Calculator className="h-4 w-4 text-amber-300" />
                <span>Local Calculation Mode (GEMINI_API_KEY unset)</span>
              </>
            )}
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClear()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {geminiConfigured === false && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3.5 text-xs text-amber-100">
          <strong>Setup Notice:</strong> <code className="font-mono">GEMINI_API_KEY</code> is not configured in the server environment. The assistant is running in deterministic <strong>Local Calculation Mode</strong> using your exact SQLite financial records. To enable Gemini AI reasoning, add <code className="font-mono">GEMINI_API_KEY</code> in Settings → Secrets or your server <code className="font-mono">.env</code> file.
        </div>
      )}

      {/* Suggested Questions Bar */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => void submitQuestion(q)}
            className="px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-400/40 text-xs text-slate-300 hover:text-cyan-200 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Viewport */}
      <div className="rounded-2xl bg-[#0b1228]/85 border border-white/10 flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loadingHistory ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-400 gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              Loading conversation history...
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto px-4">
              <div className="h-14 w-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center mb-4">
                <Bot className="h-7 w-7 text-cyan-300" />
              </div>
              <h3 className="font-display text-lg font-semibold text-white">
                Ask SmartCash AI About Your Finances
              </h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Every answer queries your live transactions, calculates exact income, expenses, margins, anomalies, and forecasts on the backend before responding.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-start gap-3 ${
                  m.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0 mt-1">
                    {m.mode === 'local_fallback' ? (
                      <Calculator className="h-4 w-4 text-amber-300" />
                    ) : (
                      <Bot className="h-4 w-4 text-cyan-300" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-2xl rounded-2xl px-4 py-3 ${
                    m.role === 'user'
                      ? 'bg-gradient-to-br from-cyan-500/20 to-blue-600/25 border border-cyan-400/30 text-white'
                      : 'bg-slate-900/90 border border-white/10 text-slate-200'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="text-sm">{m.content}</p>
                  ) : (
                    <>
                      <div className="text-[11px] text-slate-400 mb-2 flex items-center gap-2">
                        <span>
                          {m.mode === 'local_fallback'
                            ? 'Local Calculation Mode'
                            : 'Gemini AI · Grounded in Live Ledger'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(m.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <FormattedAnswer content={m.content} />
                    </>
                  )}
                </div>

                {m.role === 'user' && (
                  <div className="h-8 w-8 rounded-lg bg-violet-500/20 border border-violet-400/30 flex items-center justify-center shrink-0 mt-1">
                    <User className="h-4 w-4 text-violet-300" />
                  </div>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
              </div>
              <div className="rounded-2xl bg-slate-900/90 border border-white/10 px-4 py-3 text-xs text-slate-300">
                Analyzing live financial metrics and generating response...
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 flex items-center justify-between gap-3">
              <p className="text-xs text-rose-200">{errorMsg}</p>
              {lastFailedQuestion && (
                <button
                  type="button"
                  onClick={() => void submitQuestion(lastFailedQuestion)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs text-rose-100 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Message Input Footer */}
        <div className="p-4 border-t border-white/10 bg-slate-950/60 rounded-b-2xl">
          <div className="flex items-end gap-3">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask e.g. 'What is my total monthly profit?' (Press Enter to send)"
              className="flex-1 resize-none rounded-xl bg-slate-900 border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="button"
              disabled={!input.trim() || sending}
              onClick={() => void submitQuestion(input)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

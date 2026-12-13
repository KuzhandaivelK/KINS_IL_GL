import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  X,
  Send,
  Sparkles,
  Trash2,
  Loader2,
  ArrowUpRight,
  Bot
} from 'lucide-react';
import {
  chatbotService,
  ChatbotPortalType,
  ChatbotMessageItem,
  ChatbotActionLink
} from '../services/chatbotService';

interface ChatbotWidgetProps {
  portal: ChatbotPortalType;
  onSelectTab?: (tabKey: string) => void;
}

function renderBoldText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx} className="px-1 py-0.5 rounded bg-slate-200/80 font-mono text-[11px]">{part.slice(1, -1)}</code>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const ChatbotWidget: React.FC<ChatbotWidgetProps> = ({ portal, onSelectTab }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatbotMessageItem[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [userRole, setUserRole] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [aiProvider, setAiProvider] = useState<'GEMINI_AI' | 'SMART_DB'>('SMART_DB');
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await chatbotService.getHistory(portal);
      setMessages(data.messages || []);
      setSuggestions(data.suggestions || []);
      setUserRole(data.userRole || '');
      setUserName(data.userName || '');
      setAiProvider(data.aiProvider || 'SMART_DB');
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to AI Assistant');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadHistory();
    }
  }, [open, portal]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setError(null);

    const tempUserMsg: ChatbotMessageItem = {
      MSG_ID: Date.now(),
      SENDER: 'USER',
      MESSAGE_TEXT: text,
      CREATED_ON: new Date().toISOString()
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setSending(true);

    try {
      const res = await chatbotService.sendMessage(portal, text);
      const botMsg: ChatbotMessageItem = {
        MSG_ID: res.messageId || Date.now() + 1,
        SENDER: 'ASSISTANT',
        MESSAGE_TEXT: res.reply,
        INTENT_CODE: res.intent,
        AI_MODE: res.aiMode,
        METADATA_JSON: {
          cards: res.cards,
          actions: res.actions,
          suggestions: res.suggestions
        },
        CREATED_ON: new Date().toISOString()
      };
      setMessages((prev) => [...prev, botMsg]);
      if (res.suggestions && res.suggestions.length > 0) {
        setSuggestions(res.suggestions);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to get response');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await chatbotService.clearHistory(portal);
      setMessages([]);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to clear chat');
    }
  };

  const handleActionClick = (act: ChatbotActionLink) => {
    if (act.path) {
      navigate(act.path);
      setOpen(false);
    } else if (act.tab && onSelectTab) {
      onSelectTab(act.tab);
      setOpen(false);
    }
  };

  const portalLabel =
    portal === 'CORE' ? 'Life Core AI' : portal === 'B2B' ? 'Partner AI' : 'Customer AI';

  return (
    <div className="print:hidden fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {/* Chat Drawer */}
      {open && (
        <div className="mb-3 w-[360px] sm:w-[410px] h-[540px] max-h-[80vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-indigo-600/90 text-white">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <span>KINSURE {portalLabel} Assistant</span>
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-200 text-[9px] font-bold uppercase">
                    {aiProvider === 'GEMINI_AI' ? 'AI' : 'Smart Live'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  {userName ? `${userName} • ${userRole}` : `${portal} Role-Scoped Assistant`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClear}
                title="Start New Conversation"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close Assistant"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Message Feed */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70">
            {loading ? (
              <div className="flex items-center justify-center h-full text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading assistant...
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-xs text-xs text-slate-700 leading-relaxed">
                  <div className="font-bold text-slate-900 mb-1 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    Welcome to KINSURE {portalLabel}
                  </div>
                  Ask me about your policies, proposals, due premiums, commissions, claims, or type any{' '}
                  <code className="px-1 py-0.5 rounded bg-slate-100 font-mono text-[11px]">POL-...</code> or{' '}
                  <code className="px-1 py-0.5 rounded bg-slate-100 font-mono text-[11px]">PRP-...</code> number.
                </div>

                {suggestions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Suggested for your role
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleSend(s)}
                          className="text-left px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-xs font-medium transition-colors shadow-2xs"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.SENDER === 'USER';
                const cards = m.METADATA_JSON?.cards || [];
                const actions = m.METADATA_JSON?.actions || [];
                return (
                  <div key={m.MSG_ID} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? 'bg-indigo-600 text-white rounded-br-sm'
                          : 'bg-white border border-slate-200 text-slate-700 rounded-bl-sm shadow-2xs'
                      }`}
                    >
                      {isUser ? m.MESSAGE_TEXT : renderBoldText(m.MESSAGE_TEXT)}
                    </div>

                    {/* Structured Data Cards */}
                    {!isUser && cards.length > 0 && (
                      <div className="mt-2 w-[92%] space-y-2">
                        {cards.map((card, cIdx) => (
                          <div key={cIdx} className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs text-xs">
                            <div className="font-bold text-slate-900">{card.title}</div>
                            {card.subtitle && <div className="text-[11px] text-slate-500 mb-1.5">{card.subtitle}</div>}
                            <div className="mt-1.5 divide-y divide-slate-100">
                              {card.items.map((it, iIdx) => (
                                <div key={iIdx} className="py-1 flex items-center justify-between gap-2 text-[11px]">
                                  <span className="text-slate-500">{it.label}</span>
                                  <span className="font-semibold text-slate-800 text-right font-mono">{it.value}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Action Navigation Chips */}
                    {!isUser && actions.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[92%]">
                        {actions.map((act, aIdx) => (
                          <button
                            key={aIdx}
                            type="button"
                            onClick={() => handleActionClick(act)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-semibold transition-colors"
                          >
                            <span>{act.label}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 px-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                <span>Checking live records...</span>
              </div>
            )}
            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {error}
              </div>
            )}
          </div>

          {/* Quick Chips Footer (when chat has messages) */}
          {messages.length > 0 && suggestions.length > 0 && (
            <div className="px-3 py-1.5 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto">
              {suggestions.slice(0, 3).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleSend(s)}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 text-[11px] font-medium transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything or enter POL- / PRP-..."
              className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 transition-colors"
              title="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-xl transition-all hover:scale-105 cursor-pointer"
        title={`Open KINSURE ${portalLabel} Assistant`}
      >
        {open ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
        <span className="text-xs font-bold tracking-wide">{open ? 'Close' : `${portalLabel}`}</span>
      </button>
    </div>
  );
};

export default ChatbotWidget;

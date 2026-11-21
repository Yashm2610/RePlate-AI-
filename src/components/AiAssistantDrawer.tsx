import React, { useState } from 'react';
import { 
  Sparkles, 
  Send, 
  MessageSquare, 
  Bot, 
  User, 
  ChevronRight, 
  ShieldCheck, 
  Clock, 
  HelpCircle,
  X,
  Minimize2,
  Maximize2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { queryRescueAssistant, AssistantResponse } from '../engine/aiAssistant';
import { FoodDonation } from '../types';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeDonation?: FoodDonation | null;
  onSelectDonation?: (donation: FoodDonation) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  responseMeta?: AssistantResponse;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  activeDonation,
  onSelectDonation
}) => {
  const { donations } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      sender: 'assistant',
      text: 'Hello! I am RePlate AI Assistant. I can analyze food urgency, match NGOs, explain priority scores, and track today\'s live rescue telemetry. What would you like to know?',
      timestamp: 'Just now'
    }
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  if (!isOpen) return null;

  const quickPrompts = [
    'Which donations require immediate pickup?',
    'Which NGO is best suited for this donation?',
    'Why is this donation marked critical?',
    'Which donations are at risk of being wasted?',
    'Summarize today\'s rescue activity.',
    'How can a donor improve the chances of food rescue?'
  ];

  const handleSend = (text: string) => {
    if (!text.trim() || isThinking) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInputQuery('');
    setIsThinking(true);

    setTimeout(() => {
      const response = queryRescueAssistant(text, donations, activeDonation || undefined);
      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        text: response.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        responseMeta: response
      };
      setMessages(prev => [...prev, botMsg]);
      setIsThinking(false);
    }, 400);
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[480px] bg-white border-l border-warm-200/80 shadow-elevated flex flex-col justify-between animate-in slide-in-from-right duration-300">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-warm-200 bg-forest-900 text-white flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-display font-bold text-base text-white">RePlate AI Assistant</h3>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                Data-Grounded
              </span>
            </div>
            <p className="text-[11px] text-forest-200">
              Deterministic & Live Platform Memory
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-xl hover:bg-forest-800 text-forest-200 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Mode Attribution Notice */}
      <div className="bg-warm-100/90 px-4 py-2 text-[11px] text-warm-700 border-b border-warm-200 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-forest-700" />
          <span>Engine: <strong>Deterministic Fallback Intelligence</strong></span>
        </div>
        <span className="text-forest-800 font-mono text-[10px] bg-white px-2 py-0.5 rounded border border-warm-300">
          No API Key Needed
        </span>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-warm-50/50">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-warm-500">
              {msg.sender === 'user' ? (
                <><span>You</span> • <span>{msg.timestamp}</span></>
              ) : (
                <><span>RePlate Engine</span> • <span>{msg.timestamp}</span></>
              )}
            </div>

            <div
              className={`rounded-2xl p-4 max-w-[92%] text-xs leading-relaxed shadow-sm ${
                msg.sender === 'user'
                  ? 'bg-forest-800 text-white rounded-br-none'
                  : 'bg-white border border-warm-200/90 text-forest-950 rounded-bl-none'
              }`}
            >
              <div className="whitespace-pre-line">{msg.text}</div>

              {/* Engine source transparency tag */}
              {msg.responseMeta && (
                <div className="mt-3 pt-2 border-t border-warm-100 text-[10px] text-warm-500 flex items-center justify-between">
                  <span>Engine: {msg.responseMeta.engineDetails}</span>
                </div>
              )}

              {/* Matched donations preview button */}
              {msg.responseMeta?.matchedDonations && msg.responseMeta.matchedDonations.length > 0 && onSelectDonation && (
                <div className="mt-3 pt-2 border-t border-warm-200/60 flex flex-wrap gap-1.5">
                  {msg.responseMeta.matchedDonations.map(d => (
                    <button
                      key={d.id}
                      onClick={() => {
                        onSelectDonation(d);
                        onClose();
                      }}
                      className="px-2.5 py-1 bg-forest-50 hover:bg-forest-100 text-forest-800 rounded-lg text-[11px] font-semibold border border-forest-200 flex items-center gap-1 transition-colors"
                    >
                      <span>Inspect {d.id}</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Suggested followups */}
            {msg.responseMeta?.suggestedFollowUp && (
              <div className="mt-2 flex flex-wrap gap-1 max-w-[92%]">
                {msg.responseMeta.suggestedFollowUp.map((fu, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(fu)}
                    className="text-[10px] bg-white hover:bg-forest-50 text-forest-800 font-medium px-2 py-1 rounded-md border border-warm-200 transition-colors shadow-2xs text-left"
                  >
                    ↳ {fu}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {isThinking && (
          <div className="flex items-center gap-2 p-3 bg-white rounded-2xl border border-warm-200 text-xs text-warm-600 w-fit">
            <span className="w-2 h-2 rounded-full bg-forest-700 animate-ping" />
            <span>Analyzing rescue data & running algorithm...</span>
          </div>
        )}
      </div>

      {/* Suggested Quick Prompts */}
      <div className="p-3 bg-white border-t border-warm-200 overflow-x-auto">
        <span className="text-[10px] font-semibold text-warm-500 uppercase tracking-wider block mb-1.5">
          Ask RePlate AI:
        </span>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {quickPrompts.slice(0, 3).map((prompt, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(prompt)}
              className="text-[11px] font-medium bg-warm-50 hover:bg-forest-50 hover:text-forest-900 text-warm-700 px-2.5 py-1 rounded-lg border border-warm-200 whitespace-nowrap transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend(inputQuery);
        }}
        className="p-3 sm:p-4 bg-white border-t border-warm-200/80 flex items-center gap-2"
      >
        <input
          type="text"
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          placeholder="Ask about urgent pickups, NGO matches, or safety..."
          className="flex-1 px-3.5 py-2.5 rounded-xl border border-warm-300 text-xs text-forest-950 placeholder:text-warm-400 focus:outline-none focus:border-forest-700 bg-warm-50/50"
        />
        <button
          type="submit"
          disabled={!inputQuery.trim() || isThinking}
          className="p-2.5 bg-forest-800 hover:bg-forest-900 disabled:opacity-50 text-white rounded-xl shadow-sm transition-transform active:scale-95"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};


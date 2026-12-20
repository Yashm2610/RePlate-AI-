import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, Send, X } from 'lucide-react';
import { askAssistant, SUGGESTED_QUESTIONS, type AssistantAnswer } from '../engine/aiAssistant';
import { Link } from '../router';
import { Spinner } from './ui';
import { cn } from '../utils';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  answer?: AssistantAnswer;
  error?: boolean;
}

export function AiAssistantDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const answer = await askAssistant(q);
      setMessages((m) => [...m, { role: 'assistant', text: answer.text, answer }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', text: err instanceof Error ? err.message : 'Could not load data.', error: true }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          role="dialog"
          aria-label="Operations assistant"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'tween', duration: 0.2 }}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-warm-200 bg-white shadow-overlay"
        >
          <div className="flex items-start justify-between gap-3 border-b border-warm-200 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold"><Bot className="h-4 w-4 text-forest-700" aria-hidden />Operations assistant</h2>
              <p className="mt-0.5 text-xs text-warm-700">Rule-based. Answers from live platform data; no language model is used.</p>
            </div>
            <button onClick={onClose} className="rounded-md p-1 hover:bg-warm-100" aria-label="Close assistant"><X className="h-5 w-5" /></button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4" aria-live="polite">
            {messages.length === 0 && (
              <div>
                <p className="text-sm text-warm-800">Ask about open donations, deadlines or NGO matches.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button key={q} onClick={() => ask(q)} className="rounded-full border border-warm-300 px-3 py-1.5 text-left text-xs font-medium hover:border-forest-600 hover:bg-forest-50">{q}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm', m.role === 'user' ? 'bg-forest-700 text-white' : m.error ? 'bg-red-50 text-red-900' : 'bg-warm-100 text-forest-950')}>
                  <p className="whitespace-pre-line">{m.text}</p>
                  {m.answer?.donations && m.answer.donations.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.answer.donations.map((d) => (
                        <Link key={d.id} to={`/app/donations/${d.id}`} onClick={onClose} className="rounded-md bg-white px-2 py-1 text-xs font-semibold text-forest-800 ring-1 ring-warm-200 hover:ring-forest-600">
                          Open {d.food_name.length > 24 ? `${d.food_name.slice(0, 24)}…` : d.food_name}
                        </Link>
                      ))}
                    </div>
                  )}
                  {m.answer?.followUps && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.answer.followUps.map((f) => (
                        <button key={f} onClick={() => ask(f)} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium ring-1 ring-warm-200 hover:ring-forest-600">{f}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && <Spinner label="Checking live data" />}
            <div ref={endRef} />
          </div>

          <form
            className="flex gap-2 border-t border-warm-200 p-4"
            onSubmit={(e: React.FormEvent) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <label htmlFor="assistant-input" className="sr-only">Ask the assistant</label>
            <input id="assistant-input" ref={inputRef} className="field-input" placeholder="e.g. What expires in 2 hours?" value={input} onChange={(e) => setInput(e.target.value)} maxLength={200} />
            <button type="submit" disabled={busy || !input.trim()} className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-forest-700 text-white disabled:opacity-50" aria-label="Send">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  HelpCircle,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { CLINIC_POLICY_FAQS } from '../../data/mockClinicData';
import { clinicApi } from '../../services/apiClient';
import { formatTime12h } from '../../utils/clinicHelpers';

const PATIENT_PROMPTS = [
  'What are the clinic timings?',
  'How can I book an appointment?',
  'How do I cancel an appointment?',
  'Which doctors are available?',
  'What departments are available?',
  'Show available appointments tomorrow',
];

export default function PatientHelpFAQ() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState([
    {
      id: 'p-init',
      role: 'assistant',
      title: 'MediFlow AI Patient Support',
      text: 'Ask me about Bengaluru clinic timings, booking steps, cancellation policies, available departments, or open IST slots tomorrow.',
      slots: [],
    },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);

  const handleAsk = async (overrideText) => {
    const text = (overrideText ?? input).trim();
    if (!text || typing) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
    if (!overrideText) setInput('');
    setTyping(true);

    try {
      const reply = await clinicApi.chatAssistant(text);
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', ...reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          title: 'Administrative FAQ',
          text: 'MediFlow AI Bengaluru Outpatient Center operates Mon–Fri 09:00 AM – 05:30 PM IST and Saturday 09:00 AM – 02:00 PM IST.',
        },
      ]);
    } finally {
      setTyping(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
              Patient Help &amp; Administrative FAQ
            </h2>
            <p className="text-xs text-[#64748B] flex items-center gap-1.5 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
              Operational &amp; Administrative Support Only – Non-Clinical System.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Grounded AI Chat */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card flex flex-col h-[500px] overflow-hidden">
          <div className="px-4 py-3 bg-[#F7FAFA] border-b border-[#E2E8F0] flex items-center gap-2 overflow-x-auto">
            {PATIENT_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleAsk(chip)}
                className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] hover:border-[#0D9488] text-xs font-medium text-[#172B3A]"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end gap-2">
                  <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-[#0D9488] text-white px-4 py-2.5 text-xs">
                    {m.text}
                  </div>
                  <div className="w-7 h-7 rounded-full bg-[#CCFBF1] text-[#115E59] flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5" />
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[#F7FAFA] border border-[#E2E8F0] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-xs font-bold text-[#172B3A]">{m.title}</p>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        Grounded in Clinic Data &amp; Approved Policy.
                      </span>
                    </div>
                    <p className="text-xs text-[#172B3A] leading-relaxed">{m.text}</p>
                    {m.slots && m.slots.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {m.slots.map((s) => (
                          <button
                            key={`${s.doctorId}-${s.time}`}
                            type="button"
                            onClick={() => navigate('/patient/book')}
                            className="px-2.5 py-1 rounded-lg bg-white border border-[#0D9488] text-[#0D9488] text-[11px] font-semibold tabular-nums"
                          >
                            {formatTime12h(s.time)} • {s.doctorName}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            className="p-3.5 border-t border-[#E2E8F0] bg-[#F7FAFA] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about timings, booking, or cancellation policy..."
              className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-white focus:outline-none focus:border-[#0D9488]"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              Ask
            </button>
          </form>
        </div>

        {/* Approved Clinic FAQ Cards */}
        <div className="lg:col-span-5 space-y-3">
          {CLINIC_POLICY_FAQS.map((faq) => (
            <div
              key={faq.id}
              className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
                {faq.category}
              </span>
              <h3 className="text-sm font-bold text-[#172B3A] mt-0.5">{faq.title}</h3>
              <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">{faq.answer}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

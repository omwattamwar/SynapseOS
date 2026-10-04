"use client";

import { useState } from "react";
import { Send, Loader2, Bot, User, CheckCircle, ArrowRight } from "lucide-react";
import Link from "next/link";
import { submitComplaint } from "@/app/dashboard/raise-complaint/actions"; // reuse existing submit action

export default function ConversationalReport() {
  const [messages, setMessages] = useState<any[]>([{
    role: "assistant", 
    content: "Hi! I'll help you file your complaint. What's the issue?"
  }]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [finalData, setFinalData] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    
    const newMessages = [...messages, { role: "user", content: input }];
    setMessages(newMessages);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/conversational-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages })
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error);

      setMessages([...newMessages, { role: "assistant", content: data.reply }]);
      if (data.isComplete && data.complaintData) {
        setIsComplete(true);
        setFinalData(data.complaintData);
      }
    } catch (e: any) {
      setMessages([...newMessages, { role: "assistant", content: `Error: ${e.message}`, isError: true }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append('category', finalData.category);
      formData.append('description', finalData.description);
      // We don't have building/room IDs perfectly mapped from string in chat, 
      // but we will append the location string to description, or let action handle it.
      formData.append('description', `Location: ${finalData.location}\n\n${finalData.description}`);
      formData.append('building_id', 'Unknown');
      formData.append('room_id', 'Unknown');
      // Pass the AI determined severity to the description as well for context
      formData.append('description', `Location: ${finalData.location}\nSeverity: ${finalData.severity}\n\n${finalData.description}`);

      const result = await submitComplaint(formData);
      if (result.error) throw new Error(result.error);
      setSuccess(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-slate-200 dark:border-slate-800 p-12 flex flex-col items-center text-center">
        <CheckCircle className="h-16 w-16 text-emerald-500 mb-6" />
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Complaint Submitted!</h2>
        <p className="text-slate-500 dark:text-slate-400 mb-8 max-w-md">Your issue has been logged successfully via AI assistant.</p>
        <div className="flex gap-4">
          <button onClick={() => window.location.reload()} className="px-6 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium rounded-lg transition-colors">
            Raise Another
          </button>
          <Link href="/dashboard" className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors flex items-center gap-2">
            Go to Dashboard <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col h-[600px]">
      <div className="flex-1 p-6 overflow-y-auto space-y-6 bg-slate-50 dark:bg-slate-950">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`flex max-w-[80%] gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
              <div className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center ${msg.role === 'user' ? 'bg-blue-100 text-blue-600' : 'bg-purple-100 text-purple-600'}`}>
                {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>
              <div className={`p-4 rounded-lg text-sm ${msg.role === 'user' ? 'bg-blue-600 text-white' : msg.isError ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-sm'}`}>
                {msg.content}
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="flex gap-3 flex-row">
              <div className="flex-shrink-0 h-8 w-8 rounded-full bg-purple-100 flex items-center justify-center">
                <Loader2 className="h-4 w-4 text-purple-600 animate-spin" />
              </div>
              <div className="p-4 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 text-sm shadow-sm">
                Thinking...
              </div>
            </div>
          </div>
        )}
        
        {isComplete && finalData && !isSubmitting && (
          <div className="mx-12 mt-4 bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/50 rounded-lg p-5 shadow-sm">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
              <CheckCircle className="h-5 w-5 text-emerald-500" /> Here's your complaint:
            </h4>
            <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300 mb-6">
              <p><strong className="text-slate-900 dark:text-white">Category:</strong> {finalData.category}</p>
              <p><strong className="text-slate-900 dark:text-white">Location:</strong> {finalData.location}</p>
              <p><strong className="text-slate-900 dark:text-white">Severity:</strong> {finalData.severity}</p>
              <p><strong className="text-slate-900 dark:text-white">Description:</strong> {finalData.description}</p>
            </div>
            {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
            <div className="flex gap-3">
              <button onClick={handleSubmit} className="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-2 rounded-md font-semibold transition-colors">
                Submit Complaint
              </button>
              <button onClick={() => setIsComplete(false)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md font-semibold transition-colors">
                Edit
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="relative flex items-center">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Type your message..."
            disabled={isComplete || isLoading || isSubmitting}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 pr-12 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isComplete || isLoading || isSubmitting}
            className="absolute right-2 p-2 rounded-md bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}


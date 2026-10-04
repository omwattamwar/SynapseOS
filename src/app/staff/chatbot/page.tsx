"use client";

import { useState } from "react";
import { Send, Loader2, Bot, User, MessageSquare } from "lucide-react";

type Message = {
  role: "user" | "ai";
  content: string;
  isError?: boolean;
};

export default function AdminChatbot() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const exampleQuestions = [
    "How many complaints this week?",
    "Which building has the most issues?",
    "Show me open SLA breaches.",
    "Which technician is busiest?",
    "What is the campus health score?"
  ];

  const handleSend = async (query: string) => {
    if (!query.trim()) return;
    
    const userMsg: Message = { role: "user", content: query };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query })
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        if (res.status === 429 || data.error?.includes('429') || data.error?.includes('RESOURCE_EXHAUSTED') || data.error?.includes('quota')) {
          setMessages(prev => [...prev, { 
            role: "ai", 
            content: "AI assistant is temporarily unavailable because the current AI quota has been reached. Core campus data and complaint management remain available." 
          }]);
          return;
        }
        throw new Error(data.error || "Failed to get a response");
      }
      
      setMessages(prev => [...prev, { role: "ai", content: data.answer }]);
    } catch (err: any) {
      if (err.message?.includes('429') || err.message?.includes('RESOURCE_EXHAUSTED') || err.message?.includes('quota')) {
        setMessages(prev => [...prev, { 
          role: "ai", 
          content: "AI assistant is temporarily unavailable because the current AI quota has been reached. Core campus data and complaint management remain available." 
        }]);
      } else {
        setMessages(prev => [...prev, { role: "ai", content: `Error: ${err.message}`, isError: true }]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto h-[calc(100vh-8rem)] flex flex-col">
      <div>
        <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
          AI Admin Chatbot
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Ask questions about campus infrastructure using natural language.
        </p>
      </div>

      <div className="flex-1 bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col md:flex-row">
        
        {/* Left Pane: History */}
        <div className="w-full md:w-1/3 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex flex-col">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            Conversation History
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.filter(m => m.role === 'user').length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500 text-center mt-4 italic">No history yet.</p>
            ) : (
              messages.filter(m => m.role === 'user').map((m, i) => (
                <div key={i} className="text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded shadow-sm text-slate-700 dark:text-slate-300 truncate">
                  {m.content}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Pane: Chat Window */}
        <div className="w-full md:w-2/3 flex flex-col h-[500px] md:h-auto">
          {/* Example Chips */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800/50 flex flex-wrap gap-2 overflow-x-auto">
            {exampleQuestions.map((q, i) => (
              <button 
                key={i}
                onClick={() => handleSend(q)}
                disabled={isLoading}
                className="whitespace-nowrap px-3 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/20 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-400 text-xs font-medium rounded-full transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 p-6 overflow-y-auto space-y-6">
            {messages.length === 0 && !isLoading && (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 space-y-4">
                <Bot className="h-12 w-12 text-slate-300 dark:text-slate-600" />
                <p>Hello! How can I help you manage the campus today?</p>
              </div>
            )}
            
            {messages.map((msg, idx) => (
              <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex max-w-[80%] gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center ${msg.role === 'user' ? 'bg-blue-100 text-blue-600' : 'bg-purple-100 text-purple-600 dark:bg-purple-900/50 dark:text-purple-400'}`}>
                    {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div className={`p-4 rounded-lg text-sm ${
                    msg.role === 'user' 
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      : msg.isError 
                        ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/50'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-sm'
                  }`}>
                    {msg.content.split('\n').map((line, i) => <p key={i} className="mb-1">{line}</p>)}
                  </div>
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex justify-start">
                <div className="flex gap-3 flex-row">
                  <div className="flex-shrink-0 h-8 w-8 rounded-full bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center">
                    <Loader2 className="h-4 w-4 text-purple-600 dark:text-purple-400 animate-spin" />
                  </div>
                  <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 text-sm shadow-sm flex items-center gap-2">
                    Thinking...
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
            <div className="relative flex items-center">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(input);
                  }
                }}
                placeholder="Ask a question..."
                className="w-full resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 pr-12 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                rows={1}
                disabled={isLoading}
              />
              <button
                onClick={() => handleSend(input)}
                disabled={!input.trim() || isLoading}
                className="absolute right-2 p-2 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


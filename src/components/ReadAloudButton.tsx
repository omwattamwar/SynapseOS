"use client";

import { useState, useEffect } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { speak, stopSpeaking, isTTSSupported } from "@/lib/tts";

export default function ReadAloudButton({ text, className = "" }: { text: string, className?: string }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported(isTTSSupported());
    return () => { stopSpeaking(); };
  }, []);

  const toggleSpeech = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
    } else {
      speak(text);
      setIsSpeaking(true);
      // We can't perfectly track when speech ends across browsers reliably without complex event listeners,
      // but we can set a timeout or just let the user toggle it off. Let's add an onend listener.
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      stopSpeaking(); // clear queue
      window.speechSynthesis.speak(utterance);
    }
  };

  if (!supported) return null;

  return (
    <button
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleSpeech(); }}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
        isSpeaking 
          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' 
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
      } ${className}`}
      title="Read Aloud"
    >
      {isSpeaking ? (
        <><VolumeX className="h-3.5 w-3.5" /> Stop</>
      ) : (
        <><Volume2 className="h-3.5 w-3.5" /> Read Aloud</>
      )}
    </button>
  );
}


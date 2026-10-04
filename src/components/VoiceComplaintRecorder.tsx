"use client"

import React, { useState, useEffect, useRef } from "react"
import { Mic, Square, Loader2, Info, AlertTriangle, Lightbulb, X } from "lucide-react"
import languagesData from "@/data/languages.json"
import ReadAloudButton from "@/components/ReadAloudButton"

export function VoiceComplaintRecorder({
  isOpen,
  onApply,
  onCancel,
  triggerRef
}: {
  isOpen: boolean
  onApply: (data: { category: string, description: string, severity: string, urgentKeywords: string[] }) => void
  onCancel: () => void
  triggerRef?: React.RefObject<HTMLButtonElement>
}) {
  const [isRecording, setIsRecording] = useState(false)
  const [transcript, setTranscript] = useState("")
  const [interimTranscript, setInterimTranscript] = useState("")
  const [selectedLanguage, setSelectedLanguage] = useState("en-IN")
  const [isProcessing, setIsProcessing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [aiAnalysis, setAiAnalysis] = useState<any | null>(null)
  const [isSupported, setIsSupported] = useState(true)
  
  const recognitionRef = useRef<any>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  
  const [usingFallback, setUsingFallback] = useState(false)
  const [mediaRecorderSupported, setMediaRecorderSupported] = useState(true)
  
  const modalRef = useRef<HTMLDivElement>(null)

  const uiStrings = (languagesData.ui_strings as any)[selectedLanguage] || (languagesData.ui_strings as any)["en-IN"]

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      setIsSupported(false)
      setUsingFallback(true)
    }
    if (!window.MediaRecorder) {
      setMediaRecorderSupported(false)
    }
  }, [])

  useEffect(() => {
    if (!isSupported || usingFallback) return
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = selectedLanguage

      recognition.onresult = (event: any) => {
        let final = ""
        let interim = ""
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript
          } else {
            interim += event.results[i][0].transcript
          }
        }
        setTranscript(prev => prev + final)
        setInterimTranscript(interim)
      }

      recognition.onerror = (event: any) => {
        if (event.error === 'not-allowed') {
          setErrorMessage(uiStrings.voice_permission_denied)
          stopRecording()
        } else if (event.error === 'network') {
          setErrorMessage("Network error. Check your connection.")
          setUsingFallback(true)
          stopRecording()
        } else {
          console.error("Speech recognition error", event.error)
          if (event.error !== 'no-speech') {
             setUsingFallback(true)
          }
        }
      }
      
      recognitionRef.current = recognition
    }
  }, [selectedLanguage, isSupported, usingFallback, uiStrings.voice_permission_denied])

  useEffect(() => {
    if (isOpen && modalRef.current) {
      modalRef.current.focus()
    } else if (!isOpen && triggerRef?.current) {
      triggerRef.current.focus()
    }
  }, [isOpen, triggerRef])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleCancel()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  const startRecording = async () => {
    setErrorMessage(null)
    setTranscript("")
    setInterimTranscript("")
    setAiAnalysis(null)
    audioChunksRef.current = []

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      if (usingFallback) {
        startMediaRecorder(stream)
      } else {
        if (recognitionRef.current) {
          recognitionRef.current.start()
          setIsRecording(true)
          
          recognitionRef.current.onend = () => {
             setIsRecording(false)
             processTranscript(transcript)
          }
        }
      }
    } catch (err: any) {
      console.error(err)
      setErrorMessage(uiStrings.voice_permission_denied)
    }
  }

  const startMediaRecorder = (stream: MediaStream) => {
    const mediaRecorder = new MediaRecorder(stream)
    mediaRecorderRef.current = mediaRecorder

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunksRef.current.push(e.data)
    }

    mediaRecorder.onstop = async () => {
      const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType })
      await processAudio(audioBlob)
    }

    mediaRecorder.start()
    setIsRecording(true)
  }

  const stopRecording = () => {
    setIsRecording(false)
    if (usingFallback) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop()
      }
    } else {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null
        recognitionRef.current.stop()
        processTranscript(transcript + " " + interimTranscript)
      }
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
  }

  const handleMicClick = () => {
    if (!isSupported && !mediaRecorderSupported) return
    if (isProcessing) return
    
    if (isRecording) {
      stopRecording()
    } else {
      startRecording()
    }
  }

  const processAudio = async (blob: Blob) => {
    setIsProcessing(true)
    setErrorMessage(null)
    try {
      const formData = new FormData()
      formData.append('audio', blob)
      
      const langData = languagesData.languages.find(l => l.code === selectedLanguage)
      formData.append('language', langData?.name || 'English')
      
      const res = await fetch('/api/transcribe-audio', {
        method: 'POST',
        body: formData
      })
      const data = await res.json()
      
      if (data.error) throw new Error(data.error)
      
      if (!data.transcript) {
         setErrorMessage("No speech detected. Please try again.")
         setIsProcessing(false)
         return
      }
      
      setTranscript(data.transcript)
      await processTranscript(data.transcript)
    } catch (err: any) {
      console.error(err)
      setErrorMessage(`Audio processing failed: ${err.message}. Check the terminal for details.`)
      setIsProcessing(false)
    }
  }

  const processTranscript = async (finalText: string) => {
    const text = finalText.trim()
    if (!text) {
      setErrorMessage("No speech detected. Please try again.")
      setIsProcessing(false)
      return
    }

    setIsProcessing(true)
    setErrorMessage(null)
    
    try {
      const langData = languagesData.languages.find(l => l.code === selectedLanguage)
      const res = await fetch('/api/analyze-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text, language: langData?.name || 'English' })
      })
      
      const data = await res.json()
      if (!res.ok) throw new Error(data.details || data.error || 'Unknown error')
      if (data.error) throw new Error(data.error)
      
      setAiAnalysis(data)
    } catch (err: any) {
      console.error(err)
      setErrorMessage(`AI analysis failed: ${err.message}. Check the terminal for details.`)
      // Allow proceeding with raw transcript
      setAiAnalysis({
        detectedCategory: 'Other',
        severity: 'MEDIUM',
        confidence: 0,
        reasoning: 'AI analysis failed. Raw transcript will be used as description.',
        normalizedDescription: text,
        urgentKeywords: []
      })
    } finally {
      setIsProcessing(false)
    }
  }

  const handleApply = () => {
    if (aiAnalysis && aiAnalysis.normalizedDescription) {
      onApply({
        category: aiAnalysis.detectedCategory,
        description: aiAnalysis.normalizedDescription,
        severity: aiAnalysis.severity,
        urgentKeywords: aiAnalysis.urgentKeywords || []
      })
      handleCancel()
    }
  }

  const handleClear = () => {
    setTranscript("")
    setInterimTranscript("")
    setAiAnalysis(null)
    setErrorMessage(null)
  }

  const handleCancel = () => {
    handleClear()
    if (isRecording) stopRecording()
    onCancel()
  }

  const micDisabled = (!isSupported && !mediaRecorderSupported)
  
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-0">
      <div 
        ref={modalRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden focus:outline-none outline-none animate-in fade-in zoom-in-95 duration-200 sm:slide-in-from-bottom-0 slide-in-from-bottom-10"
      >
        {/* HEADER */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Mic className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            {uiStrings.voice_button_idle}
          </h2>
          <button 
            onClick={handleCancel}
            className="p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 overflow-y-auto flex-1 flex flex-col">
          {/* Language Selector */}
          <div className="flex items-center justify-between mb-8">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {uiStrings.voice_language_label}
            </label>
            <select 
              value={selectedLanguage}
              onChange={(e) => {
                setSelectedLanguage(e.target.value)
                handleClear()
              }}
              disabled={isRecording || isProcessing}
              className="w-48 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-50 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {languagesData.languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="mb-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 p-3 rounded-lg flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm text-red-800 dark:text-red-200">{errorMessage}</p>
            </div>
          )}
          
          {micDisabled && !errorMessage && (
            <div className="mb-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 p-3 rounded-lg flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm text-red-800 dark:text-red-200">{uiStrings.voice_button_error}</p>
            </div>
          )}

          {/* Mic Button */}
          <div className="flex flex-col items-center mb-8">
            <div className="relative">
              {isRecording && (
                <div className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-25"></div>
              )}
              <button
                onClick={handleMicClick}
                disabled={micDisabled || isProcessing}
                aria-label="Start voice recording"
                className={`
                  relative z-10 flex h-20 w-20 items-center justify-center rounded-full transition-all duration-300 shadow-lg focus:outline-none focus:ring-4 focus:ring-blue-500/50
                  ${micDisabled ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed' : 
                    isRecording ? 'bg-red-500 hover:bg-red-600' : 
                    isProcessing ? 'bg-blue-400 cursor-wait' : 'bg-blue-600 hover:bg-blue-700 hover:scale-105'
                  }
                `}
              >
                {isProcessing ? (
                  <Loader2 className="h-8 w-8 text-white animate-spin" />
                ) : isRecording ? (
                  <Square className="h-8 w-8 text-white fill-current" />
                ) : (
                  <Mic className="h-8 w-8 text-white" />
                )}
              </button>
            </div>
            <p className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-400">
              {isRecording ? uiStrings.voice_button_recording : isProcessing ? uiStrings.voice_button_processing : "Tap to speak"}
            </p>
          </div>

          {/* Live Transcript Preview */}
          <div className="w-full">
            <div className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              Live transcript:
            </div>
            <div className="relative w-full min-h-[100px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 overflow-y-auto">
              {!transcript && !interimTranscript && !isRecording && (
                <p className="text-slate-400 dark:text-slate-500 italic">
                  {uiStrings.voice_transcript_empty}
                </p>
              )}
              <p className="text-slate-900 dark:text-slate-50 text-base leading-relaxed">
                {transcript}
                <span className="text-slate-500 dark:text-slate-400 italic ml-1">
                  {interimTranscript}
                </span>
              </p>
            </div>
          </div>

          {/* AI Analysis Preview */}
          {isProcessing && !transcript && (
             <div className="mt-6 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-lg p-4 flex items-center justify-center gap-3">
               <Loader2 className="h-5 w-5 text-blue-600 dark:text-blue-400 animate-spin" />
               <span className="text-sm font-medium text-blue-800 dark:text-blue-300">Analyzing your complaint...</span>
             </div>
          )}
          
          {aiAnalysis && (
            <div className="mt-6 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-lg p-5 animate-in fade-in zoom-in-95 duration-300">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  <h4 className="font-semibold text-slate-900 dark:text-slate-50">AI Detected:</h4>
                </div>
                <ReadAloudButton text={`Category: ${aiAnalysis.detectedCategory}. Severity: ${aiAnalysis.severity}. Reasoning: ${aiAnalysis.reasoning}`} />
              </div>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li><strong className="text-slate-900 dark:text-white">Category:</strong> {aiAnalysis.detectedCategory}</li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Severity:</strong> 
                  <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold
                    ${aiAnalysis.severity === 'CRITICAL' ? 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300' : 
                      aiAnalysis.severity === 'HIGH' ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300' : 
                      aiAnalysis.severity === 'MEDIUM' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300' : 
                      'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                    }`}
                  >
                    {aiAnalysis.severity}
                  </span>
                </li>
                <li><strong className="text-slate-900 dark:text-white">Reasoning:</strong> {aiAnalysis.reasoning}</li>
              </ul>
            </div>
          )}
        </div>

        {/* Action buttons row */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30 flex items-center justify-end gap-3">
          <button
            onClick={handleCancel}
            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            Cancel
          </button>
          <button
            onClick={handleClear}
            disabled={!transcript && !interimTranscript}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            Clear
          </button>
          <button
            onClick={handleApply}
            disabled={!aiAnalysis || !transcript}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 focus:ring-offset-white dark:focus:ring-offset-slate-900"
          >
            Apply to Form
          </button>
        </div>
      </div>
      
      {/* Live region for accessibility */}
      <div aria-live="polite" className="sr-only">
        {isRecording ? "Recording started" : isProcessing ? "Processing voice" : "Recording stopped"}
      </div>
    </div>
  )
}


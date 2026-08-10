'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * Minimal shape of the Web Speech API we rely on. It is not in TypeScript's DOM lib because
 * the spec is still non-standard, and it ships prefixed in most browsers.
 */
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function isDictationSupported() {
  return getRecognitionCtor() !== null;
}

/** Support cannot change during a page's life, so there is nothing to subscribe to. */
const subscribeNever = () => () => {};

interface UseDictationOptions {
  /** Called with each finalised chunk of speech, to be appended to the answer. */
  onTranscript: (text: string) => void;
}

/**
 * Optional speech-to-text for answering out loud.
 *
 * Browser support is uneven — this is Chromium-only in practice — so `supported` is exposed
 * and the UI hides the control entirely rather than offering a button that does nothing.
 * Typing remains the primary input path; dictation only ever appends to it.
 */
export function useDictation({ onTranscript }: UseDictationOptions) {
  // Browser capability is external state that never changes after load. `useSyncExternalStore`
  // reads it with a separate server snapshot, giving a stable `false` during SSR and the real
  // answer after hydration — no mismatch, and no state write during mount.
  const supported = useSyncExternalStore(subscribeNever, isDictationSupported, () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  });

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor || recognitionRef.current) return;

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) chunk += result[0].transcript;
      }
      if (chunk.trim()) onTranscriptRef.current(chunk.trim());
    };

    recognition.onerror = (event) => {
      setError(
        event.error === 'not-allowed'
          ? 'Microphone access was denied. You can still type your answer.'
          : 'Dictation stopped unexpectedly. You can still type your answer.'
      );
      recognitionRef.current = null;
      setListening(false);
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };

    setError(null);
    recognition.start();
    recognitionRef.current = recognition;
    setListening(true);
  }, []);

  // Never leave the microphone open if the component unmounts mid-session.
  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  const toggle = useCallback(() => {
    if (recognitionRef.current) stop();
    else start();
  }, [start, stop]);

  return { supported, listening, error, toggle, stop };
}

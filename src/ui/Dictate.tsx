'use client';

import { useEffect, useRef, useState } from 'react';

/** The part of the browser's speech recognition used here. It is not in TypeScript's own types. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type Maker = new () => Recognition;

const maker = (): Maker | undefined => {
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in your browser, or type the job title.',
  'service-not-allowed': 'This browser has speech typing turned off. Type the job title instead.',
  'audio-capture': 'No microphone found. Type the job title instead.',
  'no-speech': 'Nothing was heard. Try again, or type the job title.',
  network: 'This browser could not reach its speech service. Type the job title instead.',
};

/**
 * Says a job title into the field. The browser does the listening; nothing is
 * sent to IQ Gen. The visitor is told where the audio goes before the
 * microphone opens.
 */
export function Dictate({ onHeard }: { onHeard: (text: string) => void }) {
  const [able, setAble] = useState(false);
  const [step, setStep] = useState<'idle' | 'asking' | 'listening'>('idle');
  const [problem, setProblem] = useState('');
  const agreed = useRef(false);
  const ears = useRef<Recognition | null>(null);
  const go = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setAble(Boolean(maker()));
    return () => ears.current?.abort();
  }, []);
  useEffect(() => {
    if (step === 'asking') go.current?.focus();
  }, [step]);

  const listen = () => {
    const Ears = maker();
    if (!Ears) return;
    agreed.current = true;
    const r = new Ears();
    ears.current = r;
    r.lang = 'en';
    r.interimResults = true;
    r.onresult = (e) => onHeard(Array.from(e.results, (one) => one[0]?.transcript ?? '').join(' ').replace(/[.!?]+\s*$/, ''));
    r.onerror = (e) => {
      if (e.error !== 'aborted') setProblem(PROBLEMS[e.error] ?? 'Speech typing stopped. Type the job title instead.');
    };
    r.onend = () => setStep('idle');
    setProblem('');
    setStep('listening');
    try {
      r.start();
    } catch {
      setStep('idle');
    }
  };

  const press = () => {
    setProblem('');
    if (step === 'listening') ears.current?.stop();
    else if (step === 'asking') setStep('idle');
    else if (agreed.current) listen();
    else setStep('asking');
  };

  if (!able) return null;
  return (
    <>
      <button type="button" className="mic" data-live={step === 'listening' || undefined} aria-expanded={step === 'asking'} onClick={press}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.2a2.9 2.9 0 0 0-2.9 2.9v5.2a2.9 2.9 0 0 0 5.8 0V6.1A2.9 2.9 0 0 0 12 3.2ZM5.8 11.2a6.2 6.2 0 0 0 12.4 0M12 17.4v3.4" />
        </svg>
        {step === 'listening' ? 'Stop' : 'Say it'}
      </button>
      <div className="mic__note" role="status" data-open={step !== 'idle' || problem !== '' || undefined}>
        {step === 'asking' && (
          <>
            <p>Your browser does the listening, not IQ Gen. Chrome and some others send the sound to their own servers to turn it into text.</p>
            <button type="button" className="button" ref={go} onClick={listen}>
              Use the microphone
            </button>
            <button type="button" className="button button--quiet" onClick={() => setStep('idle')}>
              Cancel
            </button>
          </>
        )}
        {step === 'listening' && <p>Listening. Say a job title.</p>}
        {step === 'idle' && problem && <p>{problem}</p>}
      </div>
    </>
  );
}

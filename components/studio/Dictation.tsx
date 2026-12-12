"use client";

// Voice typing: tap the mic and talk; the words appear as you speak. Speech is
// captured in this tab and turned into text by Whisper running on this device
// (downloaded once, after consent, like the other local models). Audio is
// never uploaded, and no remote speech service is used.
//
// Live text: while you talk, the current phrase is re-transcribed every second
// or so and shown in place; after a pause it's fixed and a new phrase starts.
// Words go into the text being written (writing block or text box), otherwise
// into a new text box on the page.
import { useEffect, useRef, useState } from "react";
import { Download, Mic, Square, X } from "lucide-react";
import { useAiModels } from "@/components/ai/ModelGate";
import { downloadBytes } from "@/lib/ai/models";
import { formatBytes } from "@/lib/files";
import styles from "./studio.module.css";

const RATE = 16000;
/** A phrase ends after this much quiet, or at this length, so live updates stay quick. */
const PAUSE_S = 0.9;
const MAX_PHRASE_S = 20;
const MAX_SECONDS = 600;
const QUIET = 0.012;

/** Whisper language names; "auto" lets the model detect it. */
const LANGUAGES = [
  ["auto", "Auto"], ["english", "English"], ["hindi", "Hindi"], ["urdu", "Urdu"], ["bengali", "Bengali"],
  ["marathi", "Marathi"], ["tamil", "Tamil"], ["telugu", "Telugu"], ["spanish", "Spanish"], ["french", "French"],
  ["german", "German"], ["italian", "Italian"], ["portuguese", "Portuguese"], ["arabic", "Arabic"], ["chinese", "Chinese"], ["japanese", "Japanese"],
] as const;

const ERRORS: Record<string, string> = {
  NotAllowedError: "Microphone blocked. Allow it for this site (address bar icon), then tap the mic.",
  SecurityError: "Microphone blocked. Allow it for this site, then tap the mic.",
  NotFoundError: "No microphone found.",
  NotReadableError: "The microphone is busy in another app.",
};

/** Whisper marks silence and noise with bracketed tags; they aren't words. */
const clean = (t: string) => t.replace(/\[[^\]]*\]|\([^)]*\)|♪/g, " ").replace(/\s+/g, " ").trim();

/** Averages blocks of samples down to 16 kHz (input is the device rate). */
function downsample(chunks: Float32Array[], from: number): Float32Array {
  const len = chunks.reduce((n, c) => n + c.length, 0);
  const ratio = from / RATE;
  const out = new Float32Array(Math.floor(len / ratio));
  let ci = 0, ii = 0;
  for (let o = 0; o < out.length; o++) {
    const end = (o + 1) * ratio;
    let sum = 0, n = 0;
    for (let pos = o * ratio; pos < end; pos++, n++) {
      while (ci < chunks.length && ii >= chunks[ci].length) { ci++; ii = 0; }
      if (ci >= chunks.length) break;
      sum += chunks[ci][ii++];
    }
    out[o] = n ? sum / n : 0;
  }
  return out;
}

const rms = (a: Float32Array, from = 0) => {
  let s = 0;
  for (let i = from; i < a.length; i++) s += a[i] * a[i];
  return Math.sqrt(s / Math.max(1, a.length - from));
};

/** Where the words go: the text being written, or a new text box. */
interface Sink {
  /** Shows the phrase being spoken (replaced on each update). */
  live(text: string): void;
  /** Fixes the current phrase; the next one follows it. */
  fix(): void;
}

function fieldSink(field: HTMLTextAreaElement, fallback: () => Sink): Sink {
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  let before = field.value.slice(0, field.selectionStart);
  const after = field.value.slice(field.selectionEnd);
  let phrase = "";
  let other: Sink | null = null;
  const join = (b: string, t: string) => (t && b && !/\s$/.test(b) && !/^[.,!?;:]/.test(t) ? " " : "") + t;
  return {
    live(text) {
      if (other) return other.live(text);
      if (!field.isConnected) {
        // The writing block closed (its text was saved); carry on in a new text box.
        other = fallback();
        return other.live(text);
      }
      phrase = text;
      const value = before + join(before, text) + (text && after && !/^[\s.,!?;:]/.test(after) ? " " : "") + after;
      setValue.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      const pos = before.length + join(before, text).length;
      field.setSelectionRange(pos, pos);
    },
    fix() {
      if (other) return other.fix();
      before += join(before, phrase);
      phrase = "";
    },
  };
}

function boxSink(create: (t: string) => string, update: (id: string, t: string) => void): Sink {
  let id: string | null = null;
  let done = "";
  let phrase = "";
  const full = () => (done && phrase ? `${done} ${phrase}` : done || phrase);
  return {
    live(text) {
      phrase = text;
      if (!full()) return;
      if (id) update(id, full());
      else id = create(full());
    },
    fix() {
      done = full();
      phrase = "";
    },
  };
}

/** The voice typing pill, loaded on first use by voice.tsx. Words go into `field` while it's on screen. */
export function VoiceTyping({ field, onClose, onNewText, onUpdateText }: {
  field: HTMLTextAreaElement | null;
  onClose: () => void;
  onNewText: (text: string) => string;
  onUpdateText: (id: string, text: string) => void;
}) {
  return (
    <VoicePill
      sink={() => {
        const box = () => boxSink(onNewText, onUpdateText);
        return field?.isConnected ? fieldSink(field, box) : box();
      }}
      onClose={() => {
        onClose();
        if (field?.isConnected) field.focus();
      }}
    />
  );
}

function VoicePill({ sink, onClose }: { sink: () => Sink; onClose: () => void }) {
  const ai = useAiModels(["whisper"]);
  const [language, setLanguage] = useState<string>("auto");
  const [on, setOn] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [message, setMessage] = useState("");
  const run = useRef<{ stop: (keep: boolean) => Promise<void> } | null>(null);
  const autoStarted = useRef(false);
  const lang = useRef(language);
  useEffect(() => {
    lang.current = language;
  }, [language]);
  const { state, cached, start: load } = ai;
  const ready = state === "ready";

  // Already downloaded: load it from this browser (no network) without asking again.
  useEffect(() => {
    if (state === "consent" && cached) load();
  }, [state, cached, load]);

  // Closing or hiding the tab turns the microphone off at once.
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden" && run.current) void run.current.stop(false);
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      void run.current?.stop(false);
    };
  }, []);

  async function start() {
    setMessage("");
    const session = ai.session("whisper");
    if (!session || run.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage("This browser can't use a microphone here.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      setMessage(ERRORS[(e as DOMException)?.name] ?? "The microphone couldn't start.");
      return;
    }
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    // ScriptProcessor is deprecated but runs everywhere, with no extra module to host.
    const tap = ctx.createScriptProcessor(4096, 1, 1);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(tap);
    tap.connect(mute);
    mute.connect(ctx.destination);
    let phrase: Float32Array[] = [];
    let quietFor = 0;
    let heard = false;
    let dirty = false;
    tap.onaudioprocess = (e) => {
      const data = new Float32Array(e.inputBuffer.getChannelData(0));
      phrase.push(data);
      const loud = rms(data);
      setLevel(Math.min(1, loud * 12));
      quietFor = loud < QUIET ? quietFor + data.length / ctx.sampleRate : 0;
      if (loud >= QUIET) heard = true;
      dirty = true;
    };
    const out = sink();
    let busy: Promise<void> = Promise.resolve();
    let stopped = false;

    // Re-transcribes the phrase so far and shows it; after a pause, fixes it.
    const step = async (final: boolean) => {
      const chunks = phrase;
      const len = chunks.reduce((n, c) => n + c.length, 0) / ctx.sampleRate;
      const pause = quietFor >= PAUSE_S && len > PAUSE_S + 0.3;
      const ending = final || pause || len >= MAX_PHRASE_S;
      if (ending) {
        phrase = [];
        quietFor = 0;
      }
      dirty = false;
      if (heard && len > 0.4) {
        const samples = downsample(chunks, ctx.sampleRate);
        try {
          const text = clean(await session.transcribe(samples, lang.current === "auto" ? null : lang.current));
          out.live(text);
        } catch {
          setMessage("Couldn't turn that into text. Keep talking or try again.");
        }
      }
      if (ending) {
        out.fix();
        heard = false;
      }
    };
    const began = Date.now();
    const timer = window.setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) void stop(true);
    }, 250);
    const loop = window.setInterval(() => {
      if (stopped || !dirty) return;
      busy = busy.then(() => (stopped ? undefined : step(false)));
    }, 1100);

    const stop = async (keep: boolean) => {
      if (stopped) return;
      stopped = true;
      run.current = null;
      window.clearInterval(timer);
      window.clearInterval(loop);
      tap.onaudioprocess = null;
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      setOn(false);
      setLevel(0);
      if (keep) {
        setMessage("Finishing…");
        await busy;
        await step(true);
        setMessage("");
      }
    };
    run.current = { stop };
    setSeconds(0);
    setOn(true);
  }

  // The mic tap that opened this means "start talking": begin as soon as the model is ready.
  useEffect(() => {
    if (!ready || autoStarted.current) return;
    autoStarted.current = true;
    void start();
    // start() reads refs and stable setters only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Buttons don't take focus on press, so the cursor stays in the text you're writing.
  const keep = (e: React.PointerEvent) => e.preventDefault();
  // Closing mid-sentence still writes the last words before the model is released.
  const close = async () => {
    await run.current?.stop(true);
    onClose();
  };
  const size = formatBytes(downloadBytes("whisper", ai.device));
  const pct = ai.progress.total ? Math.round((ai.progress.loaded / ai.progress.total) * 100) : 0;

  return (
    <div className={styles.voice} role="region" aria-label="Voice typing" onKeyDown={(e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      void close();
    }}>
      {ready ? (
        <>
          <button
            type="button"
            className={styles.voiceMic}
            data-recording={on || undefined}
            onPointerDown={keep}
            onClick={() => (on ? void run.current?.stop(true) : void start())}
            aria-label={on ? "Stop voice typing" : "Start voice typing"}
            style={{ "--level": level } as React.CSSProperties}
          >
            {on ? <Square size={16} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          </button>
          <span className={styles.voiceStatus} role="status">
            {message || (on ? `Listening… ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Tap the mic to talk")}
          </span>
          <select className={styles.voiceLang} aria-label="Language" value={language} disabled={on} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </>
      ) : state === "downloading" || (state === "consent" && cached) || state === "checking" ? (
        <span className={styles.voiceStatus} role="status">
          {state === "downloading" && !cached ? `Downloading voice model… ${pct}%` : "Getting voice typing ready…"}
        </span>
      ) : (
        <>
          <span className={styles.voiceStatus}>
            {state === "error" ? "Download failed. " : ""}One-time {size} download. Works offline; your voice stays on this device.
          </span>
          <button type="button" className="btn btn-primary btn-sm" onPointerDown={keep} onClick={ai.start}>
            <Download size={15} aria-hidden="true" /> Download
          </button>
        </>
      )}
      <button type="button" className={styles.voiceClose} aria-label="Close voice typing" onPointerDown={keep} onClick={() => void close()}>
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

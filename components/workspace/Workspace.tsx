"use client";

import Link from "next/link";
import {
  ArrowDown, ArrowRight, ArrowUp, CircleAlert, CircleCheck, Download, Eye, FilePlus2, GripVertical,
  LoaderCircle, RotateCcw, ShieldCheck, Trash2, X,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { ERROR_MESSAGES, type ToolError } from "@/lib/errors";
import { formatBytes, plural } from "@/lib/files";
import { downloadBlob } from "@/lib/download";
import { handToStudio } from "@/lib/studio/handoff";
import { useRouter } from "next/navigation";
import type { StageInfo } from "@/lib/jobs";
import type { ToolDef } from "@/lib/catalog";
import type { ListItem } from "./useFileList";
import type { ResultFile } from "./useJob";
import styles from "./Workspace.module.css";

/* ------------------------------------------------------------------ Layout */

export function WorkspaceLayout({ main, side, busy }: { main: React.ReactNode; side: React.ReactNode; busy?: boolean }) {
  return (
    <div className={styles.layout} aria-busy={busy || undefined}>
      <div className={styles.main}>{main}</div>
      <aside className={styles.side} aria-label="Settings">
        {side}
      </aside>
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
  titleId,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  titleId?: string;
}) {
  return (
    <section className={`${styles.panel} ${className}`} aria-labelledby={title ? titleId : undefined}>
      {(title || action) && (
        <div className={styles.panelHead}>
          {title && (
            <h2 id={titleId} className={styles.panelTitle}>
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------------------------------------------------------------- Dropzone */

export interface DropzoneProps {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title: string;
  buttonLabel: string;
  hint: React.ReactNode;
  compact?: boolean;
  disabled?: boolean;
}

/** Native file input plus drag-and-drop. Files are read locally; never "uploaded". */
export function Dropzone({ accept, multiple, onFiles, title, buttonLabel, hint, compact, disabled }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const hintId = useId();
  const depth = useRef(0);

  const isFileDrag = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  return (
    <div
      className={`${styles.dropzone} ${compact ? styles.dropzoneCompact : ""}`}
      data-over={over || undefined}
      onDragEnter={(e) => {
        if (!isFileDrag(e) || disabled) return;
        e.preventDefault();
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => {
        if (!isFileDrag(e) || disabled) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(e) => {
        if (!isFileDrag(e)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        if (!isFileDrag(e) || disabled) return;
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}
    >
      {!compact && (
        <span className={styles.dropArt} aria-hidden="true">
          <DropArt />
        </span>
      )}
      <div className={styles.dropText}>
        <p className={styles.dropTitle}>{title}</p>
        <p id={hintId} className={styles.dropHint}>
          {hint}
        </p>
      </div>
      <button
        type="button"
        className={`btn ${compact ? "btn-secondary" : "btn-primary btn-lg"}`}
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        aria-describedby={hintId}
      >
        <FilePlus2 size={18} aria-hidden="true" />
        {buttonLabel}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

function DropArt() {
  return (
    <svg viewBox="0 0 120 88" fill="none" width="120" height="88">
      <path className={styles.daBack} d="M30 16h34l12 12v48H30z" transform="rotate(-8 53 46)" />
      <path className={styles.daPaper} d="M44 10h34l12 12v52H44z" />
      <path className={styles.daFold} d="M78 10v12h12z" />
      <rect className={styles.daTag} x="50" y="18" width="18" height="8" rx="2" />
      <rect className={styles.daLine} x="50" y="34" width="32" height="3" rx="1.5" />
      <rect className={styles.daLine} x="50" y="42" width="26" height="3" rx="1.5" />
      <rect className={styles.daLine} x="50" y="50" width="30" height="3" rx="1.5" />
      <circle className={styles.daBadge} cx="88" cy="66" r="14" />
      <path className={styles.daPlus} d="M88 59v14M81 66h14" />
    </svg>
  );
}

/* ---------------------------------------------------------------- File rows */

export function FileList({
  items,
  onMove,
  onMoveTo,
  onRemove,
  disabled,
  renderExtra,
  reorderable = true,
}: {
  items: ListItem[];
  onMove?: (id: string, delta: number) => void;
  onMoveTo?: (id: string, index: number) => void;
  onRemove: (id: string) => void;
  disabled?: boolean;
  renderExtra?: (item: ListItem, index: number) => React.ReactNode;
  reorderable?: boolean;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const canReorder = reorderable && items.length > 1 && !!onMove;

  return (
    <ol className={styles.fileList}>
      {items.map((it, i) => (
        <li
          key={it.id}
          className={styles.fileRow}
          data-status={it.status}
          data-dragging={dragId === it.id || undefined}
          data-over={overIndex === i && dragId !== it.id ? (i > items.findIndex((x) => x.id === dragId) ? "after" : "before") : undefined}
          draggable={canReorder && !disabled}
          onDragStart={(e) => {
            if (!canReorder) return;
            e.dataTransfer.setData("application/x-playpdf-row", it.id);
            e.dataTransfer.effectAllowed = "move";
            setDragId(it.id);
          }}
          onDragOver={(e) => {
            if (!dragId) return;
            e.preventDefault();
            setOverIndex(i);
          }}
          onDrop={(e) => {
            if (!dragId) return;
            e.preventDefault();
            onMoveTo?.(dragId, i);
            setDragId(null);
            setOverIndex(null);
          }}
          onDragEnd={() => {
            setDragId(null);
            setOverIndex(null);
          }}
        >
          {canReorder && (
            <span className={styles.grip} aria-hidden="true">
              <GripVertical size={16} />
            </span>
          )}
          <span className={styles.thumb} aria-hidden="true">
            {it.thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={it.thumb} alt="" />
            ) : it.status === "reading" ? (
              <span className={styles.thumbSkeleton} />
            ) : (
              <span className={styles.thumbBlank} />
            )}
          </span>
          <div className={styles.fileInfo}>
            <p className={styles.fileName} title={it.file.name}>
              {it.file.name}
            </p>
            <p className={styles.fileMeta}>
              {it.status === "reading" && "Reading…"}
              {it.status === "ready" && (
                <span className="num">
                  {it.pageCount !== undefined ? `${plural(it.pageCount, "page")} · ` : ""}
                  {it.dims ? `${it.dims} · ` : ""}
                  {formatBytes(it.file.size)}
                </span>
              )}
              {it.status === "error" && (
                <span className={styles.fileError}>
                  <CircleAlert size={14} aria-hidden="true" /> {it.error}
                </span>
              )}
            </p>
            {renderExtra?.(it, i)}
          </div>
          <div className={styles.rowActions}>
            {canReorder && (
              <>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => onMove?.(it.id, -1)}
                  disabled={disabled || i === 0}
                  aria-label={`Move ${it.file.name} up`}
                  title="Move up"
                >
                  <ArrowUp size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => onMove?.(it.id, 1)}
                  disabled={disabled || i === items.length - 1}
                  aria-label={`Move ${it.file.name} down`}
                  title="Move down"
                >
                  <ArrowDown size={18} aria-hidden="true" />
                </button>
              </>
            )}
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => onRemove(it.id)}
              disabled={disabled}
              aria-label={`Remove ${it.file.name}`}
              title="Remove"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------ Run & status */

export function Stats({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className={styles.stats}>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd className="num">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PrivacyNote({ children }: { children?: React.ReactNode }) {
  return (
    <div className="note note-privacy">
      <ShieldCheck size={18} aria-hidden="true" />
      <div>
        <strong>Your files stay on this device.</strong>
        <div className={styles.noteSub}>{children ?? "Nothing is uploaded for processing."}</div>
      </div>
    </div>
  );
}

export function RunButton({
  label,
  onClick,
  disabledReason,
  hint,
}: {
  label: string;
  onClick: () => void;
  disabledReason?: string | null;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className={styles.run}>
      <button
        type="button"
        className="btn btn-primary btn-lg btn-block"
        onClick={() => {
          if (!disabledReason) onClick();
        }}
        aria-disabled={disabledReason ? true : undefined}
        aria-describedby={id}
      >
        {label} <ArrowRight size={18} aria-hidden="true" />
      </button>
      <p id={id} className={styles.runHint} data-blocked={disabledReason ? true : undefined}>
        {disabledReason ?? hint}
      </p>
    </div>
  );
}

export function ProgressPanel({ stage, onCancel, title }: { stage: StageInfo | null; onCancel: () => void; title: string }) {
  const determinate = stage?.total !== undefined && stage.total > 0 && stage.completed !== undefined;
  const pct = determinate ? Math.round((stage!.completed! / stage!.total!) * 100) : undefined;
  return (
    <div className={styles.progress}>
      <div className={styles.progressHead}>
        <LoaderCircle className={styles.spin} size={22} aria-hidden="true" />
        <div>
          <p className={styles.progressTitle}>{title}</p>
          <p className={styles.progressStage} role="status" aria-live="polite">
            {stage?.label ?? "Working"}
            {determinate && <span className="num"> · {pct}%</span>}
          </p>
        </div>
      </div>
      <div
        className={styles.bar}
        role="progressbar"
        aria-label={title}
        aria-valuemin={determinate ? 0 : undefined}
        aria-valuemax={determinate ? 100 : undefined}
        aria-valuenow={pct}
        data-indeterminate={!determinate || undefined}
      >
        <span style={determinate ? { width: `${pct}%` } : undefined} />
      </div>
      <button type="button" className="btn btn-secondary btn-block" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

export function ErrorPanel({ error, onRetry, onDismiss }: { error: ToolError; onRetry?: () => void; onDismiss: () => void }) {
  const msg = ERROR_MESSAGES[error.code];
  return (
    <div className={styles.errorBox} role="alert">
      <CircleAlert size={22} aria-hidden="true" />
      <div className={styles.errorBody}>
        <p className={styles.errorTitle}>{msg.title}</p>
        <p>{error.detail ?? msg.body}</p>
        <div className={styles.errorActions}>
          {onRetry && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>
              <RotateCcw size={16} aria-hidden="true" /> Try again
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onDismiss}>
            Back to settings
          </button>
        </div>
      </div>
    </div>
  );
}

export function ResultPanel({
  results,
  title,
  onReset,
  onBack,
  related,
  zipName,
  warnings = [],
  note,
}: {
  results: ResultFile[];
  title: string;
  onReset: () => void;
  onBack?: () => void;
  related: ToolDef[];
  zipName?: string;
  warnings?: string[];
  note?: React.ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);
  const total = results.reduce((s, r) => s + r.size, 0);

  async function downloadZip() {
    if (!zipName) return;
    setZipping(true);
    setZipError(null);
    try {
      const { runPdfJob } = await import("@/lib/jobs");
      const buffers = await Promise.all(results.map((r) => r.blob.arrayBuffer()));
      const [zip] = await runPdfJob("zip", buffers, { names: results.map((r) => r.name) });
      downloadBlob(new Blob([zip.bytes], { type: "application/zip" }), zipName);
    } catch {
      setZipError("The ZIP couldn't be created. Download the files individually instead.");
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className={styles.result}>
      <div className={styles.resultHead}>
        <span className={styles.resultIcon} aria-hidden="true">
          <CircleCheck size={22} />
        </span>
        <div>
          <h2 ref={headingRef} tabIndex={-1} className={styles.resultTitle} id="result-title">
            {title}
          </h2>
          <p className={styles.resultSub} role="status">
            {results.length === 0
              ? "Analysed on this device. Nothing was uploaded."
              : results.length === 1
                ? "Checked and ready to save. It was created on this device."
                : `${results.length} files, ${formatBytes(total)} in total. Created on this device.`}
          </p>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="note note-warning">
          <CircleAlert size={18} aria-hidden="true" />
          <div>
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {results.length > 0 && <ul className={styles.outputs}>
        {results.map((r) => (
          <li key={r.url} className={styles.output}>
            <span className={styles.outThumb} aria-hidden="true">
              {r.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.thumb} alt="" />
              ) : (
                <span className={styles.thumbBlank} />
              )}
            </span>
            <div className={styles.fileInfo}>
              <p className={styles.fileName} title={r.name}>
                {r.name}
              </p>
              <p className={`${styles.fileMeta} num`}>
                {r.pages !== undefined ? `${plural(r.pages, "page")} · ` : ""}
                {formatBytes(r.size)}
              </p>
              {r.facts?.map((f) => (
                <p key={f} className={styles.fact}>
                  {f}
                </p>
              ))}
            </div>
            <div className={styles.outActions}>
              {r.mime === "application/pdf" || r.mime.startsWith("image/") || r.mime.startsWith("text/") ? (
                <a className="btn btn-quiet btn-sm" href={r.url} target="_blank" rel="noopener noreferrer">
                  <Eye size={16} aria-hidden="true" /> Preview<span className="visually-hidden"> {r.name} in a new tab</span>
                </a>
              ) : null}
              {r.mime === "application/pdf" && (
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => {
                    handToStudio(new File([r.blob], r.name, { type: "application/pdf" }));
                    router.push("/studio/");
                  }}
                >
                  Edit in Studio<span className="visually-hidden"> {r.name}</span>
                </button>
              )}
              <button
                type="button"
                className={`btn ${results.length === 1 ? "btn-primary" : "btn-secondary"} btn-sm`}
                onClick={() => downloadBlob(r.blob, r.name)}
              >
                <Download size={16} aria-hidden="true" /> Download<span className="visually-hidden"> {r.name}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>}

      {zipName && results.length > 1 && (
        <div className={styles.zipRow}>
          <button type="button" className="btn btn-primary" onClick={downloadZip} disabled={zipping}>
            <Download size={18} aria-hidden="true" /> {zipping ? "Preparing ZIP…" : `Download all as ZIP`}
          </button>
          {zipError && <p className="field-error">{zipError}</p>}
        </div>
      )}

      {note && <div className={styles.resultNote}>{note}</div>}

      <div className={styles.resultActions}>
        {onBack && (
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            Change settings
          </button>
        )}
        <button type="button" className="btn btn-quiet" onClick={onReset}>
          <Trash2 size={16} aria-hidden="true" /> Clear and start over
        </button>
      </div>
      <p className={styles.clearNote}>
        Clearing releases files and results from this page&apos;s memory. It can&apos;t erase copies your browser or
        operating system may keep, such as downloads.
      </p>

      {related.length > 0 && (
        <nav className={styles.next} aria-label="Related tools">
          <p className={styles.nextTitle}>Continue with</p>
          <ul>
            {related.map((t) => (
              <li key={t.slug}>
                <Link href={`/${t.slug}/`} className="text-link">
                  {t.name} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

export function Announcer({ message }: { message: string }) {
  return (
    <div className="visually-hidden" role="status" aria-live="polite">
      {message}
    </div>
  );
}

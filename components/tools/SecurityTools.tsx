"use client";

// Protect PDF and Unlock PDF, both through QPDF (WebAssembly) in a worker.
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { sanitizeFilename } from "@/lib/files";
import { runQpdfJob } from "@/lib/jobs";
import { ToolError } from "@/lib/errors";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { FilenameField } from "@/components/workspace/FilenameField";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hint,
  error,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className={styles.pwWrap}>
        <input
          id={id}
          type={show ? "text" : "password"}
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          spellCheck={false}
          autoCapitalize="off"
          maxLength={127}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-msg`}
        />
        <button
          type="button"
          className={`icon-btn icon-btn-sm ${styles.pwToggle}`}
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          disabled={disabled}
        >
          {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      <p id={`${id}-msg`} className={error ? "field-error" : "field-hint"}>
        {error ?? hint ?? " "}
      </p>
    </div>
  );
}

function strength(pw: string): string {
  if (!pw) return "Use at least 8 characters; longer passphrases are stronger.";
  if (pw.length < 8) return "Short: easy to guess. Use at least 8 characters.";
  if (pw.length < 12) return "Reasonable. A longer passphrase would be stronger.";
  return "Strong length.";
}

export function ProtectTool({ related }: ToolProps) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [limit, setLimit] = useState(false);
  const [owner, setOwner] = useState("");
  const [perms, setPerms] = useState({ print: true, copy: false, edit: false });
  const [name, setName] = useState<string | null>(null);
  const ids = { pw: useId(), confirm: useId(), owner: useId() };
  const value = (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-protected` : "protected");
  const onFileChange = useCallback(() => setName(null), []);

  const mismatch = confirm && pw !== confirm ? "The passwords don't match." : null;
  const ownerError = limit && owner && owner === pw ? "Use a different password from the one that opens the file." : null;

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Password"
      runLabel="Protect PDF"
      progressTitle="Protecting your PDF"
      resultTitle="Your protected PDF is ready"
      resultNote="Keep the password somewhere safe. Without it the file can't be opened, and PlayPDF can't recover it."
      dropTitle="Choose the PDF to protect"
      onFileChange={onFileChange}
      privacyText="Your password stays in this tab's memory and is cleared after use."
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <PasswordField id={ids.pw} label="Password to open the PDF" value={pw} onChange={setPw} autoComplete="new-password" hint={strength(pw)} disabled={busy} />
            <PasswordField id={ids.confirm} label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" error={mismatch} disabled={busy} />
            <details className={styles.advanced} open={limit}>
              <summary
                onClick={(e) => {
                  e.preventDefault();
                  setLimit((l) => !l);
                }}
              >
                Limit printing, copying and editing
              </summary>
              <div className={styles.advancedBody}>
                <p className="field-hint">
                  Permissions are honoured by most PDF readers but aren&apos;t enforced by encryption; treat them as a
                  request, not a guarantee.
                </p>
                <label className="check">
                  <input type="checkbox" checked={perms.print} disabled={busy} onChange={(e) => setPerms({ ...perms, print: e.target.checked })} />
                  Allow printing
                </label>
                <label className="check">
                  <input type="checkbox" checked={perms.copy} disabled={busy} onChange={(e) => setPerms({ ...perms, copy: e.target.checked })} />
                  Allow copying text and images
                </label>
                <label className="check">
                  <input type="checkbox" checked={perms.edit} disabled={busy} onChange={(e) => setPerms({ ...perms, edit: e.target.checked })} />
                  Allow editing
                </label>
                <PasswordField
                  id={ids.owner}
                  label="Permissions password"
                  value={owner}
                  onChange={setOwner}
                  autoComplete="new-password"
                  hint="Needed to change these permissions later. Must differ from the open password."
                  error={ownerError}
                  disabled={busy}
                />
              </div>
            </details>
            <p className="note note-warning">
              <KeyRound size={18} aria-hidden="true" />
              If you forget the password, the PDF can&apos;t be opened. PlayPDF doesn&apos;t keep a copy.
            </p>
            <FilenameField value={value(ctx)} onChange={setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => {
        if (!pw) return "Enter a password.";
        if (pw.length < 4) return "Use at least 4 characters.";
        if (pw !== confirm) return confirm ? "The passwords don't match." : "Confirm the password.";
        if (limit && !owner) return "Enter a permissions password, or turn off the limits.";
        if (ownerError) return ownerError;
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const password = pw;
        const opts = {
          userPassword: password,
          ownerPassword: limit ? owner : password,
          allowPrinting: limit ? perms.print : true,
          allowCopying: limit ? perms.copy : true,
          allowEditing: limit ? perms.edit : true,
        };
        try {
          const bytes = await ctx.file.arrayBuffer();
          throwIfAborted(signal);
          const out = await runQpdfJob("encrypt", bytes, opts, { signal, onStage: stage });
          stage({ label: "Checking that the password is required" });
          const { verifyPasswordProtected } = await import("@/lib/pdfjs");
          await verifyPasswordProtected(out.bytes, password, ctx.pageCount);
          const blob = new Blob([out.bytes], { type: "application/pdf" });
          return {
            results: [
              {
                name: sanitizeFilename(value(ctx), "protected", "pdf"),
                mime: "application/pdf",
                blob,
                url: URL.createObjectURL(blob),
                size: blob.size,
                pages: ctx.pageCount,
                facts: ["Encrypted with AES-256", "Verified: opens only with the password"],
              },
            ],
          };
        } finally {
          setPw("");
          setConfirm("");
          setOwner("");
        }
      }}
    />
  );
}

type LockState = "checking" | "password" | "restricted" | "none" | "unreadable";

export function UnlockTool({ related }: ToolProps) {
  const [pw, setPw] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [lock, setLock] = useState<LockState>("checking");
  const [name, setName] = useState<string | null>(null);
  const pwId = useId();
  const value = (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-unlocked` : "unlocked");

  useEffect(() => {
    if (!file) return;
    let live = true;
    (async () => {
      try {
        const buf = await file.arrayBuffer();
        const { needsPassword } = await import("@/lib/pdfjs");
        if (await needsPassword(buf)) {
          if (live) setLock("password");
          return;
        }
        const out = await runQpdfJob("inspect", buf, {});
        const info = JSON.parse(new TextDecoder().decode(out.bytes)) as { encrypted: boolean };
        if (live) setLock(info.encrypted ? "restricted" : "none");
      } catch {
        if (live) setLock("unreadable");
      }
    })();
    return () => {
      live = false;
    };
  }, [file]);

  return (
    <SinglePdfTool
      related={related}
      preview={false}
      settingsTitle="Unlock"
      runLabel="Remove password"
      progressTitle="Unlocking your PDF"
      resultTitle="Your unlocked PDF is ready"
      resultNote="The new copy has no password or permission limits. Store it as carefully as the original."
      dropTitle="Choose the password-protected PDF"
      privacyText="Your password stays in this tab's memory and is cleared after use."
      onFileChange={useCallback(() => {
        setName(null);
        setAllowed(false);
        setPw("");
        setLock("checking");
      }, [])}
      onFile={setFile}
      main={() => {
        return (
          <p className={`note ${lock === "none" || lock === "unreadable" ? "note-warning" : "note-neutral"}`} role="status">
            {lock === "checking" && "Checking how this PDF is protected…"}
            {lock === "password" && "This PDF needs a password to open."}
            {lock === "restricted" && "This PDF opens without a password but has permission limits. They can be removed without a password."}
            {lock === "none" && "This PDF isn't password-protected, so there's nothing to unlock."}
            {lock === "unreadable" && "This file couldn't be read as a PDF."}
          </p>
        );
      }}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            {lock === "password" && (
              <PasswordField id={pwId} label="Current password" value={pw} onChange={setPw} autoComplete="current-password" disabled={busy} />
            )}
            <label className="check">
              <input type="checkbox" checked={allowed} disabled={busy} onChange={(e) => setAllowed(e.target.checked)} />
              I own this document or have permission to remove its protection.
            </label>
            <FilenameField value={value(ctx)} onChange={setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => {
        if (lock === "checking") return "Checking the file…";
        if (lock === "none") return "This PDF isn't protected.";
        if (lock === "unreadable") return "Choose a different PDF.";
        if (lock === "password" && !pw) return "Enter the current password.";
        if (!allowed) return "Confirm that you're allowed to remove the protection.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const password = lock === "password" ? pw : "";
        try {
          const bytes = await ctx.file.arrayBuffer();
          throwIfAborted(signal);
          const out = await runQpdfJob("decrypt", bytes, { password }, { signal, onStage: stage });
          stage({ label: "Checking the result" });
          const result = await finalizePdf(out, sanitizeFilename(value(ctx), "unlocked", "pdf"));
          result.facts = ["Verified: opens without a password"];
          return { results: [result] };
        } catch (e) {
          if (e instanceof ToolError && e.code === "BAD_PASSWORD") throw new ToolError("BAD_PASSWORD", "That password didn't open the file. Check it and try again.");
          throw e;
        } finally {
          setPw("");
        }
      }}
    />
  );
}

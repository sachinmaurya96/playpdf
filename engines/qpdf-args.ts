// Builds QPDF argument lists from typed options. No user text is ever placed in
// an argument position where QPDF could read it as an option or @file.
import { ToolError } from "@/lib/errors";

export interface EncryptOptions {
  userPassword: string;
  /** Owner password; defaults to the user password when empty. */
  ownerPassword?: string;
  allowPrinting: boolean;
  allowCopying: boolean;
  allowEditing: boolean;
}

const MAX_PASSWORD = 127;

export function checkPassword(pw: string) {
  if (!pw) throw new ToolError("VALIDATION_FAILED", "Enter a password.");
  if (pw.length > MAX_PASSWORD) throw new ToolError("VALIDATION_FAILED", `Use ${MAX_PASSWORD} characters or fewer.`);
  if (/[\u0000-\u001f]/.test(pw)) throw new ToolError("VALIDATION_FAILED", "Passwords can't contain control characters.");
}

export function encryptArgs(input: string, output: string, o: EncryptOptions): string[] {
  checkPassword(o.userPassword);
  const owner = o.ownerPassword || o.userPassword;
  checkPassword(owner);
  return [
    "--encrypt",
    `--user-password=${o.userPassword}`,
    `--owner-password=${owner}`,
    "--bits=256",
    `--print=${o.allowPrinting ? "full" : "none"}`,
    `--modify=${o.allowEditing ? "all" : "none"}`,
    `--extract=${o.allowCopying ? "y" : "n"}`,
    "--",
    input,
    output,
  ];
}

export function decryptArgs(input: string, output: string, password: string): string[] {
  checkPassword(password);
  return [`--password=${password}`, "--decrypt", input, output];
}

export function optimizeArgs(input: string, output: string, o: { images: boolean; jpegQuality: number }): string[] {
  const args = ["--object-streams=generate", "--compress-streams=y", "--recompress-flate", "--compression-level=9", "--remove-unreferenced-resources=yes"];
  if (o.images) {
    const q = Math.round(Math.min(95, Math.max(30, o.jpegQuality)));
    args.push("--optimize-images", `--jpeg-quality=${q}`, "--oi-min-area=16384");
  }
  return [...args, input, output];
}

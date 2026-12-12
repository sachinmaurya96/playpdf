// Hands a file from a tool page to Studio during the same browser session
// (client-side navigation keeps this module in memory). Never persisted.
let pending: File | null = null;

export function handToStudio(file: File) {
  pending = file;
}

export function takeHandoff(): File | null {
  const f = pending;
  pending = null;
  return f;
}

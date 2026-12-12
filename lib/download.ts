// Local, user-initiated downloads from in-memory results.

export function triggerDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  // Safari needs the URL to stay valid briefly after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

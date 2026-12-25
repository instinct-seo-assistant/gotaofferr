/**
 * Download a PDF that was built in the browser.
 *
 * jsPDF's own save() delegates to FileSaver, which in several browsers (and in
 * in-app browsers on phones) opens a blank tab or revokes the blob URL before
 * the download starts. That is why "Resume PDF" looked dead. Building the blob
 * here, clicking a real anchor and revoking the URL a minute later works
 * everywhere, and a size check means an empty document reports an error instead
 * of silently doing nothing.
 */
type PdfDoc = { output: (type: "blob") => Blob };

export function pdfBlob(doc: PdfDoc): Blob {
  const blob = doc.output("blob");
  if (!blob || blob.size < 100) throw new Error("The PDF came out empty. Please try again.");
  return blob;
}

export function savePdf(doc: PdfDoc, filename: string): void {
  const blob = pdfBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Keep the object URL alive long enough for the browser to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

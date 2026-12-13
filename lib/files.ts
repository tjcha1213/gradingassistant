export const ACCEPT = ".pdf,.docx,.txt,.md";
export async function extractFile(file: File): Promise<string> {
  if (file.size > 10 * 1024 * 1024)
    throw new Error("File exceeds the 10 MB limit.");
  const ext = file.name.split(".").pop()?.toLowerCase();
  let text = "";
  if (ext === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const task = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 40)
        throw new Error(
          "PDF exceeds 40 pages. Split it into shorter submissions.",
        );
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(
          content.items
            .map((item) =>
              "str" in item
                ? item.str + ("hasEOL" in item && item.hasEOL ? "\n" : " ")
                : "",
            )
            .join(""),
        );
      }
      text = pages.join("\n\n");
    } finally {
      await task.destroy();
    }
  } else if (ext === "docx") {
    const mammoth = await import("mammoth");
    text = (
      await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    ).value;
  } else if (ext === "txt" || ext === "md") text = await file.text();
  else throw new Error("Use a PDF, DOCX, TXT or Markdown file.");
  text = text.replaceAll("\u0000", "").trim();
  if (text.length < 20)
    throw new Error(
      "Not enough readable text. Scans and handwritten pages need OCR first; you can paste a transcription.",
    );
  if (text.length > 60000)
    throw new Error(
      "Extracted text exceeds 60,000 characters. Shorten or split this file.",
    );
  return text;
}

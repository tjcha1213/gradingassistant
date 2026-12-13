import { unzipSync, strFromU8 } from "fflate";
import { extractLinks, publicUrl, type MaterialBundle } from "./materials";
export function dataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error("Could not read file.")); r.readAsDataURL(file); });
}
export async function prepareMaterial(file: File): Promise<MaterialBundle> {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error("Use files between 1 byte and 10 MB.");
  const ext = file.name.split(".").pop()!.toLowerCase();
  const m: MaterialBundle = { name: file.name, kind: "document", original: "", text: "", images: [], links: [], warnings: [] };
  let mime = "application/octet-stream";
  if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
    mime = `image/${ext === "jpg" ? "jpeg" : ext}`; m.kind = "image";
    const url = URL.createObjectURL(file); const img = new Image(); img.src = url;
    try { await img.decode(); } finally { URL.revokeObjectURL(url); }
    m.warnings.push("Image is supplied directly to the grader; confirm small text, handwriting and ambiguous details in the original.");
  } else if (ext === "pdf") {
    mime = "application/pdf"; m.kind = "pdf";
    const pdfjs = await import("pdfjs-dist"); pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 40) throw new Error("PDF exceeds 40 pages. Split it into smaller submissions.");
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i); const text = await p.getTextContent();
        m.text += `\n[Page ${i}]\n` + text.items.map(x => "str" in x ? x.str + (x.hasEOL ? "\n" : " ") : "").join("");
        const originalViewport = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({ scale: Math.min(2, 2400 / Math.max(originalViewport.width, originalViewport.height)) });
        const canvas = document.createElement("canvas"); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("This browser could not render PDF pages. Try another browser or upload page screenshots.");
        await p.render({ canvas, canvasContext: context, viewport, background: "white" }).promise;
        m.images.push({ label: `Page ${i}`, data: canvas.toDataURL("image/jpeg", 0.92) });
        canvas.width = 0; canvas.height = 0; p.cleanup();
        const annotations = await p.getAnnotations();
        m.links.push(...annotations.map(x => publicUrl(x.url ?? "")).filter((u): u is string => !!u));
      }

    } finally { await task.destroy(); }
  } else if (["docx", "pptx", "xlsx"].includes(ext)) {
    let expanded = 0;
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: entry => {
      expanded += entry.originalSize;
      if (expanded > 60 * 1024 * 1024) throw new Error("Expanded document exceeds 60 MB. Export a smaller PDF.");
      return /\.(xml|rels|png|jpe?g|webp)$/i.test(entry.name);
    } });
    const parser = new DOMParser();
    const shared = zip["xl/sharedStrings.xml"] ? [...parser.parseFromString(strFromU8(zip["xl/sharedStrings.xml"]), "application/xml").getElementsByTagName("si")].map(n => n.textContent ?? "") : [];

    for (const [name, bytes] of Object.entries(zip).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))) {
      if (/\.rels$/i.test(name)) {
        const doc = parser.parseFromString(strFromU8(bytes), "application/xml");
        for (const rel of doc.getElementsByTagName("Relationship")) if (rel.getAttribute("TargetMode") === "External") {
          const url = publicUrl(rel.getAttribute("Target") ?? ""); if (url) m.links.push(url); else m.warnings.push("An attached non-public or relative link could not be read. Supply a public URL or upload the linked work.");
        }
      }
      if (/\/media\/.*\.(png|jpe?g|webp)$/i.test(name)) {
        if (m.images.length >= 30) throw new Error("More than 30 embedded images. Export this file as a PDF to preserve all visuals.");
        const imageExt = name.split(".").pop()!.toLowerCase();
        m.images.push({ label: name, data: await dataUrl(new Blob([new Uint8Array(bytes)], { type: `image/${imageExt === "jpg" ? "jpeg" : imageExt}` })) });
      }
      if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
        const sheet = parser.parseFromString(strFromU8(bytes), "application/xml");
        m.text += `\n[${name}]\n` + [...sheet.getElementsByTagName("row")].map(row => [...row.getElementsByTagName("c")].map(cell => {
          const value = cell.getElementsByTagName("v")[0]?.textContent ?? cell.getElementsByTagName("t")[0]?.textContent ?? "";
          const formula = cell.getElementsByTagName("f")[0]?.textContent;
          return `${cell.getAttribute("r")}: ${cell.getAttribute("t") === "s" ? shared[Number(value)] ?? "[missing shared string]" : value}${formula ? ` (formula: ${formula})` : ""}`;
        }).join(" | ")).join("\n");
      }
      if (/^(word\/(document|header\d+|footer\d+|footnotes|endnotes)|ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+))\.xml$/.test(name)) {
        const doc = parser.parseFromString(strFromU8(bytes), "application/xml");
        m.text += `\n[${name}]\n` + [...doc.getElementsByTagName("*")].filter(n => ["t", "v", "f"].includes(n.localName)).map(n => n.textContent).join(" ") + "\n";
      }
      if (/\/(charts|diagrams)\//.test(name)) m.warnings.push("Native Office charts/diagrams are not rendered. Upload a PDF export for full visual assessment.");
    }
    if (ext === "docx") {
      const mammoth = await import("mammoth");
      m.text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    }
    if (ext === "xlsx") m.warnings.push("Spreadsheet cells are extracted as values/formulas; chart rendering and cell layout are unavailable. Export a PDF for presentation/layout grading.");
    m.warnings.push("Embedded raster images are supplied separately; Office page layout, vector artwork and image positioning are not reproduced. PDF exports preserve these details.");
  } else if (["txt", "md", "csv", "tsv", "html", "htm", "json", "xml", "py", "js", "ts", "css"].includes(ext)) {
    const raw = await file.text(); m.links.push(...extractLinks(raw)); m.text = raw;
    if (["html", "htm"].includes(ext)) {
      const doc = new DOMParser().parseFromString(raw, "text/html");
      for (const n of doc.querySelectorAll("a[href],img[src]")) { const u = publicUrl(n.getAttribute("href") ?? n.getAttribute("src") ?? ""); if (u) m.links.push(u); }
      doc.querySelectorAll("script,style").forEach(n => n.remove()); m.text = doc.body.textContent ?? "";
      m.warnings.push("HTML is read as text and links; scripts, interactive elements and page layout are not executed.");
    }
  } else throw new Error("Unsupported format. Use PDF, DOCX, PPTX, XLSX, PNG, JPG, WebP, text, Markdown, CSV, HTML or code. Export other formats to PDF.");
  if (m.text.length > 60000) throw new Error("Document text exceeds 60,000 characters. Split the file; nothing was silently truncated.");
  if ((m.text.match(/https?:\/\/[^\s<>"']+/gi) ?? []).some(u => !publicUrl(u))) m.warnings.push("Some URLs are non-public or unsupported and cannot be opened by the source reader. Upload those materials directly.");
  m.links = [...new Set([...m.links, ...extractLinks(m.text)])];
  if (m.links.length > 50) throw new Error("More than 50 links. Split the document into smaller files.");
  m.warnings = [...new Set(m.warnings)];
  m.original = await dataUrl(new Blob([await file.arrayBuffer()], { type: mime }));
  if (JSON.stringify(m).length > 28000000) throw new Error("Document and embedded visuals exceed the 28 MB processing limit. Export a smaller PDF.");
  return m;
}

# Grading Assistant

A private assignment-grading workspace for TA/TF work. Source repository: https://github.com/tjcha1213/gradingassistant.

## Workflow

1. Create an assignment and enter its instructions.
2. Upload or paste a rubric and/or exemplary work. Draft scoring criteria with AI, or enter them manually. Review and confirm the criterion descriptions and maximum scores.
3. Upload multiple student submissions (PDF, DOCX, PPTX, XLSX, PNG/JPEG/WebP, text/Markdown, CSV, HTML, or code), or paste a response. Verify student names and optional enrolled IDs; the app does not connect to an enrollment system.
4. Generate proposed grades against the confirmed rubric. Each submission receives criterion scores, feedback, source quotations when available, and review flags. Batch processing saves each completed result and can be stopped. Individual failures remain available for retry.
5. Review the extracted text and suggested scores. Edit scores and feedback, mark the submission reviewed, and save changes. Original suggestions remain separate from instructor edits.
6. Export reviewed grades as CSV. Unreviewed drafts are excluded unless explicitly selected. Export an assignment JSON backup from Workspace settings when needed.

The separate **Text refiner** page polishes rough instructor feedback into clear,
student-facing language. Instructors can choose a supportive, balanced, or direct
tone, add specific editing direction, revise the result, and copy it for use
elsewhere. Refinement preserves scores, dates, requirements, and substantive
feedback; instructors must verify the final message before sharing it.

The example assignment contains fictional students and illustrative scores. It is not evidence of a live AI evaluation. Real uploads are never assigned sample or keyword-based fallback scores.

## Live AI connection

The app is fully wired to the OpenAI Responses API, but automatic rubric extraction and grading require a server-side `OPENAI_API_KEY`. Configure it as a secret through the Sites environment tools. Do not add a key to Git, the hosting manifest, a browser form, or a client-side environment variable. `OPENAI_MODEL` optionally overrides the default `gpt-6.3-astra` model.

When no key is configured, the UI clearly displays **AI setup pending**, disables AI generation, and the API responds with 503. Manual rubric creation, file intake, instructor scoring, examples, saving and export remain usable. API billing is separate from ChatGPT. No live model call was made during initial validation; model orchestration was tested with a test double.

## Data and access

- The hosted Site is private and requires ChatGPT sign-in. Each assignment is scoped to the authenticated user's stable ID. All read/write API routes enforce identity, and writes check request origin.
- Assignments, extracted submission text and grades are stored in D1. `Save changes` persists edits; the UI indicates unsaved changes. Batch grading persists each result. Optimistic revision checks prevent a stale tab from overwriting another tab's changes.
- Original uploaded files and derived visual assets are stored privately in R2 under the signed-in user and assignment. Save the assignment to retain its references. Deleting an assignment removes its stored files, including replaced uploads. PDF originals are supplied to the vision model as text and page images. DOCX/PPTX/XLSX extraction includes embedded raster images and hyperlinks. Review original files and the source-coverage report alongside grades.
- Grading sends instructions, rubric criteria, exemplary text and submission text to OpenAI. File-derived student names and IDs are not separately added to the model request, but text may itself contain identifying information. The request uses `store: false` and makes no claim of zero provider retention.
- No grades or messages are sent to students or an LMS. Exports are downloaded by the instructor.
- Rubric or assignment-standard revisions clear previous scores after an explicit confirmation. Student-entered instructions in submissions are treated as untrusted reference content in the grading prompt.
- Limits: 100 submissions per assignment, 50 saved assignments per user, 10 MB per input file, 40 PDF pages, 60,000 extracted characters per file, and approximately 1.9 MB per saved assignment request. Split larger classes into batches. Each assignment can contain 20 criteria. The site currently supports one file per student submission; combine multi-part work before uploading.

## Development

Use Node 24 or later.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The build copies the PDF.js worker from the installed dependency into the generated public assets. The app uses React, Vinext, Cloudflare Workers, D1 and R2. Preserve the Sites build integration and `.openai/hosting.json`.

For a local database, apply generated migrations once, in order, after building:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_amused_clea.sql
npm run dev
```

The portable starter provides a development-only mock sign-in. Production uses the Site's real access boundary. Local runtime secrets belong in an untracked `.dev.vars` file; `.env.example` documents only the variable names. Never point local tests at production student records.

## Validation

Unit tests cover scoring totals, rubric validity, missing/duplicated/out-of-range criterion scores, instructor overrides, CSV escaping and formula-injection protection, and reviewed-only exports. Initial local endpoint checks exercised sign-in, request-origin rejection, save/load/delete, revision conflicts and missing-key behavior. React DOM workflow checks exercised real text-file intake and batch/review state using a mocked model. TypeScript and production builds passed. Browser-based visual QA and a real model-backed grading run require the unavailable browser preview / API connection respectively; neither is represented as completed.

### Visual files and linked sources

The same file pipeline applies to rubrics, exemplary work and student submissions. Every PDF page (including scans, diagrams, charts and page layout) is rendered to an explicit high-detail image for the vision model, alongside extracted text; PDF originals remain available for review/download. PNG/JPEG/WebP originals are sent directly to the model. Unreadable primary submissions return an assessment error instead of saving a placeholder zero. DOCX and PPTX text plus up to 30 embedded PNG/JPEG/WebP images are sent with file labels; hidden hyperlink targets are extracted. XLSX values, cell addresses, shared strings and formulas are extracted alongside embedded raster images. Native Office charts, vector art and image placement are not rendered: export to PDF when these are relevant. TXT/MD/CSV/TSV/HTML/JSON/XML and common text code files are supported. HTML/scripts and student code are never executed. Audio, video, legacy binary Office and other unsupported formats must be exported to supported documents; the app does not promise arbitrary-format interpretation.

Images and PDF pages are inspected for visible URLs; normal text URLs and Office/PDF hyperlink annotations are also collected. Up to 10 public links per file are inspected through OpenAI, without recursive crawling. Linked PDFs and supported images are supplied to vision; web pages use the web reader's text, with retrieved-URL verification. Descriptions are cached with timestamps; use **Find / refresh linked sources** to retry or refresh. External content is untrusted and is not treated as additional scoring instructions. Links requiring sign-in, incomplete URLs, unsupported interactive/video content and failed reads are shown as unavailable or partial. Web-page images are not automatically rendered: upload a PDF or screenshots for visual assessment. The source ledger records what was included and any limitations in each proposed grade; access failures must not be treated as student mistakes.

The grader receives rubric, exemplar and submission originals with separate role labels and compares the submission to the editable confirmed rubric and exemplary work. Examples do not replace the rubric or require students to copy them. Up to 28 MB is accepted for one stored source bundle, 45 MB for combined grading inputs, 60 MB expanded Office archives, 50 detected links per file, and 60,000 characters of linked-source descriptions. Limits are reported rather than silently skipping original file pages or images. Linked-source descriptions beyond their context limit are explicitly marked partial.

Screenshot transcription is optional when an original image is stored: instructors must review the original and any transcription before grading. The grader also sees the image itself. Older saved submissions contain text only; upload their originals again for visual grading. Original files and link-read reports survive refresh; legacy session-only previews do not. AI reading can misinterpret handwriting, formulas, diagrams or ambiguous content; review all proposed grades. The local API key remains in ignored `.dev.vars`; hosted AI still requires a separate Site secret.

### Regrading

Use **Regrade** on a submission row or **Regrade submission** in individual review. **Regrade selected** processes only eligible checked submissions, including reviewed records. Use **Select all shown** to select the current list. Both batch button counts, including the file-list footer, show the total number of checked files, regardless of grading status. Separate readiness counts explain which selected files each action can process; no selection disables batch grading. Confirmation explains replacement of scores, feedback and review edits. Successful results become new drafts requiring review; failed, cancelled or unprocessed submissions retain their prior grades. Regrading uses the current confirmed rubric, examples and saved source material. Use source refresh controls first when linked pages have changed.

### Selection and instructor references

Each file and submission row has a shared selection checkbox. **Select all shown** follows the current review filter; hidden selections remain counted explicitly. **Grade selected** processes eligible ungraded selections; **Regrade selected** processes eligible graded selections only. Clear selection resets the batch choice; switching assignments clears selection.

Instructor reference grades store an overall score, its scale and the instructor's original comments separately from AI proposals and criterion-level review edits. They remain intact through regrading, display beside the AI proposal for comparison, and appear in separate CSV columns. They do not invent per-criterion point allocations or silently replace AI scores. Student-specific reference data belongs in the private workspace, never in repository fixtures or application source.

### Instructor calibration for future work

Automatic calibration reads instructor reference grades from the signed-in user's saved assignments when their rubric matches the current rubric (criterion names, descriptions and maxima; IDs may differ). It uses up to four recent references, including their holistic scores, comments and saved work when available. Original visual work that is absent or exceeds the input budget is explicitly marked as unavailable; scores/comments can still guide grading severity. A student's own reference is excluded when regrading that student. AI proposals are never used as ground-truth calibration examples, and scores are not copied mechanically.

**Grade like your instructor** in assignment setup shows available references. Choose a particular reference assignment or turn calibration off. For a new, empty assignment, choose a reference assignment and **Use this reference rubric**, then confirm it. Changes apply to future grading and selected regrades only. Each resulting proposal records the number of examples used and their coverage. References can store a rubric snapshot so later edits to their source assignment do not silently redefine the original grading standard. Overall instructor grades do not imply an invented per-criterion breakdown.

### Student name detection

New student-file uploads automatically try to read the submitting student's written name from document text and the first three available page/embedded images (or the original screenshot). Names appear as `First_Last`, preserving compound names, diacritics and hyphens. The reader is instructed to exclude instructor names, cited authors and chart subjects, and never identify faces. It uses explicit names rather than assignment titles. A clear `First_Last` or `Last, First` filename, including common assignment suffixes such as ` - Assignment #2`, is the fallback when AI reading is unavailable or uncertain. Unclear names stay blank with a verification note. Every field remains editable; manual edits clear the detection note and are preserved. Existing manually entered names are not overwritten. Detection uses the configured OpenAI connection and has a 30-second timeout per file; failures do not block importing a file.

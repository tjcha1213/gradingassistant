# Grading Assistant

A private assignment-grading workspace for TA/TF work. Source repository: https://github.com/tjcha1213/gradingassistant.

## Workflow

1. Create an assignment and enter its instructions.
2. Upload or paste a rubric and/or exemplary work. Draft scoring criteria with AI, or enter them manually. Review and confirm the criterion descriptions and maximum scores.
3. Upload multiple student submissions (PDF, DOCX, TXT, or Markdown), or paste a response. Verify student names and optional enrolled IDs; the app does not connect to an enrollment system.
4. Generate proposed grades against the confirmed rubric. Each submission receives criterion scores, feedback, source quotations when available, and review flags. Batch processing saves each completed result and can be stopped. Individual failures remain available for retry.
5. Review the extracted text and suggested scores. Edit scores and feedback, mark the submission reviewed, and save changes. Original suggestions remain separate from instructor edits.
6. Export reviewed grades as CSV. Unreviewed drafts are excluded unless explicitly selected. Export an assignment JSON backup from Workspace settings when needed.

The example assignment contains fictional students and illustrative scores. It is not evidence of a live AI evaluation. Real uploads are never assigned sample or keyword-based fallback scores.

## Live AI connection

The app is fully wired to the OpenAI Responses API, but automatic rubric extraction and grading require a server-side `OPENAI_API_KEY`. Configure it as a secret through the Sites environment tools. Do not add a key to Git, the hosting manifest, a browser form, or a client-side environment variable. `OPENAI_MODEL` optionally overrides the default `gpt-6.3-astra` model.

When no key is configured, the UI clearly displays **AI setup pending**, disables AI generation, and the API responds with 503. Manual rubric creation, file intake, instructor scoring, examples, saving and export remain usable. API billing is separate from ChatGPT. No live model call was made during initial validation; model orchestration was tested with a test double.

## Data and access

- The hosted Site is private and requires ChatGPT sign-in. Each assignment is scoped to the authenticated user's stable ID. All read/write API routes enforce identity, and writes check request origin.
- Assignments, extracted submission text and grades are stored in D1. `Save changes` persists edits; the UI indicates unsaved changes. Batch grading persists each result. Optimistic revision checks prevent a stale tab from overwriting another tab's changes.
- Original uploaded files are parsed in the browser and are not retained. PDF text extraction does not interpret images, scans, handwriting, charts, or page layout. Review the extracted text before grading; use a transcription when necessary.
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

The build copies the PDF.js worker from the installed dependency into the generated public assets. The app uses React, Vinext, Cloudflare Workers and D1. Preserve the Sites build integration and `.openai/hosting.json`.

For a local database, apply generated migrations once, in order, after building:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_amused_clea.sql
npm run dev
```

The portable starter provides a development-only mock sign-in. Production uses the Site's real access boundary. Local runtime secrets belong in an untracked `.dev.vars` file; `.env.example` documents only the variable names. Never point local tests at production student records.

## Validation

Unit tests cover scoring totals, rubric validity, missing/duplicated/out-of-range criterion scores, instructor overrides, CSV escaping and formula-injection protection, and reviewed-only exports. Initial local endpoint checks exercised sign-in, request-origin rejection, save/load/delete, revision conflicts and missing-key behavior. React DOM workflow checks exercised real text-file intake and batch/review state using a mocked model. TypeScript and production builds passed. Browser-based visual QA and a real model-backed grading run require the unavailable browser preview / API connection respectively; neither is represented as completed.

### Rubric screenshots

Rubric uploads accept PNG, JPEG and WebP images up to 10 MB. Inspect the full-resolution preview, then click **Read screenshot** to send the image to the configured vision-capable OpenAI model. Extraction preserves criterion/level relationships, descriptors, point ranges, weights and notes; illegible or cropped details are marked for review rather than filled in. Review and correct the editable source, draft criteria, then confirm the rubric. Recognition is not guaranteed: small, blurry, cropped or complex tables need instructor verification. Screenshot recognition requires the same server API connection as grading. Images are sent at high detail without client resizing, are not saved, and only the extracted text is retained when saving an assignment. Scanned PDF OCR remains unsupported.

### Student submission screenshots

Batch uploads also accept PNG, JPEG and WebP. Each file is a separate submission. **Read pending screenshots** transcribes the image batch sequentially; individual review also offers **Read submission screenshot**. Review the full-size image, edit the exact transcription and confirm it before AI or manual grading. Warnings remain separate from student work so they are not used as evidence. Screenshots are held only in browser memory for the session; saved assignments retain transcription, warnings and confirmation state. Refreshing loses previews and unread images must be removed and uploaded again, or transcribed manually. Automatic recognition requires the configured AI connection. It can misread handwriting, formulas and diagrams; verify against the original. Image transcriptions are never auto-graded before confirmation.

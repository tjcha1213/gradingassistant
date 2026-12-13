const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
const ids = [1, 2, 3].map(n => `00000000-0000-4000-8000-000000000000/00000000-0000-4000-8000-00000000000${n}`);
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
let calibrationRecords = [];
const server = { runtime: { DB: { prepare: query => ({ bind: user => { assert.equal(user, "owner-a"); return { all: async () => ({ results: calibrationRecords.map(a => ({ payload: JSON.stringify(a) })) }) }; } }) }, OPENAI_API_KEY: 'unit-test-placeholder', OPENAI_MODEL: 'test-model' }, owner: async () => 'owner-a', body: async r => r.json(), HttpError, failure: e => Response.json({ error: e.message }, { status: e.status || 400 }) };
const load = Module._load;
Module._load = function(name, ...args) {
  if (name === '../../../lib/server') return server;
  if (name === '../../../lib/material-server') return { loadMaterial: async (owner, id) => { assert.equal(owner, 'owner-a'); return { name: `material-${ids.indexOf(id)}.png`, kind: 'image', original: 'data:image/png;base64,AAAA', text: 'Visible source text', images: [], warnings: [], links: [] }; } };
  if (name === '../../../lib/linked-sources') return { readLinks: async () => ({ text: 'Retrieved public source content', sources: [{ label: 'Linked work', status: 'partial', detail: 'Text only', url: 'https://example.com/' }] }) };
  return load.call(this, name, ...args);
};
const { POST } = require('../app/api/ai/route.ts');
const request = () => new Request('https://grading.example/api/ai', { method: 'POST', body: JSON.stringify({ action: 'grade', instructions: 'Use rubric', criteria: [{ id: 'a', name: 'Visual analysis', description: 'Assess submitted visuals', maxPoints: 10 }], exemplar: '', text: '', rubricMaterialId: ids[0], exemplarMaterialId: ids[1], materialId: ids[2] }) });
test('grading supplies all three material roles, original images and retrieved sources with a coverage ledger', async () => {
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const payload = JSON.parse(options.body); const parts = payload.input[0].content;
    assert.equal(parts.filter(p => p.type === 'input_image').length, 3);
    for (const role of ['RUBRIC FILE', 'EXEMPLARY WORK FILE', 'STUDENT SUBMISSION FILE']) assert(parts.some(p => p.text?.includes(role)));
    assert(parts.some(p => p.text?.includes('Retrieved public source content')));
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ assessable: true, scores: [{ criterionId: 'a', points: 8, feedback: 'Image evidence is clear', evidence: '' }], summary: 'Review result', flags: [] }) }] }] });
  };
  const response = await POST(request()); assert.equal(response.status, 200);
  const result = await response.json(); assert.equal(result.scores[0].points, 8); assert.equal(result.sources.filter(s => s.status === 'included').length, 3); assert(result.flags.some(f => f.includes('Text only')));
});
test('unreadable submissions do not save a placeholder zero', async () => {
  global.fetch = async () => Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ assessable: false, scores: [], summary: 'The original cannot be read.', flags: ['Unreadable'] }) }] }] });
  const response = await POST(request()); assert.equal(response.status, 422); const result = await response.json(); assert(result.error.startsWith('No grade saved:')); assert.equal(result.scores, undefined);
});

test('grading uses owner-scoped instructor references and excludes the target student', async () => {
  calibrationRecords = [{ id: 'assignment', title: 'Reference', course: '', instructions: '', rubricSource: '', exemplar: '', confirmed: true, criteria: [{ id: 'old-id', name: 'Visual analysis', description: 'Assess submitted visuals', maxPoints: 10 }], sample: false, updatedAt: '2026-01-01', submissions: [{ id: 'anchor', name: 'Reference student', studentId: '', filename: 'reference.txt', text: 'Reference work with a missing source note.', status: 'ready', instructorReference: { points: 4.5, maxPoints: 5, comment: 'Good visualizations; add data sources.', recordedAt: '2026-01-01' } }] }];
  global.fetch = async (url, options) => {
    const payload = JSON.parse(options.body);
    assert(payload.instructions.includes('grading severity'));
    assert(payload.input[0].content.some(p => p.text?.includes('Instructor overall grade: 4.5 / 5')));
    assert(payload.input[0].content.some(p => p.text?.includes('Good visualizations; add data sources.')));
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ assessable: true, scores: [{ criterionId: 'a', points: 9, feedback: 'A partial deduction for the missing source note.', evidence: '' }], summary: 'Review result', flags: [] }) }] }] });
  };
  const response = await POST(request());assert.equal(response.status,200);assert.equal((await response.json()).calibrationCount,1);
  const self = await request().json(); self.submissionId='anchor';
  global.fetch = async (url, options) => {
    const payload = JSON.parse(options.body);assert(!payload.input[0].content.some(p => p.text?.includes('Instructor overall grade:')));
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({assessable:true,scores:[{criterionId:'a',points:8,feedback:'Independent',evidence:''}],summary:'Independent assessment',flags:[]})}]}]});
  };
  const selfResponse=await POST(new Request('https://grading.example/api/ai',{method:'POST',body:JSON.stringify(self)}));assert.equal(selfResponse.status,200);assert.equal((await selfResponse.json()).calibrationCount,0);
  calibrationRecords=[];
});

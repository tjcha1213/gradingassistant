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
  if (name === '../../../lib/linked-sources') return { readTextLinks: async text => ({ text: text.includes('https://') ? 'Verified linked source content' : '', sources: [], checkedAt: new Date().toISOString() }), readLinks: async () => ({ text: 'Retrieved public source content', sources: [{ label: 'Linked work', status: 'partial', detail: 'Text only', url: 'https://example.com/' }] }) };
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


test('perfect-score references include original visuals and links, and exclude stale rubrics and self references', async () => {
  const data = await request().json();
  data.calibrationMode = 'off'; data.submissionId = 'target';
  const example = { id: 'perfect', title: 'Excellent work', text: 'A full-credit answer with clear visual reasoning.', notes: 'All axes and sources are clearly labeled.', criteria: data.criteria, material: { id: ids[1], name: 'model.png', kind: 'image', images: 0, links: [], warnings: [] } };
  data.perfectExamples = [example,
    { ...example, id: 'self', title: 'SELF EXAMPLE', submissionId: 'target' },
    { ...example, id: 'stale', title: 'STALE EXAMPLE', criteria: [{ ...data.criteria[0], maxPoints: 5 }] },
    { ...example, id: 'same-file', title: 'SAME FILE', material: { ...example.material, id: ids[2] } }];
  global.fetch = async (url, options) => {
    const payload = JSON.parse(options.body), parts = payload.input[0].content;
    assert(payload.instructions.includes('full-credit benchmarks'));
    assert(payload.instructions.includes('Equally strong alternative approaches'));
    assert(parts.some(p => p.text?.includes('Instructor-designated benchmark: 10 / 10')));
    assert(parts.some(p => p.text?.includes('PERFECT-SCORE EXAMPLE: Excellent work FILE')));
    assert(parts.some(p => p.text?.includes('PERFECT-SCORE EXAMPLE: Excellent work — retrieved linked content')));
    assert.equal(parts.filter(p => p.type === 'input_image').length, 4);
    assert(!JSON.stringify(payload).includes('SELF EXAMPLE'));
    assert(!JSON.stringify(payload).includes('STALE EXAMPLE'));
    assert(!JSON.stringify(payload).includes('SAME FILE'));
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ assessable: true, scores: [{ criterionId: 'a', points: 9, feedback: 'Clear work; one axis needs units.', evidence: '' }], summary: 'Add units.', flags: [] }) }] }] });
  };
  const response = await POST(new Request('https://grading.example/api/ai', { method: 'POST', body: JSON.stringify(data) }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert(result.sources.some(s => s.label === 'PERFECT-SCORE EXAMPLE: Excellent work' && s.status === 'included'));
});


test('legacy text-only visual assignments are blocked instead of graded near zero without visual access', async () => {
  const data = await request().json();
  delete data.materialId; delete data.rubricMaterialId; delete data.exemplarMaterialId;
  data.text = 'See my charts at https://example.com/student-work';
  global.fetch = async () => { throw new Error('Grading must not run without visual evidence'); };
  const response = await POST(new Request('https://grading.example/api/ai', { method: 'POST', body: JSON.stringify(data) }));
  assert.equal(response.status, 422); assert((await response.json()).error.includes('No grade saved'));
});

test('legacy text links retrieve Datawrapper chart images and supply actual pixels for grading', async () => {
  const data = await request().json();
  delete data.materialId; delete data.rubricMaterialId; delete data.exemplarMaterialId;
  data.calibrationMode = 'off'; data.text = 'My visual analysis: https://datawrapper.dwcdn.net/Ab123/2/';
  let chartFetched = false;
  global.fetch = async (url, options) => {
    if (url === 'https://datawrapper.dwcdn.net/Ab123/full.png') { chartFetched = true; assert.equal(options.redirect, 'error'); return new Response(Uint8Array.from([137,80,78,71,13,10,26,10]), { headers: { 'content-type': 'image/png' } }); }
    assert(chartFetched); const payload = JSON.parse(options.body);
    assert(payload.input[0].content.some(p => p.type === 'input_image' && p.image_url.startsWith('data:image/png;base64,')));
    assert(payload.input[0].content.some(p => p.text?.includes('Verified linked source content')));
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ assessable: true, scores: [{ criterionId: 'a', points: 8, feedback: 'Visible axes assessed.', evidence: '' }], summary: 'Chart visually assessed.', flags: [] }) }] }] });
  };
  const response = await POST(new Request('https://grading.example/api/ai', { method: 'POST', body: JSON.stringify(data) }));
  assert.equal(response.status, 200); const result = await response.json(); assert(result.sources.some(source => source.label.includes('chart visual') && source.status === 'included'));
});

test('a missing linked chart blocks text-only visual grading without replacing the prior score', async () => {
  const data = await request().json(); delete data.materialId; delete data.rubricMaterialId; delete data.exemplarMaterialId;
  data.text = 'Chart: https://datawrapper.dwcdn.net/Ab123/2/';
  global.fetch = async url => { assert.equal(url, 'https://datawrapper.dwcdn.net/Ab123/full.png'); return new Response('Missing', { status: 404 }); };
  const response = await POST(new Request('https://grading.example/api/ai', { method: 'POST', body: JSON.stringify(data) }));
  assert.equal(response.status, 422); assert.equal((await response.json()).scores, undefined);
});

test('grading applies requested leniency and returns the exact setting with the score', async () => {
  const data = await request().json(); data.leniency = { enabled: true, level: 83 }; data.calibrationMode = 'off';
  global.fetch = async (url, options) => {
    const payload = JSON.parse(options.body);
    assert(payload.instructions.includes('GRADING LENIENCY: 80/100')); assert(payload.instructions.includes('fixed deductions and scoring levels remain authoritative'));
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ assessable: true, scores: [{ criterionId: 'a', points: 9, feedback: 'Minor issues receive proportional deductions.', evidence: '' }], summary: 'Strong work.', flags: [] }) }] }] });
  };
  const response = await POST(new Request('https://grading.example/api/ai', { method: 'POST', body: JSON.stringify(data) }));
  assert.equal(response.status, 200); assert.deepEqual((await response.json()).leniency, { enabled: true, level: 80 });
});


test('excused submissions never invoke grading or generate a zero', async () => {
  const data = await request().json(); data.exemption = 'excused';
  global.fetch = async () => { throw new Error('Must not grade excused work'); };
  const response = await POST(new Request('https://grading.example/api/ai', { method: 'POST', body: JSON.stringify(data) }));
  assert.equal(response.status, 422); const result = await response.json(); assert(result.error.includes('Excused')); assert.equal(result.scores, undefined);
});

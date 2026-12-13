import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filenameStudentName, formatStudentName } from '../lib/student-names.ts';
import { detectStudentName } from '../lib/student-name-reader.ts';
const material = { name: 'Assignment_2.pdf', kind: 'document', original: 'data:application/pdf;base64,AAAA', text: 'Instructor: Dr. Jordan Case\nStudent name: Avery Morgan\nAssignment 2', images: [], links: [], warnings: [] };
function reply(fields) { return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(fields) }] }] }); }
test('filename names strip assignment suffixes and retain international/compound spelling', () => {
  assert.equal(filenameStudentName('Avery_Morgan_Assignment_2.pdf').name,'Avery_Morgan');
  assert.equal(filenameStudentName('CaseyRivera_Assignment #2.pdf').name,'Casey_Rivera');
  assert.equal(filenameStudentName('María-José_de la Cruz.docx').name,'María-José_de la Cruz');
  assert.equal(filenameStudentName('Assignment 2 GSS Survey Data Visualization.pdf').name,'');
  assert.equal(filenameStudentName('Screenshot_2026-12-13.png').name,'');
  assert.equal(formatStudentName('Assignment','2'),'');
});
test('explicit document name populates First_Last and does not select the instructor', async () => {
  global.fetch=async (url,options)=>{
    const request=JSON.parse(options.body);assert(request.instructions.includes('Do not choose an instructor'));
    return reply({firstName:'Avery',lastName:'Morgan',source:'document',confidence:'high',evidence:'Student name: Avery Morgan'});
  };
  assert.deepEqual(await detectStudentName(material,'test-key'),{name:'Avery_Morgan',source:'document',note:'Name found in the document — please verify before grading.'});
});
test('unverified or ambiguous model names fall back without inventing an identity', async () => {
  global.fetch=async()=>reply({firstName:'Invented',lastName:'Student',source:'document',confidence:'high',evidence:'Student name: Avery Morgan'});
  assert.equal((await detectStudentName(material,'test-key')).name,'');
  global.fetch=async()=>reply({firstName:'Avery',lastName:'Morgan',source:'document',confidence:'uncertain',evidence:'Avery Morgan'});
  assert.equal((await detectStudentName(material,'test-key')).name,'');
  global.fetch=async()=>{throw Error('timeout')};
  assert.equal((await detectStudentName({...material,name:'Avery_Morgan.pdf'},'test-key')).name,'Avery_Morgan');
  assert.equal((await detectStudentName({...material,name:'Avery_Morgan.pdf'})).source,'filename');
});
test('a mismatch between a document name and filename is visible for verification', async () => {
  global.fetch=async()=>reply({firstName:'Avery',lastName:'Morgan',source:'document',confidence:'high',evidence:'Avery Morgan'});
  const result=await detectStudentName({...material,name:'Someone_Else.pdf'},'test-key');
  assert.equal(result.name,'Avery_Morgan');assert(result.note.includes('differs from the filename'));
});

test('Last, First filenames reverse correctly and strip spaced or underscored assignment labels', async () => {
  for (const filename of ['Morgan, Avery - Assignment #2.pdf','Morgan, Avery.pdf','Morgan, Avery_Assignment2.pdf','Morgan, Avery - Assignment #2 (1).pdf']) {
    assert.equal(filenameStudentName(filename).name, 'Avery_Morgan');
    assert.equal((await detectStudentName({...material,name:filename})).name, 'Avery_Morgan');
  }
  assert.equal(filenameStudentName('de la Cruz, María-José - Assignment #2.pdf').name, 'María-José_de la Cruz');
  assert.equal(filenameStudentName('CaseyRivera_Assignment2.pdf').name, 'Casey_Rivera');
  assert.equal(filenameStudentName('Survey, Results - Assignment #2.pdf').name, '');
});

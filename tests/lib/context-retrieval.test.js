'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { buildRetrievalIndex, searchRetrieval } = require('../../scripts/lib/context-retrieval');
const { loadContextRegistry } = require('../../scripts/lib/context-pack-registry');
const { DEFAULT_REPO_ROOT } = require('../../scripts/lib/context-profile-support');

const entry = (id, name, description, ownerModuleId = 'workflow-quality') => ({ id, name, description, ownerModuleId, packId: ownerModuleId });

test('exact canonical name anchors the cited skill first', () => {
  const index = buildRetrievalIndex([
    entry('skill:feature', 'feature', 'Feature workflow for the win.'),
    entry('skill:other', 'other', ' Mentions feature workflows in prose only.'),
  ]);
  const ranked = searchRetrieval(index, 'Use the feature workflow for this change.');
  assert.equal(ranked[0].id, 'skill:feature');
  assert.equal(ranked[0].exact, true);
});

test('bm25 ranks multi-token description matches over single incidental matches', () => {
  const index = buildRetrievalIndex([
    entry('skill:a', 'a', 'Keyboard navigation and focus management for forms.'),
    entry('skill:b', 'b', 'General project governance and documentation maps.'),
    entry('skill:c', 'c', 'Benchmarking latency and page load speed.'),
  ]);
  const ranked = searchRetrieval(index, 'keyboard navigation in my settings form');
  assert.equal(ranked[0].id, 'skill:a');
});

test('a single incidental query token produces no candidates', () => {
  const index = buildRetrievalIndex([
    entry('skill:finance', 'finance', 'Invoicing, billing cycles, and capital reporting.'),
  ]);
  assert.deepEqual(searchRetrieval(index, 'capital of Japan'), []);
});

test('longer queries carry signal in one strong domain term', () => {
  const index = buildRetrievalIndex([
    entry('skill:rust-patterns', 'rust-patterns', 'Idiomatic Rust patterns for ownership and error handling.'),
    entry('skill:rails-patterns', 'rails-patterns', 'Rails service objects and background job conventions.'),
  ]);
  const ranked = searchRetrieval(index, 'diagnose a memory leak in a rust background worker service');
  assert.ok(ranked.some(candidate => candidate.id === 'skill:rust-patterns'));
});

test('hashed morphology leg connects query and description word forms', () => {
  const { internals } = require('../../scripts/lib/context-retrieval');
  const docVector = internals.denseVector([['keyboard', 'navigation', 'guidance']]);
  const queryVector = internals.denseVector([['keyboard', 'navigate']]);
  const cosine = internals.dot(docVector, queryVector);
  assert.ok(cosine >= internals.DENSE_ADMIT_COSINE,
    `expected morphology cosine >= ${internals.DENSE_ADMIT_COSINE}, got ${cosine}`);
  const index = buildRetrievalIndex([entry('skill:nav', 'nav', 'Keyboard navigation guidance only.')]);
  const ranked = searchRetrieval(index, 'keyboard navigate');
  assert.equal(ranked[0] && ranked[0].id, 'skill:nav');
});

const registry = loadContextRegistry({ repoRoot: DEFAULT_REPO_ROOT });
const registryIndex = buildRetrievalIndex(registry.entries);

const TOP1_PROBES = [
  ['verify my work with build, lint and tests before creating a PR', 'skill:verification-loop'],
  ['which design pattern fits this long switch on order status', 'skill:applying-design-patterns'],
  ['where should this new module go and what should the file be called', 'skill:organizing-code'],
  ['route domestic traffic direct and send the rest through a home broadband SOCKS5 exit', 'skill:clash-best-practices'],
  ['click through the login page and take a screenshot', 'skill:agent-browser'],
  ['write failing test first then implement the feature', 'skill:tdd-workflow'],
  ['post a review comment on the pull request and update the issue state JSON', 'skill:using-spx-cli'],
];

for (const [query, expected] of TOP1_PROBES) {
  test(`actual registry top-1: ${query}`, () => {
    const ranked = searchRetrieval(registryIndex, query, { limit: 5 });
    assert.equal(ranked[0] && ranked[0].id, expected,
      `expected ${expected}, got ${ranked.slice(0, 3).map(candidate => candidate.id).join(', ')}`);
  });
}

const TOP3_PROBES = [
  ['Turn the notes from our client meeting into a requirements specification the client can confirm', 'skill:writing-requirements-spec'],
  ['Diagnose why the WeChat share card signature fails on our H5 page', 'skill:wechat-developing'],
  ['Use writing plans for this change.', 'skill:writing-plans'],
  ['transcribe this meeting recording into subtitles', 'skill:transcribing-audio'],
];

for (const [query, expected] of TOP3_PROBES) {
  test(`actual registry top-3: ${query.slice(0, 60)}`, () => {
    const ranked = searchRetrieval(registryIndex, query, { limit: 5 });
    assert.ok(ranked.findIndex(candidate => candidate.id === expected) >= 0,
      `expected ${expected} in top 3, got ${ranked.slice(0, 3).map(candidate => candidate.id).join(', ')}`);
  });
}

test('actual registry: irrelevant factual questions return no candidates', () => {
  assert.deepEqual(searchRetrieval(registryIndex, 'What is the capital of Japan?'), []);
});

test('actual registry: every candidate carries matched terms and a fused score', () => {
  const ranked = searchRetrieval(registryIndex, 'verify my work with build, lint and tests before creating a PR', { limit: 3 });
  assert.ok(ranked.length > 0);
  for (const candidate of ranked) {
    assert.equal(typeof candidate.score, 'number');
    assert.ok(Array.isArray(candidate.matchedTerms));
    assert.equal(candidate.description, candidate.description.slice(0, 2048));
  }
});

test('precomputed dense vectors rank identically to computed ones', () => {
  const { sparseDense } = require('../../scripts/lib/context-retrieval');
  const { entries } = loadContextRegistry({ repoRoot: DEFAULT_REPO_ROOT });
  const computed = buildRetrievalIndex(entries);
  const stored = buildRetrievalIndex(JSON.parse(JSON.stringify(entries.map(entry => ({ ...entry, dense: sparseDense(entry) })))));
  for (const query of ['review a postgres migration that adds an indexed column', 'navigate faster', 'two services own one record']) {
    assert.deepEqual(searchRetrieval(stored, query, { limit: 15 }), searchRetrieval(computed, query, { limit: 15 }));
  }
  assert.throws(() => buildRetrievalIndex([{ ...entries[0], dense: [[2048, 1]] }]), /dense vector/);
});

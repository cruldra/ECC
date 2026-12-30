'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/** Collects tests and runs them one after the other, asynchronous ones included. */
function suite(title) {
  const tests = [];
  const run = async () => {
    console.log(`\n=== ${title} ===\n`);
    let failed = 0;
    for (const { name, body } of tests) {
      try {
        await body();
        console.log(`  ✓ ${name}`);
      } catch (error) {
        failed++;
        console.log(`  ✗ ${name}\n    ${error.stack}`);
      }
    }
    console.log(`\nResults: Passed: ${tests.length - failed}, Failed: ${failed}`);
    process.exit(failed ? 1 : 0);
  };
  return { test: (name, body) => tests.push({ name, body }), run };
}

/** A temporary folder holding `files` (relative path to text) for the time of `use`. */
async function withFiles(files, use) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-openidea-test-')));
  try {
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), text);
    }
    return await use(root, name => fs.readFileSync(path.join(root, name), 'utf8'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { suite, withFiles };

'use strict';

const fs = require('fs');
const { writeFileAtomic } = require('../atomic-write');

const BOM = '\uFEFF';

/** The text of a file, with the byte order mark kept so writing the text back leaves it in place. */
function readText(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.includes(0)) throw new Error(`${file} is not a text file`);
  return bytes.toString('utf8');
}

/** Replaces a file's text in one step, keeping its permissions and any symbolic link to it. */
function writeText(file, text) {
  if (!fs.existsSync(file)) {
    writeFileAtomic(file, text);
    return;
  }
  const real = fs.realpathSync(file);
  const mode = fs.statSync(real).mode & 0o777;
  writeFileAtomic(real, text);
  fs.chmodSync(real, mode);
}

function newlineOf(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

/** Rewrites `text` with the line endings `like` uses. */
function withNewlines(text, like) {
  const plain = text.replace(/\r\n/g, '\n');
  return newlineOf(like) === '\r\n' ? plain.replace(/\n/g, '\r\n') : plain;
}

/** Turns the zero-based lines and UTF-16 columns the server uses into indexes of a text, and back. */
class Positions {
  constructor(text) {
    this.text = text;
    this.shift = text.startsWith(BOM) ? 1 : 0;
    this.starts = [0];
    for (let index = text.indexOf('\n'); index >= 0; index = text.indexOf('\n', index + 1)) this.starts.push(index + 1);
  }

  offset({ line, col }) {
    if (line >= this.starts.length) return this.text.length;
    return Math.min(this.starts[line] + col + (line === 0 ? this.shift : 0), this.text.length);
  }

  position(offset) {
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.starts[middle] <= offset) low = middle;
      else high = middle - 1;
    }
    return { line: low, col: offset - this.starts[low] - (low === 0 ? this.shift : 0) };
  }

  slice(range) {
    return this.text.slice(this.offset(range.start), this.offset(range.end));
  }

  lineText(line) {
    return this.text.slice(this.starts[line], this.starts[line + 1] ?? this.text.length).replace(/\r?\n$/, '');
  }
}

/** Applies edits given as `[start, end, replacement]` indexes of the original text. */
function applyEdits(text, edits) {
  const ordered = edits.map((edit, order) => ({ edit, order })).sort((a, b) => b.edit[0] - a.edit[0] || b.edit[1] - a.edit[1] || b.order - a.order);
  let limit = Infinity;
  for (const { edit } of ordered) {
    if (edit[1] > limit) throw new Error('two edits overlap');
    limit = edit[0];
    text = text.slice(0, edit[0]) + edit[2] + text.slice(edit[1]);
  }
  return text;
}

module.exports = { Positions, applyEdits, newlineOf, readText, withNewlines, writeText };

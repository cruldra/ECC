'use strict';

const HASH_COMMENTS = /\.(?:pyi?|rb|sh|bash|zsh|ya?ml|toml|r|pl|ex|exs|mk|cfg|conf|ini)$/i;
const NO_COMMENTS = /\.(?:json|md|mdx|txt|csv|html?|lock)$/i;
const TOKEN = {
  hash: /("""|''')[\s\S]*?\1|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g,
  slash: /`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g
};

/** The comments and string literals of a source file as `[start, end]`, found without parsing it: good enough to tell prose from code. */
function commentsAndStrings(file, text) {
  if (NO_COMMENTS.test(file)) return [];
  const pattern = HASH_COMMENTS.test(file) ? TOKEN.hash : TOKEN.slash;
  return [...text.matchAll(pattern)].map(match => [match.index, match.index + match[0].length]);
}

/** Whether a file is prose or data rather than code. */
const isPlainText = file => NO_COMMENTS.test(file) || /\.(?:ya?ml|toml|cfg|conf|ini|rst|adoc)$/i.test(file);

/** Where a word stands on its own in a text. */
function wordOccurrences(text, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_$])${escaped}(?![\\p{L}\\p{N}_$])`, 'gu'))].map(match => match.index);
}

module.exports = { commentsAndStrings, isPlainText, wordOccurrences };

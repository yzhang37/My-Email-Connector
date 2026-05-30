export const MATCH_MARKERS = Object.freeze({
  SPACE: Object.freeze({ kind: "space" }),
  PUNCTUATION_SPLITTER: Object.freeze({ kind: "punctuation_splitter" }),
  SCRIPT_BOUNDARY: Object.freeze({ kind: "script_boundary" }),
});

export function assertSequenceMatcher(matcher) {
  if (!matcher || typeof matcher.contains !== "function") {
    throw new TypeError("Sequence matcher must expose contains(text, pattern).");
  }
}

export function createKmpSequenceMatcher(options = {}) {
  const equals = options.equals || defaultEquals;
  return Object.freeze({
    name: "kmp",
    contains(text, pattern) {
      if (!isSearchable(text, pattern)) {
        return false;
      }

      const table = buildFailureTable(pattern, equals);
      let patternIndex = 0;

      for (let textIndex = 0; textIndex < text.length; textIndex += 1) {
        while (patternIndex > 0 && !equals(text[textIndex], pattern[patternIndex])) {
          patternIndex = table[patternIndex - 1];
        }

        if (equals(text[textIndex], pattern[patternIndex])) {
          patternIndex += 1;
          if (patternIndex === pattern.length) {
            return true;
          }
        }
      }

      return false;
    },
  });
}

export function createNaiveSequenceMatcher(options = {}) {
  const equals = options.equals || defaultEquals;
  return Object.freeze({
    name: "naive",
    contains(text, pattern) {
      if (!isSearchable(text, pattern)) {
        return false;
      }

      const lastStart = text.length - pattern.length;
      for (let start = 0; start <= lastStart; start += 1) {
        let matched = true;
        for (let offset = 0; offset < pattern.length; offset += 1) {
          if (!equals(text[start + offset], pattern[offset])) {
            matched = false;
            break;
          }
        }
        if (matched) {
          return true;
        }
      }
      return false;
    },
  });
}

export const DEFAULT_SEQUENCE_MATCHER = createKmpSequenceMatcher();

export function sequenceKey(sequence) {
  return sequence.map(sequenceUnitKey).join("\u0001");
}

function sequenceUnitKey(unit) {
  return typeof unit === "string" ? `token:${unit}` : `marker:${unit.kind}`;
}

function defaultEquals(left, right) {
  if (typeof left === "string" || typeof right === "string") {
    return left === right;
  }
  return left?.kind === right?.kind;
}

function isSearchable(text, pattern) {
  return Array.isArray(text)
    && Array.isArray(pattern)
    && pattern.length > 0
    && text.length >= pattern.length;
}

function buildFailureTable(pattern, equals) {
  const table = new Array(pattern.length).fill(0);
  let prefixLength = 0;

  for (let index = 1; index < pattern.length; index += 1) {
    while (prefixLength > 0 && !equals(pattern[index], pattern[prefixLength])) {
      prefixLength = table[prefixLength - 1];
    }

    if (equals(pattern[index], pattern[prefixLength])) {
      prefixLength += 1;
      table[index] = prefixLength;
    }
  }

  return table;
}

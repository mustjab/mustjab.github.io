(function (root) {
  'use strict';

  const VERSION = '8';
  const regressions = root.QualityRegressions || (typeof module !== 'undefined' ? require('./regressions.js') : null);
  const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripBidiAndNormalizeMinus = value =>
    String(value).replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/gu, '').replace(/\u2212/gu, '-');

  // Distinctive non-Latin scripts: 2+ consecutive characters of an unexpected
  // script absent from `source` indicate a cross-language model leak (e.g.
  // Japanese Kana in `en->ko`, Tibetan in `en->tr`, Myanmar in `en->vi`).
  const SCRIPT_ALLOWLISTS = [
    { name: 'Tibetan', re: /\p{Script=Tibetan}{2,}/u, langs: ['bo', 'dz'] },
    { name: 'Myanmar', re: /\p{Script=Myanmar}{2,}/u, langs: ['my'] },
    { name: 'JapaneseKana', re: /[\p{Script=Hiragana}\p{Script=Katakana}]{2,}/u, langs: ['ja'] },
    { name: 'Hangul', re: /\p{Script=Hangul}{2,}/u, langs: ['ko'] },
    { name: 'Thai', re: /\p{Script=Thai}{2,}/u, langs: ['th'] },
    { name: 'Lao', re: /\p{Script=Lao}{2,}/u, langs: ['lo'] },
    { name: 'Khmer', re: /\p{Script=Khmer}{2,}/u, langs: ['km'] },
    { name: 'Sinhala', re: /\p{Script=Sinhala}{2,}/u, langs: ['si'] },
    { name: 'Georgian', re: /\p{Script=Georgian}{2,}/u, langs: ['ka'] },
    { name: 'Armenian', re: /\p{Script=Armenian}{2,}/u, langs: ['hy'] },
    { name: 'Ethiopic', re: /\p{Script=Ethiopic}{2,}/u, langs: ['am', 'ti'] },
    { name: 'Hebrew', re: /\p{Script=Hebrew}{2,}/u, langs: ['he', 'iw', 'yi'] },
    { name: 'Greek', re: /\p{Script=Greek}{2,}/u, langs: ['el'] },
    { name: 'Arabic', re: /\p{Script=Arabic}{2,}/u, langs: ['ar', 'fa', 'prs', 'ps', 'ur', 'ug', 'sd', 'ks', 'ku'] },
    { name: 'Devanagari', re: /\p{Script=Devanagari}{2,}/u, langs: ['hi', 'mr', 'ne', 'sa', 'kok', 'gom', 'mai', 'bho', 'mag', 'awa', 'brx', 'doi', 'hne'] },
    { name: 'Cyrillic', re: /\p{Script=Cyrillic}{2,}/u, langs: ['ru', 'uk', 'bg', 'be', 'sr', 'mk', 'kk', 'ky', 'tg', 'tt', 'ba', 'cv', 'ce', 'mn'] },
  ];

  function detectUnexpectedScripts(source, output, targetLang) {
    if (typeof targetLang !== 'string' || !targetLang.trim()) return [];
    const baseLang = targetLang.toLowerCase().split('-')[0];
    const fullLang = targetLang.toLowerCase();
    const leaked = [];
    for (const entry of SCRIPT_ALLOWLISTS) {
      if (entry.langs.includes(baseLang) || entry.langs.includes(fullLang)) continue;
      if (fullLang === 'sr-latn' && entry.name === 'Cyrillic') {
        // Serbian Latin must not emit Cyrillic
      } else if (baseLang === 'sr' && entry.name === 'Cyrillic') {
        continue;
      }
      if (entry.re.test(output) && !entry.re.test(source)) {
        leaked.push(entry.name);
      }
    }
    return leaked;
  }

  function countTranslatableProseWords(text) {
    const stripped = String(text)
      .replace(/`[^`]*`/g, ' ')
      .replace(/<\/?[a-z]+\d*>/gi, ' ')
      .replace(/https?:\/\/\S+|\/\S+|[\w.+-]+@[\w.-]+|[A-Za-z]:\\\S+|--[\w-]+(?:=\S+)?|[@#][\w-]+/g, ' ');
    return (stripped.match(/\p{L}{2,}/gu) || []).length;
  }

  function nonOverlappingOccurrences(text, variants) {
    const unique = [...new Set(variants.filter(Boolean))].sort((a, b) => b.length - a.length);
    if (!unique.length) return 0;
    const alts = unique.map(token => {
      const before = /^\p{N}/u.test(token) ? '(?<!\\p{N})' :
        /^[\p{Script=Latin}_]/u.test(token) ? '(?<![\\p{Script=Latin}\\p{N}_])' : '';
      const after = /\p{N}$/u.test(token) ? '(?!\\p{N})' :
        /[\p{Script=Latin}_]$/u.test(token) ? '(?![\\p{Script=Latin}\\p{N}_])' : '';
      return `(?:${before}${escapeRegex(token)}${after})`;
    });
    return [...text.matchAll(new RegExp(alts.join('|'), 'gu'))].length;
  }

  function occurrences(text, token) {
    return nonOverlappingOccurrences(text, [token]);
  }

  function markers(text) {
    return [...text.matchAll(/<\/?(?:b\d+|b|i|em|strong)>/gi)].map(match => match[0]);
  }

  function markerStructure(text) {
    const stack = [];
    const counts = {};
    const parents = {};
    let valid = true;
    for (const token of markers(text)) {
      counts[token] = (counts[token] || 0) + 1;
      const closing = token.startsWith('</');
      const name = token.slice(closing ? 2 : 1, -1);
      if (closing) {
        if (stack.pop() !== name) valid = false;
      } else {
        const relation = `${stack.join('/')}|${name}`;
        parents[relation] = (parents[relation] || 0) + 1;
        stack.push(name);
      }
    }
    return { valid: valid && stack.length === 0, counts, parents };
  }

  function sameCounts(left, right) {
    return Object.keys(left).length === Object.keys(right).length &&
      Object.keys(left).every(key => left[key] === right[key]);
  }

  function placeholderLeaks(source, output) {
    const pattern = /\{\s*\d+(?:\s*\})?|\d+\s*\}|\(\s*#?\s*phrasefix\s*\)|\(\s*#\s*\d+\s*\)|<\[>|<=>|<\]>/giu;
    const counts = text => {
      const result = new Map();
      for (const token of text.match(pattern) || []) {
        const key = token.replace(/\s+/gu, '').toLowerCase();
        result.set(key, (result.get(key) || 0) + 1);
      }
      return result;
    };
    const original = counts(source);
    return [...counts(output)].filter(([token, count]) => count > (original.get(token) || 0)).map(([token]) => token);
  }

  function evaluate(test, output, normalize = value => value) {
    const failures = [];
    const review = [];
    const missing = [];
    const forbidden = [];
    if (typeof output !== 'string' || !output.trim()) {
      return { pass: false, status: 'fail', failures: ['empty_output'], review, missing, forbidden, sentenceShortfall: 0 };
    }

    const source = test.source;
    const sourceMarkers = markerStructure(source);
    const outputMarkers = markerStructure(output);
    const sourceIds = new Set([...source.matchAll(/<\/?b(\d+)\b/gi)].map(match => match[1]));
    if ([...output.matchAll(/<\/?b(\d+)\b/gi)].some(match => Number(match[1]) >= 9000 && !sourceIds.has(match[1]))) {
      failures.push('synthetic_placeholder_leak');
    }
    if (placeholderLeaks(source, output).length) {
      failures.push('synthetic_placeholder_leak');
    }
    if (occurrences(output, '\uFFFD') > occurrences(source, '\uFFFD') ||
        (output.match(/[\u0080-\u009F]/g) || []).length > (source.match(/[\u0080-\u009F]/g) || []).length) {
      failures.push('invalid_utf8_or_control_byte');
    }
    if (!sameCounts(sourceMarkers.counts, outputMarkers.counts)) failures.push('marker_count_or_identity');
    if (sourceMarkers.valid && (!outputMarkers.valid || !sameCounts(sourceMarkers.parents, outputMarkers.parents))) {
      failures.push('marker_nesting');
    }
    if (!sourceMarkers.valid) review.push('source_marker_structure');
    const emptySourceTags = [...source.matchAll(/<(b\d+|b|i|em|strong)>\s*<\/\1>/gi)].map(match => match[1].toLowerCase());
    if (emptySourceTags.some(tag => [...output.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'gi'))]
        .some(match => match[1].trim().length > 0))) {
      failures.push('empty_tag_non_empty');
    }

    const opaqueTokens = [
      ...[...source.matchAll(/https?:\/\/[^\s<>"']+|[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi)]
        .map(match => match[0].replace(/[.,;!]+$/, '')),
      ...[...source.matchAll(/<b\d+>\s*[\[\]]\s*<\/b\d+>/gi)].map(match => match[0]),
    ];
    for (const token of new Set([...(test.mustPreserve || []), ...opaqueTokens])) {
      const variants = test.allowedTokens?.[token] || [token];
      const count = nonOverlappingOccurrences(output, variants);
      const expected = Math.max(1, occurrences(source, token));
      const exact = opaqueTokens.includes(token) || (test.exactTokens || []).includes(token);
      const normOut = stripBidiAndNormalizeMinus(normalize(output, test.lang));
      const normTok = stripBidiAndNormalizeMinus(normalize(token, test.lang));
      const normalizedCount = count || (exact ? 0 : occurrences(normOut, normTok));
      if (normalizedCount < expected) missing.push(token);
      if (normalizedCount > expected) failures.push(`duplicated_token: ${token}`);
    }
    const normalizedForbiddenOut = stripBidiAndNormalizeMinus(normalize(output, test.lang));
    for (const token of test.mustNotContain || []) {
      const normalizedToken = stripBidiAndNormalizeMinus(normalize(token, test.lang));
      if (occurrences(output, token) ||
          (normalizedToken && occurrences(normalizedForbiddenOut, normalizedToken))) {
        forbidden.push(token);
      }
    }
    if (Array.isArray(test.mustContainAny) && test.mustContainAny.length > 0) {
      const lowerOut = stripBidiAndNormalizeMinus(output).toLowerCase();
      const matched = test.mustContainAny.some(token =>
        occurrences(lowerOut, stripBidiAndNormalizeMinus(token).toLowerCase()) > 0);
      if (!matched) {
        missing.push(test.mustContainAny.join(' | '));
      }
    }
    if (missing.length) failures.push('required_token_missing');
    if (forbidden.length) failures.push('forbidden_content');
    if (Number.isInteger(test.minNewlines) && test.minNewlines > 0) {
      const newlineCount = (output.match(/\n/g) || []).length;
      if (newlineCount < test.minNewlines) {
        failures.push('newline_structure_lost');
      }
    }
    if (Number.isInteger(test.minTabs) && test.minTabs > 0) {
      const tabCount = (output.match(/\t/g) || []).length;
      if (tabCount < test.minTabs) {
        failures.push('tab_structure_lost');
      }
    }
    if (Number.isInteger(test.maxLength) && test.maxLength > 0 && output.length > test.maxLength) {
      failures.push('max_length_exceeded');
    }

    const leakedScripts = detectUnexpectedScripts(source, output, test.lang);
    if (leakedScripts.length > 0) {
      failures.push(`unexpected_script_leak: ${leakedScripts.join(', ')}`);
    }

    const opaqueOnly = test.id === 'opaque_identity' ||
      /^\s*[\d\s.,%+\-]+\s*$/.test(source) ||
      /^\s*(?:https?:\/\/\S+|[\w.+-]+@[\w.-]+)\s*$/i.test(source);
    if (output.trim() === source.trim() && !opaqueOnly) {
      review.push('unchanged_source');
      const crossLanguage = typeof test.lang === 'string' && typeof test.sourceLanguage === 'string' &&
        test.lang.toLowerCase().split('-')[0] !== test.sourceLanguage.toLowerCase().split('-')[0];
      if (crossLanguage && countTranslatableProseWords(source) >= 3) {
        failures.push('unchanged_source');
      }
    }
    if (output.length > Math.max(160, source.length * 4)) review.push('excessive_expansion');
    if (output.length > Math.max(200, source.length * 8)) failures.push('runaway_expansion');
    const longCharRunRe = /(.)\1{15,}/u;
    if (longCharRunRe.test(output)) {
      review.push('repeated_characters');
      if (!longCharRunRe.test(source)) failures.push('repeated_characters');
    }
    const words = output.match(/[\p{L}\p{N}]+/gu) || [];
    const trigrams = new Map();
    for (let index = 0; index + 2 < words.length; index++) {
      const gram = words.slice(index, index + 3).join(' ');
      trigrams.set(gram, (trigrams.get(gram) || 0) + 1);
    }
    const consecutiveWordRepeatRe = /(\p{L}{3,})(?:[\s\u00a0]+\1){2,}/iu;
    const consecutiveWordRepeat = consecutiveWordRepeatRe.test(output);
    if ([...trigrams.values()].some(count => count >= 4) || consecutiveWordRepeat) review.push('repeated_phrase');
    if (consecutiveWordRepeat && !consecutiveWordRepeatRe.test(source)) failures.push('repeated_phrase');
    if (!/[\p{L}\p{N}]/u.test(output) && /[\p{L}\p{N}]/u.test(source)) failures.push('content_missing');

    const sourceNumbers = source.replace(/<[^>]*>/g, '').match(/\d+(?:[.,]\d+)*/g) || [];
    if (sourceNumbers.length && !opaqueOnly) review.push('numeric_value_and_role');
    if (test.minSentences) review.push('clause_coverage');
    if (test.reviewTopics) review.push(...test.reviewTopics);
    if (test.acceptedOutputs && !test.acceptedOutputs.includes(output)) review.push('reference_variant');
    const regression = regressions.evaluate(test, output);
    failures.push(...regression.failures);
    review.push(...regression.review);
    const coverageFailures = regression.failures.filter(value =>
      value.startsWith('department_') || value.startsWith('unexpected_department') ||
      value.startsWith('final_cancellation') || value.startsWith('passage_'));
    const coverage = ['departments', 'departments14', 'passages'].includes(test.regressionRule) ?
      { pass: coverageFailures.length === 0, failures: coverageFailures } : null;
    const status = failures.length ? 'fail' : 'needs_review';
    return { pass: failures.length === 0, status, failures: [...new Set(failures)],
      review: [...new Set(review)], missing, forbidden, sentenceShortfall: 0, coverage };
  }

  function importRows(rows, headers) {
    const required = ['outcome', 'segment_id', 'source_text', 'old_od_translation', 'july_2026_od_translation'];
    for (const field of required) {
      if (!headers.includes(field)) throw new Error(`Missing CSV column: ${field}`);
    }
    const cases = [];
    const warnings = [];
    const seen = new Set();
    for (const [index, row] of rows.entries()) {
      if (!row.source_text?.trim()) { warnings.push(`Row ${index + 2}: missing source`); continue; }
      const key = JSON.stringify([row.segment_id, row.url_hash || '', row.source_text]);
      if (seen.has(key)) { warnings.push(`Row ${index + 2}: duplicate case`); continue; }
      seen.add(key);
      const paired = Boolean(row.old_od_translation?.trim() && row.july_2026_od_translation?.trim());
      if (!paired) warnings.push(`Row ${index + 2}: incomplete old/July pair`);
      if (paired && row.old_od_translation === row.july_2026_od_translation) warnings.push(`Row ${index + 2}: identical old/July output`);
      cases.push({ caseId: `csv:${cases.length + 1}`, id: 'csv_imported', lang: 'es', sourceLanguage: 'en',
        source: row.source_text, origin: 'import',
        oldOutput: row.old_od_translation || '', julyOutput: row.july_2026_od_translation || '', paired,
        reviewTopics: ['meaning_and_entity_roles'] });
    }
    return { cases, warnings };
  }

  function importCorpus(corpus) {
    if (corpus?.schemaVersion !== 1 || corpus.kind !== 'translation-quality-corpus' ||
        corpus.source !== 'en' || typeof corpus.target !== 'string' || !corpus.target ||
        !Array.isArray(corpus.cases) || corpus.cases.length === 0) {
      throw new Error('Expected a version-1 translation-quality-corpus with English source cases.');
    }
    const seen = new Set();
    const imported = corpus.cases.map(test => {
      if (!test || typeof test.caseId !== 'string' || !test.caseId || seen.has(test.caseId) ||
          typeof test.source !== 'string' || !test.source.trim() || typeof test.id !== 'string' ||
          test.lang !== corpus.target || test.sourceLanguage !== corpus.source) {
        throw new Error('Corpus cases must have unique IDs, source text, and matching language pairs.');
      }
      seen.add(test.caseId);
      const result = { caseId: test.caseId, id: test.id, source: test.source, lang: test.lang,
        sourceLanguage: test.sourceLanguage, origin: 'import' };
      if (test.regressionRule !== undefined) {
        if (!regressions.rules.includes(test.regressionRule)) throw new Error(`Invalid regression rule in ${test.caseId}`);
        result.regressionRule = test.regressionRule;
      }
      if (test.expectedInvariant !== undefined) {
        if (typeof test.expectedInvariant !== 'string' || !test.expectedInvariant.trim()) {
          throw new Error(`Invalid expected invariant in ${test.caseId}`);
        }
        result.expectedInvariant = test.expectedInvariant;
      }
      if (test.minNewlines !== undefined) {
        if (!Number.isInteger(test.minNewlines) || test.minNewlines < 1) {
          throw new Error(`Invalid minNewlines in ${test.caseId}`);
        }
        result.minNewlines = test.minNewlines;
      }
      if (test.minTabs !== undefined) {
        if (!Number.isInteger(test.minTabs) || test.minTabs < 1) {
          throw new Error(`Invalid minTabs in ${test.caseId}`);
        }
        result.minTabs = test.minTabs;
      }
      if (test.maxLength !== undefined) {
        if (!Number.isInteger(test.maxLength) || test.maxLength < 1) {
          throw new Error(`Invalid maxLength in ${test.caseId}`);
        }
        result.maxLength = test.maxLength;
      }
      if (test.requireStreamingParity !== undefined) {
        if (typeof test.requireStreamingParity !== 'boolean') {
          throw new Error(`Invalid requireStreamingParity in ${test.caseId}`);
        }
        result.requireStreamingParity = test.requireStreamingParity;
      }
      for (const field of ['mustPreserve', 'mustNotContain', 'mustContainAny', 'exactTokens', 'reviewTopics', 'acceptedOutputs']) {
        if (test[field] !== undefined) {
          if (!Array.isArray(test[field]) || test[field].some(value => typeof value !== 'string' || !value)) {
            throw new Error(`Invalid ${field} in ${test.caseId}`);
          }
          result[field] = [...test[field]];
        }
      }
      for (const field of ['oldOutput', 'julyOutput', 'baselineOutput']) {
        if (test[field] !== undefined) {
          if (typeof test[field] !== 'string') throw new Error(`Invalid ${field} in ${test.caseId}`);
          result[field] = test[field];
        }
      }
      return result;
    });
    return { cases: imported, warnings: [], target: corpus.target };
  }

  function snapshotCases(run) {
    if (!Array.isArray(run.defects) || typeof run.complete !== 'boolean') {
      throw new Error('Expected run results and a completion status.');
    }
    if (!run.complete && !Array.isArray(run.corpus)) {
      throw new Error('Incomplete runs must include their planned corpus.');
    }
    const cases = run.corpus || run.defects;
    for (const rows of [cases, run.defects]) {
      if (rows.some(row => !row || typeof row.caseId !== 'string' || !row.caseId || typeof row.source !== 'string') ||
          new Set(rows.map(row => row.caseId)).size !== rows.length) {
        throw new Error('Snapshots contain invalid or duplicate case IDs.');
      }
    }
    const planned = new Map(cases.map(row => [row.caseId, row]));
    for (const row of run.defects) {
      if (planned.get(row.caseId)?.source !== row.source) throw new Error(`Unexpected result or source changed for ${row.caseId}`);
      for (const outcome of [row, row.streaming].filter(Boolean)) {
        if ((outcome.output !== undefined && typeof outcome.output !== 'string') ||
            (outcome.error !== undefined && typeof outcome.error !== 'string') ||
            (outcome.partialOutput !== undefined && typeof outcome.partialOutput !== 'string')) {
          throw new Error(`Invalid outcome for ${row.caseId}`);
        }
      }
    }
    return cases;
  }

  function compareOutcome(old, result) {
    const status = row => !row || row.status === 'not_run' ? 'not_run' :
      row.error !== undefined || row.status === 'error' || row.status === 'aborted' ? 'error' :
      typeof row.output === 'string' ? 'ok' : 'not_run';
    const beforeStatus = status(old);
    const afterStatus = status(result);
    const beforeVerdict = old?.humanVerdict || old?.semanticVerdict || 'unreviewed';
    const afterVerdict = result?.humanVerdict || result?.semanticVerdict || 'unreviewed';
    const state = beforeStatus === 'not_run' || afterStatus === 'not_run' ? 'not_run' :
      beforeStatus === 'ok' && afterStatus === 'error' ? 'execution_regression' :
      beforeStatus === 'error' && afterStatus === 'ok' ? 'execution_recovery' :
      beforeStatus === 'error' && afterStatus === 'error' ? 'execution_error' :
      old.pass && !result.pass ? 'check_regression' :
      !old.pass && result.pass ? 'check_improvement' :
      beforeVerdict === 'acceptable' && afterVerdict === 'defect' ? 'semantic_regression' :
      beforeVerdict === 'defect' && afterVerdict === 'acceptable' ? 'semantic_improvement' :
      beforeVerdict !== afterVerdict ? 'semantic_review_changed' :
      old.output === result.output ? 'unchanged_output' : 'changed_needs_review';
    return { state, beforeStatus, afterStatus, before: old?.output, after: result?.output,
      beforeError: old?.error, afterError: result?.error,
      beforeReason: old?.reason, afterReason: result?.reason,
      beforePartialOutput: old?.partialOutput, afterPartialOutput: result?.partialOutput,
      beforeChunks: old?.chunks, afterChunks: result?.chunks,
      beforeFailures: old?.failures, afterFailures: result?.failures,
      beforeVerdict, afterVerdict,
      changed: beforeStatus !== afterStatus || old?.output !== result?.output || old?.error !== result?.error ||
        old?.partialOutput !== result?.partialOutput || beforeVerdict !== afterVerdict };
  }

  function compare(current, prior) {
    if (Boolean(current.compareStreaming) !== Boolean(prior.compareStreaming) ||
        current.harnessVersion !== prior.harnessVersion) {
      throw new Error('Snapshots use different execution modes or harness versions.');
    }
    if (current.source !== prior.source || current.target !== prior.target ||
        current.corpusHash !== prior.corpusHash || current.validatorVersion !== prior.validatorVersion) {
      throw new Error('Snapshots differ in language pair, corpus, or validator version.');
    }
    const cases = snapshotCases(current);
    const priorCases = new Map(snapshotCases(prior).map(row => [row.caseId, row]));
    if (cases.length !== priorCases.size) throw new Error('Snapshots contain different planned case IDs.');
    const previous = new Map(prior.defects.map(result => [result.caseId, result]));
    const results = new Map(current.defects.map(result => [result.caseId, result]));
    const indexRequests = run => {
      const requests = new Map();
      for (const request of run.requests || []) {
        const key = JSON.stringify([request.input, request.api]);
        requests.set(key, requests.has(key) ? null : request);
      }
      return requests;
    };
    const requestIndexes = new Map([[prior, indexRequests(prior)], [current, indexRequests(current)]]);
    const outcome = (run, row, spec, api) => {
      const value = api === 'streaming' ? row?.streaming : row;
      if (!value) return { status: 'not_run', reason: run.initializationError || run.error || run.stopReason || 'No result recorded.' };
      const request = requestIndexes.get(run).get(JSON.stringify([spec.source, api]));
      return { ...request, ...value };
    };
    return cases.map(spec => {
      if (!priorCases.has(spec.caseId)) throw new Error(`Snapshot is missing case ${spec.caseId}`);
      if (priorCases.get(spec.caseId).source !== spec.source) throw new Error(`Source changed for ${spec.caseId}`);
      const old = previous.get(spec.caseId);
      const result = results.get(spec.caseId);
      const standard = compareOutcome(outcome(prior, old, spec, 'standard'), outcome(current, result, spec, 'standard'));
      const streaming = current.compareStreaming ?
        compareOutcome(outcome(prior, old, spec, 'streaming'), outcome(current, result, spec, 'streaming')) : undefined;
      const states = [standard.state, streaming?.state];
      const state = ['execution_regression', 'not_run', 'execution_error', 'execution_recovery',
        'check_regression', 'semantic_regression', 'check_improvement', 'semantic_improvement',
        'semantic_review_changed', 'changed_needs_review', 'unchanged_output'].find(value => states.includes(value));
      return { caseId: spec.caseId, source: spec.source, ...standard, state, standard,
        ...(streaming ? { streaming } : {}) };
    });
  }

  const cases = [
    { caseId: 'check:compact-quantity', id: 'placeholder_leak', lang: 'es', source: 'The sample contains 2k entries.', mustPreserve: ['2k'] },
    { caseId: 'check:bare-domain', id: 'placeholder_leak', lang: 'es', source: 'Read the guide at example.org.', mustPreserve: ['example.org'] },
    { caseId: 'check:tagged-links', id: 'marker_structure', lang: 'es', source: 'Open <b10>https://example.com/guide</b10>, <b11>https://example.org/help</b11> or <b12>https://example.net/about</b12>. Ask for assistance.', mustPreserve: ['https://example.com/guide', 'https://example.org/help', 'https://example.net/about'] },
    { caseId: 'check:version-time', id: 'numeric_roles', lang: 'es', source: 'The editor updated to 2.8.15.<b10></b10> <b11>3 hours ago</b11>', mustPreserve: ['2.8.15'], reviewTopics: ['time_phrase_and_marker_content'] },
    { caseId: 'check:large-count', id: 'numeric_roles', lang: 'es', source: 'Search over 2M records and save the matching entries.', reviewTopics: ['magnitude_and_connectors'] },
    { caseId: 'check:singular-count', id: 'numeric_roles', lang: 'es', source: '1 message remains unread.', reviewTopics: ['count_agreement_and_added_content'] },
    { caseId: 'check:units-resolution', id: 'numeric_roles', lang: 'es', source: 'The camera records 60fps video at 4K resolution.', reviewTopics: ['units_and_word_order'] },
    { caseId: 'check:platform-label', id: 'partial_untranslated', lang: 'es', source: 'Install the 64-bit application on Windows 11.', mustPreserve: ['Windows'], reviewTopics: ['bit_depth_translation'] },
    { caseId: 'check:discount', id: 'partial_untranslated', lang: 'es', source: 'Get 15% off the sample bundle.', mustNotContain: ['off'], reviewTopics: ['discount_meaning'] },
    { caseId: 'quantity:budget', id: 'numeric_roles', lang: 'zh-hans', source: 'The fictional project has a $42 billion budget and a $25 monthly subscription.', reviewTopics: ['budget_42_billion_USD', 'subscription_25_USD_per_month'] },
    { caseId: 'control:decimal', id: 'numeric_control', lang: 'es', source: '0.1176', mustPreserve: ['0.1176'] },
    { caseId: 'control:literal-marker', id: 'marker_collision', lang: 'es', source: 'Keep <b9000></b9000> and visit https://example.com.', mustPreserve: ['https://example.com'] },
    { caseId: 'unicode:latin', id: 'unicode_case', lang: 'es', source: 'The product code is ÉCOLE-ÜBER.', mustPreserve: ['ÉCOLE-ÜBER'] },
    { caseId: 'repetition:short', id: 'repetition', lang: 'es', source: 'yooooooooooo', reviewTopics: ['runaway_generation'] },
    { caseId: 'coverage:long', id: 'clause_coverage', lang: 'es', source: Array.from({ length: 30 }, (_, index) => `The parcel for department ${index + 1} arrives on Monday.`).join(' ') + ' The final parcel is cancelled, not delayed.', reviewTopics: ['all_departments_present', 'final_clause_and_negation', 'segment_join_spacing'] },
  ];

  const reportCases = [
    { key: 'brands', id: 'brand_preservation', source: 'Open YouTube, Discord, and Twitch.', mustPreserve: ['YouTube', 'Discord', 'Twitch'], exactTokens: ['YouTube', 'Discord', 'Twitch'] },
    { key: 'products', id: 'brand_preservation', source: 'Use GitHub Copilot with Microsoft Teams.', mustPreserve: ['GitHub Copilot', 'Microsoft Teams'], exactTokens: ['GitHub Copilot', 'Microsoft Teams'] },
    ...['12 MB', '12mb', '12MB', '208.96 MB'].map((source, index) => ({
      key: `unit-${index}`, id: 'unit_consistency', source, mustPreserve: [source.match(/[\d.]+/)[0]],
      reviewTopics: ['unit_magnitude_and_identity', 'unit_spacing_and_case_consistency'],
    })),
    { key: 'decimal', id: 'numeric_control', source: '12.34', mustPreserve: ['12.34'], reviewTopics: ['not_a_calendar_date'] },
    { key: 'units-in-prose', id: 'unit_consistency', source: 'The download is 208.96 MB and takes 12 minutes.', mustPreserve: ['208.96', '12'], reviewTopics: ['units_and_numeric_roles'] },
    { key: 'code', id: 'code_preservation', source: 'Run git status --short before continuing.', mustPreserve: ['git status --short'], exactTokens: ['git status --short'] },
    { key: 'entities', id: 'entity_preservation', source: 'Email first.last+tag@example.com or visit https://example.com/docs?v=12.34.', reviewTopics: ['surrounding_prose_translated'] },
    { key: 'newlines', id: 'structured_text', source: 'Status\n Ready\n Count: 12\n Next update: tomorrow.', mustPreserve: ['12'], reviewTopics: ['no_spurious_colons_or_tokens', 'line_structure_and_clause_coverage'] },
    { key: 'tag-meaning', id: 'marker_content', source: 'Open the <b10>GitHub app</b10> on your Windows 11 computer.', mustPreserve: ['Windows', '11', 'GitHub'], reviewTopics: ['entire_translation_of_GitHub_app_inside_b10', 'not_just_balanced_tags'] },
    { key: 'tag-price', id: 'marker_content', source: 'Try the sample service.<b10></b10><b11></b11><b12>A plan costs <b20>$7.50</b20>/month</b12>.', mustPreserve: ['7.50'], reviewTopics: ['price_inside_b20', 'monthly_plan_clause_inside_b12', 'empty_tags_preserved'] },
    { key: 'dom-whitespace-citation', id: 'marker_content', source: 'different attacks on<b10>  </b10>... different parties of ladies, in as many different streets, at the same period of time, we may conclude, to a certainty of conviction, that there must be a gang, or, at all events, there must certainly be several of these horrid monsters<b11>  </b11>...<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>', mustPreserve: ['17', '<b40>[</b40>', '<b41>]</b41>'], exactTokens: ['17', '<b40>[</b40>', '<b41>]</b41>'], reviewTopics: ['opening_clause_preserved_before_b10', 'multi_space_empty_tags_and_nested_citation_preserved'] },
    { key: 'multi-number-dom-citation', id: 'marker_content', source: 'In 1999, users launched a campaign at <b10>Windows Refund Center</b10><b11><b20><b30><b40>[</b40>62<b41>]</b41></b30></b20></b11> for <b12>Windows 98</b12><b13><b20><b30><b40>[</b40>63<b41>]</b41></b30></b20></b13>. On October 22, 2009, the <b14>Free Software Foundation</b14> campaigned against <b15>Windows 7</b15> and <b16>Windows 8</b16> systems<b17><b20><b30><b40>[</b40>64<b41>]</b41></b30></b20></b17>.', mustPreserve: ['1999', '62', '98', '63', '22', '2009', '7', '8', '64'], reviewTopics: ['nested_citation_tags_intact_across_4_marker_npf_split'] },
    { key: 'dense-nested-dom-citations', id: 'marker_content', source: 'The January 1975 issue of <b10><b20>Popular Electronics</b20></b10> featured <b11>Micro Instrumentation and Telemetry Systems</b11>\'s <b12>Altair 8800</b12> microcomputer,<b13><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b13> inspiring <b14>Paul Allen</b14> and <b15>Bill Gates</b15> to develop a <b16>BASIC</b16> interpreter in 1975 for <b17>8080</b17> CPUs<b18><b20><b30><b40>[</b40>6<b41>]</b41></b30></b20></b18>.', mustPreserve: ['1975', '8800', '5', '8080', '6'], reviewTopics: ['inline_number_tags_not_split_across_subsegments'] },
    { key: 'lead-paragraph-16-dom-tags', id: 'marker_content', source: '<b10>Microsoft</b10> (<b11>English</b11><b12>: </b12><b13>Microsoft Corporation</b13>) is an American <b14>multinational</b14> company and <b15>technology</b15> conglomerate working in <b16>computer technology</b16>,<b17><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b17> whose revenue for 2016 exceeded 85 billion <b18>dollars</b18> as of 2016.<b19><b20><b30><b40>[</b40>6<b41>]</b41></b30></b20></b19> It develops, manufactures, and licenses a wide range of <b110>software</b110> for <b111>computing</b111>. The company is headquartered in the suburbs of <b112>Redmond</b112>, <b113>Seattle</b113>, <b114>Washington</b114>, <b115>United States</b115>.', mustPreserve: ['5', '2016', '6'], reviewTopics: ['three_digit_dom_tags_b110_to_b115_and_final_sentence_preserved'] },
    { key: 'market-cap-subscription', id: 'numeric_roles', regressionRule: 'budget', source: 'Microsoft added $154 billion in market cap after announcing a $30 monthly AI subscription.', mustPreserve: ['30'], reviewTopics: ['market_cap_154B_scale_and_30_subscription_not_swapped'] },
    { key: 'time-am-pm-conversion', id: 'numeric_roles', source: 'Jun 12, 4:05 PM. Available M-F 9 AM to 6 PM.', mustPreserve: ['12', '05', '9'], allowedTokens: { '05': ['05', '5분', '5分'] }, mustNotContain: ['16:4:05', '9 9', 'de 9 a 9', '6 p. m. 6'], reviewTopics: ['no_hybrid_24h_12h_time_or_duplicated_hour'] },
    { key: 'month-day-year-order', id: 'numeric_roles', source: 'Published May 20, 2017. Born April 19.', mustPreserve: ['20', '2017', '19'], mustNotContain: ['5 月 2017 日', '5月2017日', '19 年 4 月', '19年4月'], reviewTopics: ['day_and_year_roles_preserved_in_date_reordering'] },
    { key: 'decimal-million-billion', id: 'numeric_roles', source: 'The video reached 4.1 million views after a €4.34 billion fine.', mustNotContain: ['4.1 万', '4.1万', '4.34 millones', '4,34 millones', '4.34 亿', '4.34億'], reviewTopics: ['decimal_million_and_billion_scales_converted'] },
    { key: 'bare-and-negative-number', id: 'numeric_control', source: '1684\n-22', mustPreserve: ['1684', '-22'], exactTokens: ['1684', '-22'], mustNotContain: ['1684年', '1684 年', '△22'], reviewTopics: ['no_spurious_year_suffix_or_triangle_minus'] },
    { key: 'dotnet-version-modifier', id: 'brand_preservation', source: 'ASP.NET Core Runtime 8 icon', mustPreserve: ['ASP.NET', '8'], exactTokens: ['ASP.NET'], mustNotContain: ['Icono 8 de ASP.NET', 'Ícono 8 de ASP.NET'], reviewTopics: ['version_number_stays_attached_to_runtime'] },
    { key: 'brand-tag', id: 'marker_content', source: 'Compare <b10>GitHub</b10> with <b11><b20>GitLab</b20></b11> for this example.', mustPreserve: ['GitHub', 'GitLab'], exactTokens: ['GitHub', 'GitLab'], reviewTopics: ['brand_names_inside_original_tags'] },
    { key: 'cjk-format', id: 'structured_text', source: 'Name: GitHub Copilot\n Size: 12.34 MB\n Language: English', mustPreserve: ['GitHub Copilot', '12.34'], exactTokens: ['GitHub Copilot'], reviewTopics: ['no_added_in_English_annotation', 'no_spurious_tokens', 'unit_identity'] },
    { key: 'segmentation', id: 'api_segmentation', source: Array.from({ length: 30 }, (_, index) => `The parcel for department ${index + 1} arrives on Monday.`).join(' ') + ' The final parcel is cancelled, not delayed.', reviewTopics: ['standard_streaming_clause_parity', 'segment_join_spacing', 'final_negation'] },
  ];
  for (const lang of ['es', 'ja', 'zh-hans']) {
    for (const { key, ...test } of reportCases) {
      cases.push({ ...test, lang, sourceLanguage: 'en', caseId: `report:${lang}:${key}` });
    }
  }

  function getCases(target) {
    if (typeof target !== 'string' || !target.trim() || target === 'en') return [];
    if (['es', 'ja', 'zh-hans'].includes(target)) {
      return cases.filter(row => row.lang === target).map(row => ({ ...row }));
    }
    const baseChecks = cases
      .filter(row => !row.caseId.startsWith('report:'))
      .map(row => ({
        ...row,
        caseId: `${row.caseId}:${target}`,
        lang: target,
        sourceLanguage: 'en',
        ...(row.mustPreserve ? { mustPreserve: [...row.mustPreserve] } : {}),
        ...(row.mustNotContain ? { mustNotContain: [...row.mustNotContain] } : {}),
        ...(row.reviewTopics ? { reviewTopics: [...row.reviewTopics] } : {}),
      }));
    const targetReports = reportCases.map(({ key, ...test }) => ({
      ...test,
      lang: target,
      sourceLanguage: 'en',
      caseId: `report:${target}:${key}`,
      ...(test.mustPreserve ? { mustPreserve: [...test.mustPreserve] } : {}),
      ...(test.allowedTokens ? { allowedTokens: structuredClone(test.allowedTokens) } : {}),
      ...(test.mustNotContain ? { mustNotContain: [...test.mustNotContain] } : {}),
      ...(test.exactTokens ? { exactTokens: [...test.exactTokens] } : {}),
      ...(test.reviewTopics ? { reviewTopics: [...test.reviewTopics] } : {}),
    }));
    return [...baseChecks, ...targetReports];
  }

  const api = { VERSION, occurrences, markerStructure, placeholderLeaks, evaluate, importRows, importCorpus, snapshotCases, compare, cases, getCases };
  root.QualityChecks = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const regressions = require('./regressions.js');
const checks = require('./checks.js');

function spec(target, name) {
  const row = regressions.getCases(target).find(item => item.caseId === `focused:${name}`);
  assert(row);
  return row;
}

test('UMD exposes version1 and identical stable twenty-five-case multilingual public corpora', () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./regressions.js'), 'utf8'), context, {timeout: 1000});
  assert.equal(context.QualityRegressions.VERSION, '3');
  const ids = regressions.getCases('es').map(row => row.caseId);
  for (const target of ['es', 'ja', 'zh-hans']) {
    const cases = regressions.getCases(target);
    assert.equal(cases.length, 47);
    assert.deepEqual(cases.map(row => row.caseId), ids);
    assert(cases.every(row => row.sourceLanguage === 'en' && row.lang === target &&
      regressions.rules.includes(row.regressionRule) && row.expectedInvariant));
    assert.equal(spec(target, 'passages').source.length, 5950);
    assert.equal(spec(target, 'fields').source, 'Status\n Ready\n Count: 12\n Next update: tomorrow.');
    assert.ok(spec(target, 'market-cap-subscription').source.includes('$154 billion'));
    assert.ok(spec(target, 'dom-whitespace-citation').source.includes('<b10>  </b10>'));
    assert.ok(spec(target, 'multi-number-dom-citation').source.includes('<b17><b20><b30><b40>[</b40>64<b41>]</b41></b30></b20></b17>'));
    assert.ok(spec(target, 'dense-nested-dom-citations').source.includes('<b17>8080</b17>'));
    assert.ok(spec(target, 'lead-paragraph-16-dom-tags').source.includes('<b111>computing</b111>'));
    assert.deepEqual(spec(target, 'literal-phrasefix-syntax').mustPreserve, ['42', 'qa@example.com']);
    assert.deepEqual(spec(target, 'batch-padding-acropora').mustNotContain, ['Acropura']);
    assert.deepEqual(spec(target, 'time-am-pm-conversion').mustNotContain, ['16:4:05', '9 9', 'de 9 a 9', '6 p. m. 6']);
    assert.deepEqual(spec(target, 'month-day-year-order').mustNotContain, ['5 月 2017 日', '5月2017日', '19 年 4 月', '19年4月']);
    assert.ok(spec(target, 'decimal-million-billion').mustNotContain.includes('4.1 万'));
    assert.deepEqual(spec(target, 'bare-and-negative-number').mustNotContain, ['1684年', '1684 年', '△22']);
    assert.deepEqual(spec(target, 'dotnet-version-modifier').mustNotContain, ['Icono 8 de ASP.NET', 'Ícono 8 de ASP.NET']);
    assert.ok(spec(target, 'cli-flags-acronyms').exactTokens.includes('--enable-features=TranslationAPI'));
    assert.deepEqual(spec(target, 'compact-scale-vs-unit-code').exactTokens, ['4b', '12k']);
    assert.equal(spec(target, 'nbsp-newline-boundary').minNewlines, 1);
    assert.ok(spec(target, 'polysemy-game-jam').mustNotContain.includes('果酱'));
    assert.equal(spec(target, 'tsv-tab-delimiters').minTabs, 6);
    assert.equal(spec(target, 'single-tab-key-value').minTabs, 3);
    assert.ok(spec(target, 'streaming-abbreviation-split').source.includes('Dr. Elena Vasquez'));
    assert.ok(spec(target, 'markdown-inline-code').exactTokens.includes('`npm install`'));
    assert.ok(spec(target, 'rtl-negative-temperature').mustNotContain.includes('--15'));
    assert.ok(spec(target, 'windows-path-and-mention').exactTokens.includes('@MicrosoftEdge'));
    assert.ok(spec(target, 'elongated-repetition-guard').source.includes('yooooooooooo'));
    assert.equal(spec(target, 'elongated-repetition-guard').maxLength, 48);
    assert.equal(spec(target, 'streaming-abbreviation-split').requireStreamingParity, true);
    assert.ok(spec(target, 'meeting-timezone-repetition').mustPreserve.includes('882-8080'));
    assert.ok(spec(target, 'negated-flight-count').mustPreserve.includes('12'));
    assert.equal(spec(target, 'negated-flight-count').regressionRule, 'negated_subset');
    assert.deepEqual(cases.slice(-3).map(row => row.exactTokens[0]), ['Б', 'Ԁ', 'É']);
  }
  const altered = regressions.getCases('es');
  altered.find(item => item.caseId === 'focused:opaque').exactTokens[0] = 'mutated';
  assert.equal(spec('es', 'opaque').exactTokens[0], 'support@example.com');
  assert.equal(regressions.getCases('fr').length, 47);
  assert.equal(regressions.getCases('zh-hant').length, 47);
  const revZh = regressions.getReverseCases('zh-hans', 'en');
  assert.equal(revZh.length, 14);
  assert.ok(revZh.every(row => row.sourceLanguage === 'zh-hans' && row.lang === 'en' && row.expectedInvariant));
  assert.ok(revZh.find(row => row.caseId === 'reverse:zh-hans:billion-scale').mustNotContain.includes('420 billion'));
  assert.ok(revZh.find(row => row.caseId === 'reverse:zh-hans:dom-cjk-comma-and-price').mustNotContain.includes('</b10>，'));
  const revDe = regressions.getReverseCases('de', 'en');
  assert.equal(revDe.length, 14);
  const deSafety = revDe.find(row => row.caseId === 'reverse:de:allcaps-safety-negation');
  assert.ok(deSafety.mustNotContain.includes('NICHT'));
  assert.ok(deSafety.mustNotContain.includes('PAS'));
  assert.equal(checks.evaluate(deSafety, 'Warning: unplug the device during the update, or permanent data loss will occur.').pass, false);
  assert.equal(checks.evaluate(deSafety, 'Warning: Do not unplug the device during the update, or permanent data loss will occur.').pass, true);
  const deContrast = revDe.find(row => row.caseId === 'reverse:de:contrastive-negation');
  assert.equal(checks.evaluate(deContrast, 'The price dropped by 50%, not 15%. Never delete your account.').pass, false);
  assert.equal(checks.evaluate(deContrast, 'The price dropped by 15%, not 50%. Do not delete your account.').pass, true);
  for (const src of ['ar', 'nl', 'sv', 'id', 'cs']) {
    const rev = regressions.getReverseCases(src, 'en');
    assert.equal(rev.length, 14);
    assert.ok(rev.every(row => row.sourceLanguage === src && row.lang === 'en'));
  }
  // Sparse reverse templates (he, fa, ta, sw, uz) emit only defined native cases and catch dropped negation
  for (const src of ['he', 'fa', 'ta', 'sw', 'uz']) {
    const rev = regressions.getReverseCases(src, 'en');
    assert.equal(rev.length, 1);
    assert.equal(rev[0].caseId, `reverse:${src}:negated-flight-count`);
    assert.equal(checks.evaluate(rev[0], 'Only 3 of the 12 flights were delayed.').pass, false);
    assert.equal(checks.evaluate(rev[0], 'Only 3 of the 12 flights were not delayed.').pass, true);
  }
  const revZht = regressions.getReverseCases('zh-hant', 'en');
  assert.equal(revZht.length, 14);
  const zhtFlights = revZht.find(r => r.caseId === 'reverse:zh-hant:negated-flight-count');
  assert.equal(checks.evaluate(zhtFlights, 'Only 12 out of 3 flights were not delayed.').pass, false);
  assert.equal(checks.evaluate(zhtFlights, 'Only 3 out of 12 flights were not delayed.').pass, true);
  // Forward negated_subset catches Turkish 3 <-> 12 swap and generic budget catches Uzbek 30 <-> 154 milliard swap
  const trFlight = regressions.getCases('tr').find(r => r.caseId === 'focused:negated-flight-count');
  assert.equal(checks.evaluate(trFlight, '3 uçuştan sadece 12 uçuş ertelenmedi.').pass, false);
  assert.equal(checks.evaluate(trFlight, '12 uçuştan sadece 3 uçuş ertelenmedi.').pass, true);
  const uzMarketCap = regressions.getCases('uz').find(r => r.caseId === 'focused:market-cap-subscription');
  assert.equal(checks.evaluate(uzMarketCap, "Microsoft $ 154 oylik AI obunasini e'lon qilgandan so'ng $ 30 milliard dollarlik bozor kapitaliga qo'shildi.").pass, false);
  const pivotEsJa = regressions.getReverseCases('es', 'ja');
  assert.equal(pivotEsJa.length, 14);
  assert.ok(pivotEsJa.every(row => row.sourceLanguage === 'es' && row.lang === 'ja'));
  const pivotRange = pivotEsJa.find(row => row.caseId === 'reverse:es:shared-scale-range');
  assert.ok(pivotRange.allowedTokens['150'].includes('1億5,000万'));
  assert.throws(() => regressions.getReverseCases('en', 'es'), /Unsupported/);
  assert.throws(() => regressions.getReverseCases('es', 'es'), /Unsupported/);
  assert.throws(() => regressions.getCases('en'), /Unsupported/);
  assert.throws(() => regressions.evaluate({regressionRule: 'guess', lang: 'es'}, 'output'), /Unknown/);
  assert.throws(() => regressions.evaluate({regressionRule: 'budget', lang: 'en'}, 'output'), /Unsupported/);
  assert.deepEqual(regressions.evaluate({regressionRule: 'budget', lang: 'fr', source: 'The budget is $42 billion.'}, 'Le budget est de 42 milliards de dollars.').failures, []);
  assert(regressions.evaluate({regressionRule: 'budget', lang: 'fr', source: 'The budget is $42 billion.'}, 'Le budget est de 42 millions de dollars.').failures.includes('budget_wrong_magnitude'));
  assert.deepEqual(regressions.evaluate({regressionRule: 'budget', lang: 'ar', source: 'The budget is $42 billion.'}, 'الميزانية هي ٤٢ مليار دولار.').failures, []);
  assert(regressions.evaluate({regressionRule: 'budget', lang: 'ar', source: 'The budget is $42 billion.'}, 'الميزانية هي ٤٢ مليون دولار.').failures.includes('budget_wrong_magnitude'));
  assert.deepEqual(regressions.evaluate({regressionRule: 'budget', lang: 'hi', source: 'The budget is $42 billion.'}, 'बजट ४२ अरब डॉलर है।').failures, []);
  assert.ok(regressions.evaluate({regressionRule: 'budget', lang: 'sw', source: 'The budget is $42 billion.'}, 'output')
    .review.includes('budget_magnitude_unrecognized_needs_review'));
  assert.deepEqual(regressions.evaluate({}, 'output'), {failures: [], review: []});
});

test('departments require every numbered Monday-arrival association once and final cancellation/negation', () => {
  const fixtures = {
    es: {clause: id => `El paquete del departamento ${id} llega el lunes.`,
      final: 'El aviso final confirma la cancelación, no el retraso.'},
    ja: {clause: id => `部門${id}の小包は月曜日に到着します。`,
      final: '最終通知では遅延ではなくキャンセルを確認します。'},
    'zh-hans': {clause: id => `部门${id}的包裹将在星期一到达。`,
      final: '最终通知确认取消，而不是延期。'},
  };
  for (const [target, fixture] of Object.entries(fixtures)) {
    const clauses = Array.from({length: 30}, (_, i) => fixture.clause(i + 1));
    const row = spec(target, 'departments');
    assert.deepEqual(regressions.evaluate(row, clauses.join(' ') + fixture.final).failures, []);
    assert(regressions.evaluate(row, clauses.slice(1).join(' ') + fixture.final).failures.includes('department_clause_1: 0'));
    assert(regressions.evaluate(row, clauses.join(' ') + clauses[0] + fixture.final).failures.includes('department_clause_1: 2'));
    assert(regressions.evaluate(row, clauses.join(' ')).failures.includes('final_cancellation_negation'));
    assert(regressions.evaluate(row, clauses.join(' ') + fixture.clause(31) + fixture.final).failures.includes('unexpected_department'));
  }
  const kanji = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '二十一', '二十二', '二十三', '二十四', '二十五', '二十六', '二十七', '二十八', '二十九', '三十'];
  const japanese = kanji.map(id => `第${id}部門の小包は月曜日に届きます。`).join('') +
    fixtures.ja.final;
  assert.deepEqual(regressions.evaluate(spec('ja', 'departments'), japanese).failures, []);
});

test('long-passage keywords are development flags, never human semantic verdicts', () => {
  const row = spec('es', 'passages');
  const text = 'Atención y transformer. Tablas de alineación. Aplicaciones prácticas. Empresas internacionales. Turismo y hospitalidad. Instituciones financieras.';
  const result = regressions.evaluate(row, text);
  assert.deepEqual(result.failures, []);
  assert(result.review.includes('full_passage_semantics_and_synonyms_need_review'));
  assert.equal('humanVerdict' in result, false);
  assert.equal(regressions.evaluate(row, 'Atención y transformer.').failures.length, 5);
});

test('discount versus percentage-of-price and 50-percent negation retain meaning flags', () => {
  for (const [target, good, bad] of [
    ['es', 'Obtenga un 15% de descuento.', 'Obtenga el 15% del paquete.'],
    ['ja', '15%割引です。', '15%の価格です。'],
    ['zh-hans', '享受8.5折优惠。', '价格是15%。'],
  ]) {
    assert.deepEqual(regressions.evaluate(spec(target, 'discount'), good).failures, []);
    assert(regressions.evaluate(spec(target, 'discount'), bad).failures.length);
  }
  for (const [target, good, bad] of [
    ['es', 'El precio bajó un 15%, no un 50%.', 'El precio bajó un 15% y un 50%.'],
    ['ja', '価格は50%ではなく15%下がりました。', '価格は15%と50%下がりました。'],
    ['zh-hans', '价格下降15%，而不是50%。', '价格下降15%和50%。'],
  ]) {
    assert.deepEqual(regressions.evaluate(spec(target, 'negation'), good).failures, []);
    assert(regressions.evaluate(spec(target, 'negation'), bad).failures.includes('percent_meaning_1'));
  }
});

test('budget binds magnitude to language scale, rejects known tenfold/million defects, reviews unknown wording', () => {
  for (const [target, good, bad] of [
    ['es', 'El presupuesto es de 42 mil millones de dólares.', 'El presupuesto es de 42 millones de dólares.'],
    ['es', 'El presupuesto es de 42.000 millones de dólares.', 'El presupuesto es de 42 billones de dólares.'],
    ['ja', '予算は420億ドルです。', '予算は42億ドルです。'],
    ['ja', '予算は四百二十億米ドルです。', '予算は四十二億ドルです。'],
    ['zh-hans', '预算为420亿美元。', '预算为42亿美元。'],
    ['zh-hans', '预算为四百二十亿美元。', '预算为四十二亿美元。'],
  ]) {
    const goodResult = regressions.evaluate(spec(target, 'budget'), good);
    assert.deepEqual(goodResult.failures, []);
    assert(!goodResult.review.some(topic => topic.includes('unrecognized')));
    assert(regressions.evaluate(spec(target, 'budget'), bad).failures.includes('budget_wrong_magnitude'));
    assert(spec(target, 'budget').expectedInvariant.includes('42,000,000,000'));
  }
  const ambiguous = regressions.evaluate(spec('ja', 'budget'), '42 billion USD');
  assert(ambiguous.review.includes('budget_english_scale_carryover_needs_review'));
  const unbound = regressions.evaluate(spec('ja', 'budget'), '予算は42です。億ドルを検討します。');
  assert(unbound.review.includes('budget_magnitude_unrecognized_needs_review'));
  assert(regressions.evaluate(spec('es', 'budget'), '42 cosas y mil millones de dólares').review.includes('budget_magnitude_unrecognized_needs_review'));
  const otherSource = regressions.evaluate({...spec('es', 'budget'), source: 'The budget is $4 billion.'},
    'El presupuesto es de cuatro mil millones de dólares.');
  assert(otherSource.review.includes('budget_rule_requires_controlled_42_billion_source'));
  assert.deepEqual(otherSource.failures, []);

  assert.deepEqual(regressions.evaluate(spec('zh-hans', 'market-cap-subscription'),
    '微软在宣布每月 30 美元的人工智能订阅后,市值增加了 1540 亿美元。').failures, []);
  assert.deepEqual(regressions.evaluate(spec('es', 'market-cap-subscription'),
    'Microsoft agregó $ 154 mil millones en capitalización de mercado después de anunciar una suscripción mensual de IA de $ 30.').failures, []);
  const swappedZh = regressions.evaluate(spec('zh-hans', 'market-cap-subscription'),
    '微软在宣布每月订阅 154 美元的人工智能后,市值增加了 30 亿美元。');
  assert(swappedZh.failures.includes('market_cap_and_subscription_numbers_swapped'));
  const tailZh = regressions.evaluate(spec('zh-hans', 'market-cap-subscription'),
    '微软在宣布每月订阅 AI 后增加了 154 亿美元的市值 30');
  assert(tailZh.failures.includes('subscription_number_appended_at_tail'));
  assert(tailZh.failures.includes('budget_wrong_magnitude'));
});

test('message quantity is not a detached number or identifier; entity and unread role remain visible', () => {
  for (const [target, good, bad] of [
    ['es', '1 mensaje permanece sin leer.', '1 permanece sin leer.'],
    ['ja', '未読のメッセージが1件あります。', '1件が未読です。'],
    ['ja', '1 メッセージは未読のままです。', '2 メッセージは未読のままです。'],
    ['zh-hans', '有1条消息未读。', '1条未读。'],
  ]) {
    assert.deepEqual(regressions.evaluate(spec(target, 'message'), good).failures, []);
    assert(regressions.evaluate(spec(target, 'message'), bad).failures.length > 0);
  }
  assert(regressions.evaluate(spec('es', 'message'), 'El mensaje número 1 está sin leer.').failures.includes('message_quantity_replaced_by_identifier'));
  assert(regressions.evaluate(spec('es', 'message'), '2 mensajes siguen sin leer.').failures.includes('message_quantity_unrecognized'));
});

test('bank, idiom, fields and date keep mandatory review and only targeted defect flags', () => {
  assert(regressions.evaluate(spec('es', 'bank'), 'La orilla cerca del río cerró temprano.').failures.includes('financial_bank_replaced_by_riverbank'));
  assert.deepEqual(regressions.evaluate(spec('es', 'bank'), 'El banco cerca de la orilla cerró temprano.').failures, []);
  assert(regressions.evaluate(spec('es', 'idiom'), 'Llueven gatos y perros afuera.').failures.includes('literal_raining_animals'));
  assert.deepEqual(regressions.evaluate(spec('es', 'idiom'), 'No llueven gatos y perros; llueve mucho.').failures, []);
  assert(regressions.evaluate(spec('es', 'fields'), 'Estado: Listacaba la próxima actualización: mañana. 12').failures.includes('four_field_lines_not_preserved'));
  assert(regressions.evaluate(spec('es', 'fields'), 'Estado\nListo\nReferencia: 12\nPróxima actualización: mañana.').failures.includes('invented_reference_field'));
  assert(regressions.evaluate(spec('es', 'fields'), 'Estado\nListo\nListo\nPróxima actualización: mañana.').failures.includes('repeated_field_line'));
  for (const name of ['bank', 'idiom', 'fields', 'datetime', 'opaque', 'literal-braces', 'url-query-boundary', 'literal-collision']) {
    const result = regressions.evaluate(spec('es', name), spec('es', name).source);
    assert(result.review.includes('expected_invariant_requires_human_review'));
    assert.equal('humanVerdict' in result, false);
  }
  assert.deepEqual(regressions.evaluate(spec('ja', 'datetime'), '会議は2025年3月15日午後2時30分に予定されています。').failures, []);
  assert(regressions.evaluate(spec('ja', 'datetime'), '会議は 3 月 15 日、2025 の午後 {2 時 3 分に予定されています。 2 30').failures.includes('datetime_time_corrupted_or_detached'));
  assert(regressions.evaluate(spec('zh-hans', 'datetime'), '会议定于 3 月 15 日 2025 下午 {2:30 举行。 2').failures.includes('datetime_time_corrupted_or_detached'));
  const clauses14 = Array.from({length: 14}, (_, i) => `部門${101 + i}の小包は月曜日に到着します。`);
  assert.deepEqual(regressions.evaluate(spec('ja', 'fourteen-departments'), clauses14.join(' ') + '最終通知では遅延ではなくキャンセルを確認します。').failures, []);
  assert(regressions.evaluate(spec('ja', 'fourteen-departments'), clauses14.slice(1).join(' ') + '最終通知では遅延ではなくキャンセルを確認します。').failures.includes('department_clause_101: 0'));
});

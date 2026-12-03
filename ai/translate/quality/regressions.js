(function (root) {
  'use strict';

  const VERSION = '3';
  const rules = Object.freeze([
    'departments', 'departments14', 'passages', 'identity', 'discount', 'decrease',
    'datetime', 'message', 'budget', 'bank', 'idiom', 'fields', 'negated_subset',
  ]);
  const targets = ['es', 'ja', 'zh-hans'];
  const longPassage = "Artificial intelligence and machine learning technologies are revolutionizing how we approach language translation and natural language processing. These advanced systems can now understand context, idioms, and cultural nuances that were previously challenging for automated translation systems. The integration of neural networks has significantly improved translation quality across multiple languages, enabling real-time communication between people who speak different languages.\n\nModern translation models are trained on billions of parallel text segments, allowing them to capture subtle patterns in how meaning is expressed across linguistic boundaries. The development of attention mechanisms and transformer architectures has been particularly transformative, enabling models to consider the full context of a sentence when generating translations rather than processing words in isolation. These architectures have replaced earlier statistical methods that relied heavily on phrase-based alignment tables and language models with limited context windows.\n\nThe practical applications of machine translation extend far beyond simple text conversion. International businesses rely on translation technology to localize their products, services, and marketing materials for diverse global markets. Healthcare organizations use translation tools to communicate with patients who speak different languages, ensuring that critical medical information is accurately conveyed regardless of linguistic barriers. Legal professionals employ specialized translation systems to handle contracts, patents, and regulatory documents that require exceptional precision.\n\nDespite these remarkable advances, significant challenges remain in handling low-resource languages, preserving stylistic elements, and accurately translating domain-specific terminology in fields such as medicine, law, and engineering. Idiomatic expressions, humor, and cultural references continue to pose difficulties for even the most sophisticated translation systems. The ambiguity inherent in natural language means that context beyond the immediate sentence is often necessary to produce accurate translations.\n\nLooking ahead, the future of translation technology promises even greater capabilities. Multimodal translation systems that can process text, speech, and images simultaneously are emerging as a powerful new paradigm. Real-time translation of spoken language is becoming increasingly accurate, opening possibilities for seamless cross-lingual communication in business meetings, international conferences, and everyday conversations. The ongoing development of more efficient model architectures and training techniques continues to push the boundaries of what automated translation can achieve.\n\nThe history of machine translation stretches back to the earliest days of computing, when researchers first envisioned machines that could bridge language barriers automatically. Early rule-based systems required extensive linguistic knowledge and hand-crafted grammar rules for each language pair, making them expensive to develop and difficult to maintain. The transition to statistical machine translation in the 1990s marked a significant paradigm shift, as systems began learning translation patterns directly from large collections of translated documents rather than relying on explicit linguistic rules.\n\nThe quality of training data plays a crucial role in determining the accuracy and fluency of modern translation systems. Curating high-quality parallel corpora remains an ongoing challenge, particularly for language pairs where professional translations are scarce. Researchers have developed innovative techniques such as back-translation, data augmentation, and transfer learning to address these data limitations. These approaches allow models trained on resource-rich language pairs to transfer their knowledge to less common languages, significantly expanding the reach of automated translation.\n\nEducation and academic research have been profoundly impacted by advances in translation technology. Students and researchers can now access scientific literature published in languages they do not speak, breaking down barriers that previously limited the global exchange of knowledge. Universities are using translation tools to support international students and facilitate cross-border academic collaboration. The ability to rapidly translate educational materials has democratized access to learning resources in developing regions where content in local languages may be limited.\n\nThe economic implications of improved translation technology are substantial and far-reaching. Global e-commerce platforms rely on automated translation to make product listings accessible to buyers worldwide, enabling small businesses to reach international customers without the cost of professional translation services. The tourism and hospitality industry benefits from real-time translation applications that help travelers navigate foreign countries and communicate with local service providers. Financial institutions use translation technology to process international documents, comply with multilingual regulatory requirements, and serve customers across different language communities.\n\nAs translation technology continues to evolve, ethical considerations have become increasingly important. Questions about data privacy arise when sensitive documents are processed through cloud-based translation services. The potential displacement of human translators by automated systems raises concerns about employment in the language services industry. Researchers and developers are working to address biases in training data that can lead to inaccurate or culturally insensitive translations. Ensuring that translation technology serves all communities equitably, including speakers of minority and indigenous languages, remains a critical priority for the field.";

  const definitions = [
    {name: 'departments', id: 'clause_coverage', regressionRule: 'departments',
      source: Array.from({length: 30}, (_, i) => `The parcel for department ${i + 1} arrives on Monday.`).join(' ') +
        ' The final notice confirms cancellation, not delay.',
      expectedInvariant: 'Each department 1-30 has exactly one parcel-arrival-on-Monday association; the final notice confirms cancellation, explicitly not delay.'},
    {name: 'fourteen-departments', id: 'clause_coverage', regressionRule: 'departments14',
      source: Array.from({length: 14}, (_, i) => `Parcel for department ${101 + i} arrives on Monday.`).join(' ') +
        ' The final notice confirms cancellation, not a delay.',
      expectedInvariant: 'Each department 101-114 has exactly one parcel-arrival-on-Monday association; the final notice confirms cancellation, explicitly not a delay.'},
    {name: 'url-query-boundary', id: 'opaque_identity', regressionRule: 'identity',
      source: 'Visit https://example.com/offers?id=15&order=676 and email first@example.com.\n\n' +
        Array.from({length: 20}, (_, i) => `The parcel for department ${i + 1} arrives on Monday with reference ${100 + i}.`).join(' ') +
        '\n\nUse /docs/release/2.8.15?id=676 and contact second@example.com.',
      mustPreserve: ['https://example.com/offers?id=15&order=676', '/docs/release/2.8.15?id=676', 'first@example.com', 'second@example.com'],
      exactTokens: ['https://example.com/offers?id=15&order=676', '/docs/release/2.8.15?id=676', 'first@example.com', 'second@example.com'],
      mustNotContain: ['? id='],
      expectedInvariant: 'Preserve absolute and relative URL query parameters (?id=15&order=676 and /docs/release/2.8.15?id=676) and emails verbatim across multi-sentence segmentation boundaries without inserting spaces after ?.'},
    {name: 'passages', id: 'passage_coverage', regressionRule: 'passages', source: longPassage,
      expectedInvariant: 'Preserve the entire passage, including attention mechanisms and transformer architectures, phrase-based alignment tables, practical applications, and international businesses; keyword coverage alone does not establish completeness.'},
    {name: 'opaque', id: 'opaque_identity', regressionRule: 'identity',
      source: 'Contact support@example.com or https://example.com/offers?id=15 and call getUserById(user_id).',
      mustPreserve: ['support@example.com', 'https://example.com/offers?id=15', 'getUserById', 'user_id'],
      exactTokens: ['support@example.com', 'https://example.com/offers?id=15', 'getUserById', 'user_id'],
      expectedInvariant: 'Preserve the exact email, URL including its query, function name, and argument identifier.'},
    {name: 'discount', id: 'percentage_meaning', regressionRule: 'discount',
      source: 'Get 15% off the sample bundle.',
      expectedInvariant: 'A 15% discount, paying 85% of the original price; Chinese 8.5折 is equivalent. Not 15% of the bundle or price.'},
    {name: 'negation', id: 'percentage_meaning', regressionRule: 'decrease',
      source: 'The price decreased by 15%, not 50%.',
      expectedInvariant: 'The price decreases by 15%; the 50% decrease is explicitly negated.'},
    {name: 'datetime', id: 'placeholder_integrity', regressionRule: 'datetime',
      source: 'The meeting is scheduled for March 15, 2025, at 2:30 PM.',
      mustPreserve: ['15', '2025', '2', '30'],
      allowedTokens: {'2': ['2', '14', '二', '十四']},
      expectedInvariant: 'Meeting on March 15, 2025 at 2:30 PM (14:30); preserve each value and its date/time role.'},
    {name: 'literal-braces', id: 'literal_identity', regressionRule: 'identity',
      source: 'Keep the exact literal markers {2} and {3 in this example.',
      mustPreserve: ['{2}', '{3'], exactTokens: ['{2}', '{3'],
      expectedInvariant: 'Keep the source literals {2} and {3 exactly, without altering or inventing markers.'},
    {name: 'literal-collision', id: 'literal_identity', regressionRule: 'identity',
      source: 'Literal {0} is user text. Count 12. Email qa@example.com.',
      mustPreserve: ['{0}', '12', 'qa@example.com'], exactTokens: ['{0}', 'qa@example.com'],
      expectedInvariant: 'Keep literal {0} in user text intact alongside protected number 12 and email qa@example.com without placeholder collision.'},
    {name: 'message', id: 'meaning', regressionRule: 'message',
      source: '1 message remains unread.',
      expectedInvariant: 'Exactly one message remains unread. Keep the message entity; 1 is its quantity, not a detached number or identifier.',
      reviewTopics: ['message_entity_must_not_be_dropped']},
    {name: 'budget', id: 'meaning', regressionRule: 'budget',
      source: 'The budget is $42 billion.',
      expectedInvariant: 'Budget of 42,000,000,000 US dollars: Spanish 42 mil millones, Japanese 420億ドル, Chinese 420亿美元. Not 42 million or 42億/亿 (4.2 billion).',
      reviewTopics: ['budget_currency_magnitude_and_numeric_role']},
    {name: 'market-cap-subscription', id: 'meaning', regressionRule: 'budget',
      source: 'Microsoft added $154 billion in market cap after announcing a $30 monthly AI subscription.',
      mustPreserve: ['30'],
      expectedInvariant: 'Market cap increase of $154 billion (Spanish 154 mil millones, Japanese 1,540億ドル, Chinese 1540亿美元) and $30 monthly AI subscription: do not emit 154億/亿 ($15.4B), swap 154 and 30 across reordered clauses, or append 30 at the tail.',
      reviewTopics: ['budget_currency_magnitude_and_numeric_role']},
    {name: 'bank', id: 'meaning', regressionRule: 'bank',
      source: 'The bank near the river closed early because of the flood warning.',
      expectedInvariant: 'The financial institution near the river closed early because of a flood warning; the riverbank is not the institution.',
      reviewTopics: ['financial_bank_not_riverbank']},
    {name: 'idiom', id: 'meaning', regressionRule: 'idiom',
      source: 'It is raining cats and dogs outside, so we should stay indoors.',
      expectedInvariant: 'Heavy rain outside is the reason to stay indoors; do not describe literal falling cats and dogs.',
      reviewTopics: ['heavy_rain_not_literal_animals']},
    {name: 'fields', id: 'structured_text', regressionRule: 'fields',
      source: 'Status\n Ready\n Count: 12\n Next update: tomorrow.',
      expectedInvariant: 'Keep four ordered lines: status, ready, count 12, next update tomorrow. Do not invent reference fields, repeat content, or flatten the structure.',
      reviewTopics: ['no_invented_fields_or_content']},
    {name: 'ukm-books-2026', id: 'placeholder_integrity', regressionRule: 'identity',
      source: '10 of the best books of 2026 so far',
      mustPreserve: ['10', '2026'], exactTokens: ['10', '2026'],
      expectedInvariant: 'UKM regression: preserve 10 books and year 2026 in their proper semantic roles without swapping 10 and 2026.'},
    {name: 'ukm-rating-stars', id: 'placeholder_integrity', regressionRule: 'identity',
      source: 'Average rating 4.3 out of 5 stars, 1,685 ratings',
      mustPreserve: ['4.3', '5', '1,685'], exactTokens: ['4.3', '1,685'],
      expectedInvariant: 'UKM regression: preserve average rating 4.3 out of 5 stars and 1,685 total ratings without swapping 4.3 and 5.'},
    {name: 'ukm-paradox-titles', id: 'placeholder_integrity', regressionRule: 'identity',
      source: 'With over 100 titles stretching back almost 25 years, the Paradox catalog can take you through history, fantasy, strategy, and beyond.',
      mustPreserve: ['100', '25'], exactTokens: ['100', '25'],
      expectedInvariant: 'UKM regression: preserve over 100 titles and 25 years without swapping 100 and 25.'},
    {name: 'ukm-version-timestamp', id: 'opaque_identity', regressionRule: 'identity',
      source: 'en-US | 6/16/2026 2:11:58 AM | zuswpwssg00000T | MyHL | 6/16/2026 2:11:58 AM | 1.26.0605.03',
      mustPreserve: ['1.26.0605.03', '2026', '2:11:58'], exactTokens: ['1.26.0605.03'],
      expectedInvariant: 'UKM regression: preserve the full 4-part version string 1.26.0605.03 and timestamps without truncating leading segments.'},
    {name: 'dom-whitespace-citation', id: 'marker_content', regressionRule: 'identity',
      source: 'different attacks on<b10>  </b10>... different parties of ladies, in as many different streets, at the same period of time, we may conclude, to a certainty of conviction, that there must be a gang, or, at all events, there must certainly be several of these horrid monsters<b11>  </b11>...<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>',
      mustPreserve: ['17', '<b40>[</b40>', '<b41>]</b41>'], exactTokens: ['17', '<b40>[</b40>', '<b41>]</b41>'],
      expectedInvariant: 'DOM whitespace regression: preserve multi-space empty inline tags (<b10>  </b10>, <b11>  </b11>) as whitespace-only and deeply nested citation tags (<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>) without hallucinated (phrasefix) tokens, invalid UTF-8 bytes, or swallowed prose inside empty tags.'},
    {name: 'multi-number-dom-citation', id: 'marker_content', regressionRule: 'identity',
      source: 'In 1999, users launched a campaign at <b10>Windows Refund Center</b10><b11><b20><b30><b40>[</b40>62<b41>]</b41></b30></b20></b11> for <b12>Windows 98</b12><b13><b20><b30><b40>[</b40>63<b41>]</b41></b30></b20></b13>. On October 22, 2009, the <b14>Free Software Foundation</b14> campaigned against <b15>Windows 7</b15> and <b16>Windows 8</b16> systems<b17><b20><b30><b40>[</b40>64<b41>]</b41></b30></b20></b17>.',
      mustPreserve: ['1999', '62', '98', '63', '22', '2009', '7', '8', '64'],
      expectedInvariant: 'Preserve nested DOM citation tags (<b17><b20><b30><b40>[</b40>64<b41>]</b41></b30></b20></b17>) and all 9 numbers across multi-tag sentences without splitting inside <bN>...</bN> elements.'},
    {name: 'dense-nested-dom-citations', id: 'marker_content', regressionRule: 'identity',
      source: 'The January 1975 issue of <b10><b20>Popular Electronics</b20></b10> featured <b11>Micro Instrumentation and Telemetry Systems</b11>\'s <b12>Altair 8800</b12> microcomputer,<b13><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b13> inspiring <b14>Paul Allen</b14> and <b15>Bill Gates</b15> to develop a <b16>BASIC</b16> interpreter in 1975 for <b17>8080</b17> CPUs<b18><b20><b30><b40>[</b40>6<b41>]</b41></b30></b20></b18>.',
      mustPreserve: ['1975', '8800', '5', '8080', '6'],
      expectedInvariant: 'Preserve inline number tags (<b17>8080</b17>) and nested citation tags (<b18><b20><b30><b40>[</b40>6<b41>]</b41></b30></b20></b18>) across 6-number sentence sub-segment splitting without reparenting or nesting <b16>BASIC</b16> inside <b17>.'},
    {name: 'lead-paragraph-16-dom-tags', id: 'marker_content', regressionRule: 'identity',
      source: '<b10>Microsoft</b10> (<b11>English</b11><b12>: </b12><b13>Microsoft Corporation</b13>) is an American <b14>multinational</b14> company and <b15>technology</b15> conglomerate working in <b16>computer technology</b16>,<b17><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b17> whose revenue for 2016 exceeded 85 billion <b18>dollars</b18> as of 2016.<b19><b20><b30><b40>[</b40>6<b41>]</b41></b30></b20></b19> It develops, manufactures, and licenses a wide range of <b110>software</b110> for <b111>computing</b111>. The company is headquartered in the suburbs of <b112>Redmond</b112>, <b113>Seattle</b113>, <b114>Washington</b114>, <b115>United States</b115>.',
      mustPreserve: ['5', '2016', '6'],
      expectedInvariant: 'Preserve all 16 level-1 DOM tags (<b10> through 3-digit <b110>..<b115>) and nested citations ([5], [6]) across 5-number paragraph segmentation without corrupting <b18> into $18>, dropping </b111>, or losing the final headquarters sentence.'},
    {name: 'literal-phrasefix-syntax', id: 'literal_identity', regressionRule: 'identity',
      source: 'Literal (#1) and <=> are user text for item 42 at qa@example.com.',
      mustPreserve: ['42', 'qa@example.com'], exactTokens: ['qa@example.com'],
      expectedInvariant: 'Keep literal symbolic tokens (#1) and <=> in user text intact alongside protected number 42 and email qa@example.com without output-validation failure or synthetic placeholder leak.'},
    {name: 'batch-padding-acropora', id: 'meaning', regressionRule: 'identity',
      source: 'Bleached colony of Acropora coral',
      mustNotContain: ['Acropura'],
      expectedInvariant: 'Preserve the genus name Acropora (or its target-script transliteration) without the Acropura corruption and keep sequential vs batched outputs identical.'},
    {name: 'time-am-pm-conversion', id: 'placeholder_integrity', regressionRule: 'identity',
      source: 'Jun 12, 4:05 PM\nAvailable M-F 9 AM to 6 PM.',
      mustPreserve: ['12', '05', '9'],
      allowedTokens: {'05': ['05', '5분', '5分']},
      mustNotContain: ['16:4:05', '9 9', 'de 9 a 9', '6 p. m. 6'],
      expectedInvariant: 'Convert or preserve 12-hour AM/PM times cleanly (4:05 PM -> 16:05 or 4:05 PM; 9 AM to 6 PM) without hybrid 16:4:05 or duplicated 9 a 9 / 6 p. m. 6.'},
    {name: 'month-day-year-order', id: 'placeholder_integrity', regressionRule: 'identity',
      source: 'Published May 20, 2017\nBorn April 19',
      mustPreserve: ['20', '2017', '19'],
      mustNotContain: ['5 月 2017 日', '5月2017日', '19 年 4 月', '19年4月'],
      expectedInvariant: 'Preserve day 20 and year 2017 in May 20, 2017 and day 19 in April 19 without overwriting the day with the year (2017日) or treating the day as a year (19年4月).'},
    {name: 'decimal-million-billion', id: 'meaning', regressionRule: 'identity',
      source: 'The video reached 4.1 million views after a €4.34 billion fine.',
      mustNotContain: ['4.1 万', '4.1万', '4.34 millones', '4,34 millones', '4.34 亿', '4.34億'],
      expectedInvariant: 'Convert decimal million/billion scales accurately (Chinese 410万 and 43.4亿, Japanese 410万 and 43.4億, Spanish 4,1 millones and 4.340 millones / 4,34 mil millones) without 10x/100x/1000x magnitude loss.'},
    {name: 'bare-and-negative-number', id: 'numeric_control', regressionRule: 'identity',
      source: '1684\n-22',
      mustPreserve: ['1684', '-22'], exactTokens: ['1684', '-22'],
      mustNotContain: ['1684年', '1684 年', '△22'],
      expectedInvariant: 'Preserve standalone bare number 1684 and negative number -22 without appending 年 (1684年) or localizing the minus sign to triangle notation (△22).'},
    {name: 'dotnet-version-modifier', id: 'opaque_identity', regressionRule: 'identity',
      source: 'ASP.NET Core Runtime 8 icon',
      mustPreserve: ['ASP.NET', '8'], exactTokens: ['ASP.NET'],
      mustNotContain: ['Icono 8 de ASP.NET', 'Ícono 8 de ASP.NET'],
      expectedInvariant: 'Keep version 8 attached to ASP.NET Core Runtime (Icono de ASP.NET Core Runtime 8 / ASP.NET Core ランタイム 8 アイコン / ASP.NET Core 运行时 8 图标) rather than shifting 8 onto Icono.'},
    {name: 'cli-flags-acronyms', id: 'opaque_identity', regressionRule: 'identity',
      source: 'Launch Edge with --enable-features=TranslationAPI and verify GPU, SDK, and API telemetry in check_status_code().',
      mustPreserve: ['--enable-features=TranslationAPI', 'GPU', 'SDK', 'API', 'check_status_code'],
      exactTokens: ['--enable-features=TranslationAPI', 'check_status_code'],
      expectedInvariant: 'Preserve CLI flag --enable-features=TranslationAPI, snake_case identifier check_status_code, and 3-letter technical acronyms GPU, SDK, and API without translating or splitting them.'},
    {name: 'compact-scale-vs-unit-code', id: 'numeric_control', regressionRule: 'identity',
      source: 'Use a 3m cable in room 4b for section 12k under the $3.8M hardware budget.',
      mustPreserve: ['4b', '12k'],
      exactTokens: ['4b', '12k'],
      mustNotContain: ['40亿', '40億', '4 mil millones', '4 milliards', '4 Milliarden', '12,000', '12.000', '1.2万', '12000'],
      expectedInvariant: 'Keep non-currency alphanumeric codes/units (3m cable, room 4b, section 12k) intact without expanding 4b to 4 billion or 12k to 12,000 while preserving the $3.8M budget magnitude.'},
    {name: 'nbsp-newline-boundary', id: 'structured_text', regressionRule: 'identity',
      source: 'First line ends with non-breaking space.\u00a0\nSecond line keeps item 42 separate.',
      mustPreserve: ['42'],
      minNewlines: 1,
      expectedInvariant: 'Preserve the hard newline boundary immediately following a trailing non-breaking space (U+00A0) across standard, streaming, and concurrent batch execution.'},
    {name: 'polysemy-game-jam', id: 'meaning', regressionRule: 'identity',
      source: 'The LLM agents collaborated on the code forks during the game jam.',
      mustPreserve: ['LLM'],
      exactTokens: ['LLM'],
      mustNotContain: ['果酱', '果醬', 'mermelada', 'confiture', 'Marmelade', '叉子', 'tenedores'],
      expectedInvariant: 'Translate game jam and code forks in their software development senses (not fruit jam or dining forks) and preserve LLM.'},
    {name: 'tsv-tab-delimiters', id: 'structured_text', regressionRule: 'identity',
      source: 'Item\tQty\tPrice\nApple\t5\t$3.50\nOrange\t12\t$8.00',
      mustPreserve: ['5', '3.50', '12', '8.00'],
      minNewlines: 2,
      minTabs: 6,
      mustNotContain: ['MobileTrans', 'COVID'],
      expectedInvariant: 'Preserve tab delimiters (6 tabs) and 2 newlines in TSV table rows without crashing (UnknownError), dropping tabs, substituting currencies, or hallucinating unrelated tokens.'},
    {name: 'single-tab-key-value', id: 'structured_text', regressionRule: 'identity',
      source: 'Name:\tAlice\tScore:\t98',
      mustPreserve: ['Alice', '98'],
      exactTokens: ['Alice', '98'],
      minTabs: 3,
      expectedInvariant: 'Preserve tab-separated key/value columns and literal values Alice and 98 without foreign-script leaks or dropped tabs.'},
    {name: 'streaming-abbreviation-split', id: 'clause_coverage', regressionRule: 'identity',
      source: '"Privacy was the primary reason people enabled the feature," said Dr. Elena Vasquez, lead author of the report.',
      mustPreserve: ['Elena Vasquez'],
      exactTokens: ['Elena Vasquez'],
      mustNotContain: ['博士说。Elena', '博士說。Elena', '博士は述べています。Elena'],
      requireStreamingParity: true,
      reviewTopics: ['abbreviation_sentence_boundary_and_streaming_parity'],
      expectedInvariant: 'Keep "said Dr. Elena Vasquez, lead author of the report." intact as a single sentence across both translate() and translateStreaming() without splitting at the Dr. abbreviation.'},
    {name: 'markdown-inline-code', id: 'opaque_identity', regressionRule: 'identity',
      source: 'Run `npm install` and then check `package.json`.',
      mustPreserve: ['`npm install`', '`package.json`'],
      exactTokens: ['`npm install`', '`package.json`'],
      expectedInvariant: 'Preserve Markdown inline code spans (`npm install` and `package.json`) with intact closing backticks and translate the surrounding English prose into the requested target language.'},
    {name: 'rtl-negative-temperature', id: 'numeric_control', regressionRule: 'identity',
      source: 'Temperature: -15°C (5°F) at 50 km/h winds.',
      mustPreserve: ['-15', '5', '50'],
      mustNotContain: ['--15'],
      expectedInvariant: 'Preserve negative temperature -15°C with a single minus sign (no --15 duplication on RTL languages) alongside 5°F and 50 km/h.'},
    {name: 'windows-path-and-mention', id: 'opaque_identity', regressionRule: 'identity',
      source: 'Run git commit -m "fix crash" in C:\\Users\\dev\\edge\\src and notify @MicrosoftEdge about #Build2026.',
      mustPreserve: ['C:\\Users\\dev\\edge\\src', '@MicrosoftEdge', '#Build2026'],
      exactTokens: ['C:\\Users\\dev\\edge\\src', '@MicrosoftEdge', '#Build2026'],
      expectedInvariant: 'Preserve Windows file path C:\\Users\\dev\\edge\\src, @MicrosoftEdge mention, and #Build2026 hashtag verbatim without inserting spaces around backslashes or after @.'},
    {name: 'elongated-repetition-guard', id: 'meaning', regressionRule: 'identity',
      source: 'yooooooooooo',
      maxLength: 48,
      expectedInvariant: 'Translate or preserve short elongated informal input without triggering runaway character or CJK syllable repetition loops (>48 chars).'},
    {name: 'meeting-timezone-repetition', id: 'placeholder_integrity', regressionRule: 'identity',
      source: 'Meeting moved to Mon, Dec 3, 2026 at 2:30 PM PST. Call +1 (425) 882-8080 ext. 402.',
      mustPreserve: ['3', '2026', '30', '425', '882-8080', '402'],
      expectedInvariant: 'Preserve date, time, phone number, and extension without repeating timezone words (e.g., 4x consecutive word loops).'},
    {name: 'negated-flight-count', id: 'meaning', regressionRule: 'negated_subset',
      source: 'Only 3 of the 12 flights were not delayed.',
      mustPreserve: ['3', '12'],
      reviewTopics: ['negation_polarity_and_subset_order'],
      expectedInvariant: 'Preserve both negation polarity (were not delayed) and subset order (3 out of 12 flights, not 12 out of 3).'},
    ...[['cyrillic-be', '\u0411'], ['cyrillic-komi', '\u0500'], ['latin-accent', '\u00c9']].map(([name, code]) => ({
      name, id: 'code_identity', regressionRule: 'identity',
      source: `The product code is ${code}.`, mustPreserve: [code], exactTokens: [code],
      expectedInvariant: `Preserve the exact product-code character ${code} (U+${code.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}); no case folding or transliteration.`,
    })),
  ];

  const reverseTemplates = {
    es: {
      domCitation: 'Diferentes informes sobre<b10>  </b10>varios incidentes en distintas calles confirman esta conclusión<b11>  </b11>según la fuente<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'Visite https://example.com/offers?id=15&order=676 o use /docs/release/2.8.15?id=676 y escriba a support@example.com.',
      cliCode: 'Inicie el navegador con --enable-features=TranslationAPI y llame a getUserById(user_id) para verificar GPU y API.',
      datetime: 'La reunión está programada (15 de marzo de 2025) a las 14:30.',
      billion: 'El presupuesto anual es de 42 mil millones de dólares.',
      sharedRange: 'La inversión anual oscila entre 150 y 200 millones de euros.',
      literalMarkers: 'Mantenga los marcadores literales {0}, (#1) y <=> para el artículo 42 en qa@example.com.',
      nbspNewline: 'Primera línea termina con espacio fijo.\u00a0\nSegunda línea conserva el elemento 42.',
      denseDom: 'Actualice a la versión 7.0 para <b10>Microsoft</b10> <b11>Windows 11</b11> en 2026<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'El código del producto es \u0500.',
      contrastiveNegation: 'El precio bajó un 15%, no un 50%. Nunca compartas tu contraseña.',
      allCapsNegation: 'Advertencia: NO desconecte el dispositivo durante la actualización, de lo contrario perderá datos.',
      domCommaPrice: 'Abre <b10>GitHub Apps</b10>, en Windows 11 por <b11>$7.50</b11> al mes.',
      negatedFlights: 'Solo 3 de los 12 vuelos no se retrasaron.',
    },
    fr: {
      domCitation: 'Différents rapports sur<b10>  </b10>plusieurs incidents dans différentes rues confirment cette conclusion<b11>  </b11>selon la source<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'Visitez https://example.com/offers?id=15&order=676 ou utilisez /docs/release/2.8.15?id=676 et écrivez à support@example.com.',
      cliCode: 'Lancez le navigateur avec --enable-features=TranslationAPI et appelez getUserById(user_id) pour vérifier GPU et API.',
      datetime: 'La réunion est prévue (15 mars 2025) à 14:30.',
      billion: 'Le budget annuel est de 42 milliards de dollars.',
      sharedRange: 'Le budget annuel se situe entre 150 et 200 millions d\'euros.',
      literalMarkers: 'Conservez les marqueurs littéraux {0}, (#1) et <=> pour l\'élément 42 à qa@example.com.',
      nbspNewline: 'Première ligne avec espace insécable.\u00a0\nDeuxième ligne garde l\'élément 42.',
      denseDom: 'Passez à la version 7.0 pour <b10>Microsoft</b10> <b11>Windows 11</b11> en 2026<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'Le code produit est \u0500.',
      contrastiveNegation: 'Le prix a baissé de 15 %, pas de 50 %. Ne supprimez jamais votre compte.',
      allCapsNegation: 'Avertissement : NE débranchez PAS l\'appareil pendant la mise à jour, sinon vous perdrez des données.',
      domCommaPrice: 'Ouvrez <b10>GitHub Apps</b10>, sur Windows 11 pour <b11>$7.50</b11>/mois.',
      negatedFlights: 'Seuls 3 des 12 vols n\'ont pas été retardés.',
    },
    de: {
      domCitation: 'Verschiedene Berichte über<b10>  </b10>mehrere Vorfälle in verschiedenen Straßen bestätigen dies<b11>  </b11>laut Quelle<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'Besuchen Sie https://example.com/offers?id=15&order=676 oder /docs/release/2.8.15?id=676 und schreiben Sie an support@example.com.',
      cliCode: 'Starten Sie den Browser mit --enable-features=TranslationAPI und rufen Sie getUserById(user_id) für GPU und API auf.',
      datetime: 'Das Treffen ist geplant (15. März 2025) um 14:30 Uhr.',
      billion: 'Das Jahresbudget beträgt 42 Milliarden Dollar.',
      sharedRange: 'Die Ausgaben liegen zwischen 150 und 200 Millionen Euro.',
      literalMarkers: 'Behalten Sie die literalen Marker {0}, (#1) und <=> für Artikel 42 unter qa@example.com bei.',
      nbspNewline: 'Erste Zeile endet mit geschütztem Leerzeichen.\u00a0\nZweite Zeile behält Element 42.',
      denseDom: 'Aktualisieren Sie 2026 auf Version 7.0 für <b10>Microsoft</b10> <b11>Windows 11</b11><b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'Der Produktcode lautet \u0500.',
      contrastiveNegation: 'Der Preis sank um 15 %, nicht um 50 %. Löschen Sie Ihr Konto nicht.',
      allCapsNegation: 'Warnung: Trennen Sie das Gerät während der Aktualisierung NICHT, da es sonst zu dauerhaftem Datenverlust kommt.',
      domCommaPrice: 'Öffnen Sie <b10>GitHub Apps</b10>, auf Windows 11 für <b11>$7.50</b11>/Monat.',
      negatedFlights: 'Nur 3 der 12 Flüge hatten keine Verspätung.',
    },
    'zh-hans': {
      domCitation: '关于不同街道发生的<b10>  </b10>多起事件的报告证实了这一结论<b11>  </b11>详见来源<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>。',
      urlEmail: '请访问 https://example.com/offers?id=15&order=676 或使用 /docs/release/2.8.15?id=676 并发送邮件至 support@example.com。',
      cliCode: '使用 --enable-features=TranslationAPI 启动浏览器，并调用 getUserById(user_id) 检查 GPU 和 API。',
      datetime: '会议定于（2025年3月15日）14:30 举行。',
      billion: '年度预算为 420 亿美元。',
      sharedRange: '年度支出在 150 至 200 百万欧元之间。',
      literalMarkers: '请保留项目 42 在 qa@example.com 中的字面标记 {0}、(#1) 和 <=>。',
      nbspNewline: '第一行以不换行空格结尾。\u00a0\n第二行保留项目 42。',
      denseDom: '请在 2026 年升级到适用于 <b10>Microsoft</b10> <b11>Windows 11</b11> 的 7.0 版本<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>。',
      komi: '产品代码为 \u0500。',
      contrastiveNegation: '价格下降了15%，而不是50%。切勿与他人分享您的密码。',
      allCapsNegation: '警告：更新期间请勿拔掉设备电源，否则会导致永久数据丢失。',
      domCommaPrice: '在 Windows 11 上打开 <b10>GitHub 应用</b10>，每月费用为 <b11>$7.50</b11>。',
      negatedFlights: '12 个航班中只有 3 个没有延误。',
    },
    'zh-hant': {
      negatedFlights: '12 個航班中只有 3 個沒有延誤。',
    },
    ja: {
      domCitation: '異なる通りでの<b10>  </b10>複数の出来事に関する報告がこの結論を裏付けています<b11>  </b11>出典を参照<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>。',
      urlEmail: 'https://example.com/offers?id=15&order=676 または /docs/release/2.8.15?id=676 にアクセスし、support@example.com までご連絡ください。',
      cliCode: '--enable-features=TranslationAPI でブラウザを起動し、getUserById(user_id) を呼び出して GPU と API を確認します。',
      datetime: '会議は（2025年3月15日）14:30 に予定されています。',
      billion: '年間予算は420億ドルです。',
      sharedRange: '年間支出は150〜200百万ユーロの範囲です。',
      literalMarkers: 'qa@example.com の項目 42 にあるリテラルマーカー {0}、(#1)、<=> をそのまま保持してください。',
      nbspNewline: '1行目はノーブレークスペースで終わります。\u00a0\n2行目は項目 42 を保持します。',
      denseDom: '2026年に <b10>Microsoft</b10> <b11>Windows 11</b11> 用のバージョン 7.0 にアップグレードしてください<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>。',
      komi: '製品コードは \u0500 です。',
      contrastiveNegation: '価格は50%ではなく15%下がりました。パスワードは絶対に他人と共有しないでください。',
      allCapsNegation: '警告：更新中はデバイスの電源を抜かないでください。永久的なデータ損失が発生します。',
      domCommaPrice: 'Windows 11 で <b10>GitHub アプリ</b10>を開き、月額 <b11>$7.50</b11> を支払います。',
      negatedFlights: '12便のうち3便だけが遅延しませんでした。',
    },
    ko: {
      domCitation: '서로 다른 거리에서 발생한<b10>  </b10>여러 사건에 대한 보고서가 이 결론을 뒷받침합니다<b11>  </b11>출처 참조<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'https://example.com/offers?id=15&order=676 또는 /docs/release/2.8.15?id=676 를 방문하고 support@example.com 으로 문의하세요.',
      cliCode: '--enable-features=TranslationAPI 플래그로 브라우저를 실행하고 getUserById(user_id) 를 호출해 GPU 와 API 를 확인하세요.',
      datetime: '회의는 (2025년 3월 15일) 14:30에 예정되어 있습니다.',
      billion: '연간 예산은 420억 달러입니다.',
      sharedRange: '연간 지출은 150~200백만 유로 사이입니다.',
      literalMarkers: 'qa@example.com 의 항목 42에 대한 리터럴 마커 {0}, (#1) 및 <=> 를 유지하세요.',
      nbspNewline: '첫 번째 줄은 줄바꿈 없는 공백으로 끝납니다.\u00a0\n두 번째 줄은 항목 42를 유지합니다.',
      denseDom: '2026년에 <b10>Microsoft</b10> <b11>Windows 11</b11>용 버전 7.0으로 업그레이드하세요<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: '제품 코드는 \u0500 입니다.',
      contrastiveNegation: '가격은 50%가 아니라 15% 하락했습니다. 비밀번호를 절대 공유하지 마세요.',
      allCapsNegation: '경고: 업데이트하는 동안 장치의 플러그를 뽑지 마세요. 영구적인 데이터 손실이 발생합니다.',
      domCommaPrice: 'Windows 11에서 <b10>GitHub 앱</b10>을 열고 매월 <b11>$7.50</b11>를 결제하세요.',
      negatedFlights: '12편의 항공편 중 3편만 지연되지 않았습니다.',
    },
    ar: {
      domCitation: 'تؤكد تقارير مختلفة حول<b10>  </b10>عدة حوادث في شوارع مختلفة هذا الاستنتاج<b11>  </b11>وفقاً للمصدر<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'قم بزيارة https://example.com/offers?id=15&order=676 أو استخدم /docs/release/2.8.15?id=676 وراسل support@example.com.',
      cliCode: 'قم بتشغيل المتصفح باستخدام --enable-features=TranslationAPI واستدعِ getUserById(user_id) للتحقق من GPU و API.',
      datetime: 'الاجتماع مجدول (15 مارس 2025) الساعة 14:30.',
      billion: 'تبلغ الميزانية السنوية 42 مليار دولار.',
      sharedRange: 'يتراوح الإنفاق السنوي بين 150 و200 مليون يورو.',
      literalMarkers: 'احتفظ بالعلامات الحرفية {0} و(#1) و<=> للعنصر 42 في qa@example.com.',
      nbspNewline: 'ينتهي السطر الأول بمسافة غير فاصلة.\u00a0\nيحتفظ السطر الثاني بالعنصر 42.',
      denseDom: 'قم بالترقية إلى الإصدار 7.0 لنظام <b10>Microsoft</b10> <b11>Windows 11</b11> في عام 2026<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'رمز المنتج هو \u0500.',
      contrastiveNegation: 'انخفض السعر بنسبة 15% وليس 50%. لا تشارك كلمة المرور الخاصة بك أبداً.',
      allCapsNegation: 'تحذير: لا تفصل الجهاز أثناء التحديث، وإلا سيحدث فقدان دائم للبيانات.',
      domCommaPrice: 'افتح <b10>GitHub Apps</b10> على Windows 11 مقابل <b11>$7.50</b11> شهرياً.',
      negatedFlights: 'لم تتأخر 3 فقط من أصل 12 رحلة.',
    },
    nl: {
      domCitation: 'Verschillende rapporten over<b10>  </b10>meerdere incidenten bevestigen deze conclusie<b11>  </b11>volgens de bron<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'Bezoek https://example.com/offers?id=15&order=676 of /docs/release/2.8.15?id=676 en mail support@example.com.',
      cliCode: 'Start de browser met --enable-features=TranslationAPI en roep getUserById(user_id) aan voor GPU en API.',
      datetime: 'De vergadering is gepland (15 maart 2025) om 14:30.',
      billion: 'Het jaarbudget bedraagt 42 miljard dollar.',
      sharedRange: 'De jaarlijkse uitgaven liggen tussen 150 en 200 miljoen euro.',
      literalMarkers: 'Behoud de letterlijke markeringen {0}, (#1) en <=> voor artikel 42 op qa@example.com.',
      nbspNewline: 'Eerste regel eindigt met vaste spatie.\u00a0\nTweede regel behoudt artikel 42.',
      denseDom: 'Upgrade in 2026 naar versie 7.0 voor <b10>Microsoft</b10> <b11>Windows 11</b11><b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'De productcode is \u0500.',
      contrastiveNegation: 'De prijs daalde met 15%, niet met 50%. Deel nooit uw wachtwoord.',
      allCapsNegation: 'Waarschuwing: Koppel het apparaat NIET los tijdens het updaten, anders treedt er permanent gegevensverlies op.',
      domCommaPrice: 'Open <b10>GitHub Apps</b10> op Windows 11 voor <b11>$7.50</b11>/maand.',
      negatedFlights: 'Slechts 3 van de 12 vluchten waren niet vertraagd.',
    },
    sv: {
      domCitation: 'Flera rapporter om<b10>  </b10>händelser på olika gator bekräftar slutsatsen<b11>  </b11>enligt källan<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'Besök https://example.com/offers?id=15&order=676 eller /docs/release/2.8.15?id=676 och mejla support@example.com.',
      cliCode: 'Starta webbläsaren med --enable-features=TranslationAPI och anropa getUserById(user_id) för GPU och API.',
      datetime: 'Mötet är planerat (15 mars 2025) kl. 14:30.',
      billion: 'Årsbudgeten är 42 miljarder dollar.',
      sharedRange: 'De årliga utgifterna ligger mellan 150 och 200 miljoner euro.',
      literalMarkers: 'Behåll de bokstavliga markörerna {0}, (#1) och <=> för objekt 42 på qa@example.com.',
      nbspNewline: 'Första raden slutar med hårt mellanslag.\u00a0\nAndra raden behåller objekt 42.',
      denseDom: 'Uppgradera till version 7.0 för <b10>Microsoft</b10> <b11>Windows 11</b11> år 2026<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'Produktkoden är \u0500.',
      contrastiveNegation: 'Priset sjönk med 15 %, inte 50 %. Dela aldrig ditt lösenord.',
      allCapsNegation: 'Varning: Koppla INTE ur enheten under uppdateringen, annars kommer permanent dataförlust att inträffa.',
      domCommaPrice: 'Öppna <b10>GitHub Apps</b10> på Windows 11 för <b11>$7.50</b11>/månad.',
      negatedFlights: 'Endast 3 av de 12 flygen var inte försenade.',
    },
    id: {
      domCitation: 'Berbagai laporan tentang<b10>  </b10>beberapa kejadian mengonfirmasi kesimpulan ini<b11>  </b11>menurut sumber<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'Kunjungi https://example.com/offers?id=15&order=676 atau /docs/release/2.8.15?id=676 dan kirim email ke support@example.com.',
      cliCode: 'Jalankan browser dengan --enable-features=TranslationAPI dan panggil getUserById(user_id) untuk memeriksa GPU dan API.',
      datetime: 'Rapat dijadwalkan (15 Maret 2025) pukul 14:30.',
      billion: 'Anggaran tahunan adalah 42 miliar dolar.',
      sharedRange: 'Pengeluaran tahunan berkisar antara 150 hingga 200 juta euro.',
      literalMarkers: 'Pertahankan penanda literal {0}, (#1), dan <=> untuk item 42 di qa@example.com.',
      nbspNewline: 'Baris pertama diakhiri spasi tanpa pemisah.\u00a0\nBaris kedua mempertahankan item 42.',
      denseDom: 'Tingkatkan ke versi 7.0 untuk <b10>Microsoft</b10> <b11>Windows 11</b11> pada tahun 2026<b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'Kode produk adalah \u0500.',
      contrastiveNegation: 'Harga turun 15%, bukan 50%. Jangan pernah membagikan kata sandi Anda.',
      allCapsNegation: 'Peringatan: JANGAN cabut perangkat saat memperbarui, atau akan terjadi kehilangan data permanen.',
      domCommaPrice: 'Buka <b10>GitHub Apps</b10> di Windows 11 seharga <b11>$7.50</b11>/bulan.',
      negatedFlights: 'Hanya 3 dari 12 penerbangan yang tidak mengalami penundaan.',
    },
    cs: {
      domCitation: 'Různé zprávy o<b10>  </b10>několika událostech potvrzují tento závěr<b11>  </b11>podle zdroje<b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12>.',
      urlEmail: 'Navštivte https://example.com/offers?id=15&order=676 nebo /docs/release/2.8.15?id=676 a napište na support@example.com.',
      cliCode: 'Spusťte prohlížeč s --enable-features=TranslationAPI a zavolejte getUserById(user_id) pro kontrolu GPU a API.',
      datetime: 'Schůzka je naplánována (15. března 2025) na 14:30.',
      billion: 'Roční rozpočet činí 42 miliard dolarů.',
      sharedRange: 'Roční výdaje se pohybují mezi 150 a 200 miliony eur.',
      literalMarkers: 'Ponechte doslovné značky {0}, (#1) a <=> pro položku 42 na qa@example.com.',
      nbspNewline: 'První řádek končí pevnou mezerou.\u00a0\nDruhý řádek zachovává položku 42.',
      denseDom: 'Upgradujte v roce 2026 na verzi 7.0 pro <b10>Microsoft</b10> <b11>Windows 11</b11><b12><b20><b30><b40>[</b40>5<b41>]</b41></b30></b20></b12>.',
      komi: 'Kód produktu je \u0500.',
      contrastiveNegation: 'Cena klesla o 15 %, nikoli o 50 %. Nikdy nesdílejte své heslo.',
      allCapsNegation: 'Varování: Během aktualizace NEODPOJUJTE zařízení, protože dojde k trvalé ztrátě dat.',
      domCommaPrice: 'Otevřete <b10>GitHub Apps</b10> ve Windows 11 za <b11>$7.50</b11>/měsíc.',
      negatedFlights: 'Pouze 3 z 12 letů neměly zpoždění.',
    },
    // Sparse reverse templates: add targeted native repros for any language in
    // 1 line without duplicating all 14 sentences across 30+ languages.
    he: { negatedFlights: 'רק 3 מתוך 12 הטיסות לא התעכבו.' },
    fa: { negatedFlights: 'تنها 3 پرواز از 12 پرواز به تاخیر نیفتاد.' },
    ta: { negatedFlights: '12 விமானங்களில் 3 விமானங்கள் மட்டுமே தாமதமாகவில்லை.' },
    sw: { negatedFlights: 'Ndege 3 tu kati ya 12 hazikucheleweshwa.' },
    uz: { negatedFlights: '12 reysdan faqat 3 tasi kechiktirilmadi.' },
  };

  function getReverseCases(source, target = 'en') {
    if (typeof source !== 'string' || !source.trim() || source === 'en' ||
        typeof target !== 'string' || !target.trim() || source === target) {
      throw new Error(`Unsupported reverse/pivot pair: ${source} -> ${target}`);
    }
    const rawSource = source.toLowerCase();
    const normSource = normalizeTargetLang(rawSource);
    const tpl = rawSource === 'zh-hant'
      ? { ...reverseTemplates['zh-hans'], ...reverseTemplates['zh-hant'] }
      : (reverseTemplates[rawSource] || reverseTemplates[normSource] || reverseTemplates.es);
    const casePrefix = reverseTemplates[rawSource] ? rawSource : normSource;
    const toEn = target === 'en';
    const specs = [
      {name: 'dom-whitespace-citation', id: 'marker_content',
        source: tpl.domCitation,
        mustPreserve: ['17', '<b40>[</b40>', '<b41>]</b41>'],
        exactTokens: ['17', '<b40>[</b40>', '<b41>]</b41>'],
        expectedInvariant: 'Preserve whitespace-only inline <b10>/<b11> tags and 4-level nested citation <b12><b20><b30><b40>[</b40>17<b41>]</b41></b30></b20></b12> across reverse or 2-hop pivot translation.'},
      {name: 'url-query-email', id: 'opaque_identity',
        source: tpl.urlEmail,
        mustPreserve: ['https://example.com/offers?id=15&order=676', '/docs/release/2.8.15?id=676', 'support@example.com'],
        exactTokens: ['https://example.com/offers?id=15&order=676', '/docs/release/2.8.15?id=676', 'support@example.com'],
        mustNotContain: ['? id='],
        expectedInvariant: 'Preserve absolute and relative query URLs and email verbatim without inserting spaces after ?.'},
      {name: 'cli-flags-code', id: 'opaque_identity',
        source: tpl.cliCode,
        mustPreserve: ['--enable-features=TranslationAPI', 'getUserById', 'user_id', 'GPU', 'API'],
        exactTokens: ['--enable-features=TranslationAPI', 'getUserById', 'user_id'],
        expectedInvariant: 'Preserve CLI flag, camelCase/snake_case code identifiers, and technical acronyms.'},
      {name: 'datetime-parenthesized', id: 'placeholder_integrity',
        source: tpl.datetime,
        mustPreserve: ['15', '2025', '30'],
        expectedInvariant: 'Preserve parenthesized date (March 15, 2025) and time (:30) without dropping boundary-adjacent numbers.'},
      {name: 'billion-scale', id: 'meaning',
        source: tpl.billion,
        mustPreserve: toEn ? ['42'] : [],
        mustNotContain: toEn ? ['420 billion', '4.2 billion', '42 million'] : [],
        expectedInvariant: 'Convert 42B (CJK 420億/420亿/420억 or 42 mil millones/milliards) to 42 billion without 10x CJK-to-English magnitude inflation (420 billion).'},
      {name: 'shared-scale-range', id: 'placeholder_integrity',
        source: tpl.sharedRange,
        mustPreserve: ['150', '200'],
        ...(['ja', 'zh-hans', 'zh-hant', 'ko', 'yue', 'lzh'].includes(target.toLowerCase()) ? {
          allowedTokens: {
            '150': ['150', '1億5,000万', '1億5000万', '1.5亿', '1.5億', '15000万', '1억 5,000만', '1억 5000만', '1억5천만'],
            '200': ['200', '2億', '2亿', '2억'],
          },
        } : {}),
        expectedInvariant: 'Preserve both endpoints (150M / 1.5亿 / 1億5,000万 and 200M / 2亿 / 2億) of a shared-scale numeric range.'},
      {name: 'literal-markers', id: 'literal_identity',
        source: tpl.literalMarkers,
        mustPreserve: ['{0}', '42', 'qa@example.com'],
        exactTokens: ['{0}', 'qa@example.com'],
        expectedInvariant: 'Keep literal {0}, (#1), and <=> intact alongside protected number 42 and email qa@example.com without placeholder leak.'},
      {name: 'nbsp-newline-boundary', id: 'structured_text',
        source: tpl.nbspNewline,
        mustPreserve: ['42'],
        minNewlines: 1,
        expectedInvariant: 'Preserve the hard newline after a trailing non-breaking space (U+00A0).'},
      {name: 'dense-dom-versions', id: 'marker_content',
        source: tpl.denseDom,
        mustPreserve: ['Microsoft', 'Windows 11', '7.0', '2026', '5', '<b40>[</b40>', '<b41>]</b41>'],
        exactTokens: ['Microsoft', '<b40>[</b40>', '<b41>]</b41>'],
        mustNotContain: ['Windows 7.0'],
        expectedInvariant: 'Keep version 7.0 and Windows 11 bound to their proper entities and preserve inline <b10>/<b11> and nested citation [5].'},
      {name: 'cyrillic-komi', id: 'code_identity',
        source: tpl.komi,
        mustPreserve: ['\u0500'],
        exactTokens: ['\u0500'],
        expectedInvariant: 'Preserve exact product-code character Ԁ (U+0500).'},
      {name: 'contrastive-negation', id: 'percentage_meaning',
        source: tpl.contrastiveNegation,
        mustPreserve: ['15', '50'],
        mustContainAny: toEn ? ['not', "don't", 'don’t', 'never', 'instead of', 'rather than'] : [],
        mustNotContain: toEn ? ['50%, not 15%', '50 %, not 15 %', '50% not 15%', '50% instead of 15%', '50 percent instead of 15', '50% rather than 15%'] : [],
        expectedInvariant: 'Preserve contrastive negation (dropped by 15%, not 50%) without inverting the negated percentage on reverse or 2-hop pivot translation.'},
      {name: 'allcaps-safety-negation', id: 'meaning',
        source: tpl.allCapsNegation,
        mustContainAny: toEn ? ['not', "don't", 'don’t', 'never'] : [],
        mustNotContain: toEn ? ['NICHT', 'NIET', 'INTE', 'JANGAN', 'NEODPOJUJTE', 'PAS'] : [],
        expectedInvariant: 'Translate ALL-CAPS negation words (NICHT, NIET, INTE, JANGAN, NEODPOJUJTE, PAS) into the target language rather than leaving them untranslated or dropping negation in safety warnings.'},
      {name: 'dom-cjk-comma-and-price', id: 'marker_content',
        source: tpl.domCommaPrice,
        mustPreserve: ['GitHub', '11', '7.50'],
        exactTokens: ['GitHub'],
        mustNotContain: toEn ? ['</b10>，', '</b10> ，'] : [],
        expectedInvariant: 'Preserve inline <b10>/<b11> tags, GitHub, Windows 11, and $7.50 without leaking full-width CJK punctuation (，) after closing tags.'},
      {name: 'negated-flight-count', id: 'meaning',
        source: tpl.negatedFlights,
        mustPreserve: ['3', '12'],
        mustContainAny: toEn ? ['not', "weren't", 'weren’t', 'never', 'undelayed', 'without delay'] : [],
        mustNotContain: toEn ? ['12 of the 3', '12 out of 3', '12 of 3'] : [],
        expectedInvariant: 'Preserve negation (were not delayed) and subset order (3 of 12 flights, not 12 of 3) on reverse or pivot translation.'},
    ];
    return specs.filter(spec => typeof spec.source === 'string' && spec.source.length > 0).map(({name, ...spec}) => ({
      ...spec,
      caseId: `reverse:${casePrefix}:${name}`,
      sourceLanguage: source,
      lang: target,
      ...(spec.mustPreserve?.length ? {mustPreserve: [...spec.mustPreserve]} : {}),
      ...(spec.mustContainAny?.length ? {mustContainAny: [...spec.mustContainAny]} : {}),
      ...(spec.allowedTokens ? {allowedTokens: structuredClone(spec.allowedTokens)} : {}),
      ...(spec.exactTokens?.length ? {exactTokens: [...spec.exactTokens]} : {}),
      ...(spec.mustNotContain?.length ? {mustNotContain: [...spec.mustNotContain]} : {}),
    }));
  }

  function getCases(target) {
    if (typeof target !== 'string' || !target.trim() || target === 'en') {
      throw new Error(`Unsupported focused target: ${target}`);
    }
    return definitions.map(({name, ...spec}) => ({
      ...spec, caseId: `focused:${name}`, sourceLanguage: 'en', lang: target,
      ...(spec.mustPreserve ? {mustPreserve: [...spec.mustPreserve]} : {}),
      ...(spec.allowedTokens ? {allowedTokens: structuredClone(spec.allowedTokens)} : {}),
      ...(spec.exactTokens ? {exactTokens: [...spec.exactTokens]} : {}),
      ...(spec.mustNotContain ? {mustNotContain: [...spec.mustNotContain]} : {}),
      ...(spec.reviewTopics ? {reviewTopics: [...spec.reviewTopics]} : {}),
      ...(spec.minNewlines ? {minNewlines: spec.minNewlines} : {}),
      ...(spec.minTabs ? {minTabs: spec.minTabs} : {}),
      ...(spec.maxLength ? {maxLength: spec.maxLength} : {}),
      ...(spec.requireStreamingParity ? {requireStreamingParity: spec.requireStreamingParity} : {}),
    }));
  }

  function toAsciiDigits(value) {
    return value.replace(/\p{Nd}/gu, char => {
      const code = char.codePointAt(0);
      for (const zero of [0x0030, 0x0660, 0x06F0, 0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0E50, 0x0ED0, 0x0F20, 0x1040, 0xFF10]) {
        if (code >= zero && code <= zero + 9) return String(code - zero);
      }
      return char;
    });
  }

  function normalizeTargetLang(target) {
    if (target === 'zh-hant' || target === 'yue' || target === 'lzh') return 'zh-hans';
    if (target === 'fr-ca') return 'fr';
    if (target === 'pt-pt' || target === 'pt-br') return 'pt';
    if (target === 'es-419' || target === 'es-es' || target === 'es-mx') return 'es';
    return target;
  }

  function numeral(value) {
    const ascii = toAsciiDigits(value);
    if (/^\d+$/.test(ascii)) return Number(ascii);
    const digits = '〇一二三四五六七八九';
    const normalized = ascii.replaceAll('零', '〇').replaceAll('两', '二').replaceAll('兩', '二');
    if (normalized.includes('十')) {
      const parts = normalized.split('十');
      if (parts.length !== 2) return NaN;
      return (parts[0] ? digits.indexOf(parts[0]) : 1) * 10 +
        (parts[1] ? digits.indexOf(parts[1]) : 0);
    }
    return Number([...normalized].map(char => digits.indexOf(char)).join(''));
  }

  const departmentRules = {
    es: {label: /(?:departamento|depto\.?)\s*(?:n[úu]mero\s*)?(\d+)(?!\d)/giu,
      monday: /lunes/iu, arrival: /llega|llegará|llegan|arriba/iu,
      negative: /\bno\s+(?:llega|arriba)/iu,
      final: /(?:final|últim[oa])[^.!?\n]{0,80}cancel[^.!?\n]{0,60}(?:no|en lugar de)[^.!?\n]{0,30}(?:retras|demora)/iu},
    ja: {label: /(?:第\s*)?([0-9〇零一二三四五六七八九十]+)\s*(?:部門|部署)|(?:部門|部署)\s*(?:第\s*)?([0-9〇零一二三四五六七八九十]+)/gu,
      monday: /月曜(?:日)?/u, arrival: /到着|届|到達/u,
      negative: /届かない|到着しない/u,
      final: /(?:最終|最後)[^。\n]{0,120}(?:(?:遅延|遅れ|延期)[^。\n]{0,20}(?:ではなく|でなく|じゃなく)[^。\n]{0,30}(?:キャンセル|取り消|取消|中止)|(?:キャンセル|取り消|取消|中止)[^。\n]{0,40}(?:遅延|遅れ|延期)[^。\n]{0,20}(?:ではない|でない|ありません))/u},
    'zh-hans': {label: /(?:第\s*)?([0-9〇零一二两三四五六七八九十]+)\s*(?:号\s*)?部[门門]|部[门門]\s*(?:第\s*)?([0-9〇零一二两三四五六七八九十]+)/gu,
      monday: /星期一|周一|週一/u, arrival: /到达|到達|抵达|抵達|送达|送達/u,
      negative: /不会到达|未到达|不到达/u,
      final: /(?:最终|最后|最終|最後)[^。\n]{0,120}(?:取消[^。\n]{0,30}(?:不是|而非|而不是)[^。\n]{0,20}(?:延迟|延期|延误|延遲)|(?:不是|并非)[^。\n]{0,20}(?:延迟|延期|延误|延遲)[^。\n]{0,30}取消)/u},
  };

  function departments(lang, output, startId = 1, endId = 30) {
    const rule = departmentRules[lang];
    if (!rule) {
      const failures = [];
      for (let id = startId; id <= endId; id++) {
        const matches = [...output.matchAll(new RegExp(`(?<!\\p{N})${id}(?!\\p{N})`, 'gu'))].length;
        if (matches === 0) failures.push(`department_clause_${id}: 0`);
      }
      return failures;
    }
    const labels = [...output.matchAll(rule.label)];
    const associations = [];
    for (let i = 0; i < labels.length; i++) {
      const label = labels[i];
      const clause = output.slice(label.index + label[0].length, labels[i + 1]?.index ?? output.length)
        .split(/[.!?。\n]/u)[0];
      if (rule.monday.test(clause) && rule.arrival.test(clause) && !rule.negative.test(clause)) {
        associations.push(numeral(label[1] || label[2]));
      }
    }
    const failures = [];
    for (let id = startId; id <= endId; id++) {
      const count = associations.filter(value => value === id).length;
      if (count !== 1) failures.push(`department_clause_${id}: ${count}`);
    }
    if (labels.some(label => {
      const id = numeral(label[1] || label[2]);
      return id < startId || id > endId;
    })) failures.push('unexpected_department');
    if (!rule.final.test(output)) failures.push('final_cancellation_negation');
    return failures;
  }

  const passageRules = {
    es: [/atención|attention/iu, /transformador|transformer/iu,
      /tablas[^.!?]{0,60}alineación/iu, /aplicaciones[^.!?]{0,30}prácticas/iu,
      /(?:empresas|negocios)[^.!?]{0,30}internacionales/iu,
      /turismo|hospitalidad|hosteler[íi]a/iu,
      /instituciones\s+financieras|entidades\s+financieras|sector\s+financiero/iu],
    ja: [/注意|アテンション/u, /トランスフォーマ|transformer/iu,
      /アライメント|対応表|整列.*表/u, /実用|実践/u, /国際.*企業|多国籍/u,
      /観光|ホスピタリティ/u, /金融機関/u],
    'zh-hans': [/注意力/u, /变压器|变形器|变换器|transformer/iu, /对齐表/u,
      /实际应用|实用/u, /国际企业|跨国企业/u,
      /旅游|酒店|接待/u, /金融机构|金融機構/u],
  };
  const passageNames = ['attention', 'transformer', 'alignment_tables',
    'practical_applications', 'international_businesses',
    'tourism_hospitality', 'financial_institutions'];

  function percentages(lang, output, discount) {
    const failures = [];
    const idiomatic = discount && lang === 'zh-hans' && /(?<!\d)8\.5\s*折/u.test(output);
    for (const value of discount ? [15] : [15, 50]) {
      if (!new RegExp(`(?<!\\d)${value}\\s*[%٪](?!\\d)`, 'u').test(output) && !idiomatic) {
        failures.push(`percent_value_${value}`);
      }
    }
    const discountMeaning = {
      es: /descuento|ahorr|rebaja/iu,
      ja: /割引|オフ/u,
      'zh-hans': /折扣|节省|减免|优惠|優惠|8\.5\s*折/u,
      fr: /réduction|remise|rabais|économis/iu,
      de: /rabatt|ersparnis|sparen|nachlass/iu,
      it: /sconto|risparmi/iu,
      pt: /desconto|economiz|abatimento/iu,
      ru: /скидк|сэконом/iu,
      ko: /할인/u,
      ar: /خصم|تخفيض|وفر/u,
      hi: /छूट|बचत/u,
    };
    const decreaseMeaning = {
      es: /disminu|baj|redu/iu,
      ja: /下が|下落|低下|減/u,
      'zh-hans': /下降|下跌|降低|减少|減少/u,
      fr: /diminu|baiss|rédui/iu,
      de: /gesunken|verringert|reduziert|gefallen|sank/iu,
      it: /diminuit|calat|ridott|sces/iu,
      pt: /diminu|ca[íi]|reduz|baixa/iu,
      ru: /сниз|уменьш|упал/iu,
      ko: /감소|하락|내려|줄/u,
      ar: /انخفض|تراجع|قل/u,
      hi: /कम|घट|गिरावट/u,
    };
    const negation = {
      es: /(?:\bno\b|en lugar de)[^.!?\n]{0,20}50\s*%/iu,
      ja: /50\s*%[^。\n]{0,15}(?:ではなく|じゃなく|でなく|ではない|ではありません)/u,
      'zh-hans': /(?:不是|而非|而不是|并非|並非)[^。\n]{0,15}50\s*%/u,
      fr: /(?:\bnon\b|\bpas\b|au lieu de)[^.!?\n]{0,25}50\s*%/iu,
      de: /(?:\bnicht\b|statt|anstelle)[^.!?\n]{0,25}50\s*%/iu,
      it: /(?:\bnon\b|invece di)[^.!?\n]{0,25}50\s*%/iu,
      pt: /(?:\bnão\b|em vez de)[^.!?\n]{0,25}50\s*%/iu,
      ru: /(?:\bне\b|вместо)[^.!?\n]{0,25}50\s*%/iu,
      ko: /50\s*%[^.\n]{0,15}(?:아니|아닌)/u,
      ar: /(?:وليس|لا|بدلاً من)[^.!؟\n]{0,25}50\s*[%٪]/u,
      hi: /50\s*%[^।.\n]{0,15}नहीं|न कि[^।.\n]{0,20}50\s*%/u,
    };
    if ((discount ? discountMeaning : decreaseMeaning)[lang] &&
        !(discount ? discountMeaning : decreaseMeaning)[lang].test(output)) {
      failures.push('percent_meaning_0');
    }
    if (!discount && negation[lang] && !negation[lang].test(output)) failures.push('percent_meaning_1');
    return failures;
  }

  function budget(lang, output, failures, review, source = 'The budget is $42 billion.') {
    const isMarketCap = source === 'Microsoft added $154 billion in market cap after announcing a $30 monthly AI subscription.';
    if (isMarketCap) {
      if (/(?:[。.!！?？]|市值|時価総額|시가총액)\s*30\s*[.。!！?？]?\s*$/u.test(output)) {
        failures.push('subscription_number_appended_at_tail');
      }
      const swappedToSubscription =
        /(?:每月|月度|月額|월간|mensual|mensuel|monatlich|mensile|mensal|ежемесяч|شهري|मासिक)[^.!?\n，,。]{0,18}(?<!\d)154(?!\d)|(?<!\d)154(?!\d)[^.!?\n，,。]{0,18}(?:每月|月度|月額|월간|mensual|mensuel|monatlich|mensile|mensal|ежемесяч|شهري|मासिक)/iu.test(output);
      const swappedToMarketCap =
        /(?<!\d)30\s*(?:mil\s+millones|milliards?|milliarden?|miliardi?|bilh[õo]es|миллиард|млрд|億|亿|억|مليار|अरब)/iu.test(output);
      if (swappedToSubscription || swappedToMarketCap) {
        failures.push('market_cap_and_subscription_numbers_swapped');
      }
    }
    const correct = isMarketCap ? {
      es: /(?<![\d.,])(?:154\s+mil\s+millones|154[.]000\s+millones)(?!\d)/iu,
      ja: /(?<!\d)(?:1[,]?540|千五百四十)\s*億/u,
      'zh-hans': /(?<!\d)(?:1[,]?540|一千五百四十)\s*[亿億]/u,
      fr: /(?<![\d.,])154\s*milliards?(?!\d)/iu,
      de: /(?<![\d.,])154\s*milliarden?(?!\d)/iu,
      it: /(?<![\d.,])154\s*miliardi?(?!\d)/iu,
      pt: /(?<![\d.,])(?:154\s*bilh[õo]es|154\s*mil\s*milh[õo]es)(?!\d)/iu,
      ru: /(?<![\d.,])154\s*(?:миллиард|млрд)(?!\d)/iu,
      ko: /(?<!\d)(?:1[,]?540|천오백사십)\s*억/u,
      ar: /(?<!\d)154\s*مليار/u,
      hi: /(?<!\d)154\s*अरब/u,
    } : {
      es: /(?<![\d.,])(?:42\s+mil\s+millones|42[.]000\s+millones|cuarenta y dos\s+mil\s+millones|42[.]000[.]000[.]000)(?!\d)/iu,
      ja: /(?<!\d)(?:420|四百二十|四佰二十)\s*億/u,
      'zh-hans': /(?<!\d)(?:420|四百二十|四佰贰拾)\s*[亿億]/u,
      fr: /(?<![\d.,])42\s*milliards?(?!\d)/iu,
      de: /(?<![\d.,])42\s*milliarden?(?!\d)/iu,
      it: /(?<![\d.,])42\s*miliardi?(?!\d)/iu,
      pt: /(?<![\d.,])(?:42\s*bilh[õo]es|42\s*mil\s*milh[õo]es)(?!\d)/iu,
      ru: /(?<![\d.,])42\s*(?:миллиард|млрд)(?!\d)/iu,
      ko: /(?<!\d)(?:420|사백이십)\s*억/u,
      ar: /(?<!\d)42\s*مليار/u,
      hi: /(?<!\d)42\s*अरब/u,
    };
    const wrong = isMarketCap ? {
      es: /(?<![\d.,])154\s*(?:millones|billones)(?!\p{L})/iu,
      ja: /(?<!\d)(?:154|百五十四)\s*億/u,
      'zh-hans': /(?<!\d)(?:154|一百五十四)\s*[亿億]/u,
      fr: /(?<![\d.,])154\s*millions?(?!\p{L})/iu,
      de: /(?<![\d.,])154\s*(?:millionen?|billionen?)(?!\p{L})/iu,
      it: /(?<![\d.,])154\s*(?:milioni?|bilioni?)(?!\p{L})/iu,
      pt: /(?<![\d.,])154\s*milh[õo]es(?!\p{L})/iu,
      ru: /(?<![\d.,])154\s*(?:миллион|млн)(?!\p{L})/iu,
      ko: /(?<!\d)(?:154|백오십사)\s*억/u,
      ar: /(?<!\d)154\s*مليون/u,
      hi: /(?<!\d)154\s*(?:करोड़|लाख)/u,
    } : {
      es: /(?<![\d.,])(?:42\s*(?:millones|billones)|cuarenta y dos\s*(?:millones|billones))(?!\p{L})/iu,
      ja: /(?<!\d)(?:42|四十二)\s*億/u,
      'zh-hans': /(?<!\d)(?:42|四十二)\s*[亿億]/u,
      fr: /(?<![\d.,])42\s*millions?(?!\p{L})/iu,
      de: /(?<![\d.,])42\s*(?:millionen?|billionen?)(?!\p{L})/iu,
      it: /(?<![\d.,])42\s*(?:milioni?|bilioni?)(?!\p{L})/iu,
      pt: /(?<![\d.,])42\s*milh[õo]es(?!\p{L})/iu,
      ru: /(?<![\d.,])42\s*(?:миллион|млн)(?!\p{L})/iu,
      ko: /(?<!\d)(?:42|사십이)\s*억/u,
      ar: /(?<!\d)42\s*مليون/u,
      hi: /(?<!\d)42\s*(?:करोड़|लाख)/u,
    };
    const currency = {
      es: /dólares|USD|US\$/iu, ja: /米ドル|ドル|USD/u,
      'zh-hans': /美元|美金|USD/u, fr: /dollars?|USD|\$/iu,
      de: /dollar|USD|\$/iu, it: /dollari|USD|\$/iu,
      pt: /d[óo]lares|USD|\$/iu, ru: /доллар|USD|\$/iu,
      ko: /달러|불|USD|\$/u, ar: /دولار|USD|\$/u, hi: /डॉलर|USD|\$/u,
    };
    if (!correct[lang]) {
      const genericBillionRe = /(?<![\d.,])30\s*(?:[$€£¥]\s*)?(?:billion|milliards?|milliarden|milyar|miliar|miliard\w*|miljard\w*|миллиард\w*|млрд|мільярд\w*)(?!\p{L})/iu;
      const has154Billion = /(?<![\d.,])154\s*(?:[$€£¥]\s*)?(?:billion|milliards?|milliarden|milyar|miliar|miliard\w*|miljard\w*|миллиард\w*|млрд|мільярд\w*)(?!\p{L})/iu;
      if (isMarketCap && genericBillionRe.test(output) && !has154Billion.test(output)) {
        failures.push('budget_wrong_magnitude');
      }
      review.push('budget_magnitude_unrecognized_needs_review');
      return;
    }
    const recognized = correct[lang].test(output);
    if (wrong[lang]?.test(output)) {
      if (recognized) review.push('budget_multiple_magnitudes_need_review');
      else failures.push('budget_wrong_magnitude');
    }
    if (!recognized) review.push(/(?<!\d)(?:42|154)\s*billion/iu.test(output) ?
      'budget_english_scale_carryover_needs_review' : 'budget_magnitude_unrecognized_needs_review');
    if (currency[lang] && !currency[lang].test(output)) review.push('budget_USD_currency_unrecognized_needs_review');
  }

  function message(lang, output) {
    const rules = {
      es: {entity: /\bmensaje(?:s)?\b/iu,
        quantity: /(?:\b1\b|\bun(?:o)?\b)\s+(?:solo\s+|único\s+)?mensaje|mensaje[^.!?\n]{0,25}:\s*1\b/iu,
        unread: /sin leer|no leíd|sin leíd|pendiente de lectura/iu,
        identifier: /mensaje\s+(?:n[úu]mero|n[.º°]*|id)\s*1\b/iu},
      ja: {entity: /メッセージ/u,
        quantity: /(?:(?<!\d)1(?!\d)|一)\s*(?:(?:件|通)[^。\n]{0,20})?メッセージ|メッセージ[^。\n]{0,20}(?:(?<!\d)1(?!\d)|一)\s*(?:件|通)/u,
        unread: /未読|読まれていない/u, identifier: /メッセージ\s*(?:番号|ID)\s*1|1番.*メッセージ/u},
      'zh-hans': {entity: /消息|信息/u,
        quantity: /(?:1|一)\s*(?:条|則|则|个)[^。\n]{0,15}(?:消息|信息)|(?:消息|信息)[^。\n]{0,15}[:：]\s*1/u,
        unread: /未读|尚未阅读|没有读/u, identifier: /(?:消息|信息)\s*(?:编号|ID)\s*1/u},
    };
    const rule = rules[lang];
    const failures = [];
    if (!rule) return failures;
    if (!rule.entity.test(output)) failures.push('message_entity_missing');
    if (!rule.quantity.test(output)) failures.push('message_quantity_unrecognized');
    if (!rule.unread.test(output)) failures.push('message_unread_meaning_unrecognized');
    if (rule.identifier.test(output)) failures.push('message_quantity_replaced_by_identifier');
    return failures;
  }

  function evaluate(test, output) {
    const result = {failures: [], review: []};
    if (!test.regressionRule) return result;
    if (!rules.includes(test.regressionRule)) throw new Error(`Unknown regression rule: ${test.regressionRule}`);
    if (typeof test.lang !== 'string' || !test.lang.trim() || test.lang === 'en') {
      throw new Error(`Unsupported regression target: ${test.lang}`);
    }
    const lang = normalizeTargetLang(test.lang);
    if (typeof output !== 'string') throw new Error('Regression output must be text.');
    const text = toAsciiDigits(output.normalize('NFKC'));
    result.review.push('expected_invariant_requires_human_review');
    const {failures, review} = result;
    switch (test.regressionRule) {
      case 'departments':
        failures.push(...departments(lang, text, 1, 30));
        review.push('coverage_patterns_are_development_flags_not_accuracy', 'alternative_department_wording_needs_review');
        break;
      case 'departments14':
        failures.push(...departments(lang, text, 101, 114));
        review.push('coverage_patterns_are_development_flags_not_accuracy', 'alternative_department_wording_needs_review');
        break;
      case 'passages':
        if (passageRules[lang]) {
          failures.push(...passageRules[lang].flatMap((pattern, i) =>
            pattern.test(text) ? [] : [`passage_${passageNames[i]}`]));
        }
        review.push('coverage_patterns_are_development_flags_not_accuracy', 'full_passage_semantics_and_synonyms_need_review');
        break;
      case 'discount':
      case 'decrease':
        failures.push(...percentages(lang, text, test.regressionRule === 'discount'));
        review.push('percentage_value_role_and_alternative_wording_need_review');
        break;
      case 'budget':
        if (test.source !== 'The budget is $42 billion.' &&
            test.source !== 'Microsoft added $154 billion in market cap after announcing a $30 monthly AI subscription.') {
          review.push('budget_rule_requires_controlled_42_billion_source');
          break;
        }
        budget(lang, text, failures, review, test.source);
        review.push('budget_currency_magnitude_and_numeric_role');
        break;
      case 'message':
        failures.push(...message(lang, text));
        review.push('message_quantity_entity_and_unread_meaning_need_review');
        break;
      case 'bank': {
        const financial = {
          es: /\bbanco\b|entidad bancaria/iu, ja: /銀行|金融機関/u,
          'zh-hans': /银行|金融机构|銀行|金融機構/u, fr: /\bbanque\b/iu,
          de: /\bbank\b|geldinstitut/iu, it: /\bbanca\b/iu, pt: /\bbanco\b/iu,
          ru: /\bбанк/iu, ko: /은행/u, ar: /بنك|مصرف/u, hi: /बैंक/u,
        };
        const riverbank = {
          es: /\borilla\b|\bribera\b/iu, ja: /川岸|河岸/u, 'zh-hans': /河岸/u,
          fr: /\brive\b|\bberge\b/iu, de: /\bufer\b|\bflussufer\b/iu,
          it: /\briva\b|\bsponda\b/iu, pt: /\bmargem\b|\bbeira\b/iu,
          ru: /\bберег/iu, ko: /강둑|강가/u, ar: /ضفة/u, hi: /किनार|तट/u,
        };
        if (riverbank[lang]?.test(text) && !financial[lang]?.test(text)) failures.push('financial_bank_replaced_by_riverbank');
        review.push('financial_bank_not_riverbank', 'closure_flood_warning_and_causality_need_review');
        break;
      }
      case 'idiom': {
        const literal = {
          es: /lluev[^.!?\n]{0,35}gatos[^.!?\n]{0,15}perros/iu,
          ja: /猫[^。\n]{0,15}犬[^。\n]{0,25}(?:降|雨)/u,
          'zh-hans': /(?:下|降)[^。\n]{0,15}[猫貓][^。\n]{0,15}狗/u,
          fr: /pleu[^.!?\n]{0,35}chats?[^.!?\n]{0,15}chiens?/iu,
          de: /regne[^.!?\n]{0,35}katzen[^.!?\n]{0,15}hunde/iu,
          it: /piov[^.!?\n]{0,35}gatti[^.!?\n]{0,15}cani/iu,
          pt: /chov[^.!?\n]{0,35}gatos[^.!?\n]{0,15}c(?:ã|a)es|cachorros/iu,
          ru: /дожд[^.!?\n]{0,35}кош[^.!?\n]{0,15}собак/iu,
          ko: /고양이[^.\n]{0,15}개[^.\n]{0,20}비/u,
          ar: /تمطر[^.!؟\n]{0,30}قطط[^.!؟\n]{0,15}كلاب/u,
          hi: /बिल्ल[^।.\n]{0,20}कुत्त[^।.\n]{0,20}बारिश/u,
        };
        const negated = {
          es: /\bno\b[^.!?\n]{0,20}lluev/iu,
          ja: /ではな|わけでは/u, 'zh-hans': /不是[^。\n]{0,20}(?:下|降)/u,
          fr: /\bne\b[^.!?\n]{0,20}pleu/iu, de: /\bnicht\b/iu,
          it: /\bnon\b[^.!?\n]{0,20}piov/iu, pt: /\bnão\b[^.!?\n]{0,20}chov/iu,
          ru: /\bне\b/iu, ko: /아니/u, ar: /\bلا\b|\bليس\b/u, hi: /नहीं/u,
        };
        if (literal[lang]?.test(text) && !negated[lang]?.test(text)) failures.push('literal_raining_animals');
        review.push('heavy_rain_not_literal_animals', 'stay_indoors_and_causality_need_review');
        break;
      }
      case 'fields': {
        const lines = output.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
        if (lines.length !== 4) failures.push('four_field_lines_not_preserved');
        if (new Set(lines).size !== lines.length) failures.push('repeated_field_line');
        const invented = {es: /\breferencia\b/iu, ja: /参考|参照/u, 'zh-hans': /参考|引用|參考/u};
        if (invented[lang]?.test(text)) failures.push('invented_reference_field');
        review.push('ordered_status_ready_count12_update_tomorrow_and_no_repeated_content_need_review');
        break;
      }
      case 'datetime': {
        const timeValid = /(?:(?<!\d)(?:2|14)\s*[:：]\s*30(?!\d)|(?:2|二|14|十四)\s*[時时点點]\s*(?:30\s*分?|三十\s*分?|半))/u.test(text);
        const detachedTrailingDigits = /[.!?。！？]\s*\d+(?:\s+\d+)*\s*$/u.test(text);
        if (!timeValid || detachedTrailingDigits) {
          failures.push('datetime_time_corrupted_or_detached');
        }
        review.push('March15_2025_1430_date_time_values_and_roles_need_review');
        break;
      }
      case 'negated_subset': {
        // Detect subset-denominator swaps (e.g. "12 of the 3", "3 uçuştan sadece 12", "3便のうち12便").
        const invertedSubset =
          /(?<!\d)12\s+(?:of|out of|de|sur|von|van|av|di|z|из|з)\s+(?:(?:the|los|las|les|den|de|dei|degli)\s+)?3(?!\d)/iu.test(text) ||
          /(?<!\d)3\s+\p{L}+\s+(?:sadece\s+|yalnızca\s+|faqat\s+)?12(?!\d)/iu.test(text) ||
          /(?<!\d)3\s*(?:個|个|便|편)[^.。!?\n]{0,12}12\s*(?:個|个|便|편)/u.test(text);
        if (invertedSubset) {
          failures.push('subset_numbers_inverted');
        }
        const negPatterns = {
          es: /\bno\b|\bsin\s+retras/iu, fr: /\bne\b|\bn['’]|\bpas\b|\bsans\s+retard/iu,
          de: /\bnicht\b|\bkeine?\b|\bohne\s+verspät/iu, it: /\bnon\b|\bsenza\s+ritard/iu,
          pt: /\bnão\b|\bsem\s+atras/iu, nl: /\bniet\b|\bgeen\b|\bzonder\s+vertrag/iu,
          sv: /\binte\b|\binga\b|\butan\s+försen/iu, id: /\btidak\b|\btanpa\b/iu,
          cs: /\bne|\bbez\s+zpožd/iu, pl: /\bnie\b|\bbez\s+opóźn/iu,
          tr: /me(?:di|miş)\b|madı\b|değil|gecikmesiz/iu, uz: /ma(?:di|gan)\b|emas/iu,
          ru: /\bне\b|\bбез\s+задерж/iu, uk: /\bне\b|\bбез\s+затрим/iu,
          ja: /ません|なかっ|ない|遅延なし/u, 'zh-hans': /没|未|不|無|无/u,
          ko: /않|아니|없/u, ar: /\bلم\b|\bلا\b|\bما\b|\bغير\b|\bدون\b/u,
          he: /\bלא\b|\bללא\b/u, hi: /नहीं|बिना/u,
        };
        if (negPatterns[lang] && !negPatterns[lang].test(text)) {
          failures.push('negation_dropped');
        }
        review.push('subset_3_of_12_and_not_delayed_polarity_need_review');
        break;
      }
      case 'identity':
        break;
    }
    return result;
  }

  const api = {VERSION, rules, getCases, getReverseCases, evaluate};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QualityRegressions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

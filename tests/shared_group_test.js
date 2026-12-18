// Smoke test for shared-progress groups (groups.js + hooks).
// A group lets several menu games share ONE knowledge key: pick any game, and
// weights / history / progress / new-items all carry across the games.
// Loads the real production files into a VM context with browser stubs.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// --- browser stubs ---
function makeStorage() {
    const map = new Map();
    return {
        getItem: k => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: k => map.delete(k),
        _map: map,
    };
}
const localStorage = makeStorage();
const sessionStorage = makeStorage();
sessionStorage.setItem('username', 'טסט');

const ctx = {
    console,
    localStorage,
    sessionStorage,
    navigator: {},
    Audio: class { play() {} },
    he: { decode: s => s },
    Math, JSON,
};
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);

function load(file, code) {
    vm.runInContext(code !== undefined ? code : fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

// load real files, exposing what the test drives onto the context (mirrors index.html order)
load('data.js', fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8') + ';globalThis.DATA=DATA;');
load('groups.js', fs.readFileSync(path.join(ROOT, 'groups.js'), 'utf8') +
    ';globalThis.SHARED_GROUPS=SHARED_GROUPS;globalThis.resolveSharedGroupApp=resolveSharedGroupApp;' +
    'globalThis.normalizeSharedGroupKey=normalizeSharedGroupKey;globalThis.getSharedGroupMenuItems=getSharedGroupMenuItems;' +
    'globalThis.getSharedGroupAppId=getSharedGroupAppId;globalThis.getSharedGroupKnowledgeKey=getSharedGroupKnowledgeKey;');
load('apps.js', fs.readFileSync(path.join(ROOT, 'apps.js'), 'utf8') + ';globalThis.apps=typeof apps!=="undefined"?apps:undefined;');
load('worlds.js');
load('storage.js');
// adventure.js defines Vue components at load time — a minimal stub is enough here
vm.runInContext('var Vue = {component: function(name, def){ return def; }};', ctx);
load('adventure.js');

// tester.js: only the core functions (everything before the first Vue component)
const tester = fs.readFileSync(path.join(ROOT, 'tester.js'), 'utf8');
const cut = tester.indexOf('var ProgressBarComponent');
if (cut === -1) throw new Error('cut marker not found in tester.js');
load('tester.js(core slice)', tester.slice(0, cut) +
    ';globalThis.getDataList=getDataList;globalThis.generateFromList=generateFromList;' +
    'globalThis.getWeightsForKey=getWeightsForKey;globalThis.updateWeightForKey=updateWeightForKey;' +
    'globalThis.getWeightedRandomIndex=getWeightedRandomIndex;globalThis.getSetItems=getSetItems;' +
    'globalThis.getItemById=getItemById;');

// --- tiny assert helpers ---
let passed = 0, failed = 0;
function check(name, cond, extra) {
    if (cond) { passed++; console.log('  PASS', name); }
    else { failed++; console.log('  FAIL', name, extra !== undefined ? '| ' + extra : ''); }
}
function run(code) { return vm.runInContext(code, ctx); }
const keys = () => Array.from(localStorage._map.keys());

console.log('--- 1. the 5_1 word list ---');
check('DATA["5_1"] exists with all 45 words', run(`DATA["5_1"] && DATA["5_1"].length`) === 45, run(`DATA["5_1"] && DATA["5_1"].length`));
check('first word: aunt → דודה', run(`DATA["5_1"][0].english.value`) === 'aunt' && run(`DATA["5_1"][0].hebrew.value`) === 'דודה');
check('last word: together → ביחד', run(`DATA["5_1"][44].english.value`) === 'together' && run(`DATA["5_1"][44].hebrew.value`) === 'ביחד');
check('every word has english_name spoken + hebrew answer',
    run(`DATA["5_1"].every(w => w.english_name && w.english_name.type === 'text_to_speech' && w.hebrew && w.hebrew.value)`));
check('all hebrew answers are distinct (no ambiguous distractors)',
    run(`new Set(DATA["5_1"].map(w => w.hebrew.value)).size`) === 45);

console.log('--- 2. group id resolution ---');
const g0 = run(`getItemById(apps, 'grp-ch51-0')`);
const g1 = run(`getItemById(apps, 'grp-ch51-1')`);
const g2 = run(`getItemById(apps, 'grp-ch51-2')`);
const g3 = run(`getItemById(apps, 'grp-ch51-3')`);
const g4 = run(`getItemById(apps, 'grp-ch51-4')`);
const g5 = run(`getItemById(apps, 'grp-ch51-5')`);
check('grp-ch51-0 → mcq on list 5_1', g0 && g0.appType === 'mcq' && g0.listName === '5_1', JSON.stringify(g0));
check('grp-ch51-1 → balloon_shooter', g1 && g1.appType === 'balloon_shooter', JSON.stringify(g1));
check('grp-ch51-2 → word_link', g2 && g2.appType === 'word_link');
check('grp-ch51-3 → scribble_dungeon', g3 && g3.appType === 'scribble_dungeon');
check('grp-ch51-4 → knowledge_defense', g4 && g4.appType === 'knowledge_defense', JSON.stringify(g4));
check('grp-ch51-5 → crystal_arena (the camera game)', g5 && g5.appType === 'crystal_arena', JSON.stringify(g5));
const ch51Apps = run(`SHARED_GROUPS.ch51.games.map((g, i) => resolveSharedGroupApp('grp-ch51-' + i))`);
check('shared config carried onto every game (english_name → hebrew, setItems 5)',
    ch51Apps.every(g => g.listName === '5_1' && g.questionIndex === 'english_name'
        && g.resultIndex === 'hebrew' && g.setItems === 5));
check('every game has a name, a title and a router route',
    ch51Apps.every((g, i) => g.name && g.title && tester.includes(`/play/${g.appType}/:currentAppId`)),
    JSON.stringify(ch51Apps.map(g => g.appType)));
check('the reading group never overrides the question type, so the word is shown',
    ch51Apps.every(g => g.questionType === undefined),
    JSON.stringify(ch51Apps.map(g => g.questionType)));
check('unknown group / out-of-range id → null',
    run(`resolveSharedGroupApp('grp-nope-0') === null
        && resolveSharedGroupApp('grp-ch51-' + SHARED_GROUPS.ch51.games.length) === null
        && resolveSharedGroupApp('grp-ch51') === null`));
check('resolveSharedGroupApp ignores non-group ids (menu ids untouched)', run(`resolveSharedGroupApp('0_2_1') === null`));

console.log('--- 3. the menu wiring matches the group (no drift) ---');
// Two submenus over two groups: read the word, hear the word. Same games, same
// word list, separate knowledge keys.
function submenuLinks(name) {
    return run(`
        (function find(node) {
            if (node.type === 'menu' && node.name === ${JSON.stringify(name)}) return node.items.map(i => i.link);
            if (!node.items) return null;
            for (const child of node.items) { const r = find(child); if (r) return r; }
            return null;
        })(apps);
    `);
}
const readingLinks = submenuLinks('5_1 (התקדמות משותפת)');
const listeningLinks = submenuLinks('5_1 שמיעה (התקדמות משותפת)');
check('both 5_1 submenus exist', Array.isArray(readingLinks) && Array.isArray(listeningLinks),
    JSON.stringify([readingLinks, listeningLinks]));
// The reading submenu ends with a submenu of its own — the same village played
// the other way round, out of its own group (ch51h). Its links therefore come
// back as undefined from submenuLinks, which only reads item.link.
// "עברית לאנגלית" names a submenu in half a dozen places in the English menu,
// so the reverse village is read out of the 5_1 menu itself, not by name.
const reverseMenu = run(`
    (function find(node) {
        if (node.type === 'menu' && node.name === '5_1 (התקדמות משותפת)') return node.items.find(i => i.type === 'menu' && i.name === 'עברית לאנגלית') || null;
        if (!node.items) return null;
        for (const child of node.items) { const r = find(child); if (r) return r; }
        return null;
    })(apps);
`);
const reverseLinks = reverseMenu && reverseMenu.items ? reverseMenu.items.map(item => item.link) : null;
const readingOwnLinks = readingLinks.filter(link => link !== undefined);
check('the reading submenu matches groups.js game order exactly',
    JSON.stringify(readingOwnLinks) === JSON.stringify(run(`getSharedGroupMenuItems('ch51').map(i => i.link)`)),
    JSON.stringify(readingLinks));
check('the Hebrew-to-English village hangs under the reading submenu, named apart',
    readingLinks.length === readingOwnLinks.length + 1 && readingLinks.filter(l => l === undefined).length === 1
    && reverseMenu && reverseMenu.type === 'menu' && reverseMenu.name === 'עברית לאנגלית'
    && JSON.stringify(reverseLinks) === JSON.stringify(run(`getSharedGroupMenuItems('ch51h').map(i => i.link)`)),
    JSON.stringify(reverseLinks));
check('the listening submenu matches groups.js game order exactly',
    JSON.stringify(listeningLinks) === JSON.stringify(run(`getSharedGroupMenuItems('ch51s').map(i => i.link)`)),
    JSON.stringify(listeningLinks));
check('the reading submenu shows the word, the listening one never does',
    readingOwnLinks.every(link => run(`resolveSharedGroupApp('${link.split('/')[3]}').questionType`) === undefined)
    && listeningLinks.every(link => run(`resolveSharedGroupApp('${link.split('/')[3]}').questionType`) === 'speech'),
    JSON.stringify(listeningLinks.map(link => run(`resolveSharedGroupApp('${link.split('/')[3]}').questionType`))));
// Both halves now offer Strike Ops at index 8, so nothing is reading-only.
const sharedReadingTypes = readingOwnLinks.map(link => link.split('/')[2]);
check('the same games are offered in both halves, in the same order',
    sharedReadingTypes.join(',')
    === listeningLinks.map(link => link.split('/')[2]).join(','),
    sharedReadingTypes.join(',') + ' vs ' + listeningLinks.map(link => link.split('/')[2]).join(','));
check('the reverse village asks in Hebrew and answers in English, aloud',
    run(`(function () {
        const app = resolveSharedGroupApp('grp-ch51h-0');
        return app && app.appType === 'hexkeep' && app.listName === '5_1'
            && app.questionIndex === 'hebrew' && app.resultIndex === 'english'
            && app.questionType === 'text_to_speech' && app.speakAnswerOnCorrect === true;
    })()`),
    JSON.stringify(run(`resolveSharedGroupApp('grp-ch51h-0')`)));
check('the reverse village climbs its own ladder',
    run(`getSharedGroupKnowledgeKey('ch51h')`) === 'grp-ch51h'
    && run(`normalizeSharedGroupKey('grp-ch51h-0')`) === 'grp-ch51h'
    && run(`normalizeSharedGroupKey('grp-ch51h-0')`) !== run(`normalizeSharedGroupKey('grp-ch51-6')`));
check('every menu link resolves to the appType named in its own URL',
    run(`['ch51', 'ch51s', 'ch51h'].every(id => getSharedGroupMenuItems(id)
        .every(i => { const parts = i.link.split('/'); return resolveSharedGroupApp(parts[3]).appType === parts[2]; }))`));

console.log('--- 4. shared knowledge across the four games ---');
const qa = run(`generateFromList(getItemById(apps, 'grp-ch51-0').listName, 'english_name', 'hebrew', 'grp-ch51-0', getItemById(apps, 'grp-ch51-0').setItems)`);
check('question generated for the mcq game', qa && typeof qa.questionIndex === 'number');
const grpWeightKeys = keys().filter(k => k.includes('grp-'));
check('exactly one shared weights array for the group (no grp-ch51-N keys)',
    grpWeightKeys.filter(k => k.includes('_Weights_')).length === 1 && grpWeightKeys.every(k => !/grp-ch51-\d/.test(k)), grpWeightKeys.join(', '));
run(`updateWeightForKey('grp-ch51-0', ${qa.questionIndex}, 1)`);   // mistake in mcq
run(`updateWeightForKey('grp-ch51-1', ${qa.questionIndex}, -1)`);  // success in balloon shooter
const sharedWeights = run(`getWeightsForKey('grp-ch51-2', getItemById(apps, 'grp-ch51-2').setItems, getDataList('5_1'))`);
check('weight change from mcq + balloon visible in word_link (5+1-1=5)', sharedWeights[qa.questionIndex] === 5, sharedWeights[qa.questionIndex]);
const history = run(`getAttemptHistory('grp-ch51-3')`);
check('attempt history shared across all games', history[qa.questionIndex] && history[qa.questionIndex].length === 2
    && history[qa.questionIndex][0] === false && history[qa.questionIndex][1] === true, JSON.stringify(history));
run(`setLocalStorage('scoregrp-ch51-0', 9)`);
check('score shared across games', run(`getScore('grp-ch51-2')`) === 9);
check('progress is one shared record', run(`getProgress('grp-ch51-1', 45).total`) === 45 && run(`getProgress('grp-ch51-1', 45).progress`) === 5,
    JSON.stringify(run(`getProgress('grp-ch51-1', 45)`)));

console.log('--- 5. gradual unlock works from ANY game (unlike adventure) ---');
// master the 5 initially-unlocked items (weight 5 → 0) by answering across different games
run(`
    for (let item = 0; item < 5; item++) {
        for (let n = 0; n < 5; n++) updateWeightForKey('grp-ch51-' + (n % 5), item, -1);
    }
`);
let w = JSON.parse(localStorage.getItem('learn_grp-ch51_Weights_טסט_LocalData'));
check('initial set mastered (first 5 at 0, rest locked)', w.slice(0, 5).every(x => x === 0) && w.slice(5).every(x => x === -1), JSON.stringify(w.slice(0, 10)));
// entering ANY game runs the unlock cycle (group keys auto-unlock — the whole point)
w = run(`getWeightsForKey('grp-ch51-1', getItemById(apps, 'grp-ch51-1').setItems, getDataList('5_1'))`);
check('playing the balloon game unlocks the next 5 words at weight 5', w.slice(5, 10).every(x => x === 5), JSON.stringify(w.slice(0, 12)));
check('mastered words moved to review weight 2', w.slice(0, 5).every(x => x === 2), JSON.stringify(w.slice(0, 5)));
const newItems = run(`getLocalStorage('grp-ch51-3_new_items', [])`);
check('new_items accumulate for the group, visible to every game', JSON.stringify(newItems) === '[0,1,2,3,4,5,6,7,8,9]', JSON.stringify(newItems));
run(`setLocalStorage('grp-ch51-0_new_items', [])`); // news screen shown from the mcq game
check('news clear is shared across games', JSON.stringify(run(`getLocalStorage('grp-ch51-2_new_items', [])`)) === '[]');

console.log('--- 6. the hebrew-letters group ("otiot") ---');
check('DATA.hebrewAlphabet has all 27 letters', run(`DATA.hebrewAlphabet.length`) === 27, run(`DATA.hebrewAlphabet.length`));
const otiotGames = run(`SHARED_GROUPS.otiot.games.length`);
check('otiot lists 14 games', otiotGames === 14, otiotGames);
check('Capture Point appears once in each shared menu and keeps the group progress key', run(`
    (() => {
      const links = new Set();
      function visit(menu) {
        const direct = menu.items.map(item => item.link).filter(link => link && link.startsWith('/play/capture_point/grp-'));
        if (new Set(direct).size !== direct.length) return false;
        direct.forEach(link => links.add(link));
        return menu.items.every(item => !item.items || visit(item));
      }
      return visit(apps) && Object.entries(SHARED_GROUPS).every(([key, group]) => {
        const id = getSharedGroupAppId(key, group.games.findIndex(game => game.appType === 'capture_point'));
        const app = resolveSharedGroupApp(id);
        return group.games.filter(game => game.appType === 'capture_point').length === 1
            && app.appType === 'capture_point' && app.listName === group.listName
            && app.questionType === group.questionType
            && normalizeSharedGroupKey(id) === getSharedGroupKnowledgeKey(key)
            && links.has('/play/capture_point/' + id);
      });
    })()
`));
check('every otiot game has a name + title', run(`SHARED_GROUPS.otiot.games.every(g => g.appType && g.name && g.title)`));
// a menu button pointing at an unregistered /play/<type>/ route would just dead-end
const missingRoutes = run(`SHARED_GROUPS.otiot.games.map(g => g.appType)`)
    .filter(t => !tester.includes(`/play/${t}/:currentAppId`));
check('every otiot appType has a router route in tester.js', missingRoutes.length === 0, missingRoutes.join(', '));
const otiotApps = run(`SHARED_GROUPS.otiot.games.map((g, i) => resolveSharedGroupApp('grp-otiot-' + i))`);
check('every grp-otiot-<n> resolves to its own appType',
    otiotApps.every((a, i) => a && a.appType === run(`SHARED_GROUPS.otiot.games[${i}].appType`)),
    JSON.stringify(otiotApps.map(a => a && a.appType)));
check('shared config carried onto every game (letterName → letter, speech, setItems 3)',
    otiotApps.every(a => a.listName === 'hebrewAlphabet' && a.questionIndex === 'letterName'
        && a.resultIndex === 'letter' && a.questionType === 'speech' && a.setItems === 3));
check('2-digit indexes parse, and one past the last game does not',
    run(`resolveSharedGroupApp('grp-otiot-' + (SHARED_GROUPS.otiot.games.length - 1)) !== null
        && resolveSharedGroupApp('grp-otiot-' + SHARED_GROUPS.otiot.games.length) === null`));
const otiotMenuLinks = run(`
    (function find(node) {
        if (node.type === 'menu' && node.name === 'אותיות (התקדמות משותפת)') return node.items.map(i => i.link);
        if (!node.items) return null;
        for (const child of node.items) { const r = find(child); if (r) return r; }
        return null;
    })(apps);
`);
check('the "אותיות" submenu exists with a button per game',
    Array.isArray(otiotMenuLinks) && otiotMenuLinks.length === otiotGames, JSON.stringify(otiotMenuLinks));
check('apps.js menu links match groups.js game order exactly',
    JSON.stringify(otiotMenuLinks) === JSON.stringify(run(`getSharedGroupMenuItems('otiot').map(i => i.link)`)),
    JSON.stringify(otiotMenuLinks));
check('every menu link resolves to the appType named in its own URL',
    run(`getSharedGroupMenuItems('otiot').every(i => { const parts = i.link.split('/'); return resolveSharedGroupApp(parts[3]).appType === parts[2]; })`));
// the group must be LAST in its menu: ids are position-based, so appending is the only safe edit
check('the group sits last in the עברית menu (position-based ids stay stable)',
    run(`(function(){ const heb = apps.items.find(i => i.name === 'עברית'); return heb.items[heb.items.length - 1].name; })()`) === 'אותיות (התקדמות משותפת)');
// shared knowledge, and strictly separate from ch51's
run(`generateFromList('hebrewAlphabet', 'letterName', 'letter', 'grp-otiot-0', 3)`);
run(`updateWeightForKey('grp-otiot-0', 0, 1)`);   // mistake in the mcq game
run(`updateWeightForKey('grp-otiot-9', 0, -1)`);  // success in knowledge defense
check('weight change carries from mcq to the falling-answers game (5+1-1=5)',
    run(`getWeightsForKey('grp-otiot-10', 3, getDataList('hebrewAlphabet'))`)[0] === 5);
check('attempt history shared across all 11 games',
    run(`getAttemptHistory('grp-otiot-4')[0].length`) === 2, JSON.stringify(run(`getAttemptHistory('grp-otiot-4')[0]`)));
check('exactly one weights array for otiot, and none per-game',
    keys().filter(k => k.includes('grp-otiot') && k.includes('_Weights_')).length === 1
    && keys().every(k => !/grp-otiot-\d/.test(k)), keys().filter(k => k.includes('otiot')).join(', '));
check('otiot progress does not leak into the ch51 group',
    run(`getWeightsForKey('grp-ch51-0', 5, getDataList('5_1')).length`) === 45
    && keys().filter(k => k.includes('grp-ch51')).every(k => !k.includes('otiot')));

console.log('--- 7. no leakage, no adventure side-effects ---');
check('normalizeSharedGroupKey leaves normal & adventure keys alone',
    run(`normalizeSharedGroupKey('learn_0_2_1_Weights')`) === 'learn_0_2_1_Weights'
    && run(`normalizeSharedGroupKey('score0_12')`) === 'score0_12'
    && run(`normalizeSharedGroupKey('learn_adv-colors-1_Weights')`) === 'learn_adv-colors-1_Weights');
check('normalizeSharedGroupKey collapses every group storage key to the shared key',
    run(`normalizeSharedGroupKey('learn_grp-ch51-3_Weights')`) === 'learn_grp-ch51_Weights'
    && run(`normalizeSharedGroupKey('grp-ch51-2_attemptHistory')`) === 'grp-ch51_attemptHistory'
    && run(`normalizeSharedGroupKey('scoregrp-ch51-0')`) === 'scoregrp-ch51');
check('a group id is NOT an adventure id (no XP / stars / world-map redirect)',
    run(`typeof getAdventureLevelCompleteRoute === 'function' ? getAdventureLevelCompleteRoute('grp-ch51-0') === null : true`)
    && run(`typeof parseAdventureId === 'function' ? parseAdventureId('grp-ch51-0') === null : true`));
check('group activity created no adventure (adv-) storage keys', keys().every(k => !k.includes('adv-') && !k.includes('adv_')), keys().filter(k => k.includes('adv')).join(', '));

console.log('--- 8. reading and listening are separate ladders ---');
// Recognising a word by ear is a different skill from recognising it in print,
// so ch51s carries its own key. The prefix similarity is the risk here: a naive
// startsWith would fold grp-ch51s into grp-ch51 and silently merge the two.
check('the listening group has its own knowledge key',
    run(`getSharedGroupKnowledgeKey('ch51s')`) === 'grp-ch51s'
    && run(`getSharedGroupKnowledgeKey('ch51')`) === 'grp-ch51');
check('the two keys never collapse into one another',
    run(`normalizeSharedGroupKey('learn_grp-ch51s-3_Weights')`) === 'learn_grp-ch51s_Weights'
    && run(`normalizeSharedGroupKey('learn_grp-ch51-3_Weights')`) === 'learn_grp-ch51_Weights');
check('both groups teach the same word list',
    run(`SHARED_GROUPS.ch51s.listName`) === run(`SHARED_GROUPS.ch51.listName`));
check('every listening game hides the word, inheriting it from the group',
    run(`SHARED_GROUPS.ch51s.games.every((g, i) => resolveSharedGroupApp('grp-ch51s-' + i).questionType === 'speech')
        && SHARED_GROUPS.ch51s.games.every(g => g.questionType === undefined)`));

// The behaviour the separation exists for.
const beforeListening = run(`getWeightsForKey('grp-ch51s-0', 5, getDataList('5_1'))`).slice(0, 5).join(',');
run(`for (let n = 0; n < 5; n++) updateWeightForKey('grp-ch51-0', 0, -1);`);
const afterReading = run(`getWeightsForKey('grp-ch51s-0', 5, getDataList('5_1'))`).slice(0, 5).join(',');
check('mastering a word by reading does not mark it learned by ear',
    beforeListening === afterReading, beforeListening + ' -> ' + afterReading);
const readingHistoryBefore = JSON.stringify(run(`getAttemptHistory('grp-ch51-0')`));
run(`for (let n = 0; n < 3; n++) updateWeightForKey('grp-ch51s-2', 1, -1);`);
check('listening progress is shared across the listening games',
    run(`getAttemptHistory('grp-ch51s-4')`)[1].length === 3,
    JSON.stringify(run(`getAttemptHistory('grp-ch51s-4')`)[1]));
check('listening progress left the reading history untouched',
    JSON.stringify(run(`getAttemptHistory('grp-ch51-0')`)) === readingHistoryBefore);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

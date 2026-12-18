/* Capture Point. Vue owns the lesson and presentation. Only game commands cross
 * the session boundary. Keep simulation snapshots out of Vue's deep observer. */
function createCapturePointComponent(BaseGameComponent) {
    'use strict';
    if (typeof CaptureHud === 'undefined' || typeof CaptureSim === 'undefined' ||
        typeof CaptureMinimap === 'undefined') return null;
    const snapshot = state => Object.freeze({...state});
    // The simulation owns the magazine, reserve and reload. This device only
    // mirrors them for the HUD and plays the trigger, dry-click and reload sounds.
    const AMMO = CaptureSim.ammo, GEAR = CaptureSim.gear;
    const COOK = GEAR.nades.grenade.fuse-.45;
    const INTRO = 6.6;
    const enableTestStock = false;
    const localTest = enableTestStock && typeof location !== 'undefined' && ['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
    const playerWorld = (name, kit, seed, mode, difficulty, mapId) => {
        const sim = CaptureSim.forMap(mapId);
        const world = sim.create({seed, mode, difficulty});
        sim.add(world, 'pilot', name, kit);
        return world;
    };
    // Cinematic intro: a slow flight from the sea over the stations to the bunker.
    const shots = [
        {from:[-70, 22, -20], to:[-30, 12, -6], look:[-24, 0, 2]},
        {from:[30, 26, -10], to:[10, 18, -30], look:[0, 4, -22]},
        {from:[40, 16, -64], to:[16, 10, -52], look:[24, 1, -46]},
        {from:[16, 9, 44], to:[7, 3.2, 35], look:[1, 1.4, 30]}
    ];
    // Keep the map landmark in the exposed half of the loadout screen.
    const overlooks = {
        port:[11,13,17,-12,4,-19],
        rail:[-13,6,0,0,6,-22],
        village:[-6,8,2,0,5,-28],
        arctic:[16,6,4,0,7,-30]
    };
    function cinematic(t, map) {
        const span = INTRO/shots.length, i = Math.min(shots.length-1, Math.floor(t/span));
        const k = Math.min(1, (t-i*span)/span), e = k*k*(3-2*k), s = shots[i];
        const x = s.from[0]+(s.to[0]-s.from[0])*e, y = s.from[1]+(s.to[1]-s.from[1])*e, z = s.from[2]+(s.to[2]-s.from[2])*e;
        const target = map.zones[i];
        const look = target && map.id !== 'harbor' ? [target.x,target.y+1,target.z] : s.look;
        const dx = look[0]-x, dy = look[1]-y, dz = look[2]-z;
        return {x, y, z, yaw:Math.atan2(dx, -dz), pitch:Math.atan2(dy, Math.hypot(dx, dz)), fov:58};
    }
    const component = Vue.extend({
        extends:BaseGameComponent,
        name:'CapturePoint',
        template:CaptureHud.template,
        data() {
            const prefs = getLocalStorage('capturePreferences', {}) || {};
            const mapId = CaptureMap.select(prefs.mapId).id;
            const difficulty = CaptureSim.difficultyKey(prefs.difficulty);
            const profile = getLocalStorage('captureProfile', {}) || {};
            return {
                ...CaptureHud.data(), quickSlot:0,
                localTest, fullStock:localTest, testHeavy:'storm', testSupport:'shield',
                mapId, maps:CaptureMap.maps, mode:'entry', en:prefs.en === true, kit:Number.isInteger(prefs.kit) && prefs.kit >= 0 && prefs.kit < 3 ? prefs.kit : 0,
                quality:prefs.quality || 'auto', volume:typeof prefs.volume === 'number' ? prefs.volume : .5, calm:prefs.calm === true,
                sensitivity:typeof prefs.sensitivity === 'number' ? prefs.sensitivity : 1,
                profile:{xp:+profile.xp || 0, wins:+profile.wins || 0, matches:+profile.matches || 0},
                finger:false, fingerError:false, pid:'pilot', difficulty, s:snapshot(playerWorld('Pilot', 0, undefined, prefs.matchType, difficulty, mapId)),
                capacity:AMMO.mag, loadSeq:0, loadCount:0, done:false, lesson:[], quiz:null, feedback:'', notice:null,
                hurt:0, fireFx:0, hitFx:0, killFx:0, headFx:0, touch:matchMedia('(pointer:coarse)').matches,
                heading:0, reloadT:0, ads:false, moveFx:0, countNum:0, introT:0, board:false,
                breath:1, holding:false, crouch:false, studyStreak:0, downBy:'',
                popups:[], feed:[], damage:[], markers:[], announce:null, results:null,
                // Equipment presentation: the throwable being held, its cook,
                // the "charge complete" moment in the terminal and incoming threats.
                aimNade:'', cook:0, chargeMoment:null, chargeFx:0, dangers:[], armoryNote:'',
                // Play setup: SOLO (offline) or TEAM (an open room on the team server),
                // the solo match type, a nickname and an optional server address.
                play:prefs.play === 'team' ? 'team' : 'solo',
                matchType:CaptureSim.modes[prefs.matchType] ? prefs.matchType : 'domination',
                nick:typeof prefs.nick === 'string' ? prefs.nick.slice(0, 16) : '',
                server:typeof prefs.server === 'string' ? prefs.server.slice(0, 120) : '',
                net:'', netStatus:'', matchInfo:null,
                // The Team lobby: open rooms on the server (null while asking).
                // teamReach: '' not known yet, 'yes' the server answered, 'no' it
                // did not. TEAM is offered only after the server has answered.
                rooms:null, roomsOpen:true, teamReach:''
            };
        },
        computed:{
            ...CaptureHud.computed,
            activeSlot() {
                const slots = this.gearSlots;
                return slots[this.quickSlot].have ? this.quickSlot : Math.max(0, slots.findIndex(g => g.have));
            },
            sim() { return CaptureSim.forMap(this.s.mapId); },
            arena() { return this.sim.map.spec; },
            me() { return this.s.players[this.pid]; },
            inShelter() { return !!this.me && this.sim.sheltered(this.s, this.me); },
            nearby() {
                const kind = this.sim.available(this.s, this.pid);
                if (kind === 'study' && this.done && typeof resolveAdventureApp === 'function' &&
                    resolveAdventureApp(this.currentAppId)) return '';
                return kind;
            },
            effectiveQuality() {
                if (this.quality !== 'auto') return this.quality;
                return navigator.deviceMemory <= 3 || navigator.hardwareConcurrency <= 4 || this.touch ? 'low' : 'standard';
            },
            zoom() { return this.me ? CaptureSim.kits[this.me.kit].zoom : 1.3; },
            // TEAM is on only when it was chosen and the team server is reachable;
            // the stored choice is kept for when the server is back.
            teamOn() { return this.play === 'team' && this.teamReach === 'yes'; }
        },
        watch:{
            quality() { this.storePreferences(); this.buildRenderer(); },
            volume() { this._audio.volume = this.volume; this.storePreferences(); },
            calm() { this._audio.gentle = this.calm; this.storePreferences(); },
            en:'storePreferences',
            sensitivity:'storePreferences',
            play() { this.storePreferences(); this.watchLobby(); },
            nick:'storePreferences',
            server() {
                this.storePreferences();
                // A new address: ask that server for its rooms once typing pauses.
                clearTimeout(this._lobbyWait);
                this._lobbyWait = setTimeout(() => {
                    this.closeLobby();
                    clearTimeout(this._probeWait);
                    this._probeWait = this._probeTries = 0;
                    this.teamReach = '';
                    this.netStatus = '';
                    this.watchLobby();
                }, 700);
            },
            mode(now, before) {
                if (now === 'entry') this._controls.leaveScreen();
                if (now === 'entry' || before === 'entry') this.watchLobby();
                // Car models that arrived mid-match go in at the next entry screen.
                if (now === 'entry' && this._modelsStale) { this._modelsStale = false; this.buildRenderer(); }
            },
            matchType:'refreshPreview',
            difficulty:'refreshPreview',
            mapId:'refreshPreview',
            's.mapId'() {
                this._map = CaptureMinimap.memory(this.sim.map);
                this.buildRenderer();
            },
            kit:'refreshPreview'
        },
        mounted() {
            this._audio = new CaptureAudio();
            this._audio.volume = this.volume;
            this._audio.gentle = this.calm;
            this._controls = new CaptureControls(this);
            this.rearm();
            this._motion = matchMedia('(prefers-reduced-motion: reduce)');
            this._motion.addEventListener('change', this.buildRenderer);
            document.addEventListener('visibilitychange', this.visibility);
            this.buildRenderer();
            this.visibility();
            this.watchLobby();
            // Car models load once per page; the scene is rebuilt with them when
            // they arrive (now on the entry screen, otherwise at the next one).
            if (typeof CaptureModels !== 'undefined') {
                CaptureModels.load();
                this._offModels = CaptureModels.onReady(() => {
                    if (this._disposed || !this._renderer) return;
                    if (this.mode === 'entry') this.buildRenderer(); else this._modelsStale = true;
                });
            }
        },
        beforeDestroy() {
            this._disposed = true;
            cancelAnimationFrame(this._raf);
            document.removeEventListener('visibilitychange', this.visibility);
            this._motion.removeEventListener('change', this.buildRenderer);
            this.closeRoom();
            this.closeLobby();
            if (this._offModels) this._offModels();
            clearTimeout(this._lobbyWait);
            clearTimeout(this._probeWait);
            this._controls.dispose();
            this._renderer.dispose();
            this._audio.dispose();
        },
        methods:{
            ...CaptureHud.methods,
            useQuickSlot() {
                const item = this.gearSlots[this.activeSlot];
                if (item.nade) {
                    if (this.aimNade) return;
                    this.throwStart(item.nade);
                    this.throwRelease(item.nade);
                } else item.act();
            },
            create() {
                // BaseGameComponent calls create on entry. Wait for a study request.
                this._lastEvent = 0;
                this._seenFire = 0;
                this._world = playerWorld('Pilot', this.kit, undefined, this.matchType, this.difficulty, this.mapId);
                this.s = snapshot(this._world);
                this.rearm();
            },
            // Presentation state for a fresh deployment.
            rearm() {
                this._reloading = this._lastDry = 0;
                this._trauma = this._kick = 0;
                this._land = 0;
                this.reloadT = this.hitFx = this.killFx = this.headFx = this.moveFx = 0;
                this.ads = this.holding = this.crouch = this.board = false;
                this.breath = 1;
                this.studyStreak = 0;
                this.downBy = '';
                this._sliding = this._airborne = false;
                this.aimNade = '';
                this.cook = this.chargeFx = 0;
                this.chargeMoment = null;
                this.dangers = [];
                this.armoryNote = '';
                this._throwAt = this._cookFrom = 0;
                this._seenHeavy = 0;
                this._viewKit = '';
                this._mapAt = 0;
                this._announceUntil = this._noticeUntil = 0;
                this._lastStep = 0;
                this._capT = 0;
                this._said = {};
                this._map = CaptureMinimap.memory(this.sim.map);
                if (this._near) this._near.clear();
                this.popups = []; this.feed = []; this.damage = []; this.markers = [];
                this.announce = this.notice = null;
            },
            refreshPreview() {
                this.storePreferences();
                if (this.mode !== 'entry') return;
                this._world = playerWorld('Pilot', this.kit, undefined, this.matchType, this.difficulty, this.mapId);
                this.s = snapshot(this._world);
            },
            storePreferences() {
                const {quality, volume, calm, en, kit, sensitivity, play, matchType, mapId, difficulty, nick, server} = this;
                setLocalStorage('capturePreferences', {quality, volume, calm, en, kit, sensitivity, play, matchType, mapId, difficulty, nick:nick.slice(0, 16), server:server.slice(0, 120)});
            },
            buildRenderer() {
                if (this._disposed) return;
                if (this.s.mapId === 'harbor' && this.effectiveQuality !== 'low' &&
                    !this._quayRequested && typeof CaptureModels !== 'undefined' && CaptureModels.loadQuay && window.THREE && window.THREE.GLTFLoader) {
                    this._quayRequested = true;
                    CaptureModels.loadQuay().then(() => {
                        if (this._disposed || this.s.mapId !== 'harbor' || this.effectiveQuality === 'low') return;
                        if (this.mode === 'entry') this.buildRenderer(); else this._modelsStale = true;
                    });
                }
                if (this._renderer) this._renderer.dispose();
                this._renderer = new CaptureRenderer(this.$refs.scene, this.effectiveQuality,
                    this._motion.matches, this.theme.colors, this.sim);
            },
            visibility() {
                cancelAnimationFrame(this._raf);
                this._lastFrame = 0;
                if (document.hidden) {
                    this._audio.ambience({on:false});
                    this.pause();
                } else this._raf = requestAnimationFrame(this.frame);
                this.watchLobby();
            },
            deferLearningExit(route) {
                if (!this.done) this._destination = route;
                this.done = true;
            },
            presentNewItems() {
                const app = this.currentApp;
                const list = getDataList(app.listName);
                this.lesson = getLocalStorage(this.currentAppId+'_new_items', []).map(index => {
                    const item = list[index], field = {...item[app.questionIndex]};
                    if (app.questionType) field.type = app.questionType;
                    return {index, question:render(field), result:render(item[app.resultIndex])};
                });
                this._lessonFrom = this.mode;
                this.mode = 'lesson';
            },
            nextLesson() {
                if (this.mode !== 'lesson') return;
                const key = this.currentAppId+'_new_items', seen = new Set(this.lesson.map(row => row.index));
                setLocalStorage(key, getLocalStorage(key, []).filter(i => !seen.has(i)));
                this.lesson = [];
                if (!this.reloadProgress()) return;
                if (this._request) this.openConsole();
                else this.mode = this._lessonFrom === 'entry' || !this.me ? 'entry' : 'play';
            },
            // E in a shelter: the only way to earn rounds. Never opened automatically.
            ask(kind) {
                if (kind === 'armory') { this.openArmory(); return; }
                if (this._disposed || this.mode !== 'play' || !this.me || this.me.recovery || kind !== 'study' ||
                    this.nearby !== 'study' || this._countdown > 0) return;
                this._audio.unlock();
                if (this.done) {
                    // E explicitly starts a new legacy lesson via generateFromList below.
                    // Completed Adventure encounters do not offer study (see nearby).
                    this.done = false;
                    this._destination = null;
                }
                this.protect();
                this._request = {kind:'study'};
                this.studyStreak = 0;
                this.openConsole();
            },
            // Full ammunition but stored charges: E opens the armory alone (no question).
            openArmory() {
                if (this._disposed || this.mode !== 'play' || !this.me || this.me.recovery || this.nearby !== 'armory' ||
                    this._countdown > 0) return;
                this._audio.unlock();
                this.protect();
                this.armoryNote = '';
                this.mode = 'armory';
                this.$nextTick(() => {
                    if (!this._disposed && this.mode === 'armory') this.$el.querySelector('.cp-armory button:enabled, .cp-cancel')?.focus({preventScroll:true});
                });
            },
            // Spend charges at the terminal. Only an explicit press claims anything.
            claim(kind) {
                const me = this.me;
                if (this._disposed || !me || !['quiz', 'armory'].includes(this.mode) || !this.inShelter) return;
                const before = me.gearStats.claims;
                this.send({type:'claim', kind});
                if (this.me.gearStats.claims > before) {
                    this.armoryNote = kind;
                    this.chargeMoment = null;
                }
            },
            // After a charge completes the drill waits for the player: claim or keep studying.
            keepStudying() {
                this.chargeMoment = null;
            },
            // ---------- field equipment ----------
            gearSlot(kind) { return GEAR.items[kind].slot; },
            gearNotice(icon, he, en) {
                this.notice = {icon, text:this.tr(he, en)};
                this._noticeUntil = performance.now()+2200;
            },
            throwStart(kind) {
                const me = this.me;
                if (this._disposed || this.mode !== 'play' || !me || me.recovery || this._countdown > 0 || this.aimNade) return;
                if (this.inShelter) { this.gearNotice('do_not_disturb_on', 'אין זריקות מתוך מחסה', 'No throwing from a shelter'); return; }
                if (!me.gear[kind]) {
                    this.gearNotice('menu_book', kind === 'grenade' ? 'אין רימונים · ענו נכון '+GEAR.every+' פעמים ברצף כדי למלא מטען' : 'אין EMP · ענו נכון '+GEAR.every+' פעמים ברצף כדי למלא מטען',
                        kind === 'grenade' ? 'No grenades · '+GEAR.every+' correct answers in a row fill a charge' : 'No EMP flash · '+GEAR.every+' correct answers in a row fill a charge');
                    return;
                }
                if (me.arm[this.gearSlot(kind)] > this.s.time) { this.gearNotice('hourglass_top', 'הציוד עדיין נדרך…', 'Still arming…'); return; }
                this._audio.unlock();
                this.aimNade = kind;
                this._cookFrom = performance.now();
                this.cook = 0;
                this._audio.play(kind === 'grenade' ? 'pin' : 'flashArm');
            },
            throwRelease(kind, cancel) {
                if (!this.aimNade || (kind && this.aimNade !== kind)) return;
                kind = this.aimNade;
                this.aimNade = '';
                const cook = kind === 'grenade' ? Math.min(COOK, (performance.now()-this._cookFrom)/1000) : 0;
                this.cook = 0;
                if (cancel || this.mode !== 'play' || this.inShelter || !this.me || this.me.recovery) return;
                const v = this._controls.view;
                const before = this.me.gearStats.thrown;
                this.send({type:'throw', kind, yaw:v.yaw, pitch:v.pitch, cook});
                if (this.me.gearStats.thrown > before) this._throwAt = performance.now();
            },
            deployGear() {
                const me = this.me;
                if (this.mode !== 'play' || !me || me.recovery) return;
                if (!me.support) { this.gearNotice('menu_book', 'אין ציוד לפריסה · אספו מטענים בלימוד', 'Nothing to deploy · earn charges by studying'); return; }
                if (this.inShelter) { this.gearNotice('do_not_disturb_on', 'פורסים רק בשטח הפתוח', 'Deploy in the open, not in a shelter'); return; }
                if (me.arm.support > this.s.time) { this.gearNotice('hourglass_top', 'הציוד עדיין נדרך…', 'Still arming…'); return; }
                this.send({type:'deploy'});
            },
            swapTo(slot) {
                const me = this.me;
                if (this.mode !== 'play' || !me || me.recovery || slot === me.weapon) return;
                if (slot === 1 && !me.heavy) { this.gearNotice('menu_book', 'אין נשק מיוחד · דרוש מטען, '+GEAR.special.study+' תשובות נכונות וכיבוש או 3 נטרולים', 'No special weapon · needs charges, '+GEAR.special.study+' correct answers and a capture or 3 shutdowns'); return; }
                if (slot === 1 && me.arm.heavy > this.s.time) { this.gearNotice('hourglass_top', 'הנשק עדיין נדרך…', 'Still arming…'); return; }
                this.send({type:'swap', slot});
            },
            cycleWeapon() { if (this.me) this.swapTo(this.me.weapon ? 0 : 1); },
            openConsole() {
                const a = this.currentApp;
                const item = generateFromList(a.listName, a.questionIndex, a.resultIndex, this.currentAppId,
                    getSetItems(a), a.questionType);
                if (!this.reloadProgress()) {
                    if (this.mode === 'play') {
                        // Nothing to ask right now (e.g. the lesson just completed): never leave
                        // the player protected in the field without a question on screen.
                        this._request = null;
                        this.send({type:'protect', on:false});
                        if (this.done) {
                            this.notice = {icon:'task_alt', text:this.tr('השיעור הושלם! אפשר לסיים מתפריט ההשהיה או להמשיך לשחק', 'Lesson complete! Finish from the pause menu or keep playing')};
                            this._noticeUntil = performance.now()+3500;
                        }
                    } else if (this.done) this.resume();
                    return;
                }
                this.quiz = {...this._request, ...item, options:this.shuffle(item.options.slice())};
                this.feedback = '';
                this.loadSeq = 0;
                this.mode = 'quiz';
                this._armedAt = performance.now()+300;
                if (item.action && this.volume) item.action();
                this.focusQuestion();
            },
            focusQuestion() {
                this.$nextTick(() => {
                    if (!this._disposed && this.mode === 'quiz') this.$refs.questionHeading?.focus({preventScroll:true});
                });
            },
            answer(index) {
                const q = this.quiz;
                if (this._disposed || this.mode !== 'quiz' || this.feedback || !q || this.done ||
                    !Number.isInteger(index) || index < 0 || index >= q.options.length || performance.now() < this._armedAt) return;
                const correct = q.options[index] === q.result;
                this.feedback = correct ? 'correct' : 'wrong';
                this._audio.play(this.feedback);
                if (correct) {
                    updateWeightForKey(this.currentAppId, q.questionIndex, -1);
                    this.score++;
                    if (this.reloadProgress()) this.saveScore();
                    // Shelter drill: the simulation grants the level reward, then straight to the next question.
                    this.send({type:'reward', kind:'study'});
                    this.loadSeq = 0;
                    this.studyStreak++;
                    if (this.studyStreak > 1 && this.studyStreak % 3 === 0) this._audio.play('studyStreak', {n:this.studyStreak});
                } else {
                    this.score = Math.max(0, this.score-1);
                    this.saveScore();
                    updateWeightForKey(this.currentAppId, q.questionIndex, 1);
                    this.reloadProgress();
                    this.studyStreak = 0;
                    // Breaks the run toward the next equipment charge; stored charges stay.
                    if (this.me && this.me.chargeStreak) this.send({type:'reward', kind:'miss'});
                }
                this._feedbackUntil = performance.now()+(correct ? 730 : 1550);
            },
            leave() {
                this.closeRoom();
                this._controls.reset();
                this.quiz = this._request = null;
                this.feedback = '';
                this._countdown = this.countNum = 0;
                this._controls.yaw = this._controls.pitch = 0;
                this.rearm();
                this.mode = 'entry';
                this.cpPage = '';
                this.results = null;
                this._world = playerWorld('Pilot', this.kit, undefined, this.matchType, this.difficulty, this.mapId);
                this.s = snapshot(this._world);
            },
            exit() {
                this.$router.push(this._destination || '/app/'+this.currentAppId);
            },
            solo() {
                if (this.mode !== 'entry' && this.mode !== 'over') return;
                this._controls.enterScreen();
                this.quickSlot = 0;
                this._audio.unlock();
                this.rearm();
                this.results = null;
                this.pid = 'pilot';
                this._seed = ((this._seed || 7919)*48271) % 2147483647;
                this.closeRoom();
                this._world = playerWorld(this.en ? 'You' : 'אתם', this.kit, this._seed, this.matchType, this.difficulty, this.mapId);
                // Only seed a newly created local solo match. No study rewards
                // or equipment claims are fabricated for a test loadout.
                if (localTest && this.fullStock) {
                    const p=this._world.players[this.pid];
                    this._world.testStock=true;
                    Object.assign(p,{mag:AMMO.mag, reserve:AMMO.max, armor:50,
                        charges:GEAR.maxCharges, charge:1, support:this.testSupport,
                        heavy:this.testHeavy, heavyAmmo:GEAR.items[this.testHeavy].ammo});
                    for (const kind of ['grenade','flash']) p.gear[kind]=GEAR.items[kind].hold;
                }
                this._lastEvent = 0;
                this._seenFire = 0;
                this.s = snapshot(this._world);
                this._controls.yaw = Math.PI/2;   // facing the bunker door
                this._controls.pitch = -.08;
                this.introT = 0;
                this.mode = 'intro';
                this._audio.play('announce', {kind:'start'});
            },
            playAgain() { if (!this.net) this.solo(); },
            start() { if (this.teamOn) this.team('new'); else this.solo(); },
            // ---------- TEAM: open rooms on the team server ----------
            serverUrl() {
                let url = this.server.trim();
                if (url && !/^wss?:\/\//i.test(url)) url = (location.protocol === 'https:' ? 'wss://' : 'ws://')+url;
                return url || CaptureRoom.defaultUrl();
            },
            // On the entry screen the team server is asked once whether it is there
            // (TEAM stays hidden until it answers); the room list is then kept
            // open only while TEAM is chosen. A server that does not answer is
            // asked again quietly while the entry screen is shown, every 30 s
            // and then less often (up to every 5 minutes).
            watchLobby() {
                const want = !this._disposed && this.mode === 'entry' && !this.net && !document.hidden &&
                    (this.play === 'team' || this.teamReach !== 'yes');
                if (!want) { clearTimeout(this._probeWait); this._probeWait = 0; return this.closeLobby(); }
                if (this._lobby || this._probeWait) return;
                this.rooms = null;
                const lobby = this._lobby = new CaptureLobby({url:this.serverUrl(),
                    onRooms:(rooms, open) => {
                        if (this._lobby !== lobby) return;
                        this.teamReach = 'yes';
                        this._probeTries = 0;
                        this.rooms = Object.freeze(rooms);
                        this.roomsOpen = open;
                        if (this.play !== 'team') return this.closeLobby();
                        if (['gone', 'full', 'rooms', 'closed', 'missing'].includes(this.netStatus)) return;
                        this.netStatus = '';
                    },
                    onStatus:status => {
                        if (this._lobby !== lobby || status === 'connected' || status === 'closed') return;
                        this._lobby = null;
                        this.rooms = null;
                        this.teamReach = 'no';
                        this.netStatus = '';
                        const wait = Math.min(300000, 30000*2**(this._probeTries || 0));
                        this._probeTries = (this._probeTries || 0)+1;
                        this._probeWait = setTimeout(() => { this._probeWait = 0; this.watchLobby(); }, wait);
                    }});
            },
            closeLobby() {
                const lobby = this._lobby;
                this._lobby = null;
                if (lobby) lobby.close();
            },
            retryLobby() { this.netStatus = ''; this.closeLobby(); clearTimeout(this._probeWait); this._probeWait = 0; this.watchLobby(); },
            // room: an open room's id, or 'new' to open one starting with the chosen match type.
            team(room) {
                if (this.mode !== 'entry' || this._room) return;
                this._controls.enterScreen();
                this.closeLobby();
                this._audio.unlock();
                if (!this.nick.trim()) this.nick = this.tr('טייס ', 'Pilot ')+(10+Math.floor(Math.random()*90));
                this.rearm();
                this.results = null;
                this.net = 'team';
                this.netStatus = 'connecting';
                this._matchId = 0;
                this._pred = null;
                this._room = new CaptureRoom({url:this.serverUrl(), name:this.nick.trim(), kit:this.kit,
                    room:typeof room === 'string' ? room : 'new', mode:this.matchType, mapId:this.mapId, difficulty:this.difficulty,
                    onState:this.netState, onStatus:this.netStatusChange});
            },
            closeRoom() {
                const room = this._room;
                this._room = null;
                this._pred = null;
                this.net = '';
                this.matchInfo = null;
                if (room) room.close();
            },
            // Every snapshot. The first one (and every new match) drops this pilot
            // into the bunker with the normal empty start and a 3-2-1.
            netState(state, id, info) {
                if (this._disposed || !this._room) return;
                this.pid = id;
                this.matchInfo = Object.freeze({...info});
                if (info.id !== this._matchId) {
                    const first = !this._matchId;
                    this._matchId = info.id;
                    this._lastEvent = this._seenFire = this._seenHeavy = this._shotSeen = 0;
                    this._netShots = 0;
                    this._pred = null;
                    if (!first && !['entry', 'over', 'play', 'pause'].includes(this.mode)) this.resume();
                    this.rearm();
                    this.results = null;
                    this.quiz = this._request = null;
                    this.feedback = '';
                    this.s = snapshot(state);
                    if (info.phase === 'live') {
                        this._controls.yaw = Math.PI/2;
                        this._controls.pitch = -.08;
                        this.mode = 'play';
                        this.startCountdown();
                        const it = this.modeInfo[info.mode];
                        if (it) this.say(it.name, 'blue', this.tr('קרב צוות · ', 'Team match · ')+it.short, performance.now(), 3200);
                    } else this.mode = 'over';
                }
            },
            netStatusChange(status) {
                if (this._disposed) return;
                this.netStatus = status;
                const now = performance.now();
                if (status === 'reconnecting') {
                    this.notice = {icon:'wifi_off', text:this.tr('החיבור לשרת הצוות נקטע · מתחברים מחדש…', 'Team server connection lost · reconnecting…')};
                    this._noticeUntil = now+60000;
                } else if (status === 'connected' && this.notice && this.notice.icon === 'wifi_off') this.notice = null;
                else if (['error', 'unreachable', 'full', 'version', 'lost', 'missing', 'gone', 'rooms'].includes(status)) {
                    // Back to the entry screen with a clear message and SOLO on offer.
                    const room = this._room;
                    this._room = null;
                    this.net = '';
                    this.matchInfo = null;
                    if (room) room.stop(status);
                    if (this.mode !== 'entry') {
                        this._controls.reset();
                        this.quiz = this._request = null;
                        this.feedback = '';
                        this._countdown = this.countNum = 0;
                        this.rearm();
                        this.results = null;
                        this.mode = 'entry';
                        this.cpPage = '';
                        this._world = playerWorld('Pilot', this.kit, undefined, this.matchType, this.difficulty, this.mapId);
                        this.s = snapshot(this._world);
                    }
                    this.netStatus = status;
                    this.watchLobby();
                }
            },
            // The view for this frame: blended robots and teammates from the last
            // snapshots, with this pilot moved locally (same movement code as the
            // server) and gently pulled toward the authoritative position.
            netView(dt, input) {
                const room = this._room;
                if (!room || !room.state) return this.s;
                const view = room.sample(), server = view.players[this.pid];
                if (!server) return snapshot(view);
                let p = this._pred;
                if (!p || server.recovery > 0 || server.protected || view.phase !== 'live' || this._predMatch !== this._matchId) {
                    p = {...server};
                    this._predMatch = this._matchId;
                } else {
                    p = Object.assign({...server}, {x:p.x, y:p.y, z:p.z, vx:p.vx, vy:p.vy, vz:p.vz, ground:p.ground,
                        crouch:p.crouch, slide:p.slide, slideCd:p.slideCd, slideYaw:p.slideYaw, input:p.input});
                    if (input) this.sim.predict(view, p, input, dt);
                    const lag = Math.min(.25, (performance.now()-room.received)/1000+.06);
                    const ex = server.x+(server.vx || 0)*lag-p.x, ez = server.z+(server.vz || 0)*lag-p.z;
                    if (Math.hypot(ex, ez) > 3 || Math.abs((server.y || 0)-(p.y || 0)) > 2.5) {
                        Object.assign(p, {x:server.x, y:server.y, z:server.z, vx:server.vx, vy:server.vy, vz:server.vz});
                    } else {
                        const k = Math.min(1, dt*(input && (input.forward || input.right) ? 1.5 : 4));
                        p.x += ex*k; p.z += ez*k;
                    }
                }
                p.yaw = this._controls.yaw;
                p.pitch = this._controls.pitch;
                this._pred = p;
                return snapshot({...view, players:{...view.players, [this.pid]:p}});
            },
            skipIntro() { if (this.mode === 'intro') this.introT = INTRO; },
            // 3-2-1 after the flyover: look around, but no moving or firing yet.
            startCountdown() {
                this._countdown = 3;
                this.countNum = 3;
                this._stepPhase = 0;
                this._audio.play('count', {n:3});
            },
            send(command) {
                if (this._disposed) return;
                if (this.net) { if (this._room) this._room.send(command); return; }
                this.sim.command(this._world, this.pid, command);
                this.s = snapshot(this._world);
            },
            protect() {
                this.throwRelease('', true);
                this._controls.reset();
                this.send({type:'protect', on:true});
            },
            pause() {
                if (this.mode !== 'play') return;
                this.protect();
                this.mode = 'pause';
            },
            resume() {
                if (!['pause', 'quiz', 'lesson', 'armory'].includes(this.mode)) return;
                this.quiz = this._request = null;
                this.chargeMoment = null;
                this.feedback = '';
                this.cpPage = '';
                this.send({type:'protect', on:false});
                this.mode = this.s.phase === 'over' ? 'over' : 'play';
                this.$refs.scene.focus({preventScroll:true});
            },
            pulse() { if (this.mode === 'play') this.send({type:'pulse'}); },
            ping() { if (this.mode === 'play') this.send({type:'ping'}); },
            toggleAds() { this._controls.toggleAds(); },
            toggleCrouch() { this._controls.toggleCrouch(); },
            jump() { this._controls.jump(); },
            breathDown(e) { this._controls.breathDown(e); },
            reloadWeapon() { if (this.mode === 'play') this._controls.reload = true; },
            toggleFinger() {
                this.fingerError = !navigator.mediaDevices?.getUserMedia;
                if (!this.fingerError) this.finger = !this.finger;
            },
            closeFinger() { this.finger = false; },
            fingerShot(point) { this._controls.fingerShot(point); },
            stickDown(e) { this._controls.stickDown(e); },
            nadeDown(e, kind) { this._controls.nadeDown(e, kind); },
            lookDown(e) {
                if (this.mode === 'intro') { this.skipIntro(); return; }
                this._controls.lookDown(e);
            },
            fireDown(e) { this._controls.fireDown(e); },
            // Short-lived HUD entries decay in the frame loop; nothing owns a timer.
            addFeed(who, what, icon, mine, key, a, b) {
                this.feed = [...this.feed.slice(-4), {id:key, who, what, icon, mine, a:a || 'blue', b:b || 'red', life:1, age:0}];
            },
            pop(value, label, kind) {
                this.popups = [...this.popups.slice(-3), {id:++this._popId || (this._popId = 1), value, label, kind:kind || 'xp', life:1}];
            },
            say(text, tone, kicker, now, hold = 2600) {
                this.announce = {id:(this.announce ? this.announce.id : 0)+1, text, tone:tone || 'neutral', kicker:kicker || ''};
                this._announceUntil = now+hold;
            },
            nameOf(id) {
                if (!id) return '';
                const p = this.s.players[id];
                if (p) return p.id === this.pid ? this.tr('אתם', 'You') : p.name;
                const b = this.s.bots.find(x => x.id === id);
                return b ? b.name : '';
            },
            teamOf(id) {
                if (this.s.players[id]) return 'blue';
                const b = this.s.bots.find(x => x.id === id);
                return b ? b.team : 'blue';
            },
            // Panned positional options for a world point.
            // What a round struck, for its impact sound: the box material, else the ground.
            hitSurface(e) {
                if (e.type === 'spark') return 'metal';
                const k = e.kind || '';
                if (['container', 'catwalk', 'train', 'vehicle', 'tank', 'tin', 'metal', 'crane', 'tower'].includes(k)) return 'metal';
                if (k === 'crate' || k === 'wood') return 'wood';
                if (k) return 'concrete';
                return (e.y || 0) < .4 ? this.sim.map.surface(e.x, e.z, 0) : 'concrete';
            },
            spot(x, z, reach = 60) {
                const me = this.me;
                if (!me) return {pan:0, gain:1, far:0};
                const d = Math.hypot(x-me.x, z-me.z), rel = Math.atan2(x-me.x, me.z-z)-this.heading;
                return {pan:Math.sin(rel)*.85, gain:Math.max(0, 1-d/reach), far:Math.min(1, d/reach), d};
            },
            events(now) {
                const me = this.me, audio = this._audio, label = id => this.tr('תחנה ', 'Station ')+id;
                for (const e of this.s.events) {
                    if (e.seq <= this._lastEvent) continue;
                    this._lastEvent = e.seq;
                    const mine = e.id === this.pid;
                    switch (e.type) {
                    case 'study':
                        if (mine && me && this.quiz) {
                            this.loadSeq = e.seq;
                            this.loadCount = +e.n || this.studyReward;
                            const locked = e.kind === 'rifle' && me.mag === AMMO.mag;
                            audio.play(locked ? 'lockMag' : 'load');
                            this._feedbackUntil = Math.max(this._feedbackUntil, now+(locked ? 1150 : 420));
                            if (me.mag === AMMO.mag && me.reserve === AMMO.max) this._request = null;
                        }
                        break;
                    case 'armor':
                        if (mine) { this.pop(10, this.tr('שריון', 'armor'), 'armor'); audio.play('medal'); }
                        break;
                    case 'hit':
                        if (mine) {
                            this.hitFx = 1;
                            if (e.kind === 'head') { this.headFx = 1; audio.play('headshot'); }
                            else audio.play('marker');
                        } else {
                            const o = this.spot(e.x, e.z, 40);
                            if (o.gain > 0) audio.play('botHit', o);
                        }
                        break;
                    case 'elim': {
                        const head = !!e.head, victim = this.s.bots.find(b => b.id === e.target);
                        const vname = victim ? victim.name : '', vteam = victim ? victim.team : 'red';
                        const viaIcon = {grenade:'radio_button_checked', rocket:'rocket_launch', storm:'cyclone', sentry:'precision_manufacturing', robot:'radio_button_checked'}[e.via];
                        this.addFeed(this.nameOf(e.id), vname, viaIcon || (head ? 'filter_center_focus' : 'gps_fixed'), mine, e.seq, this.teamOf(e.id), vteam);
                        const o = this.spot(e.x, e.z, 50);
                        if (o.gain > 0) audio.play('botDown', o);
                        if (mine) {
                            this.killFx = 1;
                            this._trauma += .1;
                            const viaLabel = {grenade:this.tr('נטרול ברימון', 'grenade shutdown'), rocket:this.tr('פגיעת משגר', 'rail hit'),
                                storm:this.tr('נטרול סערה', 'Storm shutdown'), sentry:this.tr('נטרול צריח', 'sentry shutdown')}[e.via];
                            this.pop(head ? 150 : 100, viaLabel || (head ? this.tr('פגיעת ראש', 'headshot') : this.tr('נטרול', 'shutdown')), head ? 'head' : e.via ? 'tool' : 'kill');
                            audio.play('kill');
                        }
                        break;
                    }
                    case 'charged':
                        if (mine) {
                            this.chargeFx = 1;
                            audio.play('charged', {n:+e.kind || 1});
                            if (this.mode === 'quiz') {
                                this.chargeMoment = {n:+e.kind || 1, id:e.seq};
                                this._feedbackUntil = Math.max(this._feedbackUntil, now+500);
                                this.$nextTick(() => {
                                    if (this._disposed) return;
                                    // Bring the whole choice (burst, items, keep studying) into the terminal's view.
                                    this.$el.querySelector('.cp-armory')?.scrollIntoView({block:'nearest'});
                                    this.$el.querySelector('.cp-armory button:enabled, .cp-keep')?.focus({preventScroll:true});
                                });
                            }
                        }
                        break;
                    case 'unstreak':
                        if (mine) audio.play('unstreak');
                        break;
                    case 'claim':
                        if (mine) {
                            this.armoryNote = e.kind;
                            this.chargeMoment = null;
                            audio.play('claim', {kind:e.kind});
                            const it = this.gearInfo[e.kind];
                            this.say(it.name+this.tr(' מוכן', ' ready'), 'blue', this.tr('נשקייה · ', 'Armory · ')+(this.touch ? it.touchHint : it.keyHint), now, 2200);
                        }
                        break;
                    case 'throw': {
                        if (mine) { if (this.net) this._throwAt = performance.now(); audio.play('toss', {kind:e.kind}); break; }
                        const o = this.spot(e.x, e.z, 30);
                        if (o.gain > 0) audio.play('toss', {...o, kind:e.kind});
                        break;
                    }
                    case 'bounce': {
                        const o = this.spot(e.x, e.z, 25);
                        if (o.gain > 0) audio.play('bounce', {...o, kind:e.kind, team:e.team});
                        break;
                    }
                    case 'blast': {
                        const o = this.spot(e.x, e.z, 90);
                        audio.play('blast', {...o, kind:e.kind});
                        if (o.d < 16) this._trauma += (e.kind === 'robot' ? .55 : .45)*(1-o.d/16);
                        break;
                    }
                    case 'flash': {
                        const o = this.spot(e.x, e.z, 60);
                        audio.play('holoFlash', o);
                        if (o.d < 12) this._trauma += .15;
                        break;
                    }
                    case 'stun':
                        if (mine) this.pop(25, this.tr('חיישנים מסונוורים', 'sensors blinded'), 'tool');
                        break;
                    case 'deploy':
                        if (mine) {
                            audio.play('deploy', {kind:e.kind});
                            this.say(this.gearInfo[e.kind].name+this.tr(' נפרס', ' deployed'), 'blue', '', now, 1500);
                        }
                        break;
                    case 'gadgetDown': {
                        const o = this.spot(e.x, e.z, 40);
                        if (o.gain > 0) audio.play('gadgetDown', o);
                        break;
                    }
                    case 'block': {
                        const o = this.spot(e.x, e.z, 30);
                        if (o.gain > 0) audio.play('block', o);
                        break;
                    }
                    case 'swap':
                        if (mine) { audio.play('swap'); this._swapFrom = this._viewKit; }
                        break;
                    case 'drop':
                        if (mine) {
                            audio.play('swap');
                            this._swapFrom = this._viewKit;
                            this.say(this.gearInfo[e.kind].name+this.tr(' התרוקן · חזרה לרובה', ' spent · rifle back'), 'neutral', '', now, 1800);
                        }
                        break;
                    case 'rocket':
                        if (!mine) { const o = this.spot(e.x, e.z, 70); if (o.gain > 0) audio.play('rocket', o); }
                        break;
                    case 'windup':
                        if (e.target === this.pid) audio.play('windup', this.spot(e.x, e.z, 40));
                        break;
                    case 'rthrow':
                        if (e.target === this.pid) {
                            audio.play('toss', {...this.spot(e.x, e.z, 40), kind:'robot'});
                            this.say(this.tr('רימון יריב!', 'Rival grenade!'), 'red', this.tr('זוזו מהטבעת הכתומה', 'Move out of the orange ring'), now, 1600);
                        }
                        break;
                    case 'assist':
                        if (mine) this.pop(50, this.tr('סיוע', 'assist'), 'assist');
                        break;
                    case 'defend':
                        if (mine) this.pop(50, this.tr('הגנה על תחנה', 'defense'), 'assist');
                        break;
                    case 'streak':
                        if (mine) {
                            audio.play('streak');
                            this.say(e.kind === 'scan' ? this.tr('סריקה פעילה · כל רובוטי היריב על המפה', 'Scan online · every rival on the map')
                                : this.tr('מטען EMP מוכן · F', 'EMP charge ready · F'), 'blue', this.tr('רצף נטרולים', 'Streak reward'), now);
                        }
                        break;
                    case 'down':
                        if (!mine && this.s.players[e.id]) {
                            // A teammate went down: the team feed says who and to what.
                            this.addFeed(e.by || '', this.nameOf(e.id), 'gps_fixed', false, e.seq, 'red', 'blue');
                            break;
                        }
                        if (mine) {
                            const by = e.by || '';
                            this.downBy = by;
                            this.addFeed(by, this.tr('אתם', 'You'), 'gps_fixed', false, e.seq, 'red', 'blue');
                            audio.stun(.8);
                            this._trauma += .5;
                        }
                        break;
                    case 'respawn':
                        if (mine) { audio.play('respawn'); this._equip = true; this.downBy = ''; }
                        break;
                    case 'hurt':
                        if (!mine || !me) break;
                        this.hurt = Math.min(1, this.hurt+.45);
                        this._trauma += e.kind === 'heavy' ? .4 : .22;
                        this.damage = [...this.damage.slice(-3), {id:e.seq, life:1, angle:Math.atan2(e.x-me.x, me.z-e.z)-this.heading}];
                        audio.play('hurt');
                        if (e.kind === 'heavy') audio.stun(.35);
                        break;
                    case 'pulse': {
                        const o = this.spot(e.x, e.z, 40);
                        this._trauma += o.d < 20 ? .35 : .1;
                        audio.play('pulse');
                        if (mine) this.say(this.tr('EMP שוחרר!', 'EMP away!'), 'blue', '', now, 1600);
                        break;
                    }
                    case 'capture': {
                        const ours = e.team === 'blue';
                        audio.play(ours ? 'captured' : 'lost');
                        this.say(ours ? label(e.kind)+this.tr(' בידינו', ' secured') : label(e.kind)+this.tr(' נפלה ליריב', ' lost'),
                            ours ? 'blue' : 'red', ours ? this.tr('מחסה קדמי זמין', 'Forward shelter online') : this.tr('המחסה שם סגור לנו', 'That shelter is closed to us'), now);
                        this._trauma += .1;
                        break;
                    }
                    case 'captor':
                        if (mine) this.pop(150, this.tr('כיבוש', 'capture'), 'cap');
                        break;
                    case 'neutral':
                        if (e.team === 'blue') this.say(label(e.kind)+this.tr(' נוטרלה', ' neutralised'), 'red', '', now, 1800);
                        break;
                    case 'contest':
                        if (e.team === 'blue' && now-(this._said[e.kind] || 0) > 9000) {
                            this._said[e.kind] = now;
                            audio.play('contested');
                            this.say(label(e.kind)+this.tr(' תחת מתקפה', ' under attack'), 'red', '', now, 1800);
                        }
                        break;
                    case 'lead':
                        audio.play('announce', {kind:e.kind === 'blue' ? 'lead' : 'behind'});
                        this.say(e.kind === 'blue' ? this.tr('עלינו ליתרון', 'We have the lead') : this.tr('היריב ביתרון', 'The rivals took the lead'), e.kind, '', now, 2000);
                        break;
                    case 'final':
                        audio.play('announce', {kind:'final'});
                        this.say(this.tr('שלב אחרון!', 'Final push!'), 'neutral', this.tr('הקרב כמעט הוכרע', 'The match is almost decided'), now);
                        break;
                    case 'alert':
                        if (e.target === this.pid) { const o = this.spot(e.x, e.z, 45); if (o.gain > 0) audio.play('botAlert', {...o, chassis:e.kind}); }
                        break;
                    case 'aim':
                        if (e.target === this.pid && e.kind === 'longshot') audio.play('botCharge', this.spot(e.x, e.z, 70));
                        break;
                    case 'impact': case 'spark': {
                        const o = this.spot(e.x, e.z, 30);
                        if (o.gain > .2) audio.play('impact', {...o, surface:this.hitSurface(e)});
                        break;
                    }
                    case 'land':
                        if (mine) { audio.play('land'); this._land = e.kind === 'hard' ? 1 : .5; }
                        break;
                    case 'jump': case 'vault':
                        if (mine) audio.play('jump');
                        break;
                    case 'slide':
                        if (mine) audio.play('slide');
                        break;
                    case 'ping':
                        audio.play('ping', this.spot(e.x, e.z, 200));
                        this.notice = {icon:'location_on', text:mine ? this.tr('סימנתם נקודה לצוות', 'You marked a spot for the team') :
                            (e.name || '')+this.tr(' סימנ/ה נקודה', ' marked a spot')};
                        this._noticeUntil = now+2200;
                        break;
                    case 'join':
                        if (!mine && this.net) {
                            this.addFeed(e.name || '', this.tr('הצטרפ/ה לצוות', 'joined the team'), 'group_add', false, e.seq, 'blue', 'none');
                            audio.play('join');
                        }
                        break;
                    case 'leave':
                        if (!mine && this.net) this.addFeed(e.name || '', this.tr('יצא/ה', 'left'), 'logout', false, e.seq, 'blue', 'none');
                        break;
                    // ----- match types -----
                    case 'hpwarn':
                        audio.play('announce', {kind:'final'});
                        this.say(this.tr('הנקודה עוברת ל־', 'The point moves to ')+e.kind+this.tr(' בעוד 10 שניות', ' in 10 seconds'), 'neutral', this.tr('נקודה נודדת', 'Hardpoint'), now, 2600);
                        break;
                    case 'hpmove':
                        audio.play('hpMove');
                        this.say(this.tr('נקודה ', 'Point ')+e.kind+this.tr(' פעילה!', ' is live!'), 'blue', this.tr('תפסו אותה ועמדו עליה', 'Take it and stand on it'), now, 2600);
                        break;
                    case 'core':
                        if (mine) {
                            audio.play('core', {n:+e.kind || 1});
                            this.pop(15, this.tr('ליבה · נושאים ', 'core · carrying ')+e.kind, 'core');
                        } else { const o = this.spot(e.x, e.z, 30); if (o.gain > .1) audio.play('core', {...o, n:1}); }
                        break;
                    case 'bank':
                        if (mine) {
                            audio.play('bank', {n:+e.kind || 1});
                            this.pop(60*(+e.kind || 1), this.tr('ליבות הופקדו', 'cores banked'), 'cap');
                        } else if (e.team === 'blue') this.say(this.nameOf(e.id)+this.tr(' הפקיד/ה ', ' banked ')+e.kind+this.tr(' ליבות', ' cores'), 'blue', '', now, 1600);
                        else this.say(this.tr('היריב הפקיד ', 'The rivals banked ')+e.kind+this.tr(' ליבות', ' cores'), 'red', '', now, 1600);
                        break;
                    case 'waveSoon':
                        audio.play('announce', {kind:'final'});
                        this.say(this.tr('גל ', 'Wave ')+e.kind+this.tr(' מתקרב', ' incoming'), 'red', this.tr('השלימו תחמושת בבונקר', 'Top up your ammo in the bunker'), now, 2600);
                        break;
                    case 'wave':
                        audio.play('wave');
                        this.say(this.tr('גל ', 'Wave ')+e.kind+' / '+this.s.waves, 'red', (e.n || '')+this.tr(' רובוטים תוקפים את הבסיס', ' robots are attacking the base'), now, 2800);
                        this._trauma += .15;
                        break;
                    case 'waveClear':
                        audio.play('captured');
                        this.say(this.tr('הגל נהדף!', 'Wave repelled!'), 'blue', +e.kind < this.s.waves ? this.tr('הפסקה קצרה · זמן ללמוד ולהצטייד', 'Short break · time to study and gear up') : '', now, 2600);
                        break;
                    case 'win':
                        audio.play('announce', {kind:e.kind === 'blue' ? 'victory' : 'defeat'});
                        break;
                    }
                }
                if (this.notice && now > this._noticeUntil) this.notice = null;
                if (this.announce && now > this._announceUntil) this.announce = null;
            },
            // Robot and ally rifles heard from the shared state: each new bolt or
            // trace not owned by the local player, panned and attenuated by distance.
            gunfire(view) {
                const me = view.players[this.pid];
                let top = this._shotSeen || 0;
                for (const q of view.shots) {
                    if (q.id <= (this._shotSeen || 0)) continue;
                    top = Math.max(top, q.id);
                    if (!me || q.owner === this.pid) continue;
                    const o = this.spot(q.x, q.z, 70);
                    if (o.gain <= 0) continue;
                    if (q.trace) this._audio.play(q.kit === 4 ? 'sentry' : 'ally', {...o, kit:q.kit === 3 ? 1 : q.kit});
                    else this._audio.play('bot', {...o, chassis:q.chassis, team:q.team, id:q.owner});
                }
                this._shotSeen = top;
            },
            // Hostile bolts that pass close by without hitting: a whiz on their side.
            whiz(view) {
                const me = view.players[this.pid], near = this._near || (this._near = new Map());
                if (!me || me.recovery || this.mode !== 'play') { near.clear(); return; }
                const head = CaptureSim.eye(me), live = new Set(), reach = 2.6;
                for (const q of view.shots) {
                    if (!q.hostile) continue;
                    live.add(q.id);
                    const d = Math.hypot(q.x-me.x, q.z-me.z, (q.y-head)*.8), before = near.get(q.id);
                    if (before === undefined || before < 0) { if (before === undefined) near.set(q.id, d); continue; }
                    if (d > before+1e-3 && before < reach) {
                        const rel = Math.atan2(q.x-me.x, me.z-q.z)-this.heading;
                        this._audio.play('whiz', {pan:Math.sin(rel)*.9, near:1-before/reach});
                        near.set(q.id, -1);
                    } else near.set(q.id, d);
                }
                for (const id of near.keys()) if (!live.has(id)) near.delete(id);
            },
            // Minimap at about 12 fps, only while playing.
            minimap(view, now) {
                CaptureMinimap.track(this._map, view);
                if (now-this._mapAt < 80) return;
                this._mapAt = now;
                const c = this.cpPalette;
                CaptureMinimap.draw(this.$refs.minimap, view, this.pid, this.heading,
                    {hi:c['--cp-hi'], glass:c['--glass'], ink:c['--cp-ink']}, this._map);
            },
            // Decay transient HUD effects by frame time.
            decay(dt) {
                const fade = (list, rate) => list.length ? list.map(x => ({...x, life:x.life-dt*rate})).filter(x => x.life > 0) : list;
                this.popups = fade(this.popups, .7);
                this.damage = fade(this.damage, .9);
                if (this.feed.length) this.feed = this.feed.map(f => ({...f, age:f.age+dt, life:Math.min(1, (6-f.age)/.6)})).filter(f => f.age < 6);
                this.hurt = Math.max(0, this.hurt-dt*1.6);
                this.fireFx = Math.max(0, this.fireFx-dt*5);
                this.hitFx = Math.max(0, this.hitFx-dt*5);
                this.headFx = Math.max(0, this.headFx-dt*3);
                this.killFx = Math.max(0, this.killFx-dt*2.4);
                this.chargeFx = Math.max(0, this.chargeFx-dt*.8);
                this._trauma = Math.max(0, Math.min(1, this._trauma)-dt*1.6);
                this._kick = Math.max(0, this._kick-dt*6);
            },
            // World markers: each station letter, pinned to the screen edge when off view;
            // the bunker door while inside it.
            mark() {
                const me = this.me, R = this._renderer;
                if (!me || !R.project || me.recovery) {
                    if (this.markers.length) this.markers = [];
                    if (this.dangers.length) this.dangers = [];
                    return;
                }
                const list = [];
                const place = (key, x, y, z, letter, team, goal) => {
                    const pr = R.project(x, y, z);
                    let px = pr.x, py = pr.y, edge = false;
                    if (pr.behind || !Number.isFinite(px+py) || px < .05 || px > .95 || py < .14 || py > .82) {
                        let dx = px-.5, dy = py-.5;
                        if (pr.behind || !Number.isFinite(px+py)) { dx = Math.sin(Math.atan2(x-me.x, me.z-z)-this.heading); dy = .25; }
                        const k = Math.min(.44/Math.max(1e-4, Math.abs(dx)), .32/Math.max(1e-4, Math.abs(dy)));
                        px = .5+dx*k; py = Math.max(.14, Math.min(.82, .5+dy*k));
                        edge = true;
                    }
                    list.push({key, letter, team, goal, x:px, y:py, edge, dist:Math.round(Math.hypot(x-me.x, z-me.z))});
                };
                if (CaptureSim.inBunker(me)) {
                    const d = CaptureSim.bunker.exit;
                    place('door', d.x+.6, 1.4, d.z, this.tr('יציאה', 'Exit'), 'none', true);
                } else {
                    const s = this.s;
                    s.zones.forEach((z, i) => {
                        if (CaptureSim.onStation(me,z)) return;
                        if (s.mode === 'hardpoint' && i !== s.active) {
                            if (i === s.next && s.warned) place(z.id, z.x, z.y+3.4, z.z, z.id+'›', 'next', false);
                            return;
                        }
                        place(z.id, z.x, z.y+3.4, z.z, z.id, z.owner || 'none', z.owner !== 'blue');
                    });
                    // Data run: where to bank what you carry, and cores close by.
                    if (s.mode === 'datarun') {
                        if (me.cores) {
                            const d = CaptureSim.bunker.exit;
                            place('bank', d.x+2.5, 2.2, d.z, '⬇'+me.cores, 'core', true);
                        }
                        for (const c of s.cores || []) {
                            if (Math.hypot(c.x-me.x, c.z-me.z) > 40) continue;
                            const pr = R.project(c.x, (c.y || 0)+1.4, c.z);
                            if (!pr.behind && pr.x > 0 && pr.x < 1 && pr.y > 0 && pr.y < 1)
                                list.push({key:'c'+c.id, letter:'◆', team:'core', goal:false, x:pr.x, y:pr.y, edge:false, dist:Math.round(Math.hypot(c.x-me.x, c.z-me.z))});
                        }
                    }
                }
                if (this.s.difficulty === 'beginner') {
                    // Recommend one visible objective, including the exit or a data drop-off.
                    const target = list.filter(m => m.goal).sort((a,b) => a.dist-b.dist)[0];
                    if (target) target.guide = target.edge ? Math.atan2(target.x-.5, .5-target.y) : Math.PI;
                }
                // Team pings, and teammates' names over their heads.
                for (const k of this.s.marks || []) place('k'+k.id, k.x, (k.y || 0)+1.6, k.z, '!', 'ping', false);
                if (this.net) for (const o of Object.values(this.s.players)) {
                    if (o.id === this.pid || o.recovery > 0) continue;
                    const d = Math.hypot(o.x-me.x, o.z-me.z);
                    if (d > 70) continue;
                    const pr = R.project(o.x, (o.y || 0)+2.25, o.z);
                    if (!pr.behind && pr.x > .02 && pr.x < .98 && pr.y > .04 && pr.y < .96)
                        list.push({key:'p'+o.id, letter:o.name, team:'mate', goal:false, x:pr.x, y:pr.y, edge:false, dist:Math.round(d)});
                }
                {
                    // Rivals the scan drone has painted: a diamond over each, on screen only.
                    for (const b of this.s.bots) {
                        if (CaptureSim.inBunker(me)) break;
                        if (!b.marked || b.down || b.team !== 'red') continue;
                        const pr = R.project(b.x, (b.y || 0)+2.35, b.z);
                        if (!pr.behind && pr.x > 0 && pr.x < 1 && pr.y > 0 && pr.y < 1)
                            list.push({key:'m'+b.id, letter:'', team:'scan', goal:false, x:pr.x, y:pr.y, edge:false, dist:Math.round(Math.hypot(b.x-me.x, b.z-me.z))});
                    }
                }
                this.markers = list;
                // Incoming rival grenades near the pilot: an icon at the device and an
                // arrow around the reticle pointing to it.
                const danger = [], reach = GEAR.nades.robot.r+3;
                for (const g of this.s.nades || []) {
                    if (g.team !== 'red') continue;
                    const d = Math.hypot(g.x-me.x, g.z-me.z);
                    if (d > reach) continue;
                    const pr = R.project(g.x, g.y+.3, g.z);
                    const on = !pr.behind && pr.x > .04 && pr.x < .96 && pr.y > .08 && pr.y < .92;
                    danger.push({key:g.id, x:on ? pr.x : .5, y:on ? pr.y : .5, on, near:d < GEAR.nades.robot.r,
                        angle:Math.atan2(g.x-me.x, me.z-g.z)-this.heading, dist:Math.max(0, Math.round(d))});
                }
                if (danger.length || this.dangers.length) this.dangers = danger;
            },
            // TEAM: play the local shot at once when the rifle can fire, instead of
            // waiting a round trip; the server stays authoritative for the hit.
            predictTrigger(input, now) {
                const me = this.me;
                if (!me) return;
                if ((me.shots || 0) > (this._netShots || 0) || (!input.fire && now-(this._netFireAt || 0) > 350)) this._netShots = me.shots || 0;
                const kit = CaptureSim.kits[me.kit], pending = (this._netShots || 0)-(me.shots || 0);
                if (input.fire && !me.weapon && !me.reload && !me.recovery && me.mag-pending > 0 && !this.inShelter && !this._countdown &&
                    now-(this._netFireAt || 0) >= kit.rate*1000 && (kit.auto || !this._netHeld)) {
                    this._netFireAt = now;
                    this._netShots = Math.max(this._netShots || 0, me.shots || 0)+1;
                }
                this._netHeld = !!input.fire;
            },
            finish(now) {
                const me = this.me, s = this.s;
                if (!me || this.results) return;
                this.quiz = this._request = null;
                this.feedback = '';
                this.chargeMoment = null;
                const outcome = s.winner === 'blue' ? 'win' : s.winner === 'red' ? 'loss' : 'draw';
                const acc = me.shots ? Math.round(100*me.hits/me.shots) : 0;
                const bonus = outcome === 'win' ? 500 : outcome === 'draw' ? 250 : 150;
                const xp = me.xp+bonus;
                const medals = [];
                const m = (k, icon, label, ok) => { if (ok) medals.push({k, icon, label}); };
                m('cap', 'flag', this.tr('כובש', 'Capturer'), me.caps >= 2);
                m('def', 'shield', this.tr('מגן', 'Defender'), me.defends >= 2);
                m('eye', 'filter_center_focus', this.tr('עין חדה', 'Sharp eye'), me.heads >= 3);
                m('acc', 'my_location', this.tr('מדויק', 'Accurate'), me.shots >= 20 && acc >= 45);
                m('study', 'menu_book', this.tr('תלמיד שדה', 'Field scholar'), (me.answers || 0) >= 30);
                m('streak', 'bolt', this.tr('רצף', 'Streak'), me.best >= 5);
                m('team', 'groups', this.tr('שחקן צוות', 'Team player'), me.assists >= 3);
                const g = me.gearStats;
                m('nade', 'radio_button_checked', this.tr('רימונאי', 'Grenadier'), g.blastElims >= 2);
                m('flash', 'flare', this.tr('מסנוור', 'Tactician'), g.stuns >= 3);
                m('heavy', 'cyclone', this.tr('כוח כבד', 'Heavy hitter'), g.heavyElims+g.sentryElims >= 3);
                m('quarter', 'inventory_2', this.tr('אפסנאי', 'Quartermaster'), g.claims >= 3);
                m('wall', 'shield', this.tr('חומת אור', 'Light wall'), g.blocked >= 10);
                this.results = {outcome, xp, medals, tiles:[
                    {k:'e', v:me.elims, label:this.tr('נטרולים', 'Shutdowns')},
                    {k:'a', v:me.assists, label:this.tr('סיועים', 'Assists')},
                    {k:'c', v:me.caps, label:this.tr('כיבושים', 'Captures')},
                    {k:'d', v:me.defends, label:this.tr('הגנות', 'Defends')},
                    {k:'h', v:acc+'%', label:this.tr('דיוק', 'Accuracy')},
                    {k:'s', v:me.studyRounds, label:this.tr('כדורים שנלמדו', 'Rounds studied')},
                    {k:'g', v:g.claims, label:this.tr('ציוד שנאסף', 'Gear claimed')},
                    {k:'x', v:g.blastElims+g.heavyElims+g.sentryElims, label:this.tr('נטרולי ציוד', 'Gear shutdowns')}]};
                // The tile that matters most in this match type comes first.
                const lead = {
                    hardpoint:{k:'hp', v:Math.round(me.pointTime || 0)+'s', label:this.tr('זמן על הנקודה', 'Time on the point')},
                    datarun:{k:'dr', v:me.banked || 0, label:this.tr('ליבות שהופקדו', 'Cores banked')},
                    defense:{k:'df', v:(s.wave || 0)+' / '+(s.waves || 0), label:this.tr('גלים', 'Waves')}
                }[s.mode];
                if (lead) this.results.tiles.unshift(lead);
                m('hold', 'flag_circle', this.tr('מחזיק הנקודה', 'Point holder'), (me.pointTime || 0) >= 45);
                m('core', 'token', this.tr('שליח ליבות', 'Core runner'), (me.banked || 0) >= 5);
                m('wall2', 'fort', this.tr('חומת המגן', 'Bulwark'), s.mode === 'defense' && s.winner === 'blue');
                // Rank/XP is a local presentation profile (never sent to the server);
                // a shared match counts once per match.
                const key = this.net ? 'team:'+this._matchId : '';
                if (!s.testStock && (!key || this._counted !== key)) {
                    this._counted = key;
                    this.profile = {xp:this.profile.xp+xp, wins:this.profile.wins+(outcome === 'win' ? 1 : 0), matches:this.profile.matches+1};
                    setLocalStorage('captureProfile', this.profile);
                }
                this.throwRelease('', true);
                this._controls.reset();
                this.mode = 'over';
                this.say(outcome === 'win' ? this.tr('ניצחון', 'Victory') : outcome === 'loss' ? this.tr('הפסד', 'Defeat') : this.tr('תיקו', 'Draw'), outcome === 'win' ? 'blue' : 'red', '', now);
            },
            frame(now) {
                if (this._disposed || document.hidden) return;
                const preview = this.mode === 'entry';
                const dt = Math.min(.25, (now-(this._lastFrame || now))/1000);
                this._raf = requestAnimationFrame(this.frame);
                if (this._lastFrame && dt < (preview ? 1/30 : 1/120)) return;
                this._lastFrame = now;
                let shot = false, sprint = false, cam = null;
                const reduced = this._motion.matches;
                if (preview || this.mode === 'over') {
                    // Menu backdrop: a slow orbit over the facility, still under reduced motion.
                    this._orbit = (this._orbit || 0)+(reduced ? 0 : dt*.035);
                    const overlook = overlooks[this.s.mapId];
                    if (overlook) {
                        const [start,y,z,tx,ty,tz] = overlook;
                        const x = start+Math.sin(this._orbit*2)*4;
                        const offset = this.$el.clientWidth > 760 ? (this.en ? -.32 : .32) : 0;
                        cam = {x,y,z,yaw:Math.atan2(tx-x,z-tz)+offset,
                            pitch:Math.atan2(ty-y,Math.hypot(tx-x,z-tz)), fov:56};
                    } else {
                        const a = .6+this._orbit, x = 10+Math.sin(a)*46, z = -22+Math.cos(a)*46;
                        cam = {x, y:17, z, yaw:Math.atan2(4-x, z+22), pitch:-.2, fov:56};
                    }
                }
                if (this.mode === 'intro') {
                    this.introT += dt;
                    cam = cinematic(Math.min(INTRO-.001, this.introT), this.sim.map);
                    if (this.introT >= INTRO) {
                        this.mode = 'play';
                        cam = null;
                        this.startCountdown();
                    }
                }
                if (this.mode === 'play' && this.me) {
                    const input = this._controls.input(dt);
                    const me = this.me;
                    if (this._countdown > 0) {
                        this._countdown = Math.max(0, this._countdown-dt);
                        const n = Math.ceil(this._countdown);
                        if (n !== this.countNum) {
                            this.countNum = n;
                            this._audio.play(n ? 'count' : 'go', {n});
                        }
                        input.forward = input.right = 0;
                        input.fire = input.sprint = input.jump = false;
                    }
                    if (this._controls.takeReload()) this.send({type:'reload'});
                    // A held throwable: cooking runs on the device clock and the
                    // simulation clamps it; a fully cooked grenade leaves the hand.
                    if (this.aimNade) {
                        if (this.inShelter || me.recovery || !me.gear[this.aimNade]) this.throwRelease('', true);
                        else if (this.aimNade === 'grenade') {
                            this.cook = Math.min(1, (now-this._cookFrom)/1000/COOK);
                            if (this.cook >= 1) this.throwRelease('grenade');
                        } else this.cook = 0;
                    }
                    this.reloadT = me.reload ? Math.min(1, 1-me.reload/CaptureSim.kits[me.kit].reload) : 0;
                    if (me.reload && !this._reloading) this._audio.play('reload', {dur:CaptureSim.kits[me.kit].reload, kit:me.kit});
                    this._reloading = me.reload > 0;
                    if (input.fire && (me.recovery || this.inShelter)) input.fire = false;
                    if (input.fire && !me.weapon && !me.mag && !me.reload && now-this._lastDry > 400) {
                        // The simulation starts a reload on a dry trigger when rounds remain.
                        this._audio.play('dry');
                        this._lastDry = now;
                    }
                    this.ads = this._controls.rifleSights(input,dt,
                        !me.reload && !me.recovery && !this.inShelter && !this._countdown && !this.aimNade);
                    sprint = input.sprint && (input.forward > .1) && !me.crouch;
                    input.touch = !!(this.touch || this.finger);
                    this.moveFx += (Math.min(1, Math.hypot(input.forward, input.right))-this.moveFx)*Math.min(1, dt*10);
                    // Footfalls follow the actual pace, alternating feet, by surface.
                    const low = me.crouch || me.slide, run = sprint && !low;
                    if (this.moveFx > .3 && !me.recovery && me.ground !== false && !me.slide) {
                        const before = Math.floor(this._stepPhase || 0);
                        this._stepPhase = (this._stepPhase || 0)+dt*(run ? 2.8 : low ? 1.3 : 1.9)*Math.min(1, this.moveFx);
                        const after = Math.floor(this._stepPhase);
                        if (after !== before) {
                            const surface = this.sim.map.surface(me.x, me.z, me.y || 0);
                            this._audio.play('step', {run, soft:low, side:after % 2 ? 1 : -1, surface, indoor:this.sim.map.indoor(me.x, me.z, me.y || 0)});
                        }
                    }
                    if (me.recovery) this._controls.crouch = false;
                    if (this._controls.takeExhale()) this._audio.play('exhale');
                    this.breath = this._controls.breath;
                    this.holding = this._controls.holding;
                    this.crouch = this._controls.crouch;
                    this.heading = this._controls.yaw;
                    if (this.net) {
                        // TEAM: the server steps the match; this device sends input
                        // and predicts its own movement and trigger for feel.
                        this._room.send(input);
                        this.s = this.netView(dt, input);
                        this.predictTrigger(input, now);
                    } else {
                        this.sim.command(this._world, this.pid, input);
                        if (!this._countdown) this.sim.step(this._world, dt);
                        this.s = snapshot(this._world);
                    }
                    if (this.s.phase === 'over') this.finish(now);
                } else if (this.ads || this.moveFx) {
                    this.ads = false;
                    this.moveFx = 0;
                }
                // TEAM outside active play (studying, paused, results): the shared
                // match goes on, so keep the view and the end of the match current.
                if (this.net && this._room && this.mode !== 'play' && this.mode !== 'entry') {
                    this.s = this.netView(dt, null);
                    if (this.s.phase === 'over' && this.mode !== 'over') this.finish(now);
                }
                if (!preview && this.me) {
                    const me = this.me;
                    // Play effects only for shots accepted by the simulation.
                    const fired = this.net ? Math.max(me.shots || 0, this._netShots || 0) : me.shots || 0;
                    if (this.inShelter) this.fireFx = 0;
                    else if (fired > this._seenFire && this.mode === 'play') {
                        // Recoil walks the real aim. The next round leaves from there.
                        for (let n = Math.min(3, fired-this._seenFire); n > 0; n--) {
                            this._controls.kick({ads:this.ads, crouch:!!(me.crouch || me.slide), reduced, kit:me.kit});
                        }
                        this._audio.play('shoot', {kit:me.kit});
                        this.fireFx = 1;
                        this._trauma = Math.min(1, this._trauma+(me.kit === 2 ? .16 : .05));
                        shot = true;
                    }
                    this._seenFire = this.net ? Math.max(this._seenFire, fired) : fired;
                    // The special weapon's own rounds: Storm chatter or one rail shot.
                    const heavy = me.heavyShots || 0;
                    if (me.heavy) this._lastHeavy = me.heavy;
                    if (heavy > this._seenHeavy && this.mode === 'play' && !this.inShelter) {
                        const rail = this._lastHeavy === 'launcher';
                        for (let n = Math.min(3, heavy-this._seenHeavy); n > 0; n--) {
                            this._controls.kick({ads:this.ads, crouch:!!(me.crouch || me.slide), reduced, kit:rail ? 4 : 3});
                        }
                        this._audio.play(rail ? 'rocket' : 'storm', {});
                        this.fireFx = 1;
                        this._trauma = Math.min(1, this._trauma+(rail ? .5 : .04));
                        shot = true;
                    }
                    this._seenHeavy = heavy;
                    this.events(now);
                }
                if (this.mode === 'quiz' && this.feedback && now >= this._feedbackUntil && !this.chargeMoment) {
                    // Next question while the shelter keeps paying out, or back to the field.
                    if (this.feedback === 'correct' && !this.done && this._request) {
                        this.feedback = '';
                        this.openConsole();
                    } else if (this.feedback === 'correct' || this.done) this.resume();
                    else {
                        this.feedback = '';
                        this.focusQuestion();
                    }
                }
                // Harbor bed: only in a match, ducked while reading; halls and the bunker colour it.
                const field = ['play', 'quiz', 'intro', 'pause'].includes(this.mode);
                const me = this.me, inside = !!me && this.sim.map.indoor(me.x, me.z, me.y || 0);
                const score = this.s.score, tight = this.s.final ? 1 : .35+Math.max(score.blue, score.red)/this.s.limit*.5;
                this._audio.ambience({on:field, intensity:tight, duck:this.mode === 'quiz' || this.mode === 'pause', indoor:inside, sea:.35});
                this._audio.room(field && this.inShelter);
                this._audio.vitals({hp:me ? me.hp : 100, on:this.mode === 'play' && !!me && !me.recovery});
                this._audio.indoor(field && inside && !this.inShelter);
                // Capture progress tone while standing in a station.
                const zh = this.zoneHere;
                if (this.mode === 'play' && zh && zh.progress < 1 && now-this._capT > 650) {
                    this._capT = now;
                    this._audio.play('capturing', {progress:zh.progress, team:zh.tone === 'red' ? 'red' : 'blue'});
                }
                this.decay(dt);
                const view = this.s;
                if (!view.players[this.pid]) return;
                if (!preview) this.gunfire(view);
                else this.dangers = [];
                if (this.mode === 'play') {
                    this.whiz(view);
                    this.minimap(view, now);
                }
                const p = view.players[this.pid];
                const land = this._land;
                this._land = 0;
                const equip = !!this._equip;
                this._equip = false;
                // Weapon swap: the old weapon lowers for the first half, the new one rises.
                const want = p.weapon && p.heavy ? p.heavy : CaptureSim.kits[p.kit].key;
                const phase = p.swap > 0 ? 1-p.swap/GEAR.swap : 1;
                const shown = phase < .5 && this._swapFrom ? this._swapFrom : want;
                this._viewKit = shown;
                if (phase >= 1) this._swapFrom = '';
                const arc = this._arcFx || (this._arcFx = {kind:'', yaw:0, pitch:0});
                if (this.aimNade && this.mode === 'play') {
                    const v = this._controls.view;
                    arc.kind = this.aimNade; arc.yaw = v.yaw; arc.pitch = v.pitch;
                    arc.fuse = this.aimNade === 'grenade' ? GEAR.nades.grenade.fuse*(1-this.cook*COOK/GEAR.nades.grenade.fuse) : GEAR.nades.flash.fuse;
                }
                this._renderer.render(view, this.pid, dt, {preview, cam, side:this.en ? 1 : -1, kit:shown, zoom:want === CaptureSim.kits[p.kit].key ? this.zoom : 1.25,
                    ads:this.ads, sprint, move:this.moveFx, shot, reload:this.reloadT, lowered:this.inShelter || this.mode === 'quiz' || this.mode === 'armory',
                    land, slide:p.slide > 0, crouch:!!p.crouch, equip, trauma:this._trauma, hideGun:p.recovery > 0 || this.mode === 'over',
                    swap:p.swap > 0 ? (phase < .5 ? phase*2 : (1-phase)*2) : 0, spin:p.spin || 0,
                    hold:this.aimNade && this.mode === 'play' ? this.aimNade : '', cook:this.cook,
                    throwT:this._throwAt ? (now-this._throwAt)/1000 : 9, arc:this.aimNade && this.mode === 'play' ? arc : null});
                if (this.mode === 'play') this.mark();
            }
        }
    });
    // Key by ID so Vue Router also tears down a session on same-game list changes.
    return {render(h) { return h(component, {key:this.$route.params.currentAppId}); }};
}

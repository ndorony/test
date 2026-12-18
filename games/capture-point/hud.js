/* Capture Point • presentation only. The session never sees questions or scores. */
var CaptureHud = (function () {
    'use strict';
    // Team colours: the HUD and the world use the same two.
    const sides = {blue:'#3fb6ff', red:'#ff8a2c', '':'#e8e4d6'};
    // Original side silhouettes of the three loadouts (96×30 box).
    const rifles = [
        'M2 9h16l3-2h36V4h5v3h22v2h10v3H72v2H56l-3 3v8h-6l-1-8h-7l-3 6h-6l2-6H22l-5 6H5L2 16z',
        'M8 8h50V4h6v4h12v2h12v3H76v2H60l-2 2h-8v9h-6v-9H34l-4 7h-7l3-7H10l-2-4z',
        'M2 10h14l3-2h16V4h4v1h14v-1h4v4h33v2h4v2h-4v2H54l-3 2v6h-5l-1-6h-6l-3 6h-6l2-6H22l-5 6H5L2 16z'
    ];

    // ---------- central theme adapter ----------
    // Every theme key maps to the same restrained field look: a near-black panel
    // tinted by the theme primary and one desaturated highlight lifted to a
    // guaranteed contrast. Nothing branches on theme names.
    function rgb(value) {
        let h = String(value || '').trim().replace('#','');
        if (h.length === 3) h = h.split('').map(c => c+c).join('');
        const n = parseInt(h.slice(0,6),16);
        return /^[0-9a-f]{6}/i.test(h) && Number.isFinite(n) ? [n>>16&255, n>>8&255, n&255] : [192,192,192];
    }
    function luminance(c) {
        const f = v => { v /= 255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); };
        return .2126*f(c[0]) + .7152*f(c[1]) + .0722*f(c[2]);
    }
    const mix = (a,b,t) => a.map((v,i) => Math.round(v+(b[i]-v)*t));
    const hex = c => '#'+c.map(v => v.toString(16).padStart(2,'0')).join('');
    const contrast = (a,b) => {
        const x = luminance(rgb(a)), y = luminance(rgb(b));
        return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
    };
    function palette(colors) {
        colors = colors || {};
        const base = [16,20,24];
        let hi = rgb(colors.accent);
        const grey = Math.round(.299*hi[0]+.587*hi[1]+.114*hi[2]);
        hi = mix(hi,[grey,grey,grey],.35);
        for (let i=0; i<12 && luminance(hi)<.38; i++) hi = mix(hi,[236,232,218],.2);
        let tint = mix(base,rgb(colors.primary),.16);
        for (let i=0; i<12 && luminance(tint)>.022; i++) tint = mix(tint,base,.35);
        return {hi:hex(hi), tint:hex(tint), glass:'rgba('+tint.join(',')+',.84)', ink:'#0c0e10', text:'#eef0ea'};
    }

    const settings = `
        <h2>{{tr('הגדרות','Settings')}}</h2>
        <label>{{tr('איכות גרפיקה','Graphics')}}
            <select class="cp-quality" v-model="quality">
                <option value="auto">{{tr('אוטומטית','Auto')}} · {{qualityNames[effectiveQuality]}}</option>
                <option v-for="(label,k) in qualityNames" :value="k">{{label}}</option>
            </select>
        </label>
        <label>{{tr('רגישות כיוון','Look sensitivity')}}
            <input type="range" class="cp-sens" min=".4" max="2" step=".1" v-model.number="sensitivity" :aria-label="tr('רגישות כיוון','Look sensitivity')">
        </label>
        <div class="cp-row">
            <button @click="volume = volume ? 0 : .5" :aria-label="tr('השתקה','Mute')" :aria-pressed="!volume">
                <i class="material-icons">{{volume?'volume_up':'volume_off'}}</i>
            </button>
            <input type="range" min="0" max="1" step=".05" v-model.number="volume" :aria-label="tr('עוצמה','Volume')">
            <button @click="toggleFinger" :aria-pressed="finger"><i class="material-icons">pan_tool</i>{{tr('כוונת יד','Hand aim')}}</button>
        </div>
        <label class="cp-check"><input type="checkbox" class="cp-calm" v-model="calm">{{tr('צליל קרב רך יותר (ירי ופיצוצים שקטים יותר, בלי צלצול באוזניים)','Softer combat sound (quieter gunfire and blasts, no ear ringing)')}}</label>
        <details v-if="mode==='entry'" class="cp-more"><summary>{{tr('כתובת שרת הצוות','Team server address')}}</summary>
            <label>{{tr('ריק = אותו מחשב שמגיש את הדף, פורט 8787. משחק צוות מופיע רק כשהשרת עונה.','Empty = the computer serving this page, port 8787. TEAM appears only when the server answers.')}}
                <input class="cp-server" v-model="server" maxlength="120" autocomplete="off" spellcheck="false" dir="ltr" :placeholder="defaultServer">
            </label>
        </details>
        <p v-if="fingerError" role="status">{{tr('המצלמה לא זמינה. אפשר לשחק במגע או בעכבר.','Camera unavailable. Touch and mouse still work.')}}</p>
        <p class="cp-how"><b>{{levelNames[s.difficulty]}}</b> · {{modeInfo[s.mode || matchType || 'domination'].rules}} {{(mode==='entry' ? fullStock && !teamOn : s.testStock) ? tr('מצב בדיקה · מלאי מלא בתחילת הקרב','Test mode · Full stock at deployment') : tr('אין תחמושת חינם: כל תשובה נכונה במחסה טוענת '+studyReward+' כדורים. תחנה שכבשתם הופכת למחסה קדמי.','No free ammo: every correct answer in a shelter loads '+studyReward+' rounds. A station you hold becomes a forward shelter.')}}</p>
        <p class="cp-how">{{touch ? tr('ג׳ויסטיק לתנועה. החזיקו על המסך כדי להיכנס לכוונות ושחררו לירי. כפתור הירי מאפשר ירי רצוף. כוונת, טעינה, כריעה וקפיצה ליד הירי; כריעה בריצה היא גלישה.','Move with the stick. Hold the view to aim, release to shoot. Hold the fire button for continuous fire. Sights, reload, crouch and jump sit beside fire; crouch while sprinting to slide.') :
            tr('תנועה WASD · ריצה Shift · קפיצה/טיפוס Space · כריעה C או Ctrl (בריצה: גלישה) · ירי בלחיצה (J במקלדת) · כוונת בלחצן ימני או Z · טעינה R · לימוד במחסה E · EMP רצף F · סימון B · לוח תוצאות Tab · עצירה Esc','WASD move · Shift sprint · Space jump/vault · C or Ctrl crouch (sprinting: slide) · Click fire (J on keyboard) · Right-click or Z sights · R reload · E study in a shelter · F streak EMP · B ping · Tab scoreboard · Esc pause')}}</p>
        <p class="cp-how">{{tr('ציוד: 6 תשובות נכונות ברצף ממלאות מטען ציוד (טעות מאפסת את הרצף, לא את המטענים). את הציוד בוחרים במסוף הלימוד. נשק מיוחד דורש גם 25 תשובות נכונות בקרב וכיבוש או 3 נטרולים מאז החזרה לקרב.','Equipment: 6 correct answers in a row fill an equipment charge (a wrong answer resets the run, not your charges). Pick gear at the study terminal. Special weapons also need 25 correct answers this match and a capture or 3 shutdowns since your last redeploy.')}}
            <template v-if="!touch">{{tr(' החזיקו G לרימון (מתבשל בהחזקה) · החזיקו T להבזק EMP · X פריסה · 1/2, Q או גלגלת להחלפת נשק.',' Hold G for a grenade (cooks while held) · hold T for an EMP flash · X deploy · 1/2, Q or the wheel swap weapons.')}}</template>
            <template v-else>{{tr(' החזיקו את כפתור הרימון כדי לכוון ושחררו לזריקה.',' Hold a grenade button to aim, release to throw.')}}</template></p>`;

    // The study terminal's armory: the charge meter, and once a charge exists a
    // clear choice of gear. Nothing is ever claimed without a press.
    const armory = `
        <section v-if="me" class="cp-armory" :class="{'cp-moment':chargeMoment}" :aria-label="tr('נשקייה','Armory')">
            <div class="cp-charge" role="meter" aria-valuemin="0" :aria-valuemax="gearMax" :aria-valuenow="me.charges" :aria-label="tr('מטעני ציוד','Equipment charges')">
                <i class="material-icons" aria-hidden="true">bolt</i><b>{{tr('מטען ציוד','Equipment charge')}}</b>
                <span class="cp-cells" dir="ltr" aria-hidden="true"><i v-for="n in gearMax" :key="n" :class="{'cp-on':me.charges>=n,'cp-new':chargeMoment && n===me.charges}"></i></span>
                <span class="cp-run" dir="ltr" aria-hidden="true"><i v-for="n in gearEvery" :key="n" :class="{'cp-on':me.chargeStreak>=n}"></i></span>
                <small>{{me.charges>=gearMax ? tr('מלא · בחרו ציוד','Full · pick some gear') : tr('עוד ','Next charge: ')+(gearEvery-me.chargeStreak)+tr(' תשובות נכונות ברצף',' more correct in a row')}}</small>
            </div>
            <div v-if="chargeMoment" :key="'cm'+chargeMoment.id" class="cp-chargeburst" role="status" aria-live="assertive">
                <i class="material-icons" aria-hidden="true">bolt</i>{{tr('מטען ציוד מוכן! בחרו ציוד או המשיכו ללמוד','Equipment charge ready! Pick gear or keep studying')}}
            </div>
            <div class="cp-gearlist" v-if="me.charges>0 || chargeMoment || mode==='armory'">
                <button v-for="r in armoryRows" :key="r.kind" class="cp-item" :class="{'cp-special':r.special,'cp-ok':!r.block,'cp-got':armoryNote===r.kind}" :disabled="!!r.block" @click="claim(r.kind)">
                    <i class="material-icons" aria-hidden="true">{{r.icon}}</i>
                    <span><strong>{{r.name}}</strong><small>{{r.state}}</small></span>
                    <em dir="ltr" :aria-label="r.cost+' '+tr('מטענים','charges')"><i class="material-icons" aria-hidden="true">bolt</i>{{r.cost}}</em>
                </button>
            </div>
            <button v-if="chargeMoment" class="cp-keep cp-main" @click="keepStudying">{{tr('ממשיכים ללמוד','Keep studying')}}</button>
        </section>`;

    const entry = `
        <section class="cp-intro" v-if="mode==='entry'">
            <div class="cp-tools">
                <button class="cp-lang" @click="en=!en">{{en?'עברית':'EN'}}</button>
                <button class="cp-exit" @click="exit" :aria-label="tr('יציאה','Exit')"><i class="material-icons">close</i></button>
            </div>
            <div class="cp-launch" :class="{'cp-teamon':teamOn}" v-if="!cpPage">
                <div class="cp-kicker"><span class="cp-rec" aria-hidden="true"></span>{{en ? arena.en : arena.he}}</div>
                <h1><small>{{tr('מבצע','OPERATION')}}</small>{{tr('כיבוש','CAPTURE POINT')}}</h1>
                <p v-if="fullStock && !teamOn" class="cp-intel">{{tr('מלאי בדיקה מוכן. צאו מהבונקר כדי לירות ולהפעיל ציוד. הקרב לא ייספר בדירוג.', 'Test loadout ready. Leave the bunker to fire and deploy gear. This match is unranked.')}}</p>
                <p v-else class="cp-intel"><b>{{tr('תדריך','BRIEF')}}</b>{{tr('יחידת הברזל השתלטה על מתקן המחקר הנטוש. אתם וצוות הרובוטים הכחולים מתחילים בבונקר בלי תחמושת. למדו במחסה, צאו לקרב, וכבשו את התחנות.','The Iron Unit has taken the abandoned research facility. You and the blue training robots start in the bunker with no ammo. Study in the shelter, deploy, and take the stations.')}}</p>
                <div class="cp-rank" v-if="profile.xp" dir="auto"><i class="material-icons">military_tech</i>{{tr('דרגה','Rank')}} <bdi>{{rank.level}}</bdi> · <bdi dir="ltr">{{profile.xp}} XP</bdi> · {{tr('ניצחונות','Wins')}} <bdi>{{profile.wins||0}}</bdi></div>
                <div class="cp-classes" role="radiogroup" :aria-label="tr('בחירת ערכה','Choose a loadout')">
                    <button v-for="(k,i) in kitInfo" :key="k.key" class="cp-class" role="radio" :aria-checked="kit===i" @click="kit=i">
                        <svg viewBox="0 0 96 30" aria-hidden="true"><path :d="rifles[i]"/></svg>
                        <strong>{{k.name}}</strong><small>{{k.role}}</small>
                        <span class="cp-stats" aria-hidden="true">
                            <span v-for="st in k.stats" :key="st[0]"><em>{{st[0]}}</em><b><i :style="{width:st[1]*100+'%'}"></i></b></span>
                        </span>
                        <span class="cp-perk">{{k.perk}}</span>
                    </button>
                </div>
                <div class="cp-play" v-if="teamReach==='yes'" role="radiogroup" :aria-label="tr('אופן משחק','How to play')">
                    <button role="radio" class="cp-pick cp-pick-solo" :aria-checked="!teamOn" @click="play='solo'"><i class="material-icons" aria-hidden="true">person</i><span><b>{{tr('סולו','SOLO')}}</b><small>{{tr('אתם ורובוטים כחולים · עובד בלי רשת','You and blue robots · works offline')}}</small></span></button>
                    <button role="radio" class="cp-pick cp-pick-team" :aria-checked="teamOn" @click="play='team'"><i class="material-icons" aria-hidden="true">groups</i><span><b>{{tr('צוות','TEAM')}}</b><small>{{tr('הצטרפו לחדר פתוח או פתחו חדר חדש · יחד נגד יחידת הברזל','Join an open room or open a new one · together vs the Iron Unit')}}</small></span></button>
                </div>
                <label class="cp-arena">
                    <span>{{teamOn ? tr('מפה לחדר חדש','New room map') : tr('מפה','Map')}}</span>
                    <select v-model="mapId">
                        <option v-for="m in maps" :key="m.id" :value="m.id">{{en ? m.en : m.he}}</option>
                    </select>
                    <small>{{en ? arena.hintEn : arena.hint}}</small>
                </label>
                <fieldset class="cp-levels">
                    <legend>{{teamOn ? tr('רמת קושי לחדר חדש','New room difficulty') : tr('רמת קושי','Difficulty')}}</legend>
                    <div class="cp-level-options">
                        <button type="button" v-for="(label,key) in levelNames" :key="key" :value="key"
                            :aria-pressed="difficulty===key" @click="difficulty=key">{{label}}</button>
                    </div>
                    <p role="status">{{levelHint}} · <b>{{studyReward}} {{tr('כדורים לתשובה נכונה','rounds per correct answer')}}</b></p>
                </fieldset>
                <p v-if="teamOn" class="cp-typeslabel">{{tr('סוג הקרב הראשון בחדר חדש','First match type in a new room')}}</p>
                <div class="cp-types" role="radiogroup" :aria-label="teamOn?tr('סוג הקרב הראשון בחדר חדש','First match type in a new room'):tr('סוג קרב','Match type')">
                    <button v-for="(m,k) in modeInfo" :key="k" role="radio" class="cp-type" :class="'cp-type-'+k" :aria-checked="matchType===k" @click="matchType=k">
                        <i class="material-icons" aria-hidden="true">{{m.icon}}</i><b>{{m.name}}</b>
                    </button>
                </div>
                <p v-if="!teamOn" class="cp-rules" role="status"><b>{{modeInfo[matchType].name}}</b> · {{modeInfo[matchType].rules}}</p>
                <div v-else class="cp-teamsetup">
                    <label class="cp-nickrow">{{tr('כינוי בצוות','Team nickname')}}
                        <input class="cp-nick" v-model="nick" maxlength="16" autocomplete="off" spellcheck="false" :placeholder="tr('טייס','Pilot')">
                    </label>
                    <div class="cp-rooms" role="group" :aria-label="tr('חדרים פתוחים','Open rooms')">
                        <p class="cp-roomshead"><i class="material-icons" aria-hidden="true">meeting_room</i>{{tr('חדרים פתוחים','Open rooms')}}</p>
                        <p v-if="rooms===null && !netProblem" class="cp-netwait" role="status"><i class="material-icons" aria-hidden="true">sync</i>{{tr('מחפשים חדרים פתוחים…','Looking for open rooms…')}}</p>
                        <p v-else-if="rooms && !rooms.length" class="cp-noroom" role="status">{{tr('אין חדרים פתוחים כרגע. פתחו חדר חדש: מי שיבחר צוות יראה אותו כאן ויוכל להצטרף.','No open rooms right now. Open a new one: anyone who picks Team will see it here and can join.')}}</p>
                        <ul v-else-if="rooms" class="cp-roomlist" aria-live="polite">
                            <li v-for="r in rooms" :key="r.id">
                                <button class="cp-room" :disabled="r.full || !!net" @click="team(r.id)">
                                    <i class="material-icons" aria-hidden="true">{{(modeInfo[r.mode] || {}).icon || 'groups'}}</i>
                                    <span><b>{{tr('הצוות של '+r.owner, r.owner+"'s team")}}</b><small>{{roomLine(r)}}</small></span>
                                    <em>{{r.full ? tr('מלא','Full') : tr('הצטרפות','Join')}}</em>
                                </button>
                            </li>
                        </ul>
                    </div>
                    <p class="cp-rules">{{tr('בחדר כל הטייסים בצוות הכחול נגד יחידת הברזל. סוגי הקרב מתחלפים, אין מארח ואין קודים: נכנסים לבונקר ומתחילים ללמוד.','In a room every pilot is on blue against the Iron Unit. Match types rotate; no host and no codes: you drop into the bunker and start studying.')}}</p>
                    <div v-if="netProblem" class="cp-neterror" role="alert">
                        <i class="material-icons" aria-hidden="true">wifi_off</i><span>{{netProblem}}</span>
                        <button class="cp-trysolo" @click="play='solo'; netStatus=''">{{tr('משחק סולו','Play SOLO')}}</button>
                        <button class="cp-retry" @click="retryLobby">{{tr('לנסות שוב','Try again')}}</button>
                    </div>
                    <p v-else-if="net && netStatus!=='connected'" class="cp-netwait" role="status"><i class="material-icons" aria-hidden="true">sync</i>{{tr('מתחברים לחדר…','Joining the room…')}}</p>
                </div>
                <div v-if="localTest && !teamOn" class="cp-test-stock">
                    <label><input type="checkbox" v-model="fullStock">{{tr('מצב בדיקה','Test mode')}}</label>
                    <template v-if="fullStock">
                        <small>{{tr('1,000 כדורים · שריון וציוד מלאים','1,000 rounds · Full armor and gear')}}</small>
                        <label>{{tr('נשק מיוחד','Special weapon')}}
                            <select v-model="testHeavy">
                                <option v-for="k in ['storm','launcher']" :key="k" :value="k">{{gearInfo[k].name}}</option>
                            </select>
                        </label>
                        <label>{{tr('תמיכה','Support')}}
                            <select v-model="testSupport">
                                <option v-for="k in ['shield','sentry','drone']" :key="k" :value="k">{{gearInfo[k].name}}</option>
                            </select>
                        </label>
                    </template>
                </div>
                <div class="cp-row">
                    <button class="cp-main cp-solo" @click="start" :disabled="!!net || (teamOn && (!rooms || !roomsOpen))"><i class="material-icons">{{teamOn?'add':'play_arrow'}}</i>{{teamOn?tr('פתיחת חדר חדש','Open a new room'):tr('התחלת קרב','Start match')}}</button>
                    <button class="cp-settings" @click="cpPage='settings'"><i class="material-icons">tune</i>{{tr('הגדרות ושליטה','Settings & controls')}}</button>
                </div>
            </div>
            <div class="cp-panel" v-else>${settings}
                <button class="cp-main cp-back" @click="cpPage=''">{{tr('חזרה','Back')}}</button>
            </div>
        </section>`;

    const board = `
        <div class="cp-board" role="table" :aria-label="tr('לוח תוצאות','Scoreboard')">
            <div v-for="side in ['blue','red']" :key="side" class="cp-side" :class="'cp-'+side" role="rowgroup">
                <div class="cp-head" role="row"><b role="columnheader">{{side==='blue'?tr('הצוות הכחול','Blue team'):tr('יחידת הברזל','Iron Unit')}} <bdi dir="ltr">{{s.score[side]}}</bdi></b>
                    <span role="columnheader">{{tr('נטרולים','Elims')}}</span><span role="columnheader">{{tr('כיבושים','Caps')}}</span><span role="columnheader">XP</span></div>
                <div v-for="u in roster[side]" :key="u.id" class="cp-line" :class="{'cp-you':u.you,'cp-down':u.down}" role="row">
                    <bdi role="cell">{{u.name}}<small v-if="u.role"> · {{u.role}}</small></bdi>
                    <span role="cell">{{u.elims}}</span><span role="cell">{{u.caps}}</span><span role="cell">{{u.xp}}</span>
                </div>
            </div>
        </div>`;

    const ammoCounts = `
        <div class="cp-counts" :dir="en?'ltr':'rtl'">
            <div>{{tr('מחסנית','Mag')}}<b dir="ltr">{{me.mag}}<small>/{{capacity}}</small></b></div>
            <div>{{tr('רזרבה','Reserve')}}<bdi>{{me.reserve}}</bdi></div>
            <div>{{tr('סה״כ','Total')}}<bdi>{{ammoTotal}}</bdi></div>
        </div>`;
    const hud = `
        <section class="cp-hud" v-if="(mode==='play' || mode==='intro') && me" :class="{'cp-touch':touch,'cp-ads':ads,'cp-cine':mode==='intro'}">
            <template v-if="mode==='play'">
            <div class="cp-vignette" :style="{opacity:lowHealth}"></div>
            <div class="cp-hurt" :style="{opacity:hurt}"></div>
            <div class="cp-dmg" v-for="d in damage" :key="d.id" :style="{transform:'rotate('+d.angle+'rad)',opacity:d.life}"><span></span></div>
            <div class="cp-marker" v-for="m in markers" :key="m.key" :class="['cp-'+m.team,{'cp-edge':m.edge,'cp-goal':m.goal}]"
                :style="{left:m.x*100+'%',top:m.y*100+'%'}" aria-hidden="true">
                <i v-if="m.guide != null" class="material-icons cp-guide" :style="{transform:'rotate('+m.guide+'rad)'}">arrow_upward</i>
                <b>{{m.letter}}</b><small dir="ltr">{{m.dist}} m</small>
            </div>
            <div v-if="countNum>0" class="cp-countdown" role="status" aria-live="assertive">
                <small>{{tr('הקרב מתחיל בעוד','Match starts in')}}</small><b :key="countNum" dir="ltr">{{countNum}}</b>
            </div>
            <div class="cp-scope" :class="{'cp-on':ads && kitKey==='focus'}" aria-hidden="true"></div>
            <div v-if="ads && kitKey==='focus'" class="cp-breath" :class="{'cp-hold':holding,'cp-spent':breath<.98 && !holding}" role="meter"
                aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(breath*100)" :aria-label="tr('נשימה','Breath')">
                <i class="material-icons" aria-hidden="true">air</i><span><b :style="{width:breath*100+'%'}"></b></span><kbd v-if="!touch">Shift</kbd>
            </div>
            <div class="cp-reticle" v-if="!inShelter && !(ads && kitKey==='focus')" :class="{'cp-shot':fireFx>.1,'cp-dot':ads}" :style="{'--gap':spread+'px'}">
                <i></i><i></i><i></i><i></i>
            </div>
            <div class="cp-hitmark" :class="{'cp-kill':killFx>hitFx,'cp-head':headFx>.1}" :style="{opacity:Math.max(hitFx,killFx)}">
                <i></i><i></i><i></i><i></i>
            </div>
            <div v-for="d in dangers" :key="'d'+d.key" v-if="d.on" class="cp-danger" :class="{'cp-near':d.near}" :style="{left:d.x*100+'%',top:d.y*100+'%'}" aria-hidden="true">
                <i class="material-icons">warning</i><small dir="ltr">{{d.dist}} m</small>
            </div>
            <div v-for="d in dangers" :key="'a'+d.key" class="cp-dangerdir" :class="{'cp-near':d.near}" :style="{transform:'translate(-50%,-50%) rotate('+d.angle+'rad)'}" aria-hidden="true"><span></span></div>
            <div v-if="aimNade" class="cp-cook" :class="'cp-'+aimNade" :style="{'--cook':cook}" role="status">
                <i class="material-icons" aria-hidden="true">{{gearInfo[aimNade].icon}}</i>
                <small>{{aimNade==='grenade' ? (cook>.7 ? tr('מתבשל! זרקו עכשיו','Cooking! Throw now') : tr('משחררים לזריקה · מחזיקים לבישול','Release to throw · hold to cook')) : tr('משחררים לזריקה','Release to throw')}}</small>
            </div>
            <div class="cp-popups" aria-hidden="true">
                <span v-for="p in popups" :key="p.id" :class="'cp-'+p.kind" :style="{opacity:Math.min(1,p.life*2),transform:'translateY('+(-26*(1-p.life))+'px)'}"><b dir="ltr">+{{p.value}}</b> {{p.label}}</span>
            </div>
            <div class="cp-announce" v-if="announce" :key="announce.id" :class="'cp-'+announce.tone" role="status" aria-live="polite">
                <small v-if="announce.kicker">{{announce.kicker}}</small><strong>{{announce.text}}</strong>
            </div>
            <div class="cp-capbar" v-if="zoneHere" :class="'cp-'+zoneHere.tone" role="status">
                <span>{{zoneHere.label}}</span><b :style="{width:zoneHere.progress*100+'%'}"></b>
            </div>
            </template>
            <div class="cp-top">
                <div class="cp-scores" dir="ltr">
                    <div class="cp-score cp-blue"><b>{{s.score.blue}}</b><span><i :style="{width:Math.min(100,s.score.blue/s.limit*100)+'%'}"></i></span></div>
                    <div class="cp-clock" :class="{'cp-final':s.final || clockLeft<60}">{{clock}}</div>
                    <div class="cp-score cp-red"><span><i :style="{width:Math.min(100,s.score.red/s.limit*100)+'%'}"></i></span><b>{{s.score.red}}</b></div>
                </div>
                <div class="cp-zones" dir="ltr">
                    <span v-for="z in zoneChips" :key="z.id" :class="['cp-'+z.owner,{'cp-contest':z.contested,'cp-taking':z.taking,'cp-dormant':z.dormant,'cp-next':z.next}]" :title="z.title">
                        <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" pathLength="100" :stroke-dasharray="z.progress*100+' 100'" :style="{stroke:z.capColor}"/></svg><b>{{z.id}}</b>
                    </span>
                </div>
                <div class="cp-objective" v-if="objective" :class="'cp-'+objective.tone" role="status"><i class="material-icons" aria-hidden="true">{{objective.icon}}</i><span>{{objective.text}}</span></div>
                <div class="cp-compass" dir="ltr" aria-hidden="true" v-if="mode==='play'">
                    <div class="cp-strip">
                        <span v-for="tick in compass.ticks" :key="tick.deg" :class="{'cp-major':tick.label}" :style="{left:tick.pos+'%'}">{{tick.label}}</span>
                        <b v-for="o in compass.marks" :key="o.letter" :class="'cp-'+o.owner" :style="{left:o.pos+'%'}">{{o.letter}}</b>
                    </div>
                    <strong>{{compass.heading}}</strong>
                </div>
            </div>
            <template v-if="mode==='play'">
            <button class="cp-pause" @click="pause" :aria-label="tr('השהיה','Pause')"><i class="material-icons">pause</i></button>
            <div class="cp-map" role="img" :aria-label="mapLabel"><canvas ref="minimap" aria-hidden="true"></canvas></div>
            <ul v-if="net" class="cp-team cp-glass" :aria-label="tr('הצוות','Team')">
                <li class="cp-teamhead"><i class="material-icons" aria-hidden="true">groups</i>{{tr('צוות','Team')}} <bdi dir="ltr">{{teamRoster.length}}</bdi></li>
                <li v-for="u in teamRoster" :key="u.id" :class="['cp-st-'+u.state,{'cp-you':u.you}]">
                    <i class="material-icons" aria-hidden="true" :title="u.stateLabel">{{u.icon}}</i><bdi>{{u.name}}</bdi><small>{{u.kit}}</small><em v-if="u.cores" dir="ltr">◆{{u.cores}}</em>
                </li>
            </ul>
            <ol class="cp-feed" aria-hidden="true">
                <li v-for="f in feed" :key="f.id" :class="{'cp-mine':f.mine}" :style="{opacity:f.life}">
                    <bdi :class="'cp-'+f.a">{{f.who}}</bdi><i class="material-icons">{{f.icon}}</i><bdi :class="'cp-'+f.b">{{f.what}}</bdi>
                </li>
            </ol>
            <div v-if="!touch" class="cp-vitals cp-glass" dir="ltr">
                <span class="cp-hp"><i class="material-icons">favorite</i><b>{{Math.ceil(Math.max(0,me.hp))}}</b></span>
                <div class="cp-bar"><span :style="{width:Math.max(0,me.hp)+'%'}"></span></div>
                <div class="cp-plates" :title="tr('שריון','Armor')"><i v-for="n in 5" :key="n" :class="{'cp-on':me.armor>=n*10}"></i></div>
                <div class="cp-streaks">
                    <span :class="{'cp-ready':me.scan>0}" :title="tr('סריקה','Scan')"><i class="material-icons">radar</i></span>
                    <button class="cp-emp" :class="{'cp-ready':me.charge && !inShelter}" :disabled="!me.charge || inShelter" @click="pulse" :aria-label="tr('הפעלת EMP','Trigger EMP')"><i class="material-icons">blur_on</i><kbd v-if="!touch">F</kbd></button>
                    <small dir="auto">{{tr('רצף','Streak')}} <bdi>{{me.streak}}</bdi></small>
                </div>
            </div>
            <div v-if="!touch" class="cp-gear" dir="ltr" role="group" :aria-label="tr('ציוד','Equipment')">
                <span class="cp-gcharge" :class="{'cp-burst':chargeFx>.05}" :title="tr('מטעני ציוד','Equipment charges')"><i v-for="n in gearMax" :key="n" :class="{'cp-on':me.charges>=n}"></i></span>
                <button v-for="g in gearSlots" :key="g.slot" class="cp-gslot" :class="['cp-g-'+g.slot,{'cp-have':g.have,'cp-arming':g.arm>0,'cp-active':g.active}]"
                    :style="{'--arm':g.arm}" :aria-label="g.label" :title="g.label"
                    @pointerdown="g.nade ? nadeDown($event,g.nade) : null" @click="g.nade ? null : g.act()">
                    <i class="material-icons" aria-hidden="true">{{g.icon}}</i><b v-if="g.count" aria-hidden="true">{{g.count}}</b><kbd v-if="!touch">{{g.key}}</kbd>
                </button>
            </div>
            <div v-if="!touch" class="cp-ammo cp-glass" dir="ltr" :class="{'cp-low':ammoState && !me.weapon,'cp-heavy':me.weapon && me.heavy}">
                <template v-if="me.weapon && me.heavy">
                <small>{{gearInfo[me.heavy].name}}</small>
                <div><b>{{me.heavyAmmo}}</b><span>{{tr('נשק מיוחד','special')}}</span></div>
                <div v-if="me.heavy==='storm'" class="cp-bar cp-spin"><span :style="{width:me.spin*100+'%'}"></span></div>
                <small>{{tr('1 · רובה','1 · rifle')}}</small>
                </template>
                <template v-else>
                <small>{{kitInfo[me.kit].name}}<template v-if="me.heavy"> · 2 {{gearInfo[me.heavy].name}}</template></small>
                ${ammoCounts}
                <div v-if="!reloadT" class="cp-pips" aria-hidden="true"><i v-for="n in capacity" :key="n" :class="{'cp-ready':n<=me.mag}"></i></div>
                <div class="cp-bar" v-if="reloadT"><span :style="{width:reloadT*100+'%'}"></span></div>
                <small v-if="reloadT" role="status">{{tr('טוען…','Reloading…')}}</small>
                <small v-else-if="!me.mag && me.reserve">{{touch ? tr('טעינה מחדש','Reload') : tr('טעינה · R','Reload · R')}}</small>
                </template>
            </div>
            <div class="cp-prompts">
                <strong class="cp-glass cp-down" v-if="me.recovery>0">{{downBy ? tr('נוטרלתם על ידי ','Shut down by ')+downBy+' · ' : ''}}{{tr('חוזרים לקרב בעוד','Redeploying in')}} <bdi>{{Math.ceil(me.recovery)}}</bdi></strong>
                <button v-else-if="nearby==='study'" class="cp-interact cp-main" @click="ask('study')">
                    <kbd v-if="!touch">E</kbd><i class="material-icons" aria-hidden="true">menu_book</i>{{touch ? tr('לימוד · '+studyReward+' כדורים','Study · +'+studyReward) : tr('לימוד במחסה · '+studyReward+' כדורים לכל תשובה נכונה','Study in the shelter · '+studyReward+' rounds per correct answer')}}
                </button>
                <button v-else-if="nearby==='armory'" class="cp-interact cp-main" @click="ask('armory')">
                    <kbd v-if="!touch">E</kbd><i class="material-icons" aria-hidden="true">inventory_2</i>{{touch ? tr('נשקייה','Armory') : tr('נשקייה · בחירת ציוד במטענים','Armory · spend your charges')}}
                </button>
                <span v-else-if="inShelter" class="cp-glass">{{tr('במחסה · לא יורים מכאן. צאו מהפתח כדי להילחם','In shelter · no firing from here. Step out to fight')}}</span>
                <span v-else-if="ammoState==='out'" class="cp-glass cp-warn"><i class="material-icons" aria-hidden="true">menu_book</i>{{tr('אין תחמושת · חזרו למחסה וענו על שאלות','Out of ammo · get to a shelter and answer questions')}}</span>
                <span v-else-if="!touch && s.time<12" class="cp-glass">{{tr('לחיצה או J לכיוון וירי · WASD לתנועה גם בירי · Space קפיצה · C כריעה','Click or J to aim and fire · WASD to move while firing · Space jump · C crouch')}}</span>
            </div>
            <div class="cp-scoreboard cp-glass" v-if="board">${board}</div>
            <battle-touch v-if="touch" :en="en" :hp="Math.ceil(Math.max(0,me.hp))" :armor="me.armor"
                :ammo="me.weapon ? me.heavyAmmo : me.mag+' / '+me.reserve" :reload="reloadT"
                :items="gearSlots" :selected="activeSlot" :blocked="inShelter || me.recovery>0"
                @move="stickDown" @fire="fireDown" @reload="reloadWeapon" @quick="useQuickSlot" @choose="quickSlot=$event"></battle-touch>
            <button v-if="touch && me.charge && !inShelter" class="cp-mobile-emp" @click="pulse" aria-label="EMP"><i class="material-icons">blur_on</i></button>
            <button v-if="touch" class="cp-sights" @click="toggleAds" :aria-pressed="ads" :aria-label="tr('כוונת','Sights')"><i class="material-icons">center_focus_strong</i></button>
            <button v-if="touch" class="cp-crouch" @click="toggleCrouch" :aria-pressed="crouch" :aria-label="tr('כריעה','Crouch')"><i class="material-icons">keyboard_double_arrow_down</i></button>
            <button v-if="touch" class="cp-jump" @click="jump" :aria-label="tr('קפיצה','Jump')"><i class="material-icons">keyboard_double_arrow_up</i></button>
            <button v-if="touch" class="cp-tab" @click="board=!board" :aria-pressed="board" :aria-label="tr('לוח תוצאות','Scoreboard')"><i class="material-icons">leaderboard</i></button>
            <button v-if="touch && ads && kitKey==='focus'" class="cp-lungs" @pointerdown="breathDown" :aria-pressed="holding" :aria-label="tr('עצירת נשימה','Hold breath')"><i class="material-icons">air</i></button>
            </template>
            <div class="cp-cinema" v-if="mode==='intro'">
                <div class="cp-kicker">{{modeInfo[s.mode || 'domination'].name}} · {{modeInfo[s.mode || 'domination'].short}}</div>
                <h2>{{en ? arena.en : arena.he}}</h2>
                <p>{{introLine}}</p>
                <button class="cp-skip" @click="skipIntro">{{tr('דילוג','Skip')}} <kbd v-if="!touch">Space</kbd></button>
            </div>
        </section>`;

    const consoleUI = `
        <section v-if="['pause','lesson','quiz','armory','over'].includes(mode)" class="cp-modal" :class="'cp-m-'+mode">
            <div v-if="mode==='pause'" class="cp-panel cp-pausepanel">
                <div class="cp-kicker">{{net ? tr('תפריט · קרב הצוות ממשיך ואתם מוגנים','Menu · the team match goes on, you are protected') : tr('הקרב מושהה','Match paused')}}</div>
                ${board}
                <button class="cp-main cp-resume" @click="resume">{{tr('חזרה לקרב','Resume')}}</button>
                <details class="cp-more"><summary>{{tr('הגדרות ושליטה','Settings & controls')}}</summary>${settings}</details>
                <div class="cp-row">
                    <button class="cp-leave" @click="leave">{{tr('לתפריט הראשי','Main menu')}}</button>
                    <button class="cp-exit" @click="exit">{{tr('יציאה','Exit')}}</button>
                </div>
            </div>
            <div v-if="mode==='lesson'" class="cp-panel cp-terminal">
                <div class="cp-kicker">{{tr('חומר חדש','New material')}}</div>
                <h2>{{tr('קראו את הפריטים החדשים לפני האימון','Read the new items before the drill')}}</h2>
                <div v-for="item in lesson" class="cp-row cp-pair">
                    <bdi dir="auto" v-html="item.question"></bdi>
                    <bdi dir="auto" v-html="item.result"></bdi>
                </div>
                <button class="cp-main cp-next" @click="nextLesson">{{tr('ממשיכים','Continue')}}</button>
            </div>
            <div v-if="mode==='quiz' && quiz" class="cp-panel cp-terminal" :class="feedback ? 'cp-'+feedback : ''">
                <div class="cp-kicker"><i class="material-icons">menu_book</i>{{tr('מחסה · כל תשובה נכונה טוענת '+studyReward+' כדורים','Shelter · every correct answer loads '+studyReward+' rounds')}}
                    <bdi v-if="progress" dir="ltr">{{progress.progress}} / {{progress.total}}</bdi>
                </div>
                <section v-if="me" class="cp-bench" role="status">
                    ${ammoCounts}
                    <div class="cp-clip" dir="ltr" aria-hidden="true">
                        <i v-for="n in capacity" :key="n" :class="{'cp-brass':n<=me.mag}"></i>
                    </div>
                    <div class="cp-stock">
                        <strong>{{me.mag===capacity ? tr('המחסנית מלאה · כדורים נוספים יעברו לרזרבה','Magazine full · extra rounds go to reserve') : tr('קודם ממלאים את המחסנית','Magazine fills first')}}</strong>
                        <span>{{tr('שריון','Armor')}} <bdi>{{me.armor}}</bdi></span>
                        <span v-if="studyStreak>1" class="cp-streak">{{tr('רצף תשובות','Answer streak')}} ×<bdi>{{studyStreak}}</bdi></span>
                    </div>
                </section>
                <h2 ref="questionHeading" tabindex="-1"><bdi :dir="qdir(quiz.question)" v-html="quiz.question"></bdi></h2>
                <div class="cp-capsules">
                    <button class="cp-answer" v-for="(o,i) in quiz.options" :key="i" @click="answer(i)" :disabled="!!feedback" :class="{'cp-match':feedback && o===quiz.result}">
                        <kbd v-if="!touch && i<4">{{i+1}}</kbd><bdi :dir="qdir(o)" v-html="o"></bdi>
                    </button>
                </div>
                ${armory}
                <p role="status" v-if="feedback"><i class="material-icons" aria-hidden="true">{{feedback==='correct'?'check_circle':'replay'}}</i>{{feedback==='correct'?(loadSeq?(loadCount>1?tr(loadCount+' כדורים נוספו',loadCount+' rounds added'):tr('נוסף כדור','Round added')):tr('תשובה נכונה','Correct')):tr('לא נכון. התשובה הנכונה:','Not quite. The right answer:')}} <bdi v-if="feedback==='wrong'" dir="auto" v-html="quiz.result"></bdi></p>
                <button v-if="!feedback || chargeMoment" class="cp-cancel" @click="resume">{{tr('סיימתי, יוצאים לקרב','Done, back to the fight')}} <kbd v-if="!touch">Esc</kbd></button>
            </div>
            <div v-if="mode==='armory'" class="cp-panel cp-terminal cp-armorypanel">
                <div class="cp-kicker"><i class="material-icons">inventory_2</i>{{tr('נשקייה · מטענים שהרווחתם בלימוד','Armory · charges you earned by studying')}}</div>
                <h2>{{tr('התחמושת מלאה. בחרו ציוד לשטח','Ammo is full. Pick gear for the field')}}</h2>
                ${armory}
                <button class="cp-cancel" @click="resume">{{tr('יוצאים לקרב','Back to the fight')}} <kbd v-if="!touch">Esc</kbd></button>
            </div>
            <div class="cp-panel cp-results" v-if="mode==='over' && results">
                <div class="cp-kicker">{{tr('סיום קרב','MATCH OVER')}} · {{modeInfo[s.mode || 'domination'].name}}{{net ? tr(' · צוות',' · TEAM') : ''}}</div>
                <h2 :class="'cp-'+results.outcome">{{results.outcome==='win'?tr('ניצחון!','Victory!'):results.outcome==='loss'?tr('הפסד, הפעם','Defeat, this time'):tr('תיקו','Draw')}}</h2>
                <div class="cp-final" dir="ltr"><b class="cp-blue">{{s.score.blue}}</b><span>:</span><b class="cp-red">{{s.score.red}}</b></div>
                <p class="cp-modeline">{{resultLine}}</p>
                <div v-if="net && matchInfo" class="cp-intermission" role="status" aria-live="polite">
                    <i class="material-icons" aria-hidden="true">timer</i>
                    <span v-if="matchInfo.phase==='break'">{{tr('הקרב הבא','Next match')}}: <b>{{(modeInfo[matchInfo.next]||{}).name}}</b> {{tr('בעוד','in')}} <bdi dir="ltr">{{matchInfo.left}}</bdi> {{tr('שנ׳','s')}}</span>
                    <span v-else>{{tr('הקרב הבא מתחיל…','The next match is starting…')}}</span>
                </div>
                <div class="cp-tiles">
                    <div v-for="t in results.tiles" :key="t.k"><b dir="ltr">{{t.v}}</b><small>{{t.label}}</small></div>
                </div>
                <div class="cp-medals" v-if="results.medals.length">
                    <span v-for="m in results.medals" :key="m.k"><i class="material-icons">{{m.icon}}</i>{{m.label}}</span>
                </div>
                <div v-if="s.testStock" class="cp-xp">{{tr('מצב בדיקה · הדירוג נשאר ללא שינוי','Test mode · Rank unchanged')}}</div>
                <div v-else class="cp-xp"><span>{{tr('דרגה','Rank')}} <bdi>{{rank.level}}</bdi></span><b><i :style="{width:rank.progress*100+'%'}"></i></b><span dir="ltr">+{{results.xp}} XP</span></div>
                ${board}
                <div class="cp-row">
                    <button v-if="!net" class="cp-main cp-again" @click="playAgain"><i class="material-icons">replay</i>{{tr('קרב נוסף','Play again')}}</button>
                    <button class="cp-leave" @click="leave">{{net ? tr('יציאה מהצוות','Leave the team') : tr('החלפת ערכה','Change loadout')}}</button>
                    <button class="cp-exit" @click="exit">{{tr('סיום','Finish')}}</button>
                </div>
            </div>
        </section>`;

    return {
        palette, contrast, sides,
        data: function () { return {cpPage:'', rifles:rifles}; },
        template: `
            <div class="cp-game" :class="{'cp-mobile':touch}" :dir="en?'ltr':'rtl'" :lang="en?'en':'he'" :style="cpPalette">
                <canvas ref="scene" class="cp-scene" tabindex="-1" @pointerdown="lookDown" @contextmenu.prevent></canvas>
                ${entry}
                ${hud}
                ${consoleUI}
                <div class="cp-notices" aria-live="polite">
                    <div class="cp-notice cp-glass" v-if="notice"><i class="material-icons">{{notice.icon}}</i><span>{{notice.text}}</span></div>
                </div>
                <finger-aim v-if="finger" :enabled="mode==='play'" @close="closeFinger" @calibrated="resume" @shot="fingerShot"></finger-aim>
            </div>`,
        methods: {
            tr: function (he,en) { return this.en ? en : he; },
            // One open room in the Team list: what it plays, how full, how long.
            roomLine: function (r) {
                const m = this.modeInfo[r.mode], time = Math.floor(r.left/60)+':'+String(r.left%60).padStart(2,'0');
                const map = CaptureSim.forMap(r.mapId).map.spec;
                return (this.en ? map.en : map.he)+' · '+this.levelNames[CaptureSim.difficultyKey(r.difficulty)]+' · '+(m ? m.name : r.mode)+' · '+r.humans+'/'+r.cap+' '+this.tr('טייסים','pilots')+' · '+
                    (r.phase === 'break' ? this.tr('הפסקה, הקרב הבא בעוד ','break, next match in ')+r.left+this.tr(' שנ׳','s') :
                        this.tr('נותרו ','')+time+this.tr('',' left'));
            },
            // Expressions such as "9 * 1 =" have no strong letters: keep them left-to-right.
            qdir: function (html) {
                const t = String(html || '').replace(/<[^>]*>/g,'');
                return /[\u0590-\u05FF]/.test(t) ? 'rtl' : /[A-Za-z0-9]/.test(t) ? 'ltr' : 'auto';
            }
        },
        computed: {
            cpPalette: function () {
                const colors = this.theme.colors, p = palette(colors);
                return {'--cp-primary':colors.primary,'--cp-accent':colors.accent,'--cp-light':colors.tertiary,
                    '--cp-hi':p.hi,'--cp-tint':p.tint,'--glass':p.glass,'--cp-ink':p.ink,'--cp-text':p.text,
                    '--cp-blue':sides.blue,'--cp-red':sides.red};
            },
            kitKey: function () { return this.me ? CaptureSim.kits[this.me.kit].key : CaptureSim.kits[this.kit].key; },
            kitInfo: function () {
                const K = CaptureSim.kits, max = {dmg:60, rate:13.4, speed:1.14};
                const stat = (k, n) => [
                    [this.tr('נזק','Damage'), k.damage/max.dmg],
                    [this.tr('קצב','Rate'), (1/k.rate)/max.rate],
                    [this.tr('תנועה','Mobility'), (k.speed-.8)/(max.speed-.8)],
                    [this.tr('טווח','Range'), n]];
                return [
                    {key:'ranger', name:this.tr('חלוץ','VANGUARD'), role:this.tr('רובה סער · מאוזן','Assault rifle · balanced'),
                        perk:this.tr('אוטומטי, יציב בכל טווח','Full-auto, steady at every range'), stats:stat(K[0], .7)},
                    {key:'swift', name:this.tr('ברק','SWIFT'), role:this.tr('קרבין בולפאפ · מהיר','Bullpup carbine · fast'),
                        perk:this.tr('+14% מהירות, טעינה מהירה, גלישה ארוכה','+14% speed, fast reload, long slide'), stats:stat(K[1], .4)},
                    {key:'focus', name:this.tr('נץ','HAWK'), role:this.tr('רובה דיוק · צלף','Marksman rifle · precision'),
                        perk:this.tr('זום ×2.6, נזק גבוה, ירייה בודדת','2.6× zoom, heavy hits, single shot'), stats:stat(K[2], 1)}
                ];
            },
            roster: function () {
                const s = this.s, out = {blue:[], red:[]};
                const roles = this.tr({rusher:'מסתער',anchor:'מגן',flanker:'מאגף',sniper:'צלף',escort:'מלווה'},
                    {rusher:'rusher',anchor:'anchor',flanker:'flanker',sniper:'sniper',escort:'escort'});
                for (const p of Object.values(s.players)) out.blue.push({id:p.id, name:p.id===this.pid ? this.tr('אתם','You') : p.name, you:p.id===this.pid,
                    elims:p.elims, caps:p.caps+(p.banked || 0), xp:p.xp, down:p.recovery>0, role:p.id===this.pid ? '' : this.kitInfo && this.kitInfo[p.kit] ? this.kitInfo[p.kit].name : this.tr('שחקן','player')});
                for (const b of s.bots) out[b.team].push({id:b.id, name:b.name, elims:b.elims, caps:b.caps, xp:b.elims*100+b.caps*150,
                    down:b.down, role:roles[b.persona]});
                out.blue.sort((a,b) => b.xp-a.xp); out.red.sort((a,b) => b.xp-a.xp);
                return out;
            },
            // Match types: names, one-line goal and rules, in Hebrew and English.
            levelNames: function () {
                return this.tr({beginner:'מתחילים',easy:'קל',normal:'רגיל',hard:'מאתגר'},
                    {beginner:'Beginner',easy:'Easy',normal:'Normal',hard:'Hard'});
            },
            levelHint: function () {
                return this.tr({
                    beginner:'רובוט מלווה, חץ ליעד וריפוי מהיר', easy:'האויבים מגיבים לאט וגורמים פחות נזק',
                    normal:'קצב ונזק רגילים', hard:'יותר אויבים ותגובות מהירות'
                },{
                    beginner:'Buddy, guide arrow and fast healing', easy:'Slower enemies and less damage',
                    normal:'Standard pace and damage', hard:'More enemies and faster reactions'
                })[this.difficulty];
            },
            studyReward: function () {
                return CaptureSim.levels[this.mode === 'entry' ? this.difficulty : this.s.difficulty].rounds;
            },
            modeInfo: function () {
                const t = this.tr.bind(this);
                return {
                    domination:{icon:'flag', name:t('שליטה','Domination'), short:t('3 תחנות · יעד 200','3 stations · first to 200'),
                        rules:t('החזיקו את תחנות A, B ו־C. כל תחנה שבידיכם נותנת נקודה כל 2 שניות. הראשון ל־200 מנצח.','Hold stations A, B and C. Every station you hold scores a point every 2 seconds. First to 200 wins.')},
                    hardpoint:{icon:'my_location', name:t('נקודה נודדת','Hardpoint'), short:t('תחנה פעילה אחת · נודדת כל דקה','One live station · moves every minute'),
                        rules:t('רק תחנה אחת פעילה בכל רגע, והיא עוברת כל 60 שניות (אזהרה 10 שניות לפני). נקודה לכל שנייה שאתם עומדים עליה בלי יריבים. הראשון ל־120 מנצח.','Only one station is live at a time and it moves every 60 seconds (10-second warning). Score a point for every second you stand on it with no rivals. First to 120 wins.')},
                    datarun:{icon:'token', name:t('איסוף ליבות','Data Run'), short:t('אספו ליבות והפקידו · יעד 25','Collect and bank cores · first to 25'),
                        rules:t('רובוט שמנוטרל מפיל ליבת מידע הולוגרפית. אספו ליבות והפקידו אותן בבונקר, ליד הדלת שלו או בתחנה שבידיכם. מי שמנוטרל מפיל את מה שנשא. הראשון ל־25 מנצח.','A shut-down robot drops a holographic data core. Collect cores and bank them in the bunker, at its door or in a station you hold. Being shut down drops what you carry. First to 25 wins.')},
                    defense:{icon:'fort', name:t('הגנה','Defense'), short:t('5 גלים · שמרו על הבסיס','5 waves · hold the base'),
                        rules:t('אתם מחזיקים את כל התחנות. יחידת הברזל תוקפת ב־5 גלים שהולכים וגדלים, עם הפסקות ללימוד ביניהם. כל תחנה שהיריב מחזיק פוגעת בבסיס. שרדו את כל הגלים.','You start holding every station. The Iron Unit attacks in 5 growing waves with study breaks between them. Every station the rivals hold damages the base. Survive every wave.')}
                };
            },
            // The one-line objective under the score bar.
            objective: function () {
                const s = this.s, me = this.me;
                if (!me || this.mode === 'entry' || !s.mode) return null;
                const ids = CaptureSim.zones.map(z => z.id), t = this.tr.bind(this);
                if (s.mode === 'hardpoint') {
                    const z = s.zones[s.active] || {}, left = Math.max(0, Math.ceil(s.moveAt-s.clock));
                    const own = z.owner === 'blue' ? t('בידינו','ours') : z.owner === 'red' ? t('בידי היריב','theirs') : t('פנויה','open');
                    return {icon:'my_location', tone:s.warned ? 'warn' : z.owner || 'neutral',
                        text:t('נקודה ','Point ')+ids[s.active]+' · '+own+(z.contested ? t(' · במחלוקת',' · contested') : '')+' · '+
                            (s.warned ? t('עוברת ל־','moving to ')+ids[s.next]+t(' בעוד ',' in ')+left+t(' שנ׳','s') : t('עוברת בעוד ','moves in ')+left+t(' שנ׳','s'))};
                }
                if (s.mode === 'datarun') return {icon:'token', tone:me.cores ? 'core' : 'neutral',
                    text:me.cores ? t('נושאים ','Carrying ')+me.cores+t(' ליבות · הפקידו בבונקר או בתחנה שלנו',' cores · bank them at the bunker or a station we hold') :
                        t('ליבות בשטח: ','Cores in the field: ')+(s.cores || []).reduce((n, c) => n+c.n, 0)+t(' · נטרלו רובוטים ואספו',' · shut down robots and collect')};
                if (s.mode === 'defense') {
                    const alive = s.bots.filter(b => b.team === 'red' && !b.down).length;
                    const base = Math.max(0, 100-Math.round(s.score.red/s.limit*100));
                    return {icon:'fort', tone:base < 40 ? 'red' : s.waveOn ? 'warn' : 'blue',
                        text:(s.waveOn ? t('גל ','Wave ')+s.wave+'/'+s.waves+' · '+alive+t(' רובוטים',' robots') :
                            s.wave >= s.waves ? t('כל הגלים נהדפו','Every wave repelled') : t('הפסקה · גל ','Break · wave ')+(s.wave+1)+t(' בעוד ',' in ')+Math.max(0, Math.ceil(s.waveAt-s.clock))+t(' שנ׳','s'))+
                            ' · '+t('שלמות הבסיס ','Base ')+base+'%'};
                }
                return null;
            },
            resultLine: function () {
                const s = this.s, t = this.tr.bind(this);
                if (s.mode === 'defense') return s.winner === 'blue' ? t('הבסיס עמד! נהדפו ','The base held! Waves repelled: ')+s.wave+'/'+s.waves : t('יחידת הברזל פרצה את הבסיס בגל ','The Iron Unit broke the base in wave ')+s.wave;
                if (s.mode === 'datarun') return t('ליבות שהופקדו: ','Cores banked: ')+s.score.blue+' : '+s.score.red;
                if (s.mode === 'hardpoint') return t('שניות על הנקודה: ','Seconds on the point: ')+s.score.blue+' : '+s.score.red;
                return t('נקודות שליטה: ','Domination points: ')+s.score.blue+' : '+s.score.red;
            },
            // Team roster: every human with loadout and what they are doing now.
            teamRoster: function () {
                const s = this.s, out = [], t = this.tr.bind(this);
                const label = {field:t('בקרב','fighting'), study:t('לומד/ת במחסה','studying in a shelter'), down:t('מנוטרל/ת','down'), away:t('בתפריט','in the menu'), shelter:t('במחסה','in a shelter')};
                const icon = {field:'sports_martial_arts', study:'menu_book', down:'power_off', away:'pause', shelter:'shield'};
                for (const p of Object.values(s.players)) {
                    const sheltered = CaptureSim.forMap(s.mapId).sheltered(s, p);
                    const st = p.recovery > 0 ? 'down' : p.protected ? (sheltered ? 'study' : 'away') : sheltered ? 'shelter' : 'field';
                    out.push({id:p.id, you:p.id === this.pid, name:p.id === this.pid ? t('אתם','You') : p.name, kit:this.kitInfo[p.kit] ? this.kitInfo[p.kit].name : '',
                        state:st, stateLabel:label[st], icon:icon[st], cores:s.mode === 'datarun' ? p.cores || 0 : 0});
                }
                return out.sort((a, b) => (b.you-a.you) || a.name.localeCompare(b.name));
            },
            defaultServer: function () { return typeof CaptureRoom !== 'undefined' && typeof location !== 'undefined' ? CaptureRoom.defaultUrl() : 'ws://localhost:8787'; },
            netProblem: function () {
                const t = this.tr.bind(this);
                return {unreachable:t('שרת הצוות לא זמין. ודאו שהשרת רץ (node server/capture-point/server.js) ושהכתובת נכונה, או שחקו סולו.','The team server is not reachable. Make sure it is running (node server/capture-point/server.js) and the address is right, or play SOLO.'),
                    full:t('החדר מלא כרגע (16 טייסים). בחרו חדר אחר, פתחו חדר חדש או שחקו סולו.','That room is full right now (16 pilots). Pick another room, open a new one or play SOLO.'),
                    gone:t('החדר כבר נסגר. בחרו חדר אחר מהרשימה או פתחו חדר חדש.','That room has closed. Pick another room from the list or open a new one.'),
                    rooms:t('בשרת כבר פתוח המספר המרבי של חדרים. הצטרפו לחדר קיים או שחקו סולו.','The server already has the most rooms it allows. Join an open room or play SOLO.'),
                    version:t('גרסת השרת שונה מגרסת הדף. רעננו את הדף או עדכנו את השרת.','The server runs a different version. Reload the page or update the server.'),
                    lost:t('החיבור לשרת הצוות אבד. אפשר להצטרף שוב או לשחק סולו.','The connection to the team server was lost. Join again or play SOLO.'),
                    error:t('שגיאה בחיבור לשרת הצוות. בדקו את הכתובת או שחקו סולו.','Could not connect to the team server. Check the address or play SOLO.'),
                    missing:t('המקום בצוות פג תוקף. הצטרפו מחדש.','Your team slot expired. Join again.')}[this.netStatus] || '';
            },
            clockLeft: function () { return Math.max(0, this.s.length-this.s.clock); },
            clock: function () {
                const t = Math.ceil(this.clockLeft);
                return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
            },
            zoneChips: function () {
                const me = this.me;
                const s = this.s;
                return (this.s.zones || []).map((z, i) => ({id:z.id, owner:z.owner || 'none', contested:z.contested,
                    dormant:s.mode === 'hardpoint' && i !== s.active, next:s.mode === 'hardpoint' && i === s.next && s.warned,
                    progress:Math.min(1,Math.abs(z.progress)),
                    capColor:sides[z.progress > 0 ? 'blue' : z.progress < 0 ? 'red' : z.owner] || sides[''],
                    taking:!!me && CaptureSim.onStation(me,z),
                    title:z.id+' · '+(z.owner==='blue'?this.tr('בידינו','ours'):z.owner==='red'?this.tr('בידי היריב','theirs'):this.tr('ניטרלית','neutral'))}));
            },
            zoneHere: function () {
                const me = this.me;
                if (!me || me.recovery) return null;
                const z = (this.s.zones || []).find(z => CaptureSim.onStation(me,z));
                if (!z) return null;
                const p = Math.abs(z.progress);
                if (z.owner === 'blue' && !z.contested && z.progress >= .999) return {label:this.tr('תחנה ','Station ')+z.id+this.tr(' בידינו',' secured'), progress:1, tone:'blue'};
                if (z.contested) return {label:this.tr('תחנה ','Station ')+z.id+this.tr(' במחלוקת · נטרלו את הרובוטים',' contested · clear the robots'), progress:p, tone:'contest'};
                return {label:(z.progress < 0 && z.owner !== 'red' ? this.tr('היריב כובש את ','Rival capturing ') : this.tr('כובשים את ','Capturing '))+z.id, progress:p,
                    tone:z.progress < 0 ? 'red' : 'blue'};
            },
            mapLabel: function () {
                const z = this.s.zones || [];
                return this.tr('מפה טקטית','Tactical minimap')+' · '+z.map(x => x.id+' '+(x.owner==='blue'?this.tr('שלנו','ours'):x.owner==='red'?this.tr('שלהם','theirs'):this.tr('פנויה','open'))).join(', ');
            },
            lowHealth: function () { return this.me && !this.me.recovery ? Math.max(0,Math.min(.9,(48-this.me.hp)/34)) : 0; },
            spread: function () { return Math.round((this.ads ? 3 : 8)+this.fireFx*8+this.moveFx*(this.ads ? 2 : 7)); },
            // A physical heading strip. Yaw 0 faces -Z, which the compass calls north.
            compass: function () {
                const span = 150, deg = r => ((r*180/Math.PI)%360+360)%360;
                const heading = deg(this.heading);
                const rel = d => ((d-heading)%360+540)%360-180;
                const names = this.en ? {0:'N',90:'E',180:'S',270:'W'} : {0:'צ',90:'מז',180:'ד',270:'מע'};
                const ticks = [];
                for (let d = Math.ceil((heading-span/2)/15)*15; d <= heading+span/2; d += 15) {
                    const k = (d%360+360)%360;
                    ticks.push({deg:d, pos:50+rel(k)/span*100, label:names[k] || (k%45 ? '' : String(k))});
                }
                const marks = [];
                if (this.me) for (const [i, z] of (this.s.zones || []).entries()) {
                    if (this.s.mode === 'hardpoint' && i !== this.s.active) continue;
                    const b = deg(Math.atan2(z.x-this.me.x,this.me.z-z.z));
                    marks.push({letter:z.id, owner:z.owner || 'none', pos:Math.max(2,Math.min(98,50+rel(b)/span*100))});
                }
                return {ticks, marks, heading:String(Math.round(heading)%360).padStart(3,'0')};
            },
            gearMax: function () { return CaptureSim.gear.maxCharges; },
            gearEvery: function () { return CaptureSim.gear.every; },
            // Names, icons and hints of every earnable item (original, robot-war themed).
            gearInfo: function () {
                const t = this.tr.bind(this);
                return {
                    grenade:{icon:'radio_button_checked', name:t('רימון פולס','Pulse grenade'), desc:t('קשת, ניתורים והלם הולוגרפי שמנתק רובוטים','Arcs and bounces, then a holo shock that knocks robots offline'), keyHint:t('החזיקו G וזרקו','hold G, release to throw'), touchHint:t('החזיקו את הכפתור וזרקו','hold the button, release to throw')},
                    flash:{icon:'flare', name:t('הבזק EMP','EMP flash'), desc:t('מסנוור חיישנים ומשתק רובוטים, בלי נזק','Blinds sensors and stalls robots, no damage'), keyHint:t('החזיקו T וזרקו','hold T, release to throw'), touchHint:t('החזיקו את הכפתור וזרקו','hold the button, release to throw')},
                    shield:{icon:'shield', name:t('מגן אור','Light shield'), desc:t('קיר הולוגרפי שעוצר יריות יריב','A holo wall that stops rival bolts'), keyHint:t('X לפריסה','X to deploy'), touchHint:t('לחצו כדי לפרוס','tap to deploy')},
                    storm:{icon:'cyclone', name:t('סערה','Storm'), desc:t('מקלע סיבובי · תוף של 90','Rotary gun · 90-round drum'), keyHint:t('2 או Q לשליפה','2 or Q to draw'), touchHint:t('לחצו כדי לשלוף','tap to draw')},
                    launcher:{icon:'rocket_launch', name:t('משגר מסילה','Rail launcher'), desc:t('ירייה אחת עם הדף רחב','One shot, wide blast'), keyHint:t('2 או Q לשליפה','2 or Q to draw'), touchHint:t('לחצו כדי לשלוף','tap to draw')},
                    sentry:{icon:'precision_manufacturing', name:t('צריח שמירה','Sentry'), desc:t('צריח אוטומטי שיורה ברובוטים','An auto-turret that fires at robots'), keyHint:t('X לפריסה','X to deploy'), touchHint:t('לחצו כדי לפרוס','tap to deploy')},
                    drone:{icon:'radar', name:t('רחפן סריקה','Scan drone'), desc:t('מסמן רובוטים לכל הצוות','Paints robots for the whole team'), keyHint:t('X לשיגור','X to launch'), touchHint:t('לחצו כדי לשגר','tap to launch')}
                };
            },
            armoryRows: function () {
                const me = this.me, G = CaptureSim.gear;
                if (!me) return [];
                const info = this.gearInfo;
                return CaptureSim.armory(this.s, this.pid).map(r => {
                    const it = info[r.kind];
                    const state = {
                        '':it.desc,
                        charges:this.tr('צריך '+r.cost+' מטענים','Needs '+r.cost+' charges'),
                        study:this.tr('צריך '+G.special.study+' תשובות נכונות בקרב ('+(me.answers || 0)+'/'+G.special.study+')','Needs '+G.special.study+' correct answers this match ('+(me.answers || 0)+'/'+G.special.study+')'),
                        combat:this.tr('צריך כיבוש או '+G.special.elims+' נטרולים מאז החזרה לקרב ('+me.lifeElims+'/'+G.special.elims+')','Needs a capture or '+G.special.elims+' shutdowns since your last redeploy ('+me.lifeElims+'/'+G.special.elims+')'),
                        cooldown:this.tr('זמין שוב בעוד '+Math.ceil(r.wait)+' שנ׳','Available again in '+Math.ceil(r.wait)+' s'),
                        held:this.tr('כבר אצלכם','Already carried'),
                        shelter:this.tr('רק במסוף במחסה','Only at a shelter terminal')}[r.block] || it.desc;
                    return Object.assign({}, r, {icon:it.icon, name:it.name, state});
                });
            },
            // Field slots: lethal G, tactical T, support X, special weapon 2.
            gearSlots: function () {
                const me = this.me, now = this.s.time, G = CaptureSim.gear;
                if (!me) return [];
                const info = this.gearInfo;
                const arm = slot => {
                    const left = me.arm[slot]-now, span = slot === 'heavy' || slot === 'support' ? 3 : 1.5;
                    return left > 0 ? Math.min(1, left/span) : 0;
                };
                const sup = me.support, hv = me.heavy;
                return [
                    {slot:'lethal', nade:'grenade', icon:info.grenade.icon, count:me.gear.grenade, have:me.gear.grenade > 0, arm:me.gear.grenade ? arm('lethal') : 0, key:'G',
                        label:info.grenade.name+' · '+me.gear.grenade},
                    {slot:'tactical', nade:'flash', icon:info.flash.icon, count:me.gear.flash, have:me.gear.flash > 0, arm:me.gear.flash ? arm('tactical') : 0, key:'T',
                        label:info.flash.name+' · '+me.gear.flash},
                    {slot:'support', icon:sup ? info[sup].icon : 'add_box', count:0, have:!!sup, arm:sup ? arm('support') : 0, key:'X',
                        label:sup ? info[sup].name+' · '+info[sup][this.touch ? 'touchHint' : 'keyHint'] : this.tr('ציוד פריסה · ריק','Deployable · empty'), act:this.deployGear},
                    {slot:'heavy', icon:hv ? info[hv].icon : 'swap_horiz', count:0, have:!!hv, active:!!me.weapon, arm:hv ? arm('heavy') : 0, key:me.weapon ? '1' : '2',
                        label:hv ? info[hv].name+' · '+(me.weapon ? this.tr('חזרה לרובה','back to rifle') : info[hv][this.touch ? 'touchHint' : 'keyHint']) : this.tr('נשק מיוחד · ריק','Special weapon · empty'), act:this.cycleWeapon}
                ].map(g => Object.assign(g, {max:g.nade ? G.items[g.nade].hold : 1}));
            },
            qualityNames: function () { return this.tr({low:'חסכונית',standard:'רגילה',high:'גבוהה'},{low:'Low',standard:'Standard',high:'High'}); },
            ammoTotal: function () {
                return this.me ? this.me.mag + this.me.reserve : 0;
            },
            // 'out' with nothing left anywhere, 'low' when the last magazine is running down.
            ammoState: function () {
                const me = this.me;
                if (!me || me.recovery) return '';
                const total = me.mag+me.reserve;
                return total===0 ? 'out' : total<=8 ? 'low' : '';
            },
            rank: function () {
                const xp = this.profile.xp || 0;
                const level = Math.floor(Math.sqrt(xp/250))+1, from = 250*(level-1)*(level-1), to = 250*level*level;
                return {level, progress:(xp-from)/Math.max(1,to-from)};
            },
            introLine: function () {
                if (this.s.testStock) return this.tr('מצב בדיקה · צאו מהבונקר כדי לירות. הציוד מוכן לשימוש.','Test mode · Leave the bunker to fire. Your equipment is ready.');
                const lines = this.tr(['הבונקר שלכם בדרום. תחנה A ברציף, B ברחבת מגדל התקשורת, C בחצר הכורים.',
                    'יחידת הברזל יוצאת מההאנגר בצפון. רובוטים לא נכנסים למחסה, אבל גם אתם לא יורים ממנו.',
                    'התחילו בלימוד: E בתוך הבונקר טוען '+this.studyReward+' כדורים לכל תשובה נכונה.'],
                    ['Your bunker is in the south. A is on the quay, B on the comms-tower plaza, C in the reactor yard.',
                    'The Iron Unit deploys from the north hangar. Robots never enter a shelter, but you cannot fire from one either.',
                    'Start by studying: E inside the bunker loads '+this.studyReward+' rounds per correct answer.']);
                return lines[Math.min(lines.length-1, Math.floor((this.introT || 0)/2.2))];
            }
        }
    };
}());
if (typeof module!=='undefined' && module.exports) module.exports=CaptureHud;

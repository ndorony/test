/* Kingdom Siege. A medieval capture game on the KingdomWorld island. The learning
 * engine picks, scores and saves every question; the world only receives the
 * equipment reward after a correct answer. */
function createKingdomSiegeComponent(BaseGameComponent) {
    'use strict';
    if (typeof KingdomWorld === 'undefined' || typeof KingdomView === 'undefined') return null;
    const enableTestStock = false;
    const localTest = enableTestStock && typeof location !== 'undefined' && ['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
    const SLOTS = [
        {path:'M3 4Q19 3 20 20L3 4M3 21L20 4M15 4H20V9M4 17L7 20', he:'חצים', en:'Arrows'},
        {path:'M3 21L16 8M14 9L16 4L22 2L20 8L15 10ZM11 10L14 13', he:'חניתות', en:'Spears'},
        {path:'M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6ZM12 7V16M8 11H16', he:'מגן', en:'Shield'},
        {path:'M5 22V3M5 4Q10 1 14 4T21 4V14Q17 16 13 14T5 14', he:'דגל כיבוש', en:'Banner'},
        {path:'M3 21L16 4L19 6L6 22ZM12 5L17 2L22 6L20 9L16 8Q13 10 13 15Q6 13 5 6Q9 8 12 5Z',he:'גרזן הטלה',en:'Throwing axe'}
    ];
    const weapons=[0,1,4];
    const SPELLS=[
        {key:'frost',he:'כפור',en:'Frost',path:'M12 2V22M3.34 7L20.66 17M3.34 17L20.66 7M9 4L12 7L15 4M9 20L12 17L15 20M4 11L8 10L7 6M17 18L16 14L20 13M4 13L8 14L7 18M17 6L16 10L20 11'},
        {key:'heal',he:'ריפוי',en:'Heal',path:'M9 3H15V9H21V15H15V21H9V15H3V9H9ZM5 5L6 6M19 5L18 6M5 19L6 18M19 19L18 18'},
        {key:'sword',he:'חרב ערפל',en:'Mistblade',path:'M8 13L17 3L22 2L21 7L11 16ZM5 11L13 19M9 15L3 21M2 19L5 22M4 3V9M1 6H7M19 14V20M16 17H22'}
    ];
    // Reuse Capture Point's pointer lock, drag fallback, keyboard and multitouch.
    class SiegeControls extends CaptureControls {
        release(id,ended) {
            const p=this.pointers.get(id), w=this.vm._world;
            // A drawn weapon fires on the falling edge. Do not queue a second
            // tap or interpret a cancelled gesture as a deliberate release.
            if (w && !w.sword && (p?.aiming || p?.kind==='fire' || (p?.kind==='look' && !p.touch))) {
                if (!ended) { w.draw=0; this.tap=0; }
                if (p.aiming && w.draw) p.blocked=true;
            }
            super.release(id,ended);
        }
        key(e) {
            if (e.defaultPrevented || e.altKey || e.metaKey || e.isComposing) return;
            if (e.code==='Escape' && this.vm.wide && !document.fullscreenElement && this.vm.mode==='play') {
                if (!e.repeat) this.vm.toggleScreen();
                return;
            }
            if ((e.code === 'Escape' && ['paused','quiz','map'].includes(this.vm.mode)) ||
                (e.code==='KeyM' && !e.ctrlKey && this.vm.mode==='map')) {
                if (!e.repeat) this.vm.resume();
                return;
            }
            if (this.playing && !e.ctrlKey) {
                if (/^(Digit|Numpad)[5-7]$/.test(e.code)) {
                    if (!e.repeat) this.vm.cast(SPELLS[Number(e.code.slice(-1))-5].key);
                    return;
                }
                if (/^(Digit|Numpad)[12348]$/.test(e.code)) {
                    if (!e.repeat) this.vm.selectSlot(e.code.endsWith("8") ? 4 : Number(e.code.slice(-1))-1);
                    return;
                }
                if (e.code==='KeyM') {
                    if (!e.repeat) this.vm.openMap();
                    return;
                }
                if (e.code === 'KeyE' || e.code === 'KeyP') {
                    if (!e.repeat) e.code === 'KeyE' ? this.vm.study() : this.vm.pause();
                    return;
                }
                if (['KeyG','KeyT','KeyX','KeyF','KeyB','Tab'].includes(e.code)) return;
            }
            super.key(e);
        }
    }

    return Vue.extend({
        extends:BaseGameComponent,
        name:'KingdomSiege',
        template:`
<div class="ks-wrap">
<div class="ks-root" :dir="en ? 'ltr' : 'rtl'" :lang="en ? 'en' : 'he'" :style="palette" :class="{'ks-calm':calm,'ks-wide':wide,'ks-windowed':windowed, 'ks-has-touch':touch, 'ks-match':touch && mode!=='entry'}">
  <canvas ref="scene" @pointerdown="lookDown" @contextmenu.prevent class="ks-canvas" aria-hidden="true"></canvas>
  <div v-if="mode === 'play' || mode === 'quiz' || mode === 'map'" class="ks-hud" :inert="mode === 'quiz' ? '' : null" :class="{'ks-chart-open':mode==='map'}">
    <div v-if="mode==='play' && !hud.down" class="ks-reticle" :class="{'ks-hit':hit,'ks-in-flight':inFlight}" aria-hidden="true"></div>
    <div class="ks-score" role="status" aria-live="polite">
      <span class="ks-blue">{{ hud.blue }}</span>
      <span class="ks-zones"><span v-for="z in hud.zones" :key="z.id" class="ks-zone" :class="'ks-own-'+(z.owner || 'none')">{{ z.id }}</span></span>
      <span class="ks-red">{{ hud.red }}</span>
      <span class="ks-time">{{ hud.clock }}</span>
    </div>
    <div class="ks-chart" :role="mode==='map'?'dialog':null" :aria-modal="mode==='map'?'true':null"
         :aria-label="tr('מפת הממלכה','Map of the realm')">
      <button type="button" class="ks-chart-button" ref="mapClose" :aria-expanded="String(mode==='map')"
              :aria-label="mode==='map'?tr('חזרה לקרב','Back to battle'):tr('הרחבת המפה M','Expand map M')"
              @click="mode==='map'?resume():openMap()">
        <svg class="ks-map" viewBox="-46 -96 92 146" aria-hidden="true">
          <defs>
            <radialGradient id="ks-vellum" cx="45%" cy="47%" r="67%">
              <stop stop-color="#fff1c0"/><stop offset=".73" stop-color="#e9c583"/><stop offset="1" stop-color="#9b5c2b"/>
            </radialGradient>
            <filter id="ks-fibres" x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency=".48 .94" numOctaves="3" seed="17"/>
              <feColorMatrix type="matrix" values="0 0 0 0 .25  0 0 0 0 .11  0 0 0 0 .025  1 0 0 0 -.29"/>
            </filter>
            <radialGradient id="ks-stain">
              <stop stop-color="#8e441b" stop-opacity=".14"/><stop offset=".82" stop-color="#733716" stop-opacity=".32"/>
              <stop offset="1" stop-color="#793309" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="ks-fold">
              <stop stop-color="#542306" stop-opacity="0"/><stop offset=".48" stop-color="#753000" stop-opacity=".25"/>
              <stop offset=".51" stop-color="#fff8d5" stop-opacity=".55"/><stop offset="1" stop-color="#fff8d5" stop-opacity="0"/>
            </linearGradient>
            <pattern id="ks-sea" width="6" height="5" patternUnits="userSpaceOnUse">
              <path d="M0 2Q1.5 1 3 2T6 2" fill="none" stroke="#486560" stroke-width=".55"/>
            </pattern>
          </defs>
          <path id="ks-page" fill="url(#ks-vellum)" stroke="#583416" stroke-width="1.6"
            d="M-44 -93Q-26 -95 -18 -93L-13 -91L-12 -93L22 -94L25 -92L44 -94L43 -65L44 -37L41 -34L44 -33L43 12L44 47L23 46L20 44L19 47L-11 46L-44 48L-43 21L-44 -23L-42 -25L-44 -26Z"/>
          <clipPath id="ks-paper-edge"><use href="#ks-page"/></clipPath>
          <rect x="-41" y="-90" width="82" height="133" fill="none" stroke="#865328" stroke-width=".8"/>
          <path d="M-40 -89H40V42H-40Z" fill="url(#ks-sea)" opacity=".8"/>
          <path d="M-34 -77L-28 -85L-17 -84L-6 -86L4 -83L24 -85L34 -77L36 -62L34 -45L36 -34L35 -18L37 5L34 27L28 39L9 40L-7 37L-22 39L-33 30L-36 13L-35 -9L-37 -36L-34 -57Z"
                fill="url(#ks-vellum)" stroke="#795328" stroke-width=".9"/>
          <g v-if="mode==='map'" clip-path="url(#ks-paper-edge)" pointer-events="none">
            <path stroke="#784315" stroke-width=".23" fill="none" opacity=".58"
              d="M-40 -89H40V42H-40ZM-38 -87H38V40H-38ZM-35 -34H35M-35 9H35M-17 -82V36M17 -82V36" stroke-dasharray=".7 1.3"/>
            <g fill="url(#ks-stain)">
              <ellipse cx="-32" cy="-45" rx="11" ry="9"/><ellipse cx="-24" cy="-37" rx="3" ry="3"/>
              <ellipse cx="30" cy="33" rx="14" ry="10"/><ellipse cx="-7" cy="-87" rx="12" ry="6"/>
            </g>
            <path d="M-33 -65l6 -6 4 5 4 -3 5 6M-30 -67l3 -1 1 2M8 -72l4 -3 3 4 4 -3 4 4" fill="none" stroke="#805528" stroke-width=".45"/>
            <path d="M-31 -29l2 -5 2 5h-1v2h-2v-2zM-26 -32l2 -5 2 5h-1v2h-2v-2zM-21 -29l2 -5 2 5h-1v2h-2v-2zM22 27l2 -5 2 5h-1v2h-2v-2zM17 30l2 -5 2 5h-1v2h-2v-2z" fill="#796538"/>
          </g>
          <path d="M-31 -68l8 -10 6 9 5 -5 5 7M-27 -73l4 -2 3 2M0 -70l8 -9 8 9 5 -4 6 5" fill="none" stroke="#976733" stroke-width=".85"/>
          <path d="M6 33Q5 13 0 3T0 -21L14 -34L17 -51M0 3Q-10 10 -23 3L-23 13M-26 -16L0 -21L25 -17M17 -51L22 -64"
                fill="none" stroke="#b78445" stroke-width="2.6" stroke-dasharray="2.5 1.2"/>
          <g v-for="(b,i) in landmarks" :key="'b'+i" :transform="'translate('+b.x+' '+b.z+')'" stroke="#58361d" stroke-width=".65">
            <circle v-if="b.kind==='tower'" r="2.55" fill="#875730"/>
            <g v-else-if="b.kind==='mill'" fill="#a06735"><circle r="2.6"/><path d="M-4 -4L4 4M-4 4L4 -4" stroke-width="1.3"/></g>
            <rect v-else :x="-b.w/2" :y="-b.d/2" :width="b.w" :height="b.d" :fill="b.kind==='wallWalk'?'#986337':'#cb9657'"/>
          </g>
          <g transform="translate(-23 28)" stroke="#623615" stroke-width=".65">
            <circle r="6" fill="none"/><path fill="#774220" d="M0 -10L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2 -2Z"/>
            <path fill="#ffe6a6" d="M0 -10V0L-2 -2ZM8 0H0L2 -2ZM0 8V0L2 2ZM-8 0H0L-2 2Z"/>
          </g>
          <g v-if="mode==='map'" clip-path="url(#ks-paper-edge)" pointer-events="none">
            <rect x="-46" y="-96" width="92" height="146" filter="url(#ks-fibres)" opacity=".52"/>
            <path fill="url(#ks-fold)" d="M-4 -94H2V48H-4Z"/>
            <path fill="url(#ks-fold)" transform="rotate(90)" d="M-26 -45H-20V45H-26Z"/>
            <text x="-23" y="17" fill="#542609" font-size="4" font-family="Georgia" text-anchor="middle">N</text>
            <path d="M-40 -81v-8h8M32 -89h8v8M40 34v8h-8M-32 42h-8v-8" fill="none" stroke="#603612" stroke-width="1.25"/>
          </g>
          <g v-for="z in hud.zones" :key="z.id" :transform="'translate('+z.x+' '+z.z+')'">
            <path d="M-7 -7H7V1Q7 6 0 9Q-7 6 -7 1Z" :fill="z.owner==='blue'?'#174988':z.owner==='red'?'#9a2820':'#54371e'" stroke="#ffdc81" stroke-width="1.2"/>
            <text text-anchor="middle" y="4" fill="#fff8db" font-family="Georgia,serif" font-weight="bold" font-size="11">{{z.id}}</text>
          </g>
          <g v-for="u in chartUnits" :key="'unit'+u.id" class="ks-unit" :class="u.enemy?'ks-foe':'ks-ally'"
             :transform="'translate('+u.x+' '+u.z+') scale('+(mode==='map'?1:1.55)+')'" stroke="#fff2bf" stroke-width=".64">
            <line v-if="u.dx || u.dz" :x2="u.dx" :y2="u.dz" stroke="#492618" stroke-width=".5"/>
            <path v-if="u.enemy" fill="#b21216" d="M0 -3.1L2.75 0L0 3.1L-2.75 0Z"/>
            <circle v-else r="2.35" fill="#0756ac"/>
          </g>
          <g class="ks-bearing" :transform="'translate('+hud.x+' '+hud.z+') rotate('+hud.yaw+') scale('+(mode==='map'?1:1.48)+')'">
            <path d="M0 0L-6 -11Q0 -14 6 -11Z" fill="#ffd029" opacity=".46"/>
            <path d="M0 -6L3.5 3.7L0 2L-3.5 3.7Z" fill="#ffda32" stroke="#301403" stroke-width="1.05" stroke-linejoin="round"/>
          </g>
          <path d="M-42 -93H43M-43 47H43" stroke="#6a3c18" stroke-width="3"/>
          <path d="M-41 -93H42M-42 47H42" stroke="#ffdb88" stroke-width=".8"/>
        </svg>
        <span v-if="mode==='map'" class="ks-map-key">
          <b><i class="ks-you-mark"></i>{{tr('אתם','You')}}</b>
          <b><i class="ks-ally-mark"></i>{{tr('בני ברית','Allies')}}</b>
          <b><i class="ks-foe-mark"></i>{{tr('יריבים','Enemies')}}</b>
          <strong>{{tr('חזרה לקרב','Back to battle')}}</strong>
        </span>
      </button>
    </div>
    <div v-if="hud.shield || hud.flags.length" class="ks-effects">
      <span v-if="hud.shield" class="ks-protected">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path :d="slots[2].path"/></svg>
        {{tr('מוגנים','Protected')}} <bdi dir="ltr">{{hud.shield}}s</bdi>
      </span>
      <span v-for="flag in hud.flags" :key="flag.id" :class="{'ks-besieged':flag.hp<3}" dir="ltr">
        ⚑ {{flag.id}} <b>{{'◆'.repeat(flag.hp)+'◇'.repeat(3-flag.hp)}}</b> {{flag.left}}s
      </span>
    </div>
    <div v-if="!touch" class="ks-stats">
      <span><i class="material-icons" aria-hidden="true">favorite</i>{{ hud.hp }}</span>
      <span><i class="material-icons" aria-hidden="true">star</i>{{ renown }}</span>
      <span v-if="hud.down" class="ks-down">{{ tr('מתאוששים…', 'Recovering…') }}</span>
    </div>
    <div v-if="!touch" class="ks-slots" role="group" :aria-label="tr('ציוד', 'Equipment')">
      <button v-for="(k, i) in slots" :key="i" type="button" class="ks-slot" :title="i===3 ? tr('נעצו דגל בעמדה כחייל נוסף ל־22 שניות','Plant inside a station to add one soldier for 22 seconds') : null" :class="{'ks-on':i === hud.slot && !hud.sword}"
              :disabled="(i===2 || i===3) && !hud.stock[i]" :aria-pressed="String(i === hud.slot && !hud.sword)" @click="selectSlot(i)">
        <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path :d="k.path"/></svg><span class="ks-key">{{ i===4 ? 8 : i+1 }}</span><span class="ks-label">{{ tr(k.he, k.en) }}</span><b>{{hud.stock[i]}}</b>
      </button>
    </div>
    <div v-if="hud.zone && !notice" class="ks-capture" :class="{'ks-boost':hud.zone.boost}">
      {{ hud.zone.id }} · {{ hud.zone.contested ? tr('יש אויב במעגל · הכיבוש נעצר','Enemy in circle · Capture paused') : hud.zone.owner==='blue' ? tr('בשליטתנו','Secured') : hud.zone.owner==='red' ? tr('נטרול עמדת אויב','Neutralising') : tr('כיבוש','Capturing') }}
      <bdi v-if="hud.zone.boost" dir="ltr">⚑ +1</bdi>
      <progress max="1" :value="hud.zone.value"></progress>
    </div>
    <div class="ks-magic" role="group" :aria-label="tr('קסמים','Spells')">
      <span><b>✦ {{hud.magic}}</b> {{tr('קסם','Magic')}}</span>
      <button v-for="(spell,i) in spells" :key="spell.key" type="button" :class="'ks-'+spell.key"
              :aria-label="tr(spell.he,spell.en)" :title="tr(spell.he,spell.en)"
              :disabled="hud.down || (i===2 ? hud.sword || !(hud.strikes || hud.magic) : !hud.magic)"
              @click="cast(spell.key)">
        <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path :d="spell.path"/></svg>
        <small v-if="!touch">{{i+5}}</small><span>{{i===2 && (hud.sword || hud.strikes) ? hud.strikes+'/10' : tr(spell.he,spell.en)}}</span>
      </button>
    </div>
    <div class="ks-actions">
      <button type="button" class="ks-btn ks-study" :aria-label="tr('למידה','Study')" @click="study"><i class="material-icons" aria-hidden="true">history_edu</i><span class="ks-label">{{ tr('למידה E', 'Study E') }}</span></button>
      <button v-if="hud.slot===0 && !hud.sword" type="button" class="ks-btn ks-sights"
              :aria-pressed="String(ads)" :aria-label="tr('כוונת קשת','Bow sights')" :title="tr('כוונת קשת Z','Bow sights Z')"
              @pointerdown.prevent="sightDown" @click="!$event.detail && toggleSights()">
        <i class="material-icons" aria-hidden="true">center_focus_strong</i><span class="ks-label">{{tr('כוונת Z','Aim Z')}}</span>
      </button>
      <button type="button" class="ks-btn ks-screen" @click="toggleScreen" :title="screenLabel" :aria-label="screenLabel">
        <i class="material-icons" aria-hidden="true">{{wide?'fullscreen_exit':'fullscreen'}}</i>
      </button>
      <button type="button" class="ks-btn" @click="pause"><i class="material-icons" aria-hidden="true">pause</i><span class="ks-sr">{{ tr('השהיה', 'Pause') }}</span></button>
    </div>
    <div v-if="mode==='play' && !hud.down && (!hud.zone || notice)" class="ks-notice" role="status">{{ notice || hint }}</div>
    <progress v-if="draw" class="ks-draw" max="1" :value="draw" :aria-label="tr('מתיחה','Draw')"></progress>
    <battle-touch v-if="touch && mode==='play'" :en="en" :hp="hud.hp" :armor="hud.armor" :ammo="hud.sword ? hud.strikes+'/10' : hud.ammo"
        :items="touchSlots" :selected="hud.slot" :blocked="hud.down" @move="stickDown" @fire="fireDown"
        @quick="cycleWeapon" @choose="selectSlot" @reload="study"></battle-touch>
    <span v-if="touch && hud.down" class="ks-notice">{{tr('מתאוששים','Recovering')}}</span>
  </div>

  <div v-if="mode === 'entry'" class="ks-panel ks-entry" role="dialog" aria-modal="true" aria-labelledby="ks-title">
    <svg viewBox="0 0 120 36" aria-hidden="true" class="ks-crest"><path fill="currentColor" d="M1 20L36 19 42 20 36 21ZM119 20L84 19 78 20 84 21ZM42 9L53 17 60 3 67 17 78 9 73 26H47ZM47 29H73V32H47Z"/></svg>
    <h2 id="ks-title" tabindex="-1" ref="entryHeading">{{ tr('המצור על הממלכה', 'Kingdom Siege') }}</h2>
    <p>{{ objective }}</p>
    <p class="ks-help">{{ fullStock ? tr('גוף ראשון · בדיקה עם 99 חצים, חניתות, גרזנים, מגנים, דגלים וטעינות קסם.', 'First person · Test with 99 arrows, spears, axes, shields, banners and magic charges.') : tr('הקרב בגוף ראשון. מתחילים בלי תחמושת. כל תשובה נכונה מעניקה חץ אחד. כל 8 תשובות מעניקות חנית, כל 10 טעינת קסם וכל 16 גרזן הטלה.', 'First person. Start empty. Earn one arrow per correct answer, a spear every 8, magic every 10 and a throwing axe every 16.') }}<br>
      {{ touch ? tr('לחצו על הספר ללמידה · לחצו על כוונת למתיחה תוך הליכה · החזיקו ירי ושחררו · הקישו על הנשק להחלפה','Book to study · Tap sights to draw while walking · Hold fire and release · Tap weapon to switch') : tr('E ללמידה · תנועה WASD · כיוון בעכבר או בחצים · החזיקו לחיצה או J למתיחה ושחררו לירי · Z לכוונת · 1 קשת · 2 חנית · 8 גרזן', 'E to study · WASD to move · Mouse or arrows to aim · Hold click or J to draw, release to fire · Z sights · 1 bow · 2 spear · 8 axe') }}</p>
    <fieldset class="ks-choice">
      <legend>{{ tr('מצב', 'Mode') }}</legend>
      <label><input type="radio" value="domination" v-model="matchType"> {{ tr('כיבוש', 'Conquest') }}</label>
      <label><input type="radio" value="defense" v-model="matchType"> {{ tr('הגנה בגלים', 'Wave defence') }}</label>
      <label v-if="localTest"><input type="checkbox" v-model="fullStock"> {{ tr('מלאי בדיקה', 'Test stock') }}</label>
    </fieldset>
    <div class="ks-row">
      <button type="button" class="ks-btn ks-primary" @click="start">{{ tr('לקרב!', 'To battle!') }}</button>
      <button type="button" class="ks-btn" @click="toggleLanguage">{{ en ? 'עברית' : 'English' }}</button>
    </div>
  </div>

  <section v-if="mode==='lesson'" class="ks-panel ks-scroll ks-lesson" role="dialog" aria-modal="true" aria-labelledby="ks-l">
    <h2 id="ks-l" ref="lessonHeading" tabindex="-1">{{tr('מגילת הלימוד','The study scroll')}}</h2>
    <p>{{tr('חומר חדש · עברו על הזוגות לפני התרגול','New material · Review the pairs before you practise')}}</p>
    <div v-for="row in lesson" :key="row.index" class="ks-pair">
      <bdi dir="auto" v-html="row.question"></bdi><span aria-hidden="true">✦</span><bdi dir="auto" v-html="row.result"></bdi>
    </div>
    <button type="button" class="ks-btn ks-primary" @click="nextLesson">{{tr('ממשיכים','Continue')}}</button>
  </section>

  <div v-if="mode === 'quiz' && quiz" class="ks-panel ks-scroll" role="dialog" aria-modal="true" aria-labelledby="ks-q">
    <div class="ks-lesson-title">{{tr('תרגול','Practice')}} <bdi dir="ltr">{{progress.progress}} / {{progress.total}}</bdi></div>
    <p class="ks-rewards">{{ tr('חץ אחד לכל תשובה נכונה. תשובות עד לתגמול הבא','One arrow per correct answer. Answers until the next reward') }}</p>
    <div class="ks-next"><span v-for="r in rewards" :key="r.name">{{r.name}} <b>{{r.left}}</b></span></div>
    <p class="ks-spell-help">{{tr('טעינה אחת לבחירה בין מעגל כפור ל־5 שניות, ריפוי 45 נקודות לקבוצה או חרב ערפל ל־10 מכות.', 'Spend one charge to create a 5s frost circle, heal the team by 45 HP or wield the Mistblade for 10 swings.')}}</p>
    <h2 id="ks-q" tabindex="-1" ref="questionHeading" v-html="quiz.question"></h2>
    <div class="ks-options">
      <button v-for="(o, i) in quiz.options" :key="i" type="button" class="ks-btn ks-option"
              :class="{'ks-right':feedback && o === quiz.result, 'ks-wrong':feedback === 'wrong' && i === picked}"
              :disabled="!!feedback" @click="answer(i)" v-html="o"></button>
    </div>
    <p class="ks-feedback" role="status" aria-live="assertive">{{ feedback === 'correct' ? (done ? tr('השלמתם את השלב!','Stage complete!')+' · ' : '')+earned : feedback === 'wrong' ? tr('לא הפעם, נסו שוב', 'Not this time, try again') : '' }}</p>
    <button type="button" class="ks-btn" @click="resume">{{ tr('חזרה לקרב', 'Back to battle') }} · {{hud.stock[0]}} {{hud.stock[0]===1 ? tr('חץ','arrow') : tr('חצים','arrows')}} · {{hud.stock[1]}} {{hud.stock[1]===1 ? tr('חנית','spear') : tr('חניתות','spears')}} · {{hud.stock[4]}} {{tr('גרזנים','axes')}} · ✦ {{hud.magic}}</button>
  </div>

  <div v-if="mode === 'paused'" class="ks-panel" role="dialog" aria-modal="true" aria-labelledby="ks-p">
    <h2 id="ks-p" tabindex="-1" ref="pauseHeading">{{ tr('הפסקה', 'Paused') }}</h2>
    <label class="ks-check"><input type="checkbox" v-model="sound"> {{ tr('צלילים','Sound') }}</label>
    <label class="ks-check"><input type="checkbox" v-model="calm"> {{ tr('תנועה מופחתת', 'Reduced motion') }}</label>
    <div class="ks-row">
      <button type="button" class="ks-btn ks-primary" @click="resume">{{ tr('המשך', 'Continue') }}</button>
      <button type="button" class="ks-btn" @click="toEntry">{{ tr('קרב חדש', 'New battle') }}</button>
      <button type="button" class="ks-btn ks-exit" @click="exit">{{tr('סיום ויציאה','Finish and exit')}}</button>
    </div>
  </div>

  <div v-if="mode === 'over'" class="ks-panel" role="dialog" aria-modal="true" aria-labelledby="ks-o">
    <h2 id="ks-o" tabindex="-1" ref="overHeading">{{ outcome }}</h2>
    <p>{{ hud.blue }} : {{ hud.red }} · {{ tr('תהילה', 'Renown') }} {{ renown }}</p>
    <div class="ks-row">
      <button type="button" class="ks-btn ks-primary" @click="start">{{ tr('שוב!', 'Again!') }}</button>
      <button type="button" class="ks-btn ks-exit" @click="exit">{{tr('סיום','Finish')}}</button>
    </div>
  </div>
</div>
  <progress-bar :title="'שלב נוכחי'" :progress="progress" :theme="theme"></progress-bar>
</div>`,
        data() {
            const prefs = getLocalStorage('kingdomPreferences', {}) || {};
            const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
            return {
                sound:prefs.sound !== false, draw:0, mode:'entry', en:prefs.en === true, calm:prefs.calm === true || reduce,
                matchType:prefs.matchType === 'defense' ? 'defense' : 'domination',
                touch:typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches,
                wide:false,windowed:false,done:false,lesson:[],landmarks:[],localTest,fullStock:localTest,
                slots:SLOTS, spells:SPELLS, quiz:null, feedback:'', picked:-1, notice:'', renown:0,
                ads:false, hit:false, inFlight:false,
                hud:{units:[],flags:[],blue:0, red:0, zones:[], clock:'', magic:0, sword:false, strikes:0, hp:100, ammo:'', slot:0, stock:[0,0,0,0,0], down:false}
            };
        },
        computed: {
            screenLabel() {
                return this.wide ? this.tr('יציאה ממסך מלא','Exit full screen') : this.tr('מסך מלא','Full screen');
            },
            chartUnits() {
                const {x,z,units}=this.hud;
                if (this.mode!=='map') return units;
                // Keep the bearing at its exact position. Offset overlapping
                // markers only on the paused map and draw a leader back to each.
                const placed=[];
                for(const unit of units) {
                    let px=unit.x,pz=unit.z;
                    for(let i=0;i<96;i++) {
                        if (Math.hypot(px-x,pz-z)>7 && Math.abs(px)<38 && pz>-87 && pz<39 &&
                            placed.every(other=>Math.hypot(px-other.x,pz-other.z)>5.6)) break;
                        const radius=3+1.9*Math.floor(i/12), angle=i*Math.PI/6;
                        px=unit.x+radius*Math.cos(angle);
                        pz=unit.z+radius*Math.sin(angle);
                    }
                    placed.push({...unit,x:px,z:pz,dx:unit.x-px,dz:unit.z-pz});
                }
                return placed;
            },
            rewards() {
                return Object.entries(KingdomWorld.intervals).map(([key,interval],i)=>({
                    name:this.tr(['קסם','חנית','מגן','דגל','גרזן'][i],['Magic','Spear','Shield','Banner','Axe'][i]),
                    left:interval-this.renown%interval,interval
                }));
            },
            earned() {
                return [this.tr('חץ אחד','One arrow'),...this.rewards.filter(r=>r.left===r.interval).map(r=>r.name)].join(' + ');
            },
            objective() {
                return this.matchType==='defense'
                    ? this.tr('הגנו על הדגלים הכחולים במשך 5 גלים.','Defend the blue flags for 5 waves.')
                    : this.tr('עמדו במעגלי הדגלים עד שיהפכו לכחולים. החזיקו בהם כדי להגיע ל־100 נקודות.','Stand in flag circles until they turn blue. Hold them to reach 100 points.');
            },
            hint() {
                if (this.hud.safe) return this.tr('צאו מהמחסה כדי לירות','Leave shelter to shoot');
                if (this.hud.sword) return this.hud.strikes
                    ? this.tr('מכות שנותרו בחרב הערפל','Mistblade swings left')+' · '+this.hud.strikes
                    : this.tr('חרב הערפל מתפוגגת','Mistblade fading');
                if (!this.hud.ammo) {
                    if (weapons.some(i=>this.hud.stock[i])) return this.touch ? this.tr('הקישו על הנשק להחלפה','Tap weapon to switch') : this.tr('החליפו נשק עם Q','Press Q to switch');
                    return this.touch ? this.tr('לחצו על הספר לקבלת תחמושת','Tap the book to earn ammo') : this.tr('לחצו E כדי להרוויח חצים וחניתות','Press E to earn arrows and spears');
                }
                if (this.draw===1 && this.hud.slot===4) return this.tr('שחררו להטלת הגרזן','Release to throw the axe');
                if (this.draw===1 && this.ads && !this._world.triggered) return this.tr('הקשת מתוחה · לחצו לירי','Bow drawn · Press fire');
                if (this.draw===1) return this.tr('שחררו לירי','Release to fire');
                if (this.hud.flags.length) return this.tr('כל דגל נחשב לחייל בעמדה שלו · שלוש פגיעות יפילו אותו','Each banner counts as one soldier at its station · Three hits bring it down');
                return this.objective;
            },
            touchSlots() {
                return this.slots.map((slot,i) => ({path:slot.path, label:this.tr(slot.he,slot.en), count:String(this.hud.stock[i]), have:weapons.includes(i) || !!this.hud.stock[i]}));
            },
            palette() {
                const c = (this.theme && this.theme.colors) || {};
                // Theme adapter: the accent comes from the active theme; its ink is picked
                // for contrast so bright palettes (unicorn, code, space) stay readable.
                const accent = /^#[0-9a-f]{6}$/i.test(c.primary || '') ? c.primary : '#7a4a1e';
                const lin = v => { v /= 255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); };
                const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(accent.slice(i, i+2), 16)));
                const lum = .2126*r+.7152*g+.0722*b;
                return {'--ks-accent':accent, '--ks-on-accent':1.05/(lum+.05) >= 4.5 ? '#ffffff' : '#1b1410'};
            },
            outcome() {
                // The world is kept out of Vue's observer; mode changes when a battle ends.
                const w = this.mode === 'over' && this._world && this._world.s.winner;
                return w === 'blue' ? this.tr('הממלכה ניצחה!', 'The kingdom wins!')
                    : w === 'red' ? this.tr('הפעם הפולשים גברו', 'The raiders won this time') : this.tr('תיקו', 'A draw');
            }
        },
        watch: {
            mode(next) {
                if (next !== 'play') {
                    this._controls?.reset();
                    if (this._world) this._world.draw=0;
                    this.draw=0;
                    this.ads=false;
                }
                if (next === 'entry') { this.wide=false; this.windowed=false; this._controls?.leaveScreen(); }
            },
            calm() { this.savePrefs(); },
            sound() { this.savePrefs(); },

            matchType() { this.savePrefs(); }
        },
        methods: {
            // BaseGameComponent.created calls create(); the battle starts from the entry screen.
            create() {},
            tr(he, en) { return this.en ? en : he; },
            savePrefs() {
                setLocalStorage('kingdomPreferences', {sound:this.sound, en:this.en, calm:this.calm, matchType:this.matchType});
            },
            toggleLanguage() { this.en = !this.en; this.savePrefs(); },
            focus(ref) {
                this.$nextTick(() => { if (!this._disposed && this.$refs[ref]) this.$refs[ref].focus({preventScroll:true}); });
            },
            // Short plucked notes, footsteps and bells share one game-owned context.
            cue(hz,duration,volume,end,type='sine') {
                const ctx=this._audio;
                if (!this.sound || !ctx || ctx.state !== 'running') return;
                const at=ctx.currentTime, osc=ctx.createOscillator(), gain=ctx.createGain();
                osc.type=type;
                osc.frequency.setValueAtTime(hz,at);
                osc.frequency.exponentialRampToValueAtTime(end||hz,at+duration);
                gain.gain.setValueAtTime(0,at);
                gain.gain.linearRampToValueAtTime(volume,at+.006);
                gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
                osc.connect(gain); gain.connect(ctx.destination);
                osc.start(at); osc.stop(at+duration);
            },
            // BaseGameComponent owns progression and selects the eventual destination.
            deferLearningExit(route) {
                if (!this.done) this._destination=route;
                this.done=true;
            },
            exit() {
                if (!this._disposed) this.$router.push(this._destination || '/app/'+this.currentAppId);
            },
            presentNewItems() {
                const a=this.currentApp, list=getDataList(a.listName);
                const pending=getLocalStorage(this.currentAppId+'_new_items',[]);
                this.lesson=pending.map(index=>{
                    const item=list[index], field={...item[a.questionIndex]};
                    if (a.questionType) field.type=a.questionType;
                    return {index,question:render(field),result:render(item[a.resultIndex])};
                });
                if (this.mode!=='lesson') this._lessonFrom=this.mode;
                this.mode='lesson';
                this.focus('lessonHeading');
            },
            nextLesson() {
                if (this._disposed || this.mode!=='lesson') return;
                const key=this.currentAppId+'_new_items';
                const seen=new Set(this.lesson.map(row=>row.index));
                setLocalStorage(key,getLocalStorage(key,[]).filter(i=>!seen.has(i)));
                this.lesson=[];
                if (!this.reloadProgress()) return;
                if (this._lessonFrom==='entry' || this._lessonFrom==='over') this.toEntry();
                else this.ask();
            },
            openMap() {
                if (this.mode!=='play') return;
                this.refreshHud();
                this.mode='map';
                this.focus('mapClose');
            },
            syncScreen() {
                this.wide=document.fullscreenElement===this.$refs.scene.parentElement;
                this.windowed=!this.wide;
            },
            async toggleScreen() {
                const root=this.$refs.scene.parentElement;
                if (this.wide) {
                    if (document.fullscreenElement===root) this._controls.leaveScreen();
                    this.wide=false;
                    this.windowed=true;
                    return;
                }
                this.windowed=false;
                this.wide=true; // CSS fallback when the browser denies native fullscreen.
                if (this.touch) return this._controls.enterScreen();
                if (root.requestFullscreen && !document.fullscreenElement) {
                    this._controls.screenRoot=root;
                    try { await root.requestFullscreen(); }
                    catch (_) { this._controls.screenRoot=null; }
                }
            },
            start() {
                if (this._disposed) return;
                if (!this.done && !this.reloadProgress()) return;
                if (!this.wide) this.toggleScreen();
                this._world = KingdomWorld.create(this.matchType, 'easy', localTest && this.fullStock);
                if (!this._audio && window.AudioContext) {
                    try { this._audio=new AudioContext(); } catch (_) { /* silent play */ }
                }
                this._audio?.resume().catch(()=>{});
                this._owners='';
                this._stride=0;
                this._controls.yaw = this._controls.pitch = 0;
                this.hit = this.inFlight = false;
                this.notice='';
                this.draw=this._impact=this._hitUntil=0;
                this.renown = 0;
                this.quiz = null;
                this.mode = 'play';
                this.refreshHud();
            },
            toEntry() { this.mode = 'entry'; this.focus('entryHeading'); },
            pause() { if (this.mode === 'play') { this.mode = 'paused'; this.focus('pauseHeading'); } },
            resume() {
                clearTimeout(this._feedbackTimer);
                if (!this._world) { this.toEntry(); return; }
                this.quiz = null; this.feedback = '';
                this.mode = this._world.s.phase === 'over' ? 'over' : 'play';
            },
            cast(kind) {
                const w=this._world;
                if (!w || this.mode!=='play' || w.p.recovery) return;
                if (!w.magic && !(kind==='sword' && w.strikes)) return this.say(this.tr('ענו על שאלות כדי לצבור קסם','Answer questions for magic'));
                const count=w.cast(kind);
                if (!count) {
                    if (kind==='sword') return;
                    return this.say(this.tr('הקבוצה בבריאות מלאה','Team at full health'));
                }
                this.refreshHud();
                if (kind==='sword') {
                    this.cue(130,1.2,.085,780,'triangle');
                    this.cue(391,1.5,.05,784);
                    this.say(this.tr('חרב הערפל מתגבשת…','Mistblade forming…'),1150);
                } else if (kind==='frost') {
                    this.cue(1180,.65,.065,280,'triangle');
                    this.say(this.tr('מעגל כפור ל־5 שניות · אויבים שנכנסים קופאים','Frost circle · Freezes enemies entering for 5 seconds'));
                } else {
                    for (const hz of [392,494,587]) this.cue(hz,1,.045,hz*1.5);
                    this.say(this.tr('בריאות הקבוצה שוקמה','Team healed'));
                }
            },
            selectSlot(i) {
                const w = this._world;
                if (!w || this.mode !== 'play') return;
                if (w.sword && weapons.includes(i)) this.notice='';
                const zone=i===3 && w.s.zones.find(z=>w.sim.onStation(w.p,z));
                if(i===3 && !zone) return this.say(this.tr('כדי לנעוץ דגל היכנסו למעגל של עמדה','Enter a station circle to plant a banner'));
                if(zone?.standard?.hp && zone.standard.until>w.s.time)
                    return this.say(this.tr('כבר יש דגל בעמדה הזאת','This station already has a banner'));
                if (!w.select(i)) this.say(this.tr('ענו על עוד שאלות לקבלת ציוד','Answer more questions to earn gear'));
                else if (i === 2) this.say(this.tr('המגן חוסם נזק ל־12 שניות','Shield blocks damage for 12 seconds'));
                else if (i === 3) this.say(this.tr('הדגל נחשב לחייל נוסף בעמדה ','Banner adds one soldier at ')+zone.id+
                    this.tr(' · שלוש פגיעות יפילו אותו',' · Three hits bring it down'));
                this.refreshHud();
            },
            say(text,duration=2200) {
                this.notice = text;
                clearTimeout(this._noticeTimer);
                this._noticeTimer = setTimeout(() => { if (!this._disposed) this.notice = ''; }, duration);
            },
            study() {
                if (this._disposed || this.mode !== 'play') return;
                if (this.done) {
                    if (typeof resolveAdventureApp==='function' && resolveAdventureApp(this.currentAppId)) {
                        this.say(this.tr('הלימוד הושלם · המשיכו בקרב','Lesson complete · Keep playing'));
                        return;
                    }
                    // Only an explicit study request can begin another legacy stage.
                    this.done=false;
                    this._destination=null;
                }
                this.notice='';
                this.ask();
            },
            ask() {
                const a = this.currentApp;
                const item = generateFromList(a.listName, a.questionIndex, a.resultIndex, this.currentAppId,
                    getSetItems(a), a.questionType);
                if (!this.reloadProgress()) {
                    if (this.done) this.finishLesson();
                    return;
                }
                this.quiz = {...item, options:this.shuffle(item.options.slice())};
                this.feedback = ''; this.picked = -1;
                this.mode = 'quiz';
                if (item.action) item.action();
                this.focus('questionHeading');
            },
            finishLesson() {
                this.resume();
                this.say(this.tr('השלמתם את השלב! הקרב ממשיך','Stage complete! The battle continues'),3200);
            },
            answer(index) {
                const q = this.quiz;
                if (this._disposed || this.mode !== 'quiz' || this.done || this.feedback || !q ||
                    !Number.isInteger(index) || index < 0 || index >= q.options.length) return;
                const correct = q.options[index] === q.result;
                this.feedback = correct ? 'correct' : 'wrong';
                this.picked = index;
                if (correct) {
                    this.score += 1;
                    updateWeightForKey(this.currentAppId, q.questionIndex, -1);
                } else {
                    this.score = Math.max(0, this.score-1);
                    updateWeightForKey(this.currentAppId, q.questionIndex, 1);
                }
                this.saveScore();
                if (correct && this._world) {
                    this._world.reward();
                    this.renown = this._world.renown;
                    this.refreshHud();
                }
                if (!this.reloadProgress() && !this.done) return;
                this._feedbackTimer = setTimeout(() => {
                    if (this._disposed || this.mode !== 'quiz' || this.quiz !== q) return;
                    if (this.done) this.finishLesson();
                    else if (correct) this.ask();
                    else { this.feedback=''; this.picked=-1; this.focus('questionHeading'); }
                }, correct ? 800 : 1500);
            },
            refreshHud() {
                const w = this._world;
                if (!w) return;
                const {s, p} = w, left = Math.max(0, s.length-s.clock);
                const zone = !p.recovery && s.zones.find(z=>w.sim.onStation(p,z));
                const flags=s.zones.filter(z=>z.standard?.hp && z.standard.until>s.time)
                    .map(z=>({id:z.id,hp:z.standard.hp,left:Math.ceil(z.standard.until-s.time)}));
                this.hud = {
                    magic:w.magic,sword:!!w.sword,strikes:w.strikes,
                    zone:zone && {id:zone.id, contested:zone.contested,owner:zone.owner,
                        boost:flags.some(f=>f.id===zone.id),
                        value:zone.owner==='red' ? 1+zone.progress : Math.max(0,zone.progress)},
                    yaw:p.yaw*180/Math.PI,
                    units:s.bots.filter(b=>!b.down && !(b.recovery>0)).map(b=>({
                        id:b.id,x:b.x,z:b.z,enemy:b.team!==p.team
                    })),
                    blue:Math.floor(s.score.blue), red:Math.floor(s.score.red),
                    x:p.x,z:p.z,zones:s.zones.map(z => ({id:z.id, owner:z.owner,x:z.x,z:z.z})),
                    clock:Math.floor(left/60)+':'+String(Math.floor(left % 60)).padStart(2, '0'),
                    hp:Math.max(0,Math.round(p.hp)), armor:p.armor, ammo:p.mag, stock:w.stock.slice(), slot:w.slot, safe:w.sim.sheltered(s,p), shield:Math.ceil(p.shield), flags, down:p.recovery > 0
                };
            },
            cycleWeapon() {
                const w=this._world, pos=weapons.indexOf(w.slot);
                const order=weapons.slice(pos+1).concat(weapons.slice(0,pos+1));
                this.selectSlot(order.find(i=>w.stock[i]) ?? order[0]);
            },
            // Shared controls dispatch these key releases even outside a match.
            throwRelease() {},
            toggleSights() {
                this._controls.toggleAds();
                this.ads=this._controls.ads;
            },
            sightDown(e) {
                if (e.button===0) this.toggleSights();
            },
            lookDown(e) { this._controls.lookDown(e); },
            stickDown(e) { this._controls.stickDown(e); },
            fireDown(e) { this._controls.fireDown(e); },
            input(dt) {
                const c = this._controls, w = this._world;
                if (w.slot || w.sword || w.p.recovery) c.ads=false;
                this.ads=c.ads;
                const input=c.input(dt);
                if (input.aimHeld && !w.sword) input.fire=true;
                // A short press still draws after release, until the projectile leaves the hand.
                if (w.draw || (w.flight && w.s.time<w.flight.start+w.flight.release)) input.sprint=false;
                return {...input, ads:this.ads, touch:this.touch};
            },
            frame(now) {
                if (this._disposed) return;
                this._raf = requestAnimationFrame(this.frame);
                const dt = Math.min(.1, (now-(this._last || now))/1000);
                this._last = now;
                const w = this._world, canvas = this.$refs.scene;
                if (!w || !canvas || document.hidden) return;
                if (this.mode === 'play') {
                    const {hits, shots, hp} = w.p;
                    const wielding=!!w.sword;
                    const lost=w.lostFlag;
                    w.step(dt, this.input(dt));
                    if(w.lostFlag!==lost){
                        this.say(this.tr('האויב הפיל את הדגל בעמדה ','Enemy destroyed the banner at ')+w.lostFlag.id);
                        this.cue(195,.35,.08,55);
                        this.refreshHud();
                    }
                    if (wielding && !w.sword) this.refreshHud();
                    this.draw=w.draw;
                    this.inFlight=!!w.flight && w.s.time<w.flight.arrival+.16;
                    if (w.p.shots>shots) {
                        this.refreshHud();
                        if (w.sword) this.cue(680,.24,.075,85,'triangle');
                        else this.cue(w.slot?330:210,.18,.1,w.slot?85:62,'triangle');
                    }
                    if (w.p.hits>hits) {
                        const q=w.flight;
                        this._impact=!w.sword && q ? q.arrival : w.s.time;
                    }
                    if (this._impact && w.s.time>=this._impact) {
                        this._impact=0;
                        this._hitUntil=now+170;
                        this.cue(960,.14,.06,540);
                    }
                    if (w.p.hp<hp) this.cue(125,.2,.12,38);
                    if (w.p.ground && (this._stride+=dt*Math.hypot(w.p.vx,w.p.vz))>2.45) {
                        this._stride=0; this.cue(106,.095,.048,45,'triangle');
                    }
                    const owned=w.s.zones.filter(z=>z.owner==='blue').map(z=>z.id).join('');
                    if (owned.length>this._owners.length) {
                        for (const hz of [523,784,1046]) this.cue(hz,1.15,.058);
                    }
                    this._owners=owned;
                    this.hit = now < this._hitUntil;
                    this._hudT = (this._hudT || 0)+dt;
                    if (this._hudT > .2) { this._hudT = 0; this.refreshHud(); }
                    if (w.s.phase === 'over') { this.refreshHud(); this.mode = 'over'; this.focus('overHeading'); }
                }
                const W = canvas.clientWidth, H = canvas.clientHeight;
                if (!W || !H) return;
                const stamp = [this.mode,W,H,this.calm].join('/');
                if (this.mode !== 'play' && stamp === this._stamp) return;
                this._stamp = stamp;
                if (!this._view) this._view = KingdomView.create(canvas,w.sim.map,()=>{this._stamp=null;});
                this._view.draw(w, {width:W, height:H, scale:Math.max(9, Math.min(W, H)/38),
                    entry:this.mode === 'entry' || (this.mode==='lesson' && this._lessonFrom==='entry'), ads:this.ads, calm:this.calm});
            },
        },
        mounted() {
            this._controls = new SiegeControls(this);
            document.addEventListener('fullscreenchange',this.syncScreen);
            this._world = KingdomWorld.create(this.matchType, 'easy');
            this.refreshHud();
            this._raf = requestAnimationFrame(this.frame);
            this.landmarks=this._world.sim.map.blocks.filter(b=>['house','tower','mill','wallWalk','stall'].includes(b.kind))
                .map(({kind,x,z,w,d})=>({kind,x,z,w,d}));
            this.focus(this.mode==='lesson'?'lessonHeading':'entryHeading');
        },
        beforeDestroy() {
            this._disposed = true;
            cancelAnimationFrame(this._raf);
            clearTimeout(this._feedbackTimer);
            clearTimeout(this._noticeTimer);
            document.removeEventListener('fullscreenchange',this.syncScreen);
            this._controls.dispose();
            this._audio?.close().catch(()=>{});
            if (this._view) this._view.dispose();
            this._view = this._world = null;
        }
    });
}
if (typeof module !== 'undefined') module.exports = createKingdomSiegeComponent;

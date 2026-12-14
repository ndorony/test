// The game and the studio share one camera, mask and gesture state machine.
// Only scalar measurements enter the report. The annotated movie is opt-in.
(function () {
    const steps = [
        'השאירו את הידיים מחוץ לתמונה לבדיקת זיהויים שגויים.',
        'הציגו יד מהצד עם אגודל למעלה ואצבע אחת קדימה. החזיקו במרכז.',
        'הושיטו שתי אצבעות קדימה עם רווח קטן. השאירו את האגודל מורם.',
        'כוונו לאט מצד לצד. נסו לשמור על גובה אחיד.',
        'כוונו למרכז והקפיצו למעלה פעמיים, עם עצירה בין ההקפצות.',
        'כוונו ישירות למצלמה ואז חזרו למבט צד.'
    ];
    const duration = 5000;
    const names = {one:'אצבע אחת',two:'שתי אצבעות',left:'שמאלה', right:'ימינה', upright:'אצבע אנכית'};
    const pct = n => Math.round(n*100)+'%';

    const hints = {missing:'הציגו את כף היד',index:'ישרו את האצבע',curl:'קפלו קמיצה וזרת',thumb:'הרימו את האגודל'};
    function skeleton(c, points, x, scale) {
        c.save();
        c.translate(x,0);
        c.scale(scale,scale);
        c.strokeStyle='#5be8d2';
        c.lineWidth=.85;
        for (const chain of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]]) {
            c.beginPath();
            for (const i of chain) c.lineTo(points[i].x,points[i].y);
            c.stroke();
        }
        points.forEach((p,i)=>{
            c.fillStyle=i===4?'#ffae53':i===8||i===12?'#ffed58':'#fff';
            c.beginPath();
            c.arc(p.x,p.y,1.15,0,Math.PI*2);
            c.fill();
        });
        c.restore();
    }

    function paint(canvas, video, mask, d, aim, flash, label) {
        const c = canvas.getContext('2d');
        c.save();
        c.translate(640,0);
        c.scale(-1,1);
        c.drawImage(video,0,0,640,480);
        c.restore();
        c.fillStyle='#081727';
        c.fillRect(640,0,320,480);
        if (d.landmarks) {
            skeleton(c,d.landmarks,0,5);
            skeleton(c,d.landmarks,640,2.5);
        } else if (!d.detector) {
            c.fillStyle='#69ead6';
            for (let i=0;i<mask.length;i++) {
                if (mask[i]) c.fillRect(641+(i%128)*2.48,1+(i>>7)*2.48,2.5,2.5);
            }
        }
        if (d.tip) {
            c.beginPath();
            c.moveTo(d.base.x*5,d.base.y*5);
            c.lineTo(d.tip.x*5,d.tip.y*5);
            c.lineWidth=4;
            c.strokeStyle='#51ffe3';
            c.stroke();
            for (const p of [d.base,d.tip,d.thumb]) {
                if (!p) continue;
                c.fillStyle=p===d.thumb?'#ffae53':'#51ffe3';
                c.beginPath();
                c.arc(p.x*5,p.y*5,7,0,Math.PI*2);
                c.fill();
                c.strokeStyle='#071525';
                c.lineWidth=2;
                c.stroke();
            }
        }
        if (aim) {
            const x=aim.x*640,y=aim.y*480;
            c.beginPath();
            c.arc(x,y,flash?26:15,0,Math.PI*2);
            c.moveTo(x-22,y); c.lineTo(x+22,y);
            c.moveTo(x,y-22); c.lineTo(x,y+22);
            c.lineWidth=6; c.strokeStyle='#081727'; c.stroke();
            c.lineWidth=3; c.strokeStyle=flash?'#ff9350':'#ffed58'; c.stroke();
        }
        if (label) {
            c.fillStyle='#081727df';
            c.fillRect(8,8,212,38);
            c.fillStyle='#fff';
            c.font='bold 22px Arial';
            c.textAlign='center';
            c.fillText(label,114,35);
        }
        c.font='bold 24px Arial';
        c.textAlign='center';
        c.fillStyle='#fff';
        c.fillText(names[d.pose] || 'אין זיהוי',800,287);
        c.fillText(d.detector ? (hints[d.reason] || 'תנוחה מזוהה') : d.thumb ? (d.separated?'שני קווים נפרדים':'קו אחד או צמודים') : 'ללא אגודל מזוהה',800,328);
        c.fillStyle='#ffed58';
        c.fillText(d.detector ? 'זווית '+Math.round(d.pitch||0)+'° · עלייה '+Math.round(d.rise||0)+'°' :
            'עלייה '+pct(-(d.dy||0))+' / 13%',800,382);
        c.fillText(flash?'זוהתה הקפצה':d.cooldown?'המתנה':!aim?(d.detector?'MediaPipe':'חפשו רקע אחיד'):
            (d.detector ? !d.armed : d.held<140)?(d.detector?'ישרו את האצבע קדימה':'עצרו לרגע'):
            !d.detector && Math.abs(d.dx)>=.09?'תנועה הצדה':'מוכן להקפצה',800,432);
    }

    Vue.component('finger-studio', {
        props:['engine'],
        data: () => ({phase:'preview', step:0, seconds:5, steps, shots:0, summary:[],
            movie:'', warning:'', canFilm:!!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream)}),
        template: `<section class="finger-setup fs-panel" role="dialog" aria-modal="true" tabindex="-1"
                aria-label="סטודיו מעקב" @keydown.stop @keydown.esc.prevent="$emit('close')" @keydown.tab="cycle">
            <header><strong>{{ engine==='model' ? 'MediaPipe · 21 נקודות' : 'מעקב צללית' }}</strong> · {{ shots }} הקפצות
                <button type="button" @click="$emit('close')">סגירה</button></header>
            <div v-if="phase==='run'" class="fs-task"><b>{{step+1}} / 6 · {{seconds}} שנ׳</b>
                <span aria-live="polite">{{steps[step]}}</span></div>
            <p v-else-if="phase==='preview'">טורקיז מסמן את ציר האצבע, כתום את האגודל וצהוב את הכוונת. {{ engine==='model' ? 'מימין מוצג שלד היד.' : 'מימין מוצגים השינויים מאז הכיול.' }}</p>
            <canvas ref="screen" width="960" height="480" aria-label="תמונת מצלמה עם נקודות זיהוי ומסכת שינוי"></canvas>
            <div v-if="phase==='preview'">
                <p>בדיקה של 30 שניות. הלוג כולל נתוני תנועה בלבד. הווידאו האופציונלי כולל את תמונת המצלמה והסימונים, ללא קול.</p>
                <button type="button" @click="start(false)">התחלה עם לוג בלבד</button>
                <button v-if="canFilm" type="button" @click="start(true)">התחלה עם לוג ווידאו</button>
                <button type="button" @click="$emit('reset')">כיול מחדש</button>
            </div>
            <div v-else-if="phase==='run'">
                <strong v-if="filming" class="fs-rec">● מקליט וידאו</strong>
                <button type="button" @click="finish">עצירה וסיכום</button>
            </div>
            <div v-else>
                <p>הקבצים זמינים עד היציאה. הורידו וצרפו לצ׳אט כדי שנוכל לנתח אותם. אין העלאה אוטומטית.</p>
                <button type="button" @click="download(false)">הורדת לוג JSON</button>
                <button v-if="movie" type="button" @click="download(true)">הורדת וידאו</button>
                <button type="button" @click="$emit('reset')">בדיקה חדשה</button>
                <p v-for="(row,i) in summary" :key="i">{{i+1}} · {{row}}</p>
            </div>
            <p v-if="warning" role="alert">{{warning}}</p>
        </section>`,
        computed: {filming() { return this.phase==='run' && !!this._recorder; }},
        mounted() { this.$el.focus(); },
        beforeDestroy() {
            clearTimeout(this._deadline);
            if (this._recorder) this._recorder.ondataavailable=this._recorder.onstop=this._recorder.onerror=null;
            this.stopFilm();
            if (this.movie) URL.revokeObjectURL(this.movie);
            if (this._logURL) URL.revokeObjectURL(this._logURL);
        },
        methods: {
            cycle(e) {
                const buttons=this.$el.querySelectorAll('button');
                const first=buttons[0], last=buttons[buttons.length-1];
                if (e.target===this.$el || e.target===(e.shiftKey?first:last)) {
                    e.preventDefault();
                    (e.shiftKey?last:first).focus();
                }
            },
            start(film) {
                if (this.phase!=='preview') return;
                this._report={version:2, detector:this.engine==='model'?'mediapipe-hand-landmarker-0.10.14':'mirrored-silhouette-v2', coordinates:[128,96],
                    steps, stepMs:duration, frames:[]};
                this._name='finger-'+Date.now();
                this._start=performance.now();
                this._flash=0;
                this.shots=0;
                if (film) {
                    try {
                        this._capture=this.$refs.screen.captureStream(20);
                        const recorder=this._recorder=new MediaRecorder(this._capture);
                        const chunks=[];
                        recorder.ondataavailable=e=>{ if (e.data.size) chunks.push(e.data); };
                        recorder.onerror=()=>{ this.warning='הקלטת הווידאו נכשלה. הלוג עדיין זמין.'; this.stopFilm(); };
                        recorder.onstop=()=>{
                            if (!chunks.length) { this.warning='לא התקבל וידאו. אפשר להוריד את הלוג.'; return; }
                            this._ext=recorder.mimeType.includes('mp4')?'mp4':'webm';
                            this.movie=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}));
                        };
                        recorder.start();
                    } catch (_) {
                        this.stopFilm();
                        this._recorder=null;
                        this.warning='הקלטה אינה זמינה. הבדיקה ממשיכה עם לוג בלבד.';
                    }
                }
                this.phase='run';
                this._deadline=setTimeout(this.finish,steps.length*duration);
                this.$el.focus();
            },
            sample(now,video,mask,debug,point,aim) {
                if (this.phase==='done') return;
                const shot=!!(aim && aim.shot);
                if (shot) { this.shots++; this._flash=now+320; }
                if (this.phase!=='run') {
                    paint(this.$refs.screen,video,mask,debug,aim,now<this._flash);
                    return;
                }
                const ms=Math.max(0,Math.round(now-this._start));
                if (ms>=steps.length*duration) return this.finish();
                this.step=Math.floor(ms/duration);
                this.seconds=5-Math.floor(ms%duration/1000);
                paint(this.$refs.screen,video,mask,debug,aim,now<this._flash,
                    'שלב '+(this.step+1)+' · '+(ms/1000).toFixed(1)+' שנ׳');
                if (!this._report.videoSize) this._report.videoSize=[video.videoWidth,video.videoHeight];
                this._report.frames.push({ms,step:this.step,shot,point,aim,debug,
                    foreground:this.engine==='model'?undefined:mask.reduce((sum,v)=>sum+v,0)});
            },
            stopFilm() {
                if (this._recorder && this._recorder.state!=='inactive') this._recorder.stop();
                if (this._capture) this._capture.getTracks().forEach(t=>t.stop());
            },
            finish() {
                if (this.phase!=='run') return;
                clearTimeout(this._deadline);
                this.phase='done';
                this._report.elapsedMs=Math.round(performance.now()-this._start);
                this.stopFilm();
                this.$emit('finished');
                for (let i=0;i<=this.step;i++) {
                    const frames=this._report.frames.filter(f=>f.step===i);
                    const count=frames.filter(f=>f.debug.thumb && f.debug.pose).length;
                    this.summary.push(frames.length ?
                        'תנוחת יד עם אגודל ב־'+pct(count/frames.length)+' מהדגימות · '+frames.filter(f=>f.shot).length+' הקפצות' :
                        'לא התקבלו דגימות');
                }
                this.$el.focus();
            },
            download(video) {
                if (!video && !this._logURL) this._logURL=URL.createObjectURL(
                    new Blob([JSON.stringify(this._report)],{type:'application/json'}));
                const a=document.createElement('a');
                a.href=video?this.movie:this._logURL;
                a.download=this._name+'.'+(video?this._ext:'json');
                a.click();
            }
        }
    });
    if (document.getElementById('finger-lab')) new Vue({el:'#finger-lab', data:{open:false}});
})();

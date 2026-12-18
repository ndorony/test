// Shared by both capture games. Items run clockwise from the top.
// The parent owns inventory, actions and the selected slot across pauses.
Vue.component('battle-touch', {
    props:['en','hp','ammo','armor','items','selected','blocked','reload'],
    data() { return {open:false, hover:-1}; },
    computed:{
        current() { return this.items[this.selected]; },
        equipment() { return this.en ? 'Equipment' : 'ציוד'; }
    },
    mounted() {
        for (const event of ['blur','resize']) window.addEventListener(event,this.cancel);
        document.addEventListener('visibilitychange',this.cancel);
    },
    beforeDestroy() {
        this.cancel();
        for (const event of ['blur','resize']) window.removeEventListener(event,this.cancel);
        document.removeEventListener('visibilitychange',this.cancel);
    },
    methods:{
        wheelPosition(i) {
            const angle=2*Math.PI*i/this.items.length;
            return {left:Math.round(54*Math.sin(angle))+'px',top:Math.round(-54*Math.cos(angle))+'px'};
        },
        closeWheel(e) {
            if (!this.open) return;
            e.stopPropagation();
            this.cancel();
        },
        cancel() {
            clearTimeout(this._hold);
            this._pointer = null;
            this.open = false;
            this.hover = -1;
        },
        begin(e) {
            if (e.button !== 0 || this._pointer != null) return;
            this._pointer = e.pointerId;
            this._x = e.clientX;
            this._y = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
            this._hold = setTimeout(() => { this.open = true; }, 300);
        },
        drag(e) {
            if (this._pointer !== e.pointerId) return;
            const x = e.clientX-this._x, y = e.clientY-this._y;
            const distance = Math.hypot(x,y);
            if (distance > 22) this.open = true;
            const n=this.items.length;
            this.hover = distance < 22 ? -1 : (Math.round(Math.atan2(x,-y)*n/(2*Math.PI))+n)%n;
        },
        end(e) {
            if (this._pointer !== e.pointerId) return;
            this.drag(e);
            const pick = this.hover, quick = !this.open;
            this.cancel();
            if (quick) this.$emit('quick');
            else if (pick >= 0) this.choose(pick);
        },
        choose(i) {
            this.cancel();
            if (this.items[i].have) this.$emit('choose', i);
        }
    },
    template:`
    <div class="bt-hud" dir="ltr" @contextmenu.prevent @keydown.esc="closeWheel">
      <button type="button" class="bt-pad bt-move" @pointerdown="$emit('move',$event)" :aria-label="en?'Move':'תנועה'">
        <i class="material-icons">open_with</i>
      </button>
      <button type="button" class="bt-pad bt-fire" @pointerdown="$emit('fire',$event)" :disabled="blocked"
              :aria-label="en?'Aim and attack':'כיוון ותקיפה'"><i class="material-icons">gps_fixed</i></button>
      <div class="bt-bar">
        <span class="bt-life">♥ {{hp}}<small v-if="armor"> +{{armor}}</small></span>
        <span class="bt-meter"><span :style="{width:hp+'%'}"></span></span>
        <button type="button" class="bt-ammo" @click="$emit('reload')" :aria-label="(en?'Reload ':'טעינה ')+ammo">
          {{ammo}}<i class="material-icons">{{reload?'hourglass_top':'autorenew'}}</i>
        </button>
        <button type="button" class="bt-grid" :aria-label="equipment" :aria-expanded="String(open)" @click="open=!open">
          <i class="material-icons">widgets</i>
        </button>
      </div>
      <div v-if="open" class="bt-shade" @pointerdown.prevent="cancel"></div>
      <div class="bt-wheel" :class="{'bt-open':open}">
        <button type="button" class="bt-quick" :aria-expanded="String(open)" :aria-label="current.label+' · '+equipment"
                @pointerdown.prevent="begin" @pointermove="drag" @pointerup="end" @pointercancel="cancel"
                @lostpointercapture="cancel" @click="!$event.detail && $emit('quick')">
          <svg v-if="current.path" viewBox="0 0 24 24"><path :d="current.path"/></svg>
          <i v-else class="material-icons">{{current.icon}}</i><b v-if="current.count">{{current.count}}</b>
        </button>
        <template v-if="open">
          <button type="button" v-for="(item,i) in items" :key="i" :disabled="!item.have"
                  class="bt-item" :style="wheelPosition(i)" :class="{'bt-lit':hover===i,'bt-selected':selected===i}"
                  :aria-label="item.label" @click="choose(i)">
            <svg v-if="item.path" viewBox="0 0 24 24"><path :d="item.path"/></svg>
            <i v-else class="material-icons">{{item.icon}}</i><b v-if="item.count">{{item.count}}</b>
          </button>
          <span class="bt-caption" dir="auto">{{hover<0?equipment:items[hover].label}}</span>
        </template>
      </div>
      <span class="bt-rotate">{{en?'Rotate for a wider view':'מומלץ לסובב את המסך לרוחב'}}</span>
    </div>`
});

/* Map-specific geometry. All forward study huts stay on the lower paths,
 * so a player can always leave one without a jump. Heights are absolute. */
var CaptureLayouts = (function () {
    'use strict';
    function layout(design) {
        return ({add, ramp, building, bounds}) => {
            const zones = [], grounds = [];
            function station(x, y, z, r, hx, hz) {
                const id = 'ABC'[zones.length];
                const hut = building('hut'+id, hx-2.6, hz-2.6, hx+2.6, hz+2.6, 3.2,
                    {kind:'hut', mat:'wood', roofMat:'tin', doors:[{side:hx < x ? 'e' : 'w', at:hz, w:2.6}]});
                add(x, z, .8, .8, y+1.2, 'beacon', {y0:y, zone:zones.length});
                zones.push({id, x, y, z, r, hut});
            }
            function hall(name, x, z, w, d, h, mat) {
                building(name, x-w/2, z-d/2, x+w/2, z+d/2, h, {mat,
                    doors:['n','s'].map(side => ({side, at:x, w:5})),
                    windows:['e','w'].map(side => ({side, at:z, w:4}))});
            }
            function slab(x,z,w,d,h,color,y0=0,mat='concrete') {
                add(x,z,w,d,h,'slab',{color,y0,mat});
            }
            function ground(mat,x0=bounds.x0,x1=bounds.x1,z0=bounds.z0,z1=bounds.z1) {
                grounds.push({mat,x0,x1,z0,z1});
            }
            design({add,ramp,building,station,hall,slab,ground});
            return {zones,grounds};
        };
    }

    function port({add,ramp,station,hall,slab,ground}) {
        ground('concrete');
        hall('warehouse',-8,4,15,14,6,'tin');
        hall('control',9,-52,14,14,7,'panel');
        station(-8,0,4,4.6,-20,4);
        station(-20,3,-23,4.6,-7,-23);
        station(9,0,-52,4.6,21,-52);
        // The hull meets the west boundary. No adjacent stack can bypass the gangways.
        slab(-20,-23,12,26,3,0x30485c,0,'steel');
        for (const z of [-32,-14]) ramp(-14,-5,z-2,z+2,'x',3,0,'grate');
        for (const z of [-34,-12]) slab(-22,z,6,2,4.4,0xe6d8ba,3,'panel');
        for (const [i,x] of [0,7,14,21].entries()) {
            for (const [j,z] of [9,-6,-23,-40].entries()) {
                const stack = (i+j)%3 === 1 ? 2 : 1;
                add(x,z,2.6,8,2.6*stack,'container',{tint:(i+j)%4,stack});
                if (j === 2 && stack === 1) ramp(x-1.3,x+1.3,z+4,z+10,'z',2.6,0);
            }
        }
        for (const z of [-45,-59]) for (const x of [-19,-9])
            add(x,z,7,2.6,2.6,'container',{tint:x === -19 ? 2 : 1});
        for (const z of [-42,14]) add(-23,z,2,2,13,'crane');
    }

    function rail({add,ramp,station,hall,slab,ground}) {
        ground('gravel');
        hall('tickets',-12,4,19,14,5,'panel');
        hall('depot',12,-52,19,15,7,'tin');
        station(-12,0,4,5,-26,4);
        station(0,5.8,-23,3.3,-25,-23);
        station(12,0,-52,5,26,-52);
        // Raised track bed leaves a covered east-west passage underneath.
        for (const z of [-30,-16]) slab(0,z,24,8,2.8,0x777572);
        slab(0,-23,24,6,2.8,0xa19c8d,2.45);
        for (const x of [-8,0,8]) {
            for (const [a,b,h] of [[-42,-34,0],[-12,-4,2.8]])
                ramp(x-2.4,x+2.4,a,b,'z',h,2.8-h);
        }
        add(0,-23,6.8,12,5.8,'train',{y0:2.8,tint:1});
        ramp(-2,2,-34,-29,'z',2.8,5.8);
        ramp(-2,2,-17,-12,'z',5.8,2.8);
        for (const x of [-18,18]) for (const z of [-32,-14]) {
            add(x,z,3.6,12,3,'train',{tint:x<0?0:1});
            ramp(x < 0 ? x-8.8 : x+1.8,x < 0 ? x-1.8 : x+8.8,z-1.6,z+1.6,'x',x < 0 ? 0 : 3,x < 0 ? 3 : 0);
        }
        for (const x of [-27,27]) for (const z of [-39,-7]) add(x,z,3,3,1.5,'crate');
    }

    function village({add,ramp,station,slab,building,ground}) {
        ground('plaza',-9,9,-65,13);
        station(-11,0,5,4.5,-23,5);
        station(0,3,-22,5,20,-22);
        station(0,6,-48,5,-21,-51);
        const stone = 0xd4bc93;
        slab(0,-22,28,18,3,stone);
        slab(0,-48,28,18,6,stone);
        for (const x of [-10,0,10]) {
            ramp(x-2.5,x+2.5,-39,-31,'z',6,3);
            ramp(x-2.5,x+2.5,-71,-57,'z',0,6);
        }
        // A bridge across the stream and an alternate entrance from the alley.
        ramp(-3,3,0,9,'z',3,0);
        slab(0,-6.5,6,13,3,stone,2.6);
        for (const x of [-2.9,2.9]) slab(x,-6.5,.25,13,3.85,stone,3);
        ramp(-25,-14,-25,-20,'x',0,3);
        ramp(14,28,-51,-46,'x',6,0);
        for (const x of [-10,10]) {
            slab(x,-52,5,6,11,stone,6);
            slab(x,-43,5,4,7,stone,6);
            slab(x,-27,5,5,4.1,stone,3);
        }
        for (const x of [-23,23]) for (const z of [-34,-7]) {
            building('house'+x+'_'+z,x-4,z-4,x+4,z+4,3.5,{walk:true,mat:'concrete',
                doors:[{side:'s',at:x,w:2.6}],gaps:[{along:'x',fixed:z-3.875,a:x-1.75,c:x+1.75}]});
            ramp(x-1.6,x+1.6,z-12,z-4,'z',0,3.75);
        }
        for (const x of [10,19]) add(x,6,4,3,1.6,'crate');
    }

    function arctic({add,ramp,station,hall,slab,ground}) {
        ground('concrete',-25,-5,-7,13);
        station(-15,0,3,5,-31,3);
        station(0,0,-23,5,12,-23);
        station(16,0,-50,5,31,-50);
        slab(0,-30,3,3,8,0x587589,0,'steel');
        for (const x of [-23,23]) {
            hall('lab'+x,x,x<0?-43:-5,10,12,4,'panel');
            add(x,-24,4,4,4,'tank');
        }
        for (const x of [10,22]) add(x,-56,4,4,4,'tank');
        for (const [x,z] of [[0,6],[-14,-12],[13,-36],[-9,-51],[27,10],[-31,-30],[31,-36]]) {
            ramp(x-5,x,z-3,z+3,'x',0,1.25,'snow');
            ramp(x,x+5,z-3,z+3,'x',1.25,0,'snow');
        }
    }

    return [
        {id:'harbor',width:44,he:'מעבדת הנמל 7',en:'Harbor Lab 7',hint:'רציפים, מעבדות וגגות',hintEn:'Docks, labs and rooftops'},
        {id:'port',width:26,he:'נמל מכולות',en:'Container Port',hint:'שני כבשים מובילים לסיפון B',hintEn:'Two gangways lead to deck B',layout:layout(port)},
        {id:'rail',width:32,he:'תחנת רכבת',en:'Rail Terminal',hint:'מעבר מתחת למסילות ותחנה B על הגג',hintEn:'Cross below the tracks or climb to B',layout:layout(rail)},
        {id:'village',width:34,he:'כפר הררי',en:'Highland Village',hint:'מהנחל דרך הגשר אל המנזר',hintEn:'From the stream to the hilltop monastery',layout:layout(village)},
        {id:'arctic',width:42,he:'בסיס ארקטי',en:'Arctic Base',hint:'מנחת, מכ״ם ותחנת דלק בשלג',hintEn:'Helipad, radar and fuel depot in the snow',layout:layout(arctic)}
    ];
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CaptureLayouts;

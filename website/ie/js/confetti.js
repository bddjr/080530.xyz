// Two side cannons, like the main page. IE6-8 use one VML path per colour.
var birthdayConfetti = (function () {
    var colors = ['#ff6b8a','#ff8fa3','#ffd06b','#ffbe3d','#8ed9c5','#b9a3ff','#ff9ab8','#ffffff'];
    var root = document.documentElement, hero = document.getElementById('hero');
    var banner = document.getElementById('birthdayBanner');
    var vml = !!document.getElementById('vmlStyle');
    var motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    var layer, ctx, timer, nextShot, until, width, height, pieces = [];
    var interval = vml ? 40 : 1000/60;
    var useRAF = !vml && window.requestAnimationFrame && window.cancelAnimationFrame;

    function resize(w,h) {
        width = w;
        height = h;
        if (ctx) {
            layer.width = w;
            layer.height = h;
        } else {
            layer.style.width = w+'px';
            layer.style.height = h+'px';
            var shapes = '';
            for (var i=0; i<colors.length; i++) {
                shapes += '<v:shape style="position:absolute;left:0;top:0;width:'+w+'px;height:'+h+'px" '+
                    'coordorigin="0,0" coordsize="'+w+','+h+'" fillcolor="'+colors[i]+
                    '" stroked="f" path="m 0,0 e"></v:shape>';
            }
            layer.innerHTML = shapes;
        }
    }

    function shoot(time, right) {
        var angle = ((right ? 120 : 60) + (Math.random()-.5)*70)*Math.PI/180;
        var speed = 55*(.5+Math.random());
        pieces.push({
            born: time, right: right, vx: speed*Math.cos(angle), vy: speed*Math.sin(angle),
            color: Math.floor(Math.random()*colors.length), round: Math.random()<.4,
            size: 3.2+Math.random()*2.6, phase: Math.random()*Math.PI*2, spin: .05+Math.random()*.1
        });
    }

    function point(x,y) { return Math.round(x)+','+Math.round(y); }

    function frame() {
        var now = new Date().getTime();
        if (document.hidden || document.msHidden || (motion && motion.matches)) { stop(); return; }
        var w = root.clientWidth, h = root.clientHeight;
        if (!w || !h) { stop(); return; }
        if (vml) {
            // IE6 has no fixed positioning. Keep the clipped layer on the viewport.
            var rect = hero.getBoundingClientRect();
            layer.style.left = (root.clientLeft-rect.left-hero.clientLeft)+'px';
            layer.style.top = (root.clientTop-rect.top-hero.clientTop)+'px';
        }
        if (width !== w || height !== h) resize(w,h);

        // Emit by elapsed time, not frame count. Don't replay missed bursts on a slow PC.
        var count = Math.max(2, Math.min(vml ? 5 : 8, Math.round(w/180))), i;
        nextShot = Math.max(nextShot,now-80);
        for (; nextShot <= now && nextShot < until; nextShot += interval) {
            for (i=0; i<count; i++) { shoot(nextShot,false); shoot(nextShot,true); }
        }

        var paths = [], alive = 0;
        if (ctx) {
            ctx.setTransform(1,0,0,1,0,0);
            ctx.clearRect(0,0,w,h);
        } else {
            for (i=0; i<colors.length; i++) paths[i] = '';
        }
        for (i=0; i<pieces.length; i++) {
            var p = pieces[i], t = (now-p.born)*.06;
            if (t >= 220) continue;
            // Sum the decaying launch velocity analytically in 60 Hz ticks.
            var travel = (1-Math.pow(.92,t))/.08;
            var tilt = p.phase+t*p.spin, c = Math.cos(tilt), s = Math.sin(tilt);
            var x = (p.right ? w : 0) + p.vx*travel*w/1440 + 9*c;
            var y = h*.7 + (3*t-p.vy*travel)*h/900 + 9*s;
            if (y > h+12) continue;
            pieces[alive++] = p;
            if (x < -12 || x > w+12 || y < -12) continue;
            // VML shares one fill per colour, so shrink individual pieces as they fade.
            var fade = 1-t/220, a = p.size*(vml ? 1.5*fade : 1);
            var b = a*(.1+.68*Math.abs(Math.sin(tilt*1.7)));
            if (ctx) {
                ctx.setTransform(c*a,s*a,-s*b,c*b,x,y);
                ctx.globalAlpha = fade;
                ctx.fillStyle = colors[p.color];
                if (p.round) {
                    ctx.beginPath();
                    ctx.arc(0,0,1,0,Math.PI*2);
                    ctx.fill();
                } else ctx.fillRect(-1,-1,2,2);
            } else {
                var dx = c*a-s*b, dy = s*a+c*b, ex = c*a+s*b, ey = s*a-c*b;
                if (p.round) { dx = c*a; dy = s*a; ex = s*b; ey = -c*b; }
                paths[p.color] += 'm '+point(x+dx,y+dy)+' l '+point(x+ex,y+ey)+','+
                    point(x-dx,y-dy)+','+point(x-ex,y-ey)+' x ';
            }
        }
        pieces.length = alive;
        if (!alive && now >= until) { stop(); return; }
        if (vml) {
            for (i=0; i<colors.length; i++) layer.childNodes[i].path = (paths[i] || 'm 0,0')+' e';
        }
        timer = useRAF ? window.requestAnimationFrame(frame) : setTimeout(frame,interval);
    }

    function stop() {
        if (!layer) return;
        if (useRAF) window.cancelAnimationFrame(timer);
        else clearTimeout(timer);
        hero.removeChild(layer);
        layer = ctx = null;
        pieces.length = width = height = 0;
    }

    function fire() {
        if (motion && motion.matches) return;
        var now = new Date().getTime();
        until = now+3000;
        if (layer) return;
        layer = document.createElement(vml ? 'div' : 'canvas');
        layer.setAttribute('aria-hidden','true');
        layer.style.cssText = 'position:'+(vml ? 'absolute' : 'fixed')+';left:0;top:0;overflow:hidden;pointer-events:none;';
        // Before IE11 the controls must sit above the layer to remain clickable.
        layer.style.zIndex = vml || document.documentMode < 11 ? 1 : 10;
        hero.appendChild(layer);
        if (!vml) {
            ctx = layer.getContext && layer.getContext('2d');
            if (!ctx) { stop(); return; }
        }
        nextShot = now;
        frame();
    }
    function syncMotion() {
        ButtonCompat.setDisabled(banner,motion.matches);
        if (motion.matches) stop();
    }
    if (motion) {
        syncMotion();
        if (motion.addListener) motion.addListener(syncMotion);
    }
    banner.onclick = fire;
    return {fire:fire, stop:stop};
}());

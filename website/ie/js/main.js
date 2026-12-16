// Compatibility page application: custom controls, confetti and clock.
// IE6+ custom controls: real <button> elements drift a pixel down when pressed.
var ButtonCompat = (function () {
    function hasClass(node, name) {
        return (' '+node.className+' ').indexOf(' '+name+' ') !== -1;
    }
    function cancel(event) {
        if (!event) return;
        if (event.preventDefault) event.preventDefault();
        event.returnValue = false;
    }
    function create() {
        var node = document.createElement('div');
        node.className = 'ui-button';
        node.setAttribute('role','button');
        node.tabIndex = 0;
        return node;
    }
    function setDisabled(node, disabled) {
        disabled = !!disabled;
        node.disabled = disabled;
        node.setAttribute('aria-disabled',disabled ? 'true' : 'false');
        node.tabIndex = disabled ? -1 : 0;
        if (disabled) {
            if (!hasClass(node,'is-disabled')) node.className += ' is-disabled';
        } else {
            node.className = (' '+node.className+' ').replace(' is-disabled ',' ').replace(/^\s+|\s+$/g,'');
        }
        if (disabled) {
            node.enterDown = false;
            node.spaceDown = false;
        }
    }
    function enhance(node) {
        if (!node || node.buttonCompatReady) return node;
        node.buttonCompatReady = true;
        // IE draws its own dotted focus rectangle on tabindex elements, even after a mouse click.
        // hideFocus suppresses only that native marker; tab focus and the CSS outline still work.
        node.hideFocus = true;
        var action = node.onclick;
        node.onclick = function (event) {
            event = event || window.event;
            if (node.disabled) {
                cancel(event);
                return false;
            }
            if (action) return action.call(node,event);
        };
        node.onkeydown = function (event) {
            event = event || window.event;
            var key = event.keyCode || event.which;
            if (node.disabled) return;
            if (key === 13) {
                cancel(event);
                if (!node.enterDown) {
                    node.enterDown = true;
                    node.onclick(event);
                }
                return false;
            }
            if (key === 32) {
                cancel(event);
                node.spaceDown = true;
                return false;
            }
        };
        node.onkeyup = function (event) {
            event = event || window.event;
            var key = event.keyCode || event.which;
            if (key === 13) node.enterDown = false;
            if (key === 32) {
                cancel(event);
                if (node.spaceDown) {
                    node.spaceDown = false;
                    if (!node.disabled) node.onclick(event);
                }
                return false;
            }
        };
        node.onblur = function () {
            node.enterDown = false;
            node.spaceDown = false;
        };
        return node;
    }
    function enhanceAll(root) {
        var nodes = root.getElementsByTagName('div');
        for (var i=0; i<nodes.length; i++) {
            if (hasClass(nodes[i],'ui-button')) enhance(nodes[i]);
        }
    }
    return { create:create, enhance:enhance, enhanceAll:enhanceAll, setDisabled:setDisabled };
}());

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

(function () {
    var legacyIE = typeof legacyArt === 'function';
    function el(id) { return document.getElementById(id); }
    var layoutBusy = false, journeyFraction = 0;
    function text(id, value) {
        var node = el(id);
        var prop = typeof node.textContent === 'string' ? 'textContent' : 'innerText';
        if (node[prop] !== String(value)) node[prop] = String(value);
    }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function dateLabel(d) {
        return d.getUTCFullYear() + ' 年 ' + (d.getUTCMonth()+1) + ' 月 ' + d.getUTCDate() + ' 日';
    }
    var day = 86400000, zone = el('tz'), birth, celebrating = false;
    var root = document.documentElement, page = el('page');
    if (!legacyIE && document.documentMode === 11) document.body.className += ' ie11';
    // Modern browsers centre the page and wrap zone labels in CSS, not with IE's pixel offsets.
    var gridLayout = !legacyIE && window.CSS && CSS.supports && CSS.supports('display','grid');
    var cssProgress = gridLayout && CSS.supports('left','clamp(8px, 50%, 100% - 8px)');
    var fill = el('fill'), marker = el('marker');
    var radios = el('theme').getElementsByTagName('input');
    var zoneName = el('zoneName'), zoneOpen = false;
    function addSymbol(parent, name, append) {
        var icon = document.createElement('span');
        icon.id = 'art-'+name;
        icon.className = 'symbol';
        parent.insertBefore(icon, append ? null : parent.firstChild);
        return icon;
    }
    var heart;
    if (legacyIE) {
        heart = addSymbol(fill.parentNode,'heart',true);
        addSymbol(el('nowText').parentNode,'clock');
        addSymbol(el('reset').parentNode,'reset');
        addSymbol(el('countdownTitle'),'rays',true);
        var footer = el('footer');
        addSymbol(footer.getElementsByTagName('a')[0],'github');
        var spans = footer.getElementsByTagName('span');
        for (var s=0; s<spans.length; s++) {
            if (spans[s].className === 'site-domain') { addSymbol(spans[s],'globe'); break; }
        }
        // Changing size can recreate the native select in IE6. Set it just once.
        zone.size = 7;
        zoneName.tabIndex = 0;
        zoneName.setAttribute('aria-hidden','false');
        hideList();
        zoneName.onclick = function () {
            if (zoneOpen) { hideList(); return; }
            closeCalendar(false);
            zoneOpen = true;
            zoneName.setAttribute('aria-expanded','true');
            // Raise the sibling of #datePicker (z-index: 5), not just the select inside it.
            zone.parentNode.style.zIndex = 6;
            zone.style.display = 'block';
            // IE6 rounds a list box's height to whole rows. Anchor its rendered bottom
            // to the field, even when the requested CSS height was rounded down.
            zone.style.top = -zone.offsetHeight+'px';
            zone.hideFocus = true;
            // Let the opening click finish before transferring focus to the list.
            window.setTimeout(function () { if (zoneOpen) zone.focus(); }, 0);
        };
        zoneName.onkeydown = function (e) {
            var key = (e || window.event).keyCode;
            if (key === 13 || key === 32) { zoneName.onclick(); return false; }
        };
        zone.onclick = function () {
            if (!zoneOpen) return;
            hideList();
            zoneName.focus();
        };
        zone.onkeydown = function (e) {
            if (zoneOpen && (e || window.event).keyCode === 13) {
                hideList();
                zoneName.focus();
                return false;
            }
        };
    }
    function hideList() {
        zoneOpen = false;
        zoneName.setAttribute('aria-expanded','false');
        zone.style.display = 'none';
        zone.style.top = '';
        zone.parentNode.style.zIndex = '';
    }
    function legacyLayout(recheck) {
        var viewport = root.clientWidth || document.body.clientWidth;
        if (layoutBusy || !viewport) return;
        layoutBusy = true;
        try {
            legacyArt.layout(viewport,celebrating);
            if (zoneOpen) zone.style.top = -zone.offsetHeight+'px';
            centerZoneName();
            // Keep the wallpaper at the viewport origin and centre the content with padding.
            var contentHeight = page.offsetHeight;
            var height = Math.max(root.clientHeight,contentHeight+24);
            var padding = Math.floor((height-contentHeight)/2)+'px';
            var bodyStyle = document.body.style;
            if (bodyStyle.paddingTop !== padding) {
                bodyStyle.paddingTop = padding;
                bodyStyle.paddingBottom = padding;
            }
            if (birth) {
                legacyArt(theme,root.className === 'dark');
                if (calendar.style.display === 'block') positionCalendar();
                legacyArt.background(height);
                legacyArt.progress(fill,heart,journeyFraction);
            }
        } finally {
            layoutBusy = false;
        }
        // The new page height can add or remove a scrollbar without another resize event.
        if (recheck !== true && root.clientWidth && root.clientWidth !== viewport) legacyLayout(true);
    }
    var media = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    var theme, offset;
    function positionJourneyMarker() {
        var width = fill.parentNode.clientWidth;
        marker.style.left = Math.max(8, Math.min(width-8, width*journeyFraction))+'px';
    }
    function center() {
        if (legacyIE || cssProgress) return;
        if (!gridLayout) {
            var margin = (root.clientHeight - page.offsetHeight - (root.clientHeight <= 860 ? 24 : 72)) / 2;
            page.style.marginTop = (root.clientWidth <= 740 ? 0 : Math.max(0, margin)) + 'px';
        }
        positionJourneyMarker();
    }
    function dateString(d) {
        return d.getUTCFullYear()+'/'+pad(d.getUTCMonth()+1)+'/'+pad(d.getUTCDate());
    }
    var SETTINGS_KEY = 'ieSettings';
    function readSettings() {
        var saved = '';
        try { saved = window.localStorage.getItem(SETTINGS_KEY) || ''; } catch (e) {}
        if (saved) return saved;
        var prefix = SETTINGS_KEY+'=', cookies = document.cookie ? document.cookie.split(';') : [];
        for (var i=0; i<cookies.length; i++) {
            var part = cookies[i].replace(/^\s+/,'');
            if (part.indexOf(prefix) === 0) {
                try { return decodeURIComponent(part.substring(prefix.length)); } catch (e) {}
            }
        }
        return '';
    }
    function writeSettings(value) {
        try {
            window.localStorage.setItem(SETTINGS_KEY,value);
            // Do not leave a stale fallback when Web Storage is available again.
            try { document.cookie = SETTINGS_KEY+'=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'; } catch (e) {}
            return;
        } catch (e) {}
        try {
            var expires = new Date(new Date().getTime()+365*24*60*60*1000);
            document.cookie = SETTINGS_KEY+'='+encodeURIComponent(value)+'; expires='+expires.toUTCString()+'; path=/';
        } catch (e) {}
    }
    function centerZoneName() {
        if (gridLayout || !zoneName || !zoneName.offsetWidth) return;
        // Fit one- or two-line zone names around the centre of the 48px field.
        zoneName.style.minHeight = '0';
        zoneName.style.paddingTop = '0';
        zoneName.style.paddingBottom = '0';
        zoneName.style.lineHeight = '19px';
        var lines = Math.max(1,Math.round(zoneName.offsetHeight/19));
        var height = legacyIE ? 48 : 46;
        var lineHeight = Math.min(19,Math.floor(height/lines));
        var spare = Math.max(0,height-lines*lineHeight);
        zoneName.style.lineHeight = lineHeight+'px';
        zoneName.style.paddingTop = Math.floor(spare/2)+'px';
        zoneName.style.paddingBottom = Math.ceil(spare/2)+'px';
    }
    function syncBirthdayField() {
        var value = dateString(birth);
        var field = el('birthday');
        if (!field) return;
        if (window.legacyInputIE) {
            // IE6/7 leave created inputs blank when populated through the DOM API.
            // Replace the contents of its fixed wrapper directly using the HTML parser.
            var slot = el('birthdaySlot');
            slot.innerHTML = '<input type="text" id="birthday" autocomplete="off" maxlength="10" title="YYYY/MM/DD" value="'+value+'">';
            var next = slot.firstChild;
            bindBirthdayField(next);
            return;
        }
        field.setAttribute('value',value);
        field.value = value;
    }
    function bindBirthdayField(field) {
        field.onkeyup = field.oninput = function () {
            var d = parseBirth(this.value);
            if (d && d.getTime() !== birth.getTime()) {
                birth = d;
                // Skip rebuilding the input while the user is still typing.
                update(true);
            }
        };
        field.onpropertychange = function (event) {
            event = event || window.event;
            if (!event || !event.propertyName || event.propertyName === 'value') {
                field.oninput.call(field);
            }
        };
        field.onchange = function () {
            var d = parseBirth(this.value);
            if (d) birth = d;
            else alert('请输入有效日期 YYYY/MM/DD');
            update();
        };
        field.onkeydown = function (event) {
            if ((event || window.event).keyCode === 13) this.blur();
        };
    }

    function weekday(d) { return '星期'+'日一二三四五六'.charAt(d.getUTCDay()); }
    function parseBirth(s) {
        var a = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(s.replace(/\//g,'-'));
        if (!a || !allowedYear(+a[1])) return null;
        var d = new Date(Date.UTC(+a[1], a[2]-1, +a[3]));
        return d <= todayDate() && d.getUTCMonth() == a[2]-1 && d.getUTCDate() == +a[3] ? d : null;
    }
    function anniversary(y) {
        var m = birth.getUTCMonth();
        var last = new Date(Date.UTC(y,m+1,0)).getUTCDate();
        return Date.UTC(y,m,Math.min(last,birth.getUTCDate()));
    }
    function render(date) {
        // Use the same timestamp for the clock and the countdown.
        var timestamp = date === undefined ? new Date() : date;
        // Shift the clock once and use UTC calendar methods throughout.
        var now = new Date(timestamp.getTime() + offset*60000);
        if (calendar.style.display === 'block' && calendarToday !== dateString(now)) {
            showMonth(+yearList.value,+monthList.value);
        }
        var y = now.getUTCFullYear(), current = anniversary(y);
        var targetYear = current <= now ? y+1 : y;
        var next = anniversary(targetYear), prev = anniversary(targetYear-1);
        var target = new Date(next), left = Math.ceil((next-now)/1000);
        var today = now >= birth && now >= current && now-current < day;
        var age = targetYear-1-birth.getUTCFullYear();
        text('flag',today || age < 0 ? '下一个' : (age+1)+' 岁');
        text('nextDate',dateLabel(target)+' · '+weekday(target));
        text('days',Math.floor(left/86400));
        text('hours',pad(Math.floor(left/3600)%24));
        text('minutes',pad(Math.floor(left/60)%60));
        text('seconds',pad(left%60));
        var percent = 100*(now-prev)/(next-prev);
        text('journeyText',Math.floor(percent)+'%');
        journeyFraction = percent/100;
        if (legacyIE) {
            legacyArt.progress(fill,heart,journeyFraction);
        } else if (cssProgress) {
            // Match the homepage: one fraction, resolved against the live track width.
            fill.parentNode.style.setProperty('--p',journeyFraction.toFixed(4));
        } else {
            fill.style.width = percent+'%';
            positionJourneyMarker();
        }
        text('ageYears',Math.max(0,age));
        text('ageDays',now < birth ? 0 : Math.floor((now-prev)/day));
        text('ageTotalDays',Math.max(0,Math.floor((now-birth)/day)));
        text('nowText',dateString(now)+' '+weekday(now)+' '+pad(now.getUTCHours())+':'+pad(now.getUTCMinutes())+':'+pad(now.getUTCSeconds()));
        root.setAttribute('data-mood', today ? 'birthday' : left < 8*86400 ? 'soon' : 'normal');
        if (today !== celebrating) {
            celebrating = today;
            el('birthdayBanner').className = today ? 'birthday-banner show' : 'birthday-banner';
            if (legacyIE) legacyLayout();
            else center();
            if (window.birthdayConfetti) {
                if (today) birthdayConfetti.fire();
                else birthdayConfetti.stop();
            }
        }
    }
    function applyTheme() {
        root.className = theme === 'dark' || (theme === 'system' && media && media.matches) ? 'dark' : '';
        if (legacyIE) legacyLayout();
    }
    function zoneOffset(label) {
        var parts = /UTC([+-])(\d\d):(\d\d)/.exec(label);
        return parts ? (parts[1] === '-' ? -1 : 1)*(Number(parts[2])*60+Number(parts[3])) : 0;
    }
    function update(skipFieldSync) {
        var label = zone.options[zone.selectedIndex].text;
        offset = zoneOffset(label);
        text('zoneName', gridLayout ? label : label.replace('重庆，香港','重庆，\n香港'));
        centerZoneName();
        text('birthYear',birth.getUTCFullYear());
        text('birthMonth',birth.getUTCMonth()+1);
        text('birthDay',birth.getUTCDate());
        applyTheme();
        if (!skipFieldSync) syncBirthdayField();
        render();
        center();
        writeSettings([dateString(birth),zone.value,theme].join('|'));
    }
    function load(values) {
        zone.value = values[1] || 'Asia/Shanghai';
        if (zone.selectedIndex < 0) zone.value = 'Asia/Shanghai';
        offset = zoneOffset(zone.options[zone.selectedIndex].text);
        birth = parseBirth(values[0] || '') || new Date(Date.UTC(defaultYear,4,30));
        theme = values[2] || 'system';
        for (var i=0; i<radios.length; i++) radios[i].checked = radios[i].value === theme;
        update();
    }
    bindBirthdayField(el('birthday'));

    // Keep the displayed month separate from the saved birthday until a day is chosen.
    var picker = el('datePicker'), calendar = el('calendar'), trigger = el('openCalendar');
    var yearList = el('calYear'), monthList = el('calMonth'), days = el('calDays');
    var calendarToday, lastYear, browsingYear, defaultYear = 2008, firstCalendarYear = 1583;
    var calendarArt = el('calendarArt'), openList;
    function closeMonthList(focus) {
        if (!openList) return;
        var list = openList;
        openList = null;
        list.style.display = 'none';
        list.captionButton.setAttribute('aria-expanded','false');
        if (focus) list.captionButton.focus();
    }
    function bindMonthList(list) {
        var button = ButtonCompat.create();
        button.id = list.id+'Button';
        button.setAttribute('aria-label',list.getAttribute('aria-label'));
        button.setAttribute('aria-expanded','false');
        button.setAttribute('aria-controls',list.id);
        button.appendChild(document.createElement('span'));
        list.parentNode.insertBefore(button,list);
        list.captionButton = button;
        list.size = 7;
        button.onclick = function () {
            if (openList === list) { closeMonthList(false); return; }
            closeMonthList(false);
            openList = list;
            button.setAttribute('aria-expanded','true');
            list.style.display = 'block';
            window.setTimeout(function () { if (openList === list) list.focus(); },0);
        };
        ButtonCompat.enhance(button);
        list.onclick = function () { closeMonthList(true); };
        list.onkeydown = function (event) {
            var key = (event || window.event).keyCode;
            if (key === 13 || key === 27) {
                (event || window.event).cancelBubble = true;
                closeMonthList(true);
                return false;
            }
        };
    }
    if (calendarArt) {
        bindMonthList(yearList);
        bindMonthList(monthList);
    }
    function positionCalendar() {
        var rect = trigger.getBoundingClientRect();
        var side = rect.top < calendar.offsetHeight+10 && root.clientHeight-rect.bottom > rect.top ? 'below' : '';
        if (calendar.className !== side) calendar.className = side;
        // The date button is on the right, so anchor the popup to the field's right edge.
        calendar.style.right = '0px';
        calendar.style.left = 'auto';
        if (calendarArt) legacyArt.calendar(calendar,calendarArt);
    }
    function allowedYear(year) {
        var current = todayDate().getUTCFullYear();
        return year === defaultYear || (year >= Math.max(firstCalendarYear,current-200) && year <= current);
    }
    function todayDate() {
        var now = new Date(new Date().getTime() + offset*60000);
        return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    }
    function closeCalendar(restoreFocus) {
        closeMonthList(false);
        calendar.style.display = 'none';
        trigger.setAttribute('aria-expanded','false');
        if (restoreFocus) trigger.focus();
    }
    function chooseDate(d) {
        if (!allowedYear(d.getUTCFullYear()) || d > todayDate()) return;
        // IE6 leaves a focused input visually unchanged when .value is set.
        closeCalendar(false);
        birth = d;
        update();
        trigger.focus();
    }
    function selectDay() {
        chooseDate(new Date(Date.UTC(+yearList.value, +monthList.value, this.dayNumber)));
    }
    function drawCalendar() {
        var y = +yearList.value, m = +monthList.value;
        var first = new Date(Date.UTC(y,m,1)).getUTCDay();
        var count = new Date(Date.UTC(y,m+1,0)).getUTCDate();
        var today = todayDate().getTime(), row, cell, button, d, n, k;
        ButtonCompat.setDisabled(el('prevMonth'),y === firstCalendarYear && m === 0);
        ButtonCompat.setDisabled(el('nextMonth'),y === 9999 && m === 11);
        var selectable = allowedYear(y);
        if (calendarArt) {
            yearList.captionButton.firstChild.innerText = y+' 年';
            monthList.captionButton.firstChild.innerText = (m+1)+' 月';
        }
        while (days.rows.length) days.deleteRow(0);
        // Keep all six weeks in place when switching months.
        for (k=0; k<6*7; k++) {
            if (k%7 === 0) row = days.insertRow(-1);
            cell = row.insertCell(-1);
            n = k-first+1;
            if (n < 1 || n > count) continue;
            d = Date.UTC(y,m,n);
            button = ButtonCompat.create();
            button.dayNumber = n;
            button.appendChild(document.createTextNode(String(n)));
            button.title = dateLabel(new Date(d));
            var disabled = !selectable || d > today;
            button.className = 'ui-button'+(!disabled && d === birth.getTime() ? ' selected' : d === today ? ' today' : '');
            button.onclick = selectDay;
            ButtonCompat.enhance(button);
            ButtonCompat.setDisabled(button,disabled);
            cell.appendChild(button);
        }
        if (calendar.style.display === 'block') {
            if (calendarArt) legacyArt.calendarMarks(calendar);
            else positionCalendar();
        }
    }
    function showMonth(y,m) {
        if (y < firstCalendarYear || y > 9999) return;
        var today = todayDate(), current = today.getUTCFullYear();
        calendarToday = dateString(today);
        if (lastYear !== current) {
            lastYear = current;
            browsingYear = null;
            yearList.options.length = 0;
            var first = Math.max(firstCalendarYear,current-200);
            if (defaultYear < first || defaultYear > current) {
                yearList.options[0] = new Option(defaultYear+' 年',String(defaultYear));
            }
            for (var j=first; j<=current; j++) {
                yearList.options[yearList.options.length] = new Option(j+' 年',String(j));
            }
        }
        // Keep only the year being browsed outside the normal list, even on long runs.
        if (browsingYear && +browsingYear.value !== y) {
            yearList.remove(browsingYear.index);
            browsingYear = null;
        }
        if (!allowedYear(y) && !browsingYear) {
            browsingYear = new Option(y+' 年',String(y));
            var index = 0;
            while (index < yearList.options.length && +yearList.options[index].value < y) index++;
            if (index === yearList.options.length) yearList.options[index] = browsingYear;
            else yearList.insertBefore(browsingYear,yearList.options[index]);
        }
        yearList.value = String(y);
        monthList.value = String(m);
        drawCalendar();
    }
    function shiftMonth(delta) {
        var month = +monthList.value+delta;
        showMonth(+yearList.value+Math.floor(month/12),(month+12)%12);
    }
    for (var month=0; month<12; month++) {
        monthList.options[month] = new Option((month+1)+' 月',String(month));
    }
    trigger.onclick = function () {
        if (zoneOpen) hideList();
        if (calendar.style.display === 'block') { closeCalendar(false); return; }
        showMonth(birth.getUTCFullYear(),birth.getUTCMonth());
        calendar.style.display = 'block';
        trigger.setAttribute('aria-expanded','true');
        positionCalendar();
        if (page.className === 'page keyboard') (yearList.captionButton || yearList).focus();
    };
    yearList.onchange = function () { showMonth(+yearList.value,+monthList.value); };
    monthList.onchange = drawCalendar;
    el('prevMonth').onclick = function () { shiftMonth(-1); };
    el('nextMonth').onclick = function () { shiftMonth(1); };
    el('cancelDate').onclick = function () { closeCalendar(true); };
    el('todayDate').onclick = function () { chooseDate(todayDate()); };
    document.onkeydown = function (event) {
        var key = (event || window.event).keyCode;
        if (key === 9 || (key >= 37 && key <= 40)) page.className = 'page keyboard';
        if (zoneOpen && (key === 27 || key === 9)) {
            hideList();
            zoneName.focus();
            if (key !== 9) return false;
        }
        if (key === 27 && calendar.style.display === 'block') closeCalendar(true);
    };
    document.onmousedown = document.onfocusin = function (event) {
        event = event || window.event;
        if (event.type === 'mousedown') page.className = 'page';
        var target = event.target || event.srcElement;
        if (openList && target && !openList.parentNode.contains(target)) closeMonthList(false);
        // Clicking a non-focusable element does not reliably blur a select in IE6.
        if (zoneOpen && target && !zone.parentNode.contains(target)) hideList();
        if (calendar.style.display === 'block' && !picker.contains(target)) closeCalendar(false);
    };
    zone.onchange = function () { update(); };
    for (var i=0; i<radios.length; i++) radios[i].onclick = function () { theme = this.value; update(); };
    el('reset').onclick = function () { load([]); };
    ButtonCompat.enhanceAll(document);
    for (var r=0; r<radios.length; r++) radios[r].hideFocus = true;
    var selects = document.getElementsByTagName('select');
    for (var d=0; d<selects.length; d++) selects[d].hideFocus = true;
    zoneName.hideFocus = true;
    var saved = readSettings();
    /* Align each update to the next second; a 1000ms interval drifts after timer delays. */
    var timerId;
    var tick = function () {
        if (timerId !== undefined) {
            clearTimeout(timerId);
            timerId = undefined;
        }
        if (document.hidden || document.msHidden) return;
        var date = new Date();
        timerId = setTimeout(tick, 1001 - date.getMilliseconds());
        render(date);
    };
    function start() {
        if (media && media.addListener) media.addListener(applyTheme);
        window.onresize = legacyIE ? legacyLayout : center;
        load(saved ? saved.split('|') : []);
        window.onresize();
        centerZoneName();
        // IE may restore an empty form value after the first render on refresh.
        if (el('vmlStyle') && !window.legacyInputIE) syncBirthdayField();
        if (document.addEventListener) document.addEventListener('visibilitychange', tick, false);
        tick();
    }
    var started = false;
    function boot() {
        if (started) return;
        started = true;
        // Styles and DOM are ready: reveal before rendering starts.
        page.style.visibility = '';
        start();
    }
    window.onload = boot;
    // This bottom-of-body script already has the DOM and styles; old IE falls back to window.onload.
    if (!legacyIE) boot();
}());

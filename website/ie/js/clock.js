(function () {
    var legacyIE = typeof legacyArt === 'function';
    function el(id) { return document.getElementById(id); }
    var wide = false;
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
        addSymbol(el('countdownTitle'),'rays',true);
        var footer = el('footer');
        addSymbol(footer.getElementsByTagName('a')[0],'github');
        var spans = footer.getElementsByTagName('span');
        for (var s=0; s<spans.length; s++) {
            if (spans[s].className === 'site-domain') { addSymbol(spans[s],'globe'); break; }
        }
        for (var r=0; r<radios.length; r++) {
            var label = radios[r].parentNode;
            label.appendChild(document.createTextNode(label.title+' '));
        }
        // IE6 can recreate the native select when size changes. Set it in legacyLayout,
        // and never use the resulting blur event to decide whether the list is open.
        zoneName.onclick = function () {
            if (!wide) return;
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
        zone.style.display = wide ? 'none' : '';
        zone.style.top = '';
        zone.parentNode.style.zIndex = '';
    }
    function legacyLayout() {
        var useArt = root.clientWidth >= 980;
        if (wide !== useArt) {
            wide = useArt;
            document.body.className = wide ? 'wide' : '';
            hideList();
            zone.size = wide ? 7 : 1;
            zoneName.tabIndex = wide ? 0 : -1;
            zoneName.setAttribute('aria-hidden',wide ? 'false' : 'true');
            if (birth) { applyTheme(); render(); }
        }
        // Keep the wallpaper at the viewport origin and centre the content with padding.
        var contentHeight = page.offsetHeight;
        var height = Math.max(root.clientHeight,contentHeight+24);
        var padding = Math.floor((height-contentHeight)/2)+'px';
        var bodyStyle = document.body.style;
        if (bodyStyle.paddingTop !== padding) {
            bodyStyle.paddingTop = padding;
            bodyStyle.paddingBottom = padding;
        }
        if (birth) legacyArt.background(height);
        centerZoneName();
    }
    var media = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    var theme, offset;
    function center() {
        if (legacyIE) return;
        var margin = (root.clientHeight - page.offsetHeight - (root.clientHeight <= 860 ? 24 : 72)) / 2;
        page.style.marginTop = (root.clientWidth <= 740 ? 0 : Math.max(0, margin)) + 'px';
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
        if (!zoneName || !zoneName.offsetWidth) return;
        // Fit one- or two-line zone names around the centre of the 48px field.
        zoneName.style.minHeight = '0';
        zoneName.style.paddingTop = '0';
        zoneName.style.paddingBottom = '0';
        zoneName.style.lineHeight = '19px';
        var lines = Math.max(1,Math.round(zoneName.offsetHeight/19));
        var height = wide ? 48 : 46;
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
        if (!a || +a[1] < 1000) return null;
        var d = new Date(Date.UTC(+a[1], a[2]-1, +a[3]));
        return d.getUTCMonth() == a[2]-1 && d.getUTCDate() == +a[3] ? d : null;
    }
    function anniversary(y) {
        var m = birth.getUTCMonth();
        var last = new Date(Date.UTC(y,m+1,0)).getUTCDate();
        return Date.UTC(y,m,Math.min(last,birth.getUTCDate()));
    }
    var animation;
    function burst() {
        if (animation) return;
        var box = el('hero'), pieces = [], frame = 0, j;
        for (j=0; j<36; j++) {
            var piece = document.createElement('span');
            piece.style.cssText = 'position:absolute;width:6px;height:8px;font-size:1px;overflow:hidden;left:' + (j*17%98) + '%;top:0;background:' + ['#fd607d','#ffc04e','#52bfb8'][j%3];
            pieces[j] = box.appendChild(piece);
        }
        animation = setInterval(function () {
            frame++;
            for (j=0; j<pieces.length; j++) {
                pieces[j].style.top = (frame*(4+j%4)) + 'px';
                if (frame == 40) box.removeChild(pieces[j]);
            }
            if (frame == 40) { clearInterval(animation); animation = null; }
        },40);
    }
    function render(date) {
        // Use the timestamp passed by the tick. The burst animation has its own interval.
        var timestamp = date === undefined ? new Date() : date;
        // Shift the clock once and use UTC calendar methods throughout.
        var now = new Date(timestamp.getTime() + offset*60000);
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
        if (legacyIE) {
            legacyArt.progress(fill,heart,percent/100,wide);
        } else {
            fill.style.width = percent+'%';
            marker.style.left = Math.max(8, Math.min(fill.parentNode.clientWidth-8, fill.offsetWidth))+'px';
        }
        text('ageYears',Math.max(0,age));
        text('ageDays',now < birth ? 0 : Math.floor((now-prev)/day));
        text('ageTotalDays',Math.max(0,Math.floor((now-birth)/day)));
        text('nowText',dateString(now)+' '+weekday(now)+' '+pad(now.getUTCHours())+':'+pad(now.getUTCMinutes())+':'+pad(now.getUTCSeconds()));
        root.setAttribute('data-mood', today ? 'birthday' : left < 8*86400 ? 'soon' : 'normal');
        if (today !== celebrating) {
            celebrating = today;
            el('birthdayBanner').className = today ? 'birthday-banner show' : 'birthday-banner';
            center();
            if (today) burst();
        }
    }
    function applyTheme() {
        root.className = theme === 'dark' || (theme === 'system' && media && media.matches) ? 'dark' : '';
        if (legacyIE) {
            var night = root.className === 'dark';
            legacyArt(wide,theme,night);
            legacyArt.background(Math.max(root.clientHeight,page.offsetHeight+24));
        }
    }
    function update(skipFieldSync) {
        var label = zone.options[zone.selectedIndex].text;
        var parts = /UTC([+-])(\d\d):(\d\d)/.exec(label);
        offset = parts ? (parts[1] === '-' ? -1 : 1)*(Number(parts[2])*60+Number(parts[3])) : 0;
        text('zoneName', label.replace('重庆，香港','重庆，\n香港'));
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
        birth = parseBirth(values[0] || '') || parseBirth('2008-05-30');
        zone.value = values[1] || 'Asia/Shanghai';
        if (zone.selectedIndex < 0) zone.value = 'Asia/Shanghai';
        theme = values[2] || 'system';
        for (var i=0; i<radios.length; i++) radios[i].checked = radios[i].value === theme;
        update();
    }
    bindBirthdayField(el('birthday'));

    // Keep the displayed month separate from the saved birthday until a day is chosen.
    var picker = el('datePicker'), calendar = el('calendar'), trigger = el('openCalendar');
    var yearList = el('calYear'), monthList = el('calMonth'), days = el('calDays');
    function todayDate() {
        var now = new Date(new Date().getTime() + offset*60000);
        return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    }
    function closeCalendar(restoreFocus) {
        calendar.style.display = 'none';
        trigger.setAttribute('aria-expanded','false');
        if (restoreFocus) trigger.focus();
    }
    function chooseDate(d) {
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
        el('prevMonth').disabled = y === 1000 && m === 0;
        el('nextMonth').disabled = y === 9999 && m === 11;
        while (days.rows.length) days.deleteRow(0);
        for (k=0; k<Math.ceil((first+count)/7)*7; k++) {
            if (k%7 === 0) row = days.insertRow(-1);
            cell = row.insertCell(-1);
            n = k-first+1;
            if (n < 1 || n > count) continue;
            d = Date.UTC(y,m,n);
            button = document.createElement('button');
            // IE6/7 expose button.value as HTML and disallow assigning type.
            button.dayNumber = n;
            button.hideFocus = true;
            button.appendChild(document.createTextNode(String(n)));
            button.title = dateLabel(new Date(d));
            button.className = d === birth.getTime() ? 'selected' : d === today ? 'today' : '';
            button.onclick = selectDay;
            cell.appendChild(button);
        }
    }
    function showMonth(y,m) {
        // Offer a useful range for birthdays without creating 9000 options in old IE.
        var start = Math.min(y-10,1900), end = Math.max(y+10,todayDate().getUTCFullYear()+1), j;
        if (y < 1890 || y > todayDate().getUTCFullYear()+10) { start = y-100; end = y+100; }
        yearList.options.length = 0;
        for (j=Math.max(1000,start); j<=Math.min(9999,end); j++) {
            yearList.options[yearList.options.length] = new Option(j+' 年',String(j));
        }
        yearList.value = String(y);
        monthList.value = String(m);
        drawCalendar();
    }
    function shiftMonth(delta) {
        var d = new Date(Date.UTC(+yearList.value,+monthList.value+delta,1));
        showMonth(d.getUTCFullYear(),d.getUTCMonth());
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
        var rect = trigger.getBoundingClientRect();
        calendar.className = rect.top < calendar.offsetHeight+10 && root.clientHeight-rect.bottom > rect.top ? 'below' : '';
        if (page.className === 'page keyboard') yearList.focus();
    };
    yearList.onchange = monthList.onchange = drawCalendar;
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
        // Clicking a non-focusable element does not reliably blur a select in IE6.
        if (zoneOpen && target && !zone.parentNode.contains(target)) hideList();
        if (calendar.style.display === 'block' && !picker.contains(target)) closeCalendar(false);
    };
    zone.onchange = function () { update(); };
    for (var i=0; i<radios.length; i++) radios[i].onclick = function () { theme = this.value; update(); };
    el('reset').onclick = function () { load([]); };
    el('birthdayBanner').onclick = burst;
    var buttons = document.getElementsByTagName('button');
    for (var b=0; b<buttons.length; b++) buttons[b].hideFocus = true;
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
        if (legacyIE) legacyLayout();
        load(saved ? saved.split('|') : []);
        window.onresize();
        centerZoneName();
        // IE may restore an empty form value after the first render on refresh.
        if (el('vmlStyle') && !window.legacyInputIE) syncBirthdayField();
        if (document.addEventListener) document.addEventListener('visibilitychange', tick, false);
        tick();
    }
    window.onload = function () {
        // Styles, fonts, images and scripts are ready: reveal before rendering starts.
        page.style.visibility = '';
        start();
    };
}());

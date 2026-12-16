// Conditional comments load this renderer for IE6–9. IE9 uses SVG.
var legacyArt = (function () {
    var vml = !!document.getElementById('vmlStyle'), lastKey = '', gradientId = 0;
    var muted, accent, edge, panel, tile, soft, control, dark;
    if (vml && document.namespaces && !document.namespaces.v) {
        document.namespaces.add('v', 'urn:schemas-microsoft-com:vml');
    }
    function box(x,y,w,h) {
        return 'position:absolute;left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px;';
    }
    // VML uses screen-sized shapes with an integer local coordinate system.
    function shape(kind, style, attrs, fill, stroke, weight, opacity) {
        var child = '', gradient = typeof fill !== 'string';
        if (gradient) {
            child = '<v:fill type="'+(fill[0] === 2 ? 'gradientradial' : 'gradient')+'" '+
                (fill[0] === 2 ? 'focusposition=".4,.4" focussize="0,0" focus="100%"' : 'angle="'+(fill[0] ? 0 : 90)+'"')+
                ' color="'+fill[3]+'" color2="'+fill[1]+'" colors="0% '+fill[3]+',50% '+fill[2]+',100% '+fill[1]+'" opacity="'+opacity+'"></v:fill>';
            fill = fill[2];
        } else if (fill !== 'none' && opacity < 1) child = '<v:fill opacity="'+opacity+'"></v:fill>';
        if (stroke !== 'none') child += '<v:stroke endcap="round" joinstyle="round" opacity="'+opacity+'"></v:stroke>';
        return '<v:'+kind+' style="'+style+'" '+attrs+(fill === 'none' ? ' filled="f"' : ' fillcolor="'+fill+'"')+
            (stroke === 'none' ? ' stroked="f"' : ' strokecolor="'+stroke+'" strokeweight="'+weight+'px"')+'>'+child+'</v:'+kind+'>';
    }
    function svgShape(tag, attrs, fill, stroke, weight, opacity) {
        var def = '';
        if (typeof fill !== 'string') {
            var id = 'paint'+(++gradientId), gradientTag = fill[0] === 2 ? 'radialGradient' : 'linearGradient';
            def = '<defs><'+gradientTag+' id="'+id+'"'+(fill[0] === 1 ? ' x2="0" y2="1"' : '')+'><stop stop-color="'+fill[1]+'"/><stop offset=".5" stop-color="'+fill[2]+'"/><stop offset="1" stop-color="'+fill[3]+'"/></'+gradientTag+'></defs>';
            fill = 'url(#'+id+')';
        }
        return def+'<'+tag+' '+attrs+' fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'" opacity="'+opacity+'"/>';
    }
    function round(x,y,w,h,r,fill,stroke,opacity) {
        var style = box(x,y,w,h);
        stroke = stroke || 'none';
        opacity = opacity || 1;
        if (vml) return shape('roundrect',style,'arcsize="'+Math.round(100*r/Math.min(w,h))+'%"',fill,stroke,1,opacity);
        var inset = stroke === 'none' ? 0 : .5;
        return '<svg style="'+style+'">'+svgShape('rect','x="'+inset+'" y="'+inset+'" width="'+(w-2*inset)+'" height="'+(h-2*inset)+'" rx="'+r+'"',fill,stroke,1,opacity)+'</svg>';
    }
    function icon(name,x,y,w,h,color) {
        var data = birthdayVectors[name], size = data[0], paths = data[1], out = '';
        var style = box(x,y,w,h), width = size[0]*10, height = size[1]*10;
        if (!vml) out = '<svg style="'+style+'" viewBox="0 0 '+width+' '+height+'" stroke-linecap="round" stroke-linejoin="round">';
        for (var i=0; i<paths.length; i++) {
            var p = paths[i], fill = p[1] === 'currentColor' ? color : p[1], stroke = p[2] === 'currentColor' ? color : p[2];
            if (vml) {
                out += shape('shape',style,'coordorigin="0,0" coordsize="'+width+','+height+'" path="'+p[0]+' e"',fill,stroke,Math.max(.6,p[3]*w/size[0]),p[4]);
            } else {
                out += svgShape('path','d="'+p[0].toUpperCase().replace(/X/g,'Z')+'"',fill,stroke,p[3]*10,p[4]);
            }
        }
        return vml ? out : out+'</svg>';
    }
    function put(id, content) {
        document.getElementById(id).innerHTML = content;
    }
    function shadow(x,y,w,h) {
        // A stack of translucent, expanding contours approximates the page's two box shadows.
        var out = '', color = dark ? '#160912' : '#aa5f65';
        for (var i=12; i>0; i--) {
            var spread = i*3, alpha = (13-i)*(dark ? .0017 : .0006);
            out += round(x-spread,y+12-spread,w+2*spread,h+2*spread,28+spread,color,null,alpha);
        }
        return out+round(x-3,y,w+6,h+6,31,color,null,dark ? .028 : .012);
    }
    function card(w,h,fill) {
        return round(0,0,w,h,28,fill,dark ? '#513947' : '#ffffff');
    }
    // Use the same pixel boxes for the live HTML and its VML/SVG backing.
    var layout, layoutKey;
    function place(node,x,y,w,h) {
        var style = node.style;
        style.left = x+'px';
        style.top = y+'px';
        style.width = w+'px';
        style.height = h+'px';
    }
    function hero() {
        var a = layout;
        var out = card(a.w,a.h,dark ? [0,'#322431','#352431','#603040'] : [0,'#fffcfb','#fffafa','#ffe2db']);
        var colon = dark ? '#a66d80' : '#edb7bc';
        var radius = a.stacked ? 15 : 20;
        var dot = a.stacked ? 5 : 7;
        var middle = a.tileY + Math.round(a.tileH/2);
        var x, width, i;
        for (i=0; i<4; i++) {
            x = a.pad+a.tiles[i].left;
            width = a.tiles[i].width;
            if (i) {
                var dotX = x-Math.floor((a.gap+dot)/2);
                out += round(dotX,middle-2*dot,dot,dot,dot/2,colon)+round(dotX,middle+dot,dot,dot,dot/2,colon);
            }
            out += round(x+1,a.tileY+6,width-2,a.tileH,radius,dark ? '#241823' : '#fbe6e3');
            out += round(x,a.tileY,width,a.tileH,radius,tile,edge);
        }
        if (a.w >= 370) out += icon('calendar',a.pad,a.dateY+2,18,18,accent);
        out += icon('flag',a.pad,a.journeyY+2,20,20,accent);
        return out+icon('cake',a.w-a.cakeW-2,a.cakeY,a.cakeW,a.cakeH,accent);
    }
    // VML fills cannot inherit the text's hover colour. Redraw only the affected icon.
    function hoverIcon(control,name,size,top) {
        var hovered = false;
        function paint() {
            var color = hovered ? (name === 'github' && !dark ? '#c83152' : accent) : muted;
            control.style.color = color;
            put('art-'+name,icon(name,0,top,size,size,color));
        }
        control.onmouseenter = function () { hovered = true; paint(); };
        control.onmouseleave = function () { hovered = false; paint(); };
        return paint;
    }
    // The SVG and IE8 VML arrows have different optical centres inside the same button.
    var resetTop = vml && document.documentMode !== 8 ? -1 : 0;
    var paintReset = hoverIcon(document.getElementById('reset'),'reset',16,resetTop);
    var paintGithub = hoverIcon(document.getElementById('footer').getElementsByTagName('a')[0],'github',18,0);
    function settings(theme) {
        var a = layout, pad = a.side, actions = a.cardW-pad-159, field = pad+a.labelW;
        var out = card(a.cardW,205,panel)+round(pad,19,36,36,12,soft)+icon('settings',pad+7,26,22,22,accent);
        var modes = ['system','light','dark'];
        out += round(actions,19,96,36,18,control,edge);
        for (var i=0; i<modes.length; i++) {
            var x = actions+3+i*30, active = modes[i] === theme;
            if (active) out += round(x,22,30,30,15,soft);
            out += icon(modes[i],x+6,28,17,17,active ? accent : muted);
        }
        out += round(field,74,a.fieldW,48,13,control,edge)+round(field,138,a.fieldW,48,13,control,edge);
        return out+icon('calendar',a.cardW-pad-32,90,16,16,muted)+icon('chevron',a.cardW-pad-32,153,18,18,muted);
    }
    function ageCard() {
        var a = layout, pad = a.side, w = a.cardW;
        var giftW = Math.min(164, Math.round(w*.35)), giftH = Math.round(giftW*.9);
        return card(w,205,dark ? [0,panel,panel,'#543035'] : [0,panel,panel,'#fff0dc'])+
            round(pad,19,36,36,12,dark ? '#543834' : '#fff2df')+icon('age',pad+7,26,22,22,dark ? '#ffba78' : '#e88a39')+
            icon('gift',w-pad-giftW+6,103-Math.round(giftH/2),giftW,giftH,accent);
    }
    function draw(theme,night) {
        var heroBox = document.getElementById('hero');
        var age = document.getElementById('ageArt').parentNode;
        var settingsBox = document.getElementById('settingsArt').parentNode;
        var page = document.getElementById('page'), shadowBox = document.getElementById('shadowArt');
        var viewport = document.documentElement.clientWidth || document.body.clientWidth;
        var inset = Math.min(36, Math.max(0, Math.floor((viewport-page.offsetWidth)/2)));
        // Give soft shadows room to spread without adding to the scrollable area.
        shadowBox.style.left = -inset+'px';
        shadowBox.style.width = page.offsetWidth+inset*2+'px';
        shadowBox.style.height = page.offsetHeight+Math.min(48,parseInt(document.body.style.paddingBottom,10) || 0)+'px';
        var key = [layoutKey,theme,night,inset].join('|');
        if (lastKey === key) return;
        lastKey = key;
        dark = night;
        muted = dark ? '#d6b9c1' : '#7d656e';
        accent = dark ? '#ff91a5' : '#e54868';
        soft = dark ? '#552f42' : '#ffedf0';
        edge = dark ? '#543e4a' : '#f1e4e4';
        panel = dark ? '#342531' : '#fffefe';
        tile = dark ? '#48313e' : '#ffffff';
        control = dark ? '#2b202b' : '#fffaf9';
        // Paint all shadows first so adjacent cards never cast a veil over the controls.
        var shadows = '', cards = [heroBox,age,settingsBox], pageRect = page.getBoundingClientRect();
        for (var c=0; c<cards.length; c++) {
            var boxNode = cards[c], rect = boxNode.getBoundingClientRect();
            shadows += shadow(Math.round(rect.left-pageRect.left)+inset,
                Math.round(rect.top-pageRect.top),boxNode.offsetWidth,boxNode.offsetHeight);
        }
        shadowBox.innerHTML = shadows;
        var n = layout.stacked ? 34 : 40;
        put('brandArt',icon('brand',0,0,n,n,accent));
        put('heroArt',hero());
        put('ageArt',ageCard());
        put('settingsArt',settings(theme));
        paintReset();
        paintGithub();
        var symbols = ['ie','clock','globe','rays','heart'];
        for (var i=0; i<symbols.length; i++) {
            var name = symbols[i];
            n = name === 'rays' ? 32 : name === 'heart' ? 28 : 18;
            put('art-'+name,icon(name,0,0,n,n,name === 'rays' ? '#fba542' : muted));
        }
    }
    draw.layout = function (viewport,birthday) {
        var stacked = viewport <= 740;
        var w = Math.min(stacked ? 560 : 960, Math.max(270, viewport-20));
        var key = w+'|'+birthday;
        if (key === layoutKey) return;
        var cardW = stacked ? w : Math.floor((w-18)/2);
        var side = cardW >= 420 ? 31 : cardW >= 330 ? 18 : 12;
        var pad = stacked ? 16 : w >= 900 ? 47 : 30;
        var labelW = cardW >= 420 ? 52 : 42;
        var fieldW = cardW-side*2-labelW;
        var rowW = Math.round((w-2*pad)*(stacked ? 1 : .6));
        var gap = Math.min(28,Math.round(rowW*.054));
        var unitW = Math.round((rowW-gap*3)/4.22);
        var fontSize = Math.min(60,Math.round(unitW*.58));
        var tileH = stacked ? fontSize+57 : 127;
        var extra = birthday ? 42 : 0;
        var cakeW = stacked ? Math.min(175,Math.round(w*.37)) : Math.round(w*.415);
        var cakeH = Math.round(cakeW*340/440);
        var tileY = (stacked ? Math.max(110,cakeH+24) : 134)+extra;
        var journeyY = tileY+tileH+(stacked ? 24 : 29);
        var h = journeyY+(stacked ? 70 : 75);
        var dateY = (stacked ? Math.round((tileY-extra)/2)+6 : 88)+extra;
        var cakeY = Math.round(((stacked ? tileY : 294+extra)-cakeH)/2);
        var tiles = [], i, x = 0;
        var page = document.getElementById('page'), heroBox = document.getElementById('hero');
        var age = document.getElementById('ageArt').parentNode;
        var settingsBox = document.getElementById('settingsArt').parentNode;
        var countdown = document.getElementById('days').parentNode.parentNode;
        var nodes = countdown.getElementsByTagName('div');
        var heading = document.getElementById('countdownTitle');
        var date = document.getElementById('nextDate').parentNode;
        var picker = document.getElementById('datePicker'), zoneBox = document.getElementById('tz').parentNode;
        document.body.className = (stacked ? 'stacked' : w < 810 ? 'medium' : 'wide')+
            (cardW < 420 ? ' small' : '')+(cardW < 330 ? ' tight' : '');
        page.style.width = w+'px';
        heroBox.style.height = h+'px';
        document.getElementById('birthdayBanner').style.left = pad+'px';
        heading.style.left = pad+'px';
        heading.style.top = (stacked ? dateY-34 : 33+extra)+'px';
        heading.style.fontSize = (stacked ? Math.min(28,Math.floor(w*.057)) : Math.min(36,Math.round(w*.038)))+'px';
        var dateX = w < 370 ? pad : pad+26;
        place(date,dateX,dateY,w-dateX,22);
        place(countdown,pad,tileY,rowW,tileH);
        for (i=0; i<4; i++) {
            var itemW = i ? unitW : rowW-3*(gap+unitW);
            tiles.push({left:x,width:itemW});
            place(nodes[i],x,Math.round((tileH-fontSize-33)/2),itemW,fontSize+33);
            nodes[i].firstChild.style.fontSize = fontSize+'px';
            nodes[i].firstChild.style.lineHeight = (fontSize+5)+'px';
            x += itemW+gap;
        }
        place(document.getElementById('journey'),pad,journeyY,w-2*pad,48);
        age.parentNode.style.height = (stacked ? 422 : 205)+'px';
        place(age,0,0,cardW,205);
        place(settingsBox,w-cardW,stacked ? 217 : 0,cardW,205);
        document.getElementById('birthText').parentNode.style.width = (cardW-2*side)+'px';
        place(picker.parentNode,side,74,cardW-2*side,112);
        place(picker,labelW,0,fieldW,48);
        place(zoneBox,labelW,64,fieldW,48);
        document.getElementById('birthdaySlot').style.width = (fieldW-66)+'px';
        document.getElementById('zoneName').style.width = (fieldW-55)+'px';
        layout = {w:w,h:h,stacked:stacked,pad:pad,tiles:tiles,gap:gap,tileY:tileY,tileH:tileH,
            dateY:dateY,cakeW:cakeW,cakeH:cakeH,cakeY:cakeY,journeyY:journeyY,
            cardW:cardW,side:side,labelW:labelW,fieldW:fieldW};
        layoutKey = key;
    };
    // Match the two corner glows without stretching a fixed-size wallpaper.
    function glow(cx,cy,rx,ry,color) {
        var out = '', steps = 40;
        for (var i=0; i<steps; i++) {
            var scale = 1-i/steps, x = Math.round(rx*scale), y = Math.round(ry*scale);
            var style = box(cx-x,cy-y,x*2,y*2);
            // Composite the rings to a linear falloff, from opaque to transparent.
            var alpha = (1/(steps-i)).toFixed(4);
            if (vml) out += shape('oval',style,'',color,'none',0,alpha);
            else out += '<svg style="'+style+'"><ellipse cx="'+x+'" cy="'+y+'" rx="'+x+'" ry="'+y+'" fill="'+color+'" opacity="'+alpha+'"/></svg>';
        }
        return out;
    }
    function dots(w,h) {
        // Batch dots by opacity and limit path lengths on high-resolution monitors.
        var paths = ['','','','','','',''], out = '', step = 24;
        var color = dark ? '#ebb1ad' : '#cf7975';
        function flush(level) {
            var path = paths[level], alpha = level*(dark ? .021 : .027);
            if (!path) return;
            var style = box(0,0,w,h);
            if (vml) out += shape('shape',style,'coordsize="'+w+','+h+'" path="'+path+' e"',color,'none',0,alpha);
            else out += '<svg style="'+style+'"><path d="'+path.toUpperCase().replace(/X/g,'Z')+'" fill="'+color+'" opacity="'+alpha+'"/></svg>';
            paths[level] = '';
        }
        for (var y=Math.floor(h/2)%step; y<h; y+=step) {
            for (var x=Math.floor(w/2)%step; x<w; x+=step) {
                var distance = (x+.466*y)/(w+.466*h);
                var level = Math.round(6*Math.max(0,1-distance/.42,(distance-.6)/.4));
                if (!level) continue;
                paths[level] += 'm '+(x-1)+','+(y-1)+' l '+(x+1)+','+(y-1)+','+(x+1)+','+(y+1)+','+(x-1)+','+(y+1)+' x ';
                if (paths[level].length > 6000) flush(level);
            }
        }
        for (var n=1; n<paths.length; n++) flush(n);
        return out;
    }
    var lastPaper = '';
    draw.background = function (height) {
        var paper = document.getElementById('paper');
        var width = document.documentElement.clientWidth || document.body.clientWidth;
        var key = [width,height,dark].join('|');
        if (!width || !height || key === lastPaper) return;
        // Size the clipping container before attaching any VML behaviours in IE8.
        paper.style.width = width+'px';
        paper.style.height = height+'px';
        paper.innerHTML = glow(0,Math.round(height*.05),width*.67*.83,height*.8*.83,dark ? '#482537' : '#ffdfdf')+
            glow(width,Math.round(height*.98),width*.63*.79,height*.7*.79,dark ? '#40282c' : '#ffe9ce')+dots(width,height);
        lastPaper = key;
    };

    // Mount the panel only after opening. Replacing it on every turn flashes in IE6/8.
    var calendarKey = '';
    draw.calendar = function (calendar,art) {
        var key = [calendar.offsetWidth,calendar.offsetHeight,dark].join('|');
        if (key !== calendarKey) {
            var origin = calendar.getBoundingClientRect();
            var out = round(0,0,calendar.offsetWidth,calendar.offsetHeight,20,
                dark ? '#342531' : '#fffcfb',dark ? '#724557' : '#f1dede');
            var ids = ['prevMonth','calYearButton','calMonthButton','nextMonth'];
            for (var i=0; i<ids.length; i++) {
                var button = document.getElementById(ids[i]), rect = button.getBoundingClientRect();
                var x = Math.round(rect.left-origin.left), y = Math.round(rect.top-origin.top);
                var w = button.offsetWidth, h = button.offsetHeight;
                if (i===1 || i===2) {
                    out += round(x,y,w,h,10,control,edge)+icon('chevron',x+w-21,y+9,14,14,muted);
                } else out += round(x,y,w,h,10,soft);
            }
            art.innerHTML = out;
            calendarKey = key;
        }
        draw.calendarMarks(calendar);
    };
    draw.calendarMarks = function (calendar) {
        var origin = calendar.getBoundingClientRect(), out = '';
        var buttons = document.getElementById('calDays').getElementsByTagName('div');
        for (var i=0; i<buttons.length; i++) {
            var button = buttons[i], classes = ' '+button.className+' ';
            var selected = classes.indexOf(' selected ') !== -1;
            if (!selected && classes.indexOf(' today ') === -1) continue;
            var rect = button.getBoundingClientRect();
            out += round(Math.round(rect.left-origin.left),Math.round(rect.top-origin.top),
                button.offsetWidth,button.offsetHeight,10,selected ? (dark ? accent : '#de4566') : soft);
        }
        put('calendarMarks',out);
    };

    // Keep both roundrects in the same coordinate system. Repaint only at pixel changes.
    var lastProgress = '';
    draw.progress = function (fill, heart, fraction) {
        var track = fill.parentNode, w = track.clientWidth, h = track.clientHeight;
        if (!w || !h) return;
        var end = Math.round(fraction*w);
        var key = [w,h,end,dark].join('|');
        if (key === lastProgress) return;
        lastProgress = key;
        var bars = round(0,0,w,h,h/2,dark ? '#604050' : '#f6e5e5');
        if (end > 0) {
            bars += round(0,0,end,h,Math.min(h,end)/2,[0,'#ffb79d','#ff8996','#fa6083']);
        }
        fill.innerHTML = bars;
        heart.style.left = Math.max(8, Math.min(w-8,end))+'px';
    };
    return draw;
}());

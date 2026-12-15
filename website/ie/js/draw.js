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
    function hero() {
        var out = card(960,365,dark ? [0,'#322431','#352431','#603040'] : [0,'#fffcfb','#fffafa','#ffe2db']);
        var x = 47, i, width, colon = dark ? '#a66d80' : '#edb7bc';
        for (i=0; i<4; i++) {
            width = i ? 103 : 126;
            if (i) out += round(x-17,184,7,7,3.5,colon)+round(x-17,205,7,7,3.5,colon);
            out += round(x+1,140,width-2,127,20,dark ? '#241823' : '#fbe6e3');
            out += round(x,134,width,127,20,tile,edge);
            x += width+28;
        }
        out += icon('calendar',47,90,18,18,accent)+icon('flag',47,292,20,20,accent);
        return out+icon('cake',560,-7,398,308,accent);
    }
    function settings(theme) {
        var out = card(471,205,panel)+round(31,19,36,36,12,soft)+icon('settings',38,26,22,22,accent);
        var modes = ['system','light','dark'];
        out += round(281,19,96,36,18,control,edge);
        // IE6-8 small text uses system fonts; lift the reset glyph to its new centre line.
        var resetY = !document.documentMode || document.documentMode < 9 ? 28 : 29;
        out += icon('reset',391,resetY,16,16,muted);
        for (var i=0; i<modes.length; i++) {
            var x = 284+i*30, active = modes[i] === theme;
            if (active) out += round(x,22,30,30,15,soft);
            out += icon(modes[i],x+6,28,17,17,active ? accent : muted);
        }
        out += round(83,74,357,48,13,control,edge)+round(83,138,357,48,13,control,edge);
        return out+icon('calendar',408,90,16,16,muted)+icon('chevron',408,153,18,18,muted);
    }
    function draw(wide,theme,night) {
        var heroBox = document.getElementById('hero');
        var age = document.getElementById('ageArt').parentNode;
        var settingsBox = document.getElementById('settingsArt').parentNode;
        var key = [wide,theme,night,heroBox.offsetHeight].join('|');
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
        var shadows = '', cards = [heroBox,age,settingsBox];
        for (var c=0; c<cards.length; c++) {
            var boxNode = cards[c];
            shadows += shadow(boxNode.offsetLeft,boxNode.offsetTop,boxNode.offsetWidth,boxNode.offsetHeight);
        }
        put('shadowArt', shadows);
        var n = wide ? 40 : 34;
        put('brandArt',icon('brand',0,0,n,n,accent));
        put('heroArt',wide ? hero() : card(740,heroBox.offsetHeight,panel)+icon('cake',460,8,266,206,accent));
        put('ageArt',wide ? card(471,205,dark ? [0,panel,panel,'#543035'] : [0,panel,panel,'#fff0dc'])+
            round(31,19,36,36,12,dark ? '#543834' : '#fff2df')+icon('age',38,26,22,22,dark ? '#ffba78' : '#e88a39')+
            icon('gift',282,29,164,148,accent) : card(362,178,panel)+icon('gift',235,22,116,104,accent));
        put('settingsArt',wide ? settings(theme) : card(362,178,panel));
        var symbols = ['ie','clock','globe','github','rays','heart'];
        for (var i=0; i<symbols.length; i++) {
            var name = symbols[i];
            n = name === 'rays' ? 32 : name === 'heart' ? 28 : 18;
            put('art-'+name,icon(name,0,0,n,n,name === 'rays' ? '#fba542' : muted));
        }
    }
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

    // Keep both roundrects in the same coordinate system. Repaint only at pixel changes.
    var lastProgress = '';
    draw.progress = function (fill, heart, fraction, wide) {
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
        if (wide) heart.style.left = Math.max(8, Math.min(w-8,end))+'px';
    };
    return draw;
}());

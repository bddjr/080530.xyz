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

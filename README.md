# 080530.xyz · 生日倒计时

我用生日的后 6 位数字注册了 [080530.xyz](https://080530.xyz/)，然后我想做个生日倒计时网站，给互联网埋个彩蛋。

离下一个生日还有多久？从出生到今天，一共过了多少天？输入生日、选好时区，就能看到倒计时、年龄和两次生日之间的进度条。生日当天，点一下「生日快乐」还能放礼花。

默认生日是 `2008/05/30`，时区是 `Asia/Shanghai`。生日、时区和明暗主题都可以修改，浏览器会记住这些设置。

## 实现

### 现代主页

现代主页最早是 Hy4 写的，后来请 GPT 6.3 Astra 做了一轮美化。

几乎所有的 SVG，从生日蛋糕、礼盒到各个小图标，都是 GPT 6.3 Astra 在美化时自动生成的，只有极少数是后续添加东西时让它生成的。

[主页](website/index.html) 把主题初始化脚本内联在 `<head>` 里，避免暗色模式下先闪过白底。[样式表](website/css/style.css) 负责布局，[主脚本](website/js/main.js) 负责倒计时、日期选择和设置。主页用 `Intl.DateTimeFormat` 计算所选地区的当地时间，夏令时也算在内。2 月 29 日出生的人，遇到平年就按 2 月 28 日过生日。

右上角的时钟和倒计时共用同一个时间点。每次刷新数字时，脚本都会重新算一遍离下一整秒还有多久。这样即使某次更新慢了，也不会一秒一秒地把误差累积下去。

### IE 兼容版

IE 兼容版由 GPT 6.3 Astra 编写，后续的 bug 由 DeepSeek V4.1 Flash 1214 协助修复。

主页用了各种现代 JavaScript 和 CSS 语法，用 IE 打开根本没法正常渲染，整个页面都是乱的，倒计时也跑不起来。所以我专门做了一个 IE 兼容版，希望它在 IE 11、IE 8 和 IE 6 里的显示效果都能接近正确的样子。

> [!NOTE]
> 做这个兼容版其实没什么用，现在几乎没人会用 IE 访问网站了。我这么做只是想验证一个想法：
>
> 以前人们不愿意兼容 IE，是因为太麻烦、太烧脑。现在是 AI 时代，AI 最擅长干烧脑的事了，那能不能让 AI 编写兼容 IE 的网站呢？
>
> 当然可以！不过，AI 编写兼容 IE 的网页并不像编写现代网页那样一帆风顺，还是有些 bug 得有人盯着让 AI 修。

各版本的 IE 共用一套 HTML 和计时逻辑，布局和绘图则分三种方式实现：

| 浏览器 | 布局和绘图方式 |
| --- | --- |
| IE 6–8 | 浮动和定位布局，用 VML 画卡片、插画和图标 |
| IE 9 | 沿用旧版布局，卡片渐变和图标用 SVG 绘制，插画直接使用和 IE 11 相同的 SVG 文件 |
| IE 10–11 | 用 Flexbox、CSS 和原生 SVG，IE 10 使用 `-ms-` 前缀 |

已实测：
- IE 11 (Windows 11)
- IE 10 (IE 11 模拟)
- IE 9 (IE 11 模拟)
- IE 8 (Windows 7 或 IE 11 模拟)
- IE 7 (IE 11 模拟)
- IE 6 (Windows XP)

以下是我遇到的 bug。

#### IE 6：选了 5 月 29 日，输入框里还是 5 月 30 日

IE 6 中，`input.value` 已更新，输入框仍显示旧日期。项目作者提出的解决办法是在输入框外面套一层 `<span id="birthdaySlot">`，回填时通过 `#birthdaySlot` 的 `innerHTML` 重建带有新 `value` 的输入框，并重新绑定事件。

[日期脚本](website/ie/js/main.js) 仅在 IE 6、7 回填日期时重建控件，手动输入时保留原控件，避免丢失焦点。

#### 日历里的“年”字怎么少了一截？

用 14 像素的微软雅黑显示 `2008 年` 约需 51 像素，原控件的文字区域仅有 50 像素。[年份选择框](website/ie/css/calendar.css) 的宽度由 84 像素增至 96 像素（窄屏为 90 像素），右内边距由 24 像素减至 20 像素。

#### 按钮一按就往下挪，松开还留一圈虚线

IE 原生按钮按下时，内容会下移 1 像素。兼容版改用带 `role="button"` 和 `tabindex` 的 `div`，由[脚本](website/ie/js/main.js)处理回车键和空格键。设置 `hideFocus = true` 隐藏原生虚线框，保留键盘导航时的实线焦点提示。

#### 窗口一拉窄，外观怎么直接“崩”了？

GPT 最初只为 IE 6–9 实现了宽屏布局。项目作者在缩窄窗口时发现，宽度小于 980 像素后，倒计时分隔符、进度条爱心和标题图标消失，主题切换控件退回原生单选框。

[绘图脚本](website/ie/js/legacy.js) 现根据可用宽度调整布局。空间不足时，两张卡片由并排改为上下排列，再按实际尺寸和位置重绘卡片与图标。

#### 同样的进度，兼容版的爱心怎么偏右了？

在 Edge 中对比两版时，主页使用 CSS 定位爱心，兼容版则用 JavaScript 将进度换算为像素。现在两版都用 CSS 根据同一进度值计算彩条长度和爱心位置。旧版 IE 仍使用 JavaScript 定位。

#### 页面加载时布局错乱

资源加载完成前，卡片尚未绘制，文字和控件也没有排到正确的位置。我用 `display: none` 暂时隐藏 `#page`，等脚本就绪后再显示。

#### IE 8：倒计时还在走，蛋糕和卡片却不见了

IE 8 在隐藏容器中生成的 VML 图形可能在容器恢复显示后仍不可见。渲染前先清除 `#page` 的 `display: none`，再测量卡片尺寸并绘制 VML。

#### 为什么用 Edge 打开兼容版，也会闪一下？

原先页面等到 `window.onload` 才显示，图片加载期间仅显示背景。现在直接在页尾的[主脚本](website/ie/js/main.js)中显示页面并调用 `start()`，无需等待图片加载完成。

浏览器在排版时才请求字体，替换系统字体时可能引起文字跳动。为了**并行加载资源，减少用户的等待时间**，兼容版把两款 WOFF 字体以 `data:` URL 内嵌到 [fonts-woff.css](website/ie/css/fonts-woff.css) 中：正文 WOFF 去掉 `ss01` 特性及替代字形，另一款把 `ss01` 数字直接映射到 `0`–`9`。IE 9 及以上版本和打开兼容页的现代浏览器统一加载这份样式表，数字统一使用独立的时钟字体，不使用 `font-feature-settings`；确定使用内置字体的地方也不再列回退字体。

IE 6、7 不支持 `data:` URL，正文字体也超出了 IE 8 的 URL 长度限制。因此 IE 6–8 在 `<head>` 中通过 `@font-face` 引用两份外部 EOT 文件；正文同样去掉了 `ss01` 特性及替代字形，数字由独立的时钟字体提供。

#### 礼盒下面怎么多了个椭圆？

SVG 阴影转换为 VML 时丢失了透明度渐变，呈现实心椭圆。[转换脚本](scripts/build_vectors.py) 通过叠加不同大小的半透明椭圆还原渐变。蛋糕上爱心的高光也采用分层绘制，并按爱心轮廓裁剪。

#### 同一套字体，大数字和小字各有各的问题

兼容版为了不依赖 `font-feature-settings`，统一使用独立的时钟数字字体。[字体生成脚本](scripts/build_countdown_font.py) 将这十个字形直接映射到 `0`–`9`。现代主页则确定使用随页面加载的精简主字体，通过 `ss01` 取得时钟数字，字体声明不再列系统字体作为回退。

IE 6–8 按整像素计算字宽，IE 9 标准模式才通过 DirectWrite 引入 ClearType 亚像素定位。兼容版使用的鸿蒙字体子集没有汉字微调指令（hinting），小字号下笔画不易对齐像素网格，在 Windows XP 上容易发糊。

IE 6–8 的[小字改用系统字体](website/ie/css/system-text.css)，大标题保留鸿蒙字体。“重置”图标上移 1 像素以对齐文字基线。

参考：
- https://learn.microsoft.com/en-us/archive/blogs/ie/sub-pixel-fonts-in-ie9
- https://learn.microsoft.com/en-us/typography/truetype/hinting

#### 时区列表第一次点开就消失，第二次点开又关不掉

IE 6 修改 `select.size` 时可能重建控件，点击空白处也不一定触发 `blur`。脚本仅在初始化时将列表设为 7 行，单独记录展开状态，点击列表外部时直接关闭。展开后按实际高度定位，避免行高取整造成偏移。

#### IE 8：图标明明下载成功了，标签页上怎么还是空的？

为避免用户刷新后仍看到旧版，全站原先设置了 `private, no-cache`。旧版 IE 需要从临时文件夹提取图标，`no-cache` 可能导致 ICO 文件下载成功却无法保存。

改用 `max-age=0` 后，浏览器可保存副本，复用前通常仍需验证。重新部署后，IE 8 的图标恢复正常。

```text
/*
  Cache-Control: private, max-age=0
```

参考：
- https://learn.microsoft.com/en-us/archive/blogs/jeffdav/why-doesnt-the-favicon-for-my-site-appear-in-ie7
- https://learn.microsoft.com/en-us/archive/blogs/ie/caching-improvements-in-internet-explorer-9

#### IE 6：普通刷新丢字体，强制刷新又好了

部署到 Cloudflare Pages 后，Windows XP 上的 IE 6 按 F5 刷新会丢失字体，按 Ctrl+F5 则恢复正常。在 [`website/_headers`](website/_headers) 中移除两份 EOT 字体继承的缓存规则，单独设置 `no-store` 后，普通刷新也能正常加载字体。

```text
/ie/fonts/*.eot
  ! Cache-Control
  Cache-Control: no-store
```

#### IE 6：为什么地址栏里看不到网站图标？

用户必须手动将网页加入收藏夹，IE 6 才会显示网站图标。

参考：https://web.archive.org/web/20081217122653/http://msdn.microsoft.com/en-us/library/ms537656%28VS.85%29.aspx

#### 夏令时未生效

兼容版的时区计算最初是 GPT 写的。它又偷懒了：没有处理夏令时，而是直接从时区选项的文案里读取固定的 UTC 偏移，碰到有夏令时的地区，夏天和冬天也一直按同一个时差计算。

这个问题当时没有发现。后来我新建了一个会话，重新让 DeepSeek 总结现代版和 IE 兼容版的实现，它在对比时才发现兼容版只用了固定偏移，随后由 DeepSeek 修复。现在兼容版内嵌了 IANA `tzdata` 的时区切换规则，按实际时刻处理夏令时。

#### IE 10：太阳和月亮怎么竖着排了？

用 IE 11 开发者工具切到 IE 10 文档模式，亮暗主题按钮从左右并排变成了上下排列，把设置卡片也撑高了。页头的 IE 图标同样跑到了“IE 兼容版”文字上方。

两处的共同点是，弹性容器里的 `label` 和 `span` 默认都是行内元素，里面又包着块级内容。在 IE 10 文档模式下，显式给这两种弹性项加上 `display: block`，图标和按钮就都恢复了横排。

#### IE 10：日历图标看得见，怎么点不开？

在 IE 10 文档模式下，直接用脚本触发按钮能打开日历，但用 `document.elementFromPoint()` 检查图标中心和周围几处位置，命中的都是下方的生日输入框。显式设置 `background: transparent` 也没有用。

最后给按钮加上和输入框相同的实色背景，随明暗主题一起切换。这样按钮外观不变，点图标或旁边的留白都能打开日历。

#### IE 9：全屏时背景颜色不对

在 2560 × 1440 下对比 IE 9 文档模式和 Chrome 的截图，页面两角的渐变有色差。原先 SVG 和 VML 一样，用 40 层半透明椭圆叠出渐变，逐层混色会积累舍入误差。IE 9 改用 SVG 径向渐变直接从实色过渡到透明，IE 6–8 仍用原来的 VML 画法。

#### IE 9：日历阴影被截断，年月框多了灰色按钮

日历打开后，阴影碰到生日输入框就断了。输入框的容器有明确的层级，日历却没有，给日历设置更高的层级后，阴影就能连续地投在输入框上了。

年月框右侧的灰色按钮是原生下拉箭头，IE 9 还不支持用 `::-ms-expand` 单独隐藏它。现在由外层显示选中的年月和箭头，透明的原生选择框覆盖在上面，仍然负责鼠标和键盘操作。

#### IE 9：时区框只能点文字

点时区名称可以展开列表，点右边的留白和箭头却没有反应。用 `document.elementFromPoint()` 检查发现，这些位置点到的是下面画输入框的 SVG 矩形。给时区名称加一层铺满整个框的伪元素，设置实色背景再把不透明度设为零，整个框就都能接收点击了。

#### IE 6–9：为什么窗口变高了，小卡片还是挤在一起？

在 1100 × 940 的窗口里，IE 11 的年龄和设置卡片高 229 像素，旧版却只有 205 像素。原来旧版一直按矮窗口的尺寸排列标题、数字和输入框。现在根据窗口宽高计算留白，绘图和控件共用同一套坐标。左右并排时以内容较高的卡片为准，窄屏上下排列时各自计算高度。

上方大卡片也有类似的问题：倒计时和“生日旅程”之间在桌面布局下一直只留 29 像素。现在和 IE 11 一样，正常高度留 44 像素，窗口变矮时再逐级缩到 32、28 像素，进度条下方的留白也随之调整。

#### IE 6–9：点一下按钮，为什么要等这么久？

切换主题时，旧版连颜色没变的蛋糕和礼盒也会重新画一遍。日历每翻一页都会拆掉整张日期表，重新创建按钮、绑定事件。就连普通鼠标点击也会给整页重复设置相同的样式类。

现在切换主题时保留插画，不再顺带回填生日和重算倒计时。日历复用六行日期格和已有的按钮，只更新日期及状态。鼠标点击也只在退出键盘导航时才改页面的样式类。

#### IE 9：进度条的间距一样了，为什么整张卡片还是偏上？

固定时间、对比整个窗口才发现，在 1100 × 940 的窗口里，倒计时在大卡片内的起点比 IE 11 高了 24 像素。单独改进度条的上边距，并不能补上标题、日期和倒计时之间少掉的空间。现在从标题开始逐项计算位置，页面宽度、上下留白和窄屏页脚也按相同的窗口断点调整。

另外，IE 9 自动计算的礼盒高度比 IE 11 多了近 30 像素，窄屏时甚至会盖住文字。现在明确按 SVG 的宽高比设置插画尺寸。

### 反向代理与重定向

这里的 Worker 代码完全由 Cloudflare 内置 AI 编写。

页面能在 IE 6 里跑，还有个前提：浏览器得能打开它。Cloudflare Pages 会自动把 HTTP 重定向到 HTTPS，而老 IE 不一定能和现在的 HTTPS 站点建立连接。所以让旧 IE 通过 HTTP 访问兼容版，由 Worker 通过 HTTPS 向 `080530.pages.dev` 请求页面和资源。

我只给 Worker 配了 `080530.xyz/ie/*` 这一条路由。这样，只有兼容版及其资源的请求会经过 Worker。现代浏览器访问主页 `https://080530.xyz/` 时，直接由 Cloudflare Pages 响应，省去一层反向代理。

<details>
<summary>查看 Worker 代码和 Cloudflare 重定向规则</summary>

```js
export default {
  async fetch(request) {
    const origin = new URL(request.url);
    origin.protocol = "https:";
    origin.hostname = "080530.pages.dev";

    return fetch(origin.toString(), {
      method: request.method,
      headers: request.headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "follow",
    });
  },
};
```

HTTP 跳转到 HTTPS 时，排除 User-Agent 含 `MSIE` 的请求：

```text
(not ssl and not http.user_agent contains "MSIE")
```

IE 访问以下入口时，跳转到 `/ie/`：

```text
(http.user_agent contains "Trident" or http.user_agent contains "MSIE") and http.request.uri.path in {"/" "/index.html" "/index" "/ie"}
```

</details>

## 本地预览

网站是纯静态的，发布目录是 [`website/`](website/)。在仓库根目录运行：

```sh
python -m http.server 8000 --directory website
```

打开 [主页](http://127.0.0.1:8000/) 或 [IE 兼容版](http://127.0.0.1:8000/ie/) 即可。兼容版的资源都在 [`website/ie/`](website/ie/) 里，也可以单独部署。Cloudflare 的代理、重定向和响应头规则不会在这个本地服务器上生效。

## 第三方资源

- 字体：[HarmonyOS Sans SC](https://developer.huawei.com/consumer/cn/design/resource-V1/)，详见[字体生成说明](fonts/生成字体.txt)。
- 主页礼花：[canvas-confetti](https://github.com/catdad/canvas-confetti) 1.9.4。
- IE 图标：根据 Fonticons, Inc. 的 [Font Awesome Free 6.7.2](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/brands/internet-explorer.svg) 重绘，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。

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
| IE 9 | 沿用旧版布局，用同一份矢量数据画 SVG |
| IE 10–11 | 用 Flexbox、CSS 和原生 SVG，IE 10 使用 `-ms-` 前缀 |

我实际测试了 Windows XP 上的 IE 6、Windows 7 上的 IE 8 和本机的 IE 11。IE 7、9、10 没有实机测试。AI 在 Chrome 里模拟各个版本的代码分支时，有些测试明明都通过了，换到真正的 IE 上，屏幕里却是另一回事。

#### IE 6：选了 5 月 29 日，输入框里还是 5 月 30 日

用日历选完日期，倒计时变了，年龄下面那行小字也变了，唯独输入框没变。更奇怪的是，连 JavaScript 读出来的 `input.value` 都已经是新日期了。

解决办法是在输入框外面套一个固定的 `<span id="birthdaySlot">`。每次从日历回填日期时，直接改这个 `span` 的 `innerHTML`，让 IE 重新解析一个自带新 `value` 的输入框，再给它绑定事件。

> 这个办法是项目作者提出的，不是 AI 想出来的。

[日期输入和日历](website/ie/js/main.js) 只在 IE 6 和 7 里这样回填。手动输入时，只要日期有效，倒计时就会立即更新，但不会重建输入框，否则打到一半光标就跑了。

#### 日历里的“年”字怎么少了一截？

日历显示 `2008 年` 时，“年”字右边少了一截。年份框原本有 84 像素宽，扣掉边框和给下拉箭头留的空间，文字只剩 50 像素，用 14 像素的微软雅黑写这几个字却要约 51 像素。现在把[年份框](website/ie/css/calendar.css)加宽到 96 像素，窄屏用 90 像素，右内边距也从 24 减到 20 像素。年、月选择框改用 `aria-label` 标注，鼠标停上去不再弹出一个多余的“年”或“月”。

#### 按钮一按就往下挪，松开还留一圈虚线

IE 的原生 `<button>` 按下去时，里面的文字和图标会往下挪一个像素。兼容页改用 `div` 做按钮后，内容不动了，可加上 `tabindex` 让键盘能选中它，鼠标点完又多了一圈虚线。

最后给[按钮](website/ie/js/main.js)设置 `hideFocus = true`，只隐藏 IE 自带的虚线框。用 Tab 键切换时，页面仍会画出实线焦点框。按钮保留 `role="button"`，按下回车或松开空格都能触发，日历里每次翻月重新生成的日期按钮也一样。

#### 窗口一拉窄，外观怎么直接“崩”了？

这个 bug 是我特意把浏览器窗口拉窄试了试，才发现的。倒计时还在走，蛋糕和礼盒也还在，可四组数字之间的冒号没了，进度条上的爱心没了，“生日旅程”旁的小旗子和“年龄计时”旁的沙漏也没了。最显眼的是主题切换，原来的电脑、太阳和月亮三个图标，变成了一排普通的单选框。

原来 GPT 给 IE 6–9 只做了宽屏布局，根本没考虑过把浏览器窗口拉窄的情况。窗口宽度一旦小于 980 像素，这些装饰就全没了。

现在[绘图脚本](website/ie/js/legacy.js)会按可用宽度重新排版，放不下并排的两张卡片时，就把“年龄计时”和“设置”改成上下排列，再按新的尺寸和位置画出卡片和图标。

#### 同样的进度，兼容版的爱心怎么偏右了？

在 Edge 里分别打开主页和 IE 兼容版，两边“生日旅程”显示的百分比一样，切换标签页一对比，却能看出兼容版的爱心比主页的偏右一点。

原来主页用 CSS 定位爱心，兼容版则用 JavaScript 量出进度条的宽度，把进度换算成像素。现在用 Edge 打开兼容版时，和主页一样，彩条长度和爱心位置都由 [CSS](website/ie/css/style.css) 根据同一个进度值计算。老 IE 仍然用 JavaScript 定位。爱心的中心离两端至少留 8 像素，进度接近 0% 或 100% 时也不会跑到轨道外面。

#### IE 8：倒计时还在走，蛋糕和卡片却不见了

为了不让人看到页面加载到一半的样子，兼容页一开始只显示背景。结果在 IE 8 里，加载完了也只剩背景和文字，卡片、蛋糕、图标和进度条全不见了。检查 DOM，几万个字符的 VML 代码都在，脚本也没报错。

问题出在绘制顺序。IE 8 在隐藏的容器里生成 VML 后，即使容器恢复可见，图形也不一定会显示。解决办法是先清掉 `#page` 的 `display: none`，让页面参与布局，再测量卡片尺寸、绘制 VML。

#### 为什么用 Edge 打开兼容版，也会闪一下？

原先所有浏览器都等 `window.onload` 才显示页面。哪怕样式已经生效、倒计时也能算了，只要还有一张图片没加载完，整页就得跟着等。后来发现，老 IE 也不用等到这一步。现在所有浏览器执行到页面底部的[主脚本](website/ie/js/main.js)末尾时，就直接显示页面并调用 `start()`，不用等图片全部加载完。

字体也会让页面闪一下。原来浏览器得先下载并解析 CSS，等排版时发现正文和倒计时要用这两款字体，才开始下载字体文件。这时如果已经用系统字体显示了文字，等字体换回来，数字和文字就会跳一下。

为了**并行加载资源，减少用户的等待时间**，我把两款 WOFF 字体用 `data:` URL 嵌进[一份独立的样式表](website/ie/css/fonts-woff.css)，在 HTML 的 `<head>` 里和其他样式表一起引入。这样，IE 9 及以上和现代浏览器在下载页面布局、日历样式的同时，就能把字体数据一起下载下来，不用等到排版时才开始请求。

IE 6、7 不支持 `data:` URL，IE 8 的长度限制又装不下正文字体，所以 IE 6–8 仍然单独请求两个 EOT 文件。

兼容页还把总是一起加载的资源按浏览器版本合并了。比如控件、礼花和时钟合成了[一个脚本](website/ie/js/main.js)，只有 IE 6–9 才需要额外下载[矢量路径和绘图代码](website/ie/js/legacy.js)。

#### 礼盒下面怎么多了个椭圆？

那个椭圆其实是礼盒的阴影。原图用 SVG 让阴影从中心向外逐渐变透明，转成 VML 时如果只保留颜色，阴影就成了一块实心的椭圆。

[转换脚本](scripts/build_vectors.py) 把它拆成多层大小不同的半透明椭圆，叠出渐隐效果。蛋糕上爱心的高光也分层画，不过要先沿着爱心轮廓裁剪。浏览器加载的 [legacy.js](website/ie/js/legacy.js) 里既有算好的路径，也有把它们画出来的代码。数字、文字和表单控件仍然是 HTML。

#### 同一套字体，大数字和小字各有各的问题

主页用 HarmonyOS Sans SC 的 `ss01` 字形显示等宽时钟数字，老 IE 却没法用 CSS 选中这套字形。[字体生成脚本](scripts/build_countdown_font.py) 把这十个字形单独提出来，直接映射到普通的 `0`–`9`，做成 EOT 和 WOFF 字体。这样只要照常输出数字，倒计时和年龄就能用上和主页一样的字形。

小字的问题恰好相反：字体加载成功了，年龄下面那行说明在 XP 上却糊得看不清。IE 6–8 的[小字改用系统字体](website/ie/css/system-text.css)，大标题仍用鸿蒙字体。换字体后，“重置”两个字的基线也变了，旁边的 VML 图标跟着往上挪了 1 像素才对齐。

#### 时区列表第一次点开就消失，第二次点开又关不掉

IE 6 修改 `select.size` 时可能重建控件，点到空白处又不一定触发 `blur`。现在只在初始化时把列表设为 7 行，单独记录列表是否展开，点击外部就关闭。列表高度还会被 IE 6 取整到完整的选项行，所以要等展开后量出实际高度，再让它的底边贴住时区框。

时区框还有一圈怎么也去不掉的虚线。收起时，获得焦点的是显示时区名称的 `span`，所以除了原生 `select`，这个 `span` 也要设置 `hideFocus`。

兼容页有 142 个时区选项，但只按标注的 UTC 偏移计算，**不会自动调整夏令时**。IE 6 和 7 也没有 `localStorage`，兼容页会用有效期一年的 Cookie 保存设置。

#### IE 8：图标明明下载成功了，标签页上怎么还是空的？

我原本给全站设置了 `Cache-Control: private, no-cache`，是怕网站更新后，用户明明刷新了页面，看到的却还是旧版。我希望浏览器每次复用缓存前，都先问一下服务器，文件有没有更新。

没想到，部署后用 IE 8 打开兼容版，标签页上的生日蛋糕不见了。用 IE 8 的 User-Agent 请求[网站图标](http://080530.xyz/ie/images/favicon.ico)，服务器返回 `200 OK`，下载的文件也和仓库里的 ICO 逐字节一致。再看响应头，图标也继承了全站的 `no-cache`。

按 [微软对旧版 IE 的说明](https://learn.microsoft.com/en-us/archive/blogs/jeffdav/why-doesnt-the-favicon-for-my-site-appear-in-ie7)，IE 要先把 ICO 存进 Internet 临时文件夹，再从磁盘上的文件提取图标。`no-cache` 在这些版本里可能让图标根本存不下来。难怪只检查文件能不能下载，还看不出问题。

于是我把全站默认的 `no-cache` 换成了 [`max-age=0`](https://learn.microsoft.com/en-us/archive/blogs/ie/caching-improvements-in-internet-explorer-9)：

```text
/*
  Cache-Control: private, max-age=0
```

这样浏览器可以把文件存下来，但副本立即过期，下次复用时通常还是要向服务器确认有没有更新。重新部署后，用 IE 8 打开兼容版，标签页上的生日蛋糕果然回来了。

#### IE 6：普通刷新丢字体，强制刷新又好了

这个问题在本地一直没复现，部署到 Cloudflare Pages 后才遇到。按 F5，字体没了；按 Ctrl+F5，字体又回来了。

在 [`website/_headers`](website/_headers) 里给两份 EOT 字体加上 `no-store` 后，再用 XP 上的 IE 6 普通刷新，字体就没再丢过。

```text
/ie/fonts/*.eot
  ! Cache-Control
  Cache-Control: no-store
```

这里的 `! Cache-Control` 先移除全站默认的缓存规则，再单独告诉浏览器不要保存这两份字体。

#### IE 6：为什么地址栏里看不到网站图标？

根据[微软文档](https://web.archive.org/web/20081217122653/http://msdn.microsoft.com/en-us/library/ms537656%28VS.85%29.aspx)，用户必须手动将网页加入收藏夹，IE 6 才会显示网站图标。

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

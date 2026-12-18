# 080530.xyz 项目说明

- 本网站主要通过 Cloudflare Pages 部署，发布根目录是 `website/`。`README.md` 面向读者，只写项目介绍、开发动机、实际遇到的问题和最终解法；给 AI 的维护要求放在本文件。
- 写 README、提交说明和回复时，直接说结果或做法。不要用免责声明、预设反驳或自我辩解开头。用自然、具体的中文，少堆术语，不生造概念，不写空泛的套话。
- 不要例行追加“仍需部署后验证”“以实际效果为准”之类的尾注。验证情况写在提交正文里；只有当限制会影响读者使用或判断时，才在 README 里说清具体条件和影响。
- README 的 IE 兼容版问题记录追加在“反向代理与重定向”之前的问题列表末尾，用 `####` 小标题按“问题现象、发现或原因、最终解法”叙述；不要把维护步骤或实现说明插进前面的方案段落。
- 是否提交以用户的明确要求为准。未指定时视情况决定：范围清晰、已完成且验证通过的独立改动可以自动提交；仍在尝试方案、等待用户确认效果或验证未完成时，先保留在工作区。只暂存和提交本次任务的改动，仅在用户明确要求时推送。
- Git 提交消息应包含简明标题和详细正文。正文说明变更动机、主要改动及验证情况；有未验证的部分时也应注明，不要只写标题。
- 如果你实在想不出怎么解决，或者不知道更好的解决方法，可以联网搜索。

## 兼容页

- 只做 IE 兼容时，不改现代主页。兼容页运行所需的全部资源必须放在 `website/ie/` 内，确保该目录可独立部署。脚本地址不加查询参数。
- IE 6–9 共用旧版布局，IE 6–8 绘制 VML，IE 9 绘制 SVG，IE 10–11 使用 `style.css`。所有分支在页面底部的 `main.js` 末尾直接启动，先清除 `#page` 的内联 `display: none`，再调用 `start()` 测量布局和绘图。
- 兼容页脚本共用 `ieVersion`（非 IE 为 `null`），优先使用文档模式，再从 User-Agent 读取大版本。IE 6、7 日期回填保留固定 `#birthdaySlot`，直接写入带日期的 `innerHTML`，用 `firstChild` 取新控件并重新绑定事件。实时输入用 `update(true)` 跳过回填，避免丢失焦点。
- 修改插画时同步 `website/ie/images/` 下的对应 SVG。主页内联图标按顺序与 `scripts/build_vectors.py` 的 `names` 对应。修改图形后运行 `python scripts/build_vectors.py`，它会更新 `website/ie/js/legacy.js` 里的 `birthdayVectors` 区块，不要手改该区块。
- 页面背景、蛋糕和礼盒保留矢量：IE 6–8 使用 VML，IE 9 及以上的插画使用 SVG。旧 IE 的柔影用 VML 绘制，日历的透明点击层用元素实现，不使用位图。
- 兼容页按 HTML 分支合并资源：`legacy.css` 合并旧版布局与绘图样式，IE 6–8 的 EOT 字体声明内联在 `website/ie/index.html` 的 `<head>` 中，`system-text.css` 保留系统字体和控件样式，`legacy.js` 合并路径数据与绘图器，`main.js` 合并控件、礼花、时钟脚本和时区规则。修改时不要把已合并的文件重新拆开引用。
- 兼容页字体按分支使用：IE 6–8 使用 `<head>` 里的两款 EOT；IE 9 及以上版本和现代浏览器统一加载 `fonts-woff.css`，两份字体分别是与 EOT 相同的去 `ss01` 正文，以及把 `ss01` 数字直接映射到 `0`–`9` 的时钟数字 WOFF。兼容版统一使用独立时钟字体，不使用 `font-feature-settings`；内置字体声明不写回退字体列表。现代主页主字体 WOFF2 只保留正常字形及实际用到的 `calt`、`kern`、`ss01`，其 `font-family` 同样不写回退字体。主字体和该 WOFF 样式表由字体脚本生成，不要手改生成结果。
- 兼容页脚本尽量收进闭包：`main.js` 整体使用文件级闭包，不向外暴露变量；`legacy.js` 只保留供 `main.js` 检测的全局 `legacyArt`，`birthdayVectors` 放在 `legacyArt` 闭包内。`ieVersion` 由页面内联脚本定义，供两份脚本共用。
- 兼容版时区规则由 `scripts/build_timezones.py` 从 IANA `tzdata` 生成，写入 `main.js` 的 `BEGIN GENERATED TIME ZONE DATA` 与 `END GENERATED TIME ZONE DATA` 之间，不要手改该区块。增删 `website/ie/index.html` 的时区选项或更新 `tzdata` 后，先安装 `tzdata`，再运行 `python scripts/build_timezones.py`；脚本以页面选项为准重写区块并自检。
- 兼容版不能依赖 `Intl`，也不能从时区选项文字读取固定偏移。含夏令时的偏移统一用 `ieTimeZones.offset(zoneId, 实际时间戳)` 获取；周年零点和倒计时用真实 UTC 时间戳，生日当天按当地日历日期判断，不能按固定 24 小时窗口。生日周年锚点取当地日历日的第一个有效时刻：零点被夏令时跳过时顺延到当天实际开始，重复时取第一次出现。

## 字体与验证

- 修改网页内容后，必须按照 [字体生成说明](fonts/生成字体.txt) 重新生成字体子集，更新 `fonts/chars.txt` 和 `website/fonts/HarmonyOS_Sans_SC_Regular-subset.woff2`，并校验字符覆盖及 `ss01` 时钟字形。
- 更新字体后，`website/index.html` 中的 `preload` 和 `@font-face` 应引用相同的字体文件路径，不添加 URL 参数。
- 字符清单包含动态、隐藏文本和时区选项。依次运行 `scripts/` 下的 `build_subset_font.py`、`build_fonts.py`、`build_countdown_font.py`、`verify_fonts.py`，并在浏览器中检查主页 `ss01` 与 IE 数字字体。
- 修改布局或绘图后检查宽窄屏和明暗主题。Chrome 模拟条件分支不能代替目标 IE 的 VML、原生控件或字体实测。需要刷新或操作虚拟机时，说明步骤请作者操作，再核对新画面；报告结果时区分实测与模拟。修改时区规则或相关日期计算后，对照现代版检查夏令时切换前后和 23/25 小时生日边界。
- 宿主机有 IE 11 时，可以直接用无头 IE（通过 MSHTML 离屏渲染）验证 IE 11、10、9、8、7、5 文档模式。报告结果时注明是宿主机的文档模式模拟，不等同于原生旧版 IE 实测。
- 验证任何显示效果都必须调用目标浏览器实际渲染，按原始物理像素检查截图。IE 兼容页用 `python scripts/capture_ie.py 5 输出.png`，按需指定文档模式、视口尺寸和主题。渲染放在独立桌面，不弹窗口、不抢焦点，不放大 `IViewObject::Draw` 的结果判断 VML 边缘。
- IE 6 字体缓存问题需在部署后对比普通刷新与强制刷新。本地预览用 `python scripts/serve.py`，它按 `website/_headers` 设置 `Cache-Control`；移动 EOT 时同步更新 `no-store` 的匹配路径。

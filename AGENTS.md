# 080530.xyz 项目说明

- 本网站主要通过 Cloudflare Pages 部署。
- 未经用户明确批准，不得擅自暂存或提交任何更改。
- 修改网页内容后，必须按照 [字体生成说明](fonts/生成字体.txt) 重新生成字体子集，更新 `fonts/chars.txt` 和 `website/fonts/HarmonyOS_Sans_SC_Regular-subset.woff2`，并校验字符覆盖及 `ss01` 时钟字形。
- 更新字体后，`website/index.html` 中的 `preload` 和 `@font-face` 应引用相同的字体文件路径，不添加 URL 参数。

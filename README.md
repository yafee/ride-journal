# 骑行便签

[打开骑行便签](https://yafee.github.io/ride-journal/)

在浏览器里把 GPX 或 FIT 骑行记录做成一张 1080 × 1440 的 PNG 卡片。可选择旅行手账、纸感便签、极简杂志、黑金典藏和山野地形五种主题。

1. 用手机或电脑打开网站，点击「导入」选择骑行文件，也可以先载入示例。
2. 选择主题，设置插画、标题、地名和背景图。
3. 点击「导出」保存卡片。

轨迹和背景图由浏览器在本机处理。示例骑行由程序生成。分享图片前，请检查起终点、周边地名和路线是否包含你不想公开的信息。

## 本地开发

使用 Node.js 22.22 或更新的 22.x 版本，在项目根目录运行以下命令。

```sh
npm ci
npm run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行测试，公开测试使用模拟数据 |
| `npm run build` | 类型检查并构建网页版，可用浏览器直接打开 `dist/index.html` |
| `npm run build:minitool` | 生成独立的小红书小工具包目录 `dist-minitool/` |
| `npm run preview` | 预览已构建的网页 |

网页入口是 `src/main.ts`。轨迹解析和统计在 `src/core/`，主题与标注绘制在 `src/render/`，编辑器在 `src/ui/`。字体、插画和图标在 `src/assets/`。

## 自动部署

推送至 `main` 会触发 [GitHub Actions](https://github.com/yafee/ride-journal/actions/workflows/pages.yml)。测试和两种构建均通过后，GitHub Pages 仅发布 `dist/` 中的网页及许可说明。拉取请求只执行检查。

如需重新部署当前线上分支，可在 Actions 页面手动运行工作流，或使用已登录的 GitHub CLI 执行 `npm run deploy:pages`。本地尚未推送的修改不会发布。

请勿提交个人轨迹、截图或密钥。真实骑行样本和本地测试保存在忽略目录 `samples/` 和 `tests/local-*.test.ts` 中。

## 数据和许可

地名来源包括 [GeoNames](https://www.geonames.org/)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)），部分地标来自 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)（ODbL）。湖泊岸线经过简化，原始数据为 [HydroLAKES v1](https://www.hydrosheds.org/products/hydrolakes)，[Messager 等，2016](https://doi.org/10.1038/ncomms13603)（CC BY 4.0）。

[查看字体和第三方组件的许可说明](THIRD-PARTY-NOTICES.txt)

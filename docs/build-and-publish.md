# 构建与发布LBricks

## 从源码构建

在包含 `package.json` 的仓库根目录运行以下命令。构建脚本示例适用于 macOS 或 Linux。预构建启动包的使用方法见 [README](../README.zh-CN.md#在本地运行)。

```sh
npm ci
npm run build
npm start
```

`npm run build` 重建本地启动使用的 `release/web.brk`，`npm start` 运行 `node start.mjs`。默认仅监听 `127.0.0.1:4174`。如果默认端口被占用，可以用 `PORT=4175 node start.mjs` 指定其他端口。

## 生成静态网站

完整模式需要同一版本的模型库。将 [models-v1 Release](https://github.com/fishball0703/lbricks/releases/tag/models-v1) 附件 `library.brk` 放到 `release/`，与 `web.brk`、`starter.brk` 并列。仓库根目录的 `library.sha256` 固定了该版本模型包的校验值。模型包通过 Release 分发。

为 `/lbricks/` 项目站点构建完整站点并校验。

```sh
NEXT_PUBLIC_BASE_PATH=/lbricks npm run pages
node scripts/share/verify-pages.mjs
```

生成轻量站点时使用 `npm run pages:lite`，校验命令加 `--lite`。如果发布在用户根站点，省略 `NEXT_PUBLIC_BASE_PATH`。构建会重新生成 `release/pages/`，用 HTTP 服务在对应路径下访问。

## 发布到 GitHub Pages

1. 仓库根目录须包含 `package.json` 和 [Pages 工作流](../.github/workflows/pages.yml)。在仓库 **Settings → Pages** 中选择 **GitHub Actions**。
2. 发布完整站时，在该仓库创建标签为 `models-v1` 的 Release，将与 `library.sha256` 对应的 `library.brk` 上传为 Release 附件。
3. 打开 **Actions → LBricks Pages → Run workflow**。完整模式勾选模型库，轻量模式取消勾选。此工作流由手动触发，按 Pages 地址构建并部署，完整模式会先校验模型包。
4. 用部署任务返回的链接访问站点。[GitHub Pages 用量限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Release 附件说明](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)

## 运行时与数据

社区模型首次打开时会按需读取精细模型与步骤。支持 WebGL 2 时，会先显示可旋转的简化预览，并在后台载入拼搭工作台。部分大模型在成品视图拖动和缩放时会临时简化渲染，停止交互后恢复精度。分步拼搭、零件查看和静态导出使用完整渲染数据。

应用入口在 [src/app](../src/app)，目录与拼搭交互在 [src/components](../src/components)，Three.js 渲染在 [src/engine](../src/engine)。LDraw 资源载入和装配数据处理在 [src/lib/ldraw](../src/lib/ldraw)，浏览器进度存储在 [src/lib/store.ts](../src/lib/store.ts)。

发布产物保留应用许可、字体许可和模型、零件来源记录，包括 `ldraw/ATTRIBUTION.md`、`ldraw/dependencies.json` 和 `omr/import-report.json`。发布包包含预编译数据及其来源记录，原始 CAD 和离线装配计算工具保留在制作端。数据与许可范围见 [NOTICE](../NOTICE)。

## Studio 文件和分享链接

运行 `npm run check:studio` 测试导入、子模型、自动分步、分享链接和文件回读。加上 `-- --lite` 可仅用启动包测试。可选环境变量 `TREE_MPD` 指向 21318-1 的主模型 MPD 文件，用于检查 2,952 个零件和 1,397 个步骤。

静态构建从当前模型包提取零件索引 `studio-parts.bin`。本地服务按需生成同一索引，部署时需携带 `scripts/share/studio-index.mjs`。启动包的零件范围较小，完整库能识别更多编号。静态部署不需要上传服务。分享使用 URL 片段或 gzip 压缩的 `.lbricks` 数据文件，接收端重新构建说明书。本地回环地址生成的分享链接指向公共 Pages 查看器。链接和文件均可还原源文本，不适合保密分发。

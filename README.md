# 爱五子棋室

网址：https://code.ntcyz.cn/wzq/

对战研究、习题练习、LIB 分支棋谱、注释与标记、本地棋谱检索、回放及下一手预览。首次先使用内置轻量引擎，超级引擎在后台准备；支持单线程、多线程、版本校验和离线缓存。

## 目录

- `wzq.html`：迁移的稳定版页面源码；当前阶段保留原有页面组织，避免迁移时同时大幅重构。
- `puzzles/bank.json`：348道原有习题，包含题面、答案及分类。构建时内置到页面，离线仍可使用。
- `engines/rapfi-nnue/`：原引擎及权重文件；迁移不改变任何引擎字节。
- `scripts/`：构建、本地棋谱读写、缓存和验证工具。
- `tests/`：自动测试；公开CI使用合成棋谱，不依赖私人LIB。
- `docs/`：迁移与数据保存说明。
- `pages-release/`：构建生成的网站产物，不提交Git。

## 开发与发布

需要 Node.js 22 或更新版本，不需要安装第三方依赖。

```sh
node scripts/build-cache-manifest.cjs
node scripts/verify-project.cjs
node scripts/test.cjs
```

GitHub Actions 在测试通过后发布 `pages-release/` 到 Pages。`/wzq/`、`/wzq/index.html` 和 `/wzq/wzq.html` 均可访问，推荐使用目录入口。

## 本地数据

.lib 文件仅公开根目录的 renjunet-26.lib（RenjuNet 标准 26 开局终局注释版，110,963 场）。点“实战棋谱库”先加载约 2.96 MB 走法和赛果，查看列表、筛选或录入时再加载约 1.98 MB 资料。点棋盘上方统计条可切换严格手顺或单独打开原始 LIB。默认合并不同手顺及八种旋转镜像，每场只计一次。对称局面有多种映射时优先使用原方向。点数字继续落子，点对局回放查看原始手顺。新增棋谱见 [录入说明](database/inbox/README.md)。浏览器中的研究修改只在本机保存。

迁移保持同一HTTPS域名，并沿用 `gomoku_position_v1`、`gomoku_clear_backup_v1`、`wzq-local-library-v1` 等现有存储名称。浏览器内已保存的棋谱、分支、注释和研究进度继续使用原有数据，不需要重置存储。

浏览器本地缓存和手工保存的LIB文件各有用途；需要转移到其他设备时，使用“保存整库”导出的LIB。

## 引擎许可

Rapfi 浏览器引擎遵循 GPL-3.0，许可及上游来源保留在 `engines/rapfi-nnue/COPYING.txt` 和 `SOURCES.txt`。

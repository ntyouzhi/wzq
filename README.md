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

切换到“实战棋谱库”后，可从空盘落子，或点“带入研究局面”复制当前研究手顺。两种模式在本页内分别保留进度。点“到上一分叉”（PageUp）可回溯至最近的分叉或开头。点“到下一分叉”（End）沿已选路线或唯一续着前进，遇到下一处分叉或终局停下。棋谱注释区预览前四组对阵，点任一行直达终局，点“全部”可翻页查看其余对局。“返回原局面”可继续比较其他对局。切回“对战研究”即可继续编辑原注释。

实战库由 database/base 中的走法与资料压缩包构建，包含 110,963 场原始对局。首次查询约 2.96 MB，随后自动加载约 1.98 MB 的对局资料。公开页面只提供检索、回放和分析。点击棋盘上方统计条可切换严格手顺，默认合并不同手顺与旋转镜像。个人 LIB 仍可在本机打开并保存。管理员维护流程见 [录入说明](database/inbox/README.md)。

迁移保持同一HTTPS域名，并沿用 `gomoku_position_v1`、`gomoku_clear_backup_v1`、`wzq-local-library-v1` 等现有存储名称。浏览器内已保存的棋谱、分支、注释和研究进度继续使用原有数据，不需要重置存储。

浏览器本地缓存和手工保存的LIB文件各有用途；需要转移到其他设备时，使用“保存整库”导出的LIB。

## 引擎许可

Rapfi 浏览器引擎遵循 GPL-3.0，许可及上游来源保留在 `engines/rapfi-nnue/COPYING.txt` 和 `SOURCES.txt`。

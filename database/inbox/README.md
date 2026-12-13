# 管理员维护实战库

每个 JSON 文件是一场比赛或多场比赛的数组。公开站不提供录入。管理员在仓库根目录运行 node scripts/live/admin.cjs，用浏览器打开本机生成的 admin-local.html，点“管理员棋谱库 → 录入”。支持单局和 Excel 批量粘贴。工具仅生成待审核的数据，不能直接写入网站。使用 ntyouzhi 账号审核后向 main 提交 JSON，有新增棋谱时由该账号触发部署。使用 UTF-8，手数和开局从坐标生成。日期未知用空字符串，可用 year 单独记录年份，eventStart 和 eventEnd 表示赛事起止日期。

```json
{"id":"local-example-001","black":"黑方姓名","white":"白方姓名","event":"赛事名称","round":"1","date":"2026-12-12","rule":"Soosyrv-8","result":"*","moves":"H8H7G9F9","source":"手工录入","comment":""}
```

id 以 local- 开头，后续用字母、数字、短横线或下划线。result 用 1-0、0-1、1/2-1/2 或 * 表示黑胜、白胜、和棋或未知。坐标 A1 至 O15，默认黑先交替，不含虚着。提交前确认有权公开分享。构建会拒绝重复编号、越界或重复落点、与已有棋谱完全同手顺的对称副本。历史来源中原有的同谱不同场次按原样保留。

批量导入可一次上传 JSON 数组。建议先运行 node scripts/build-cache-manifest.cjs 校验，失败时按提示修改后再提交。GitHub Pages 只在 main 构建和测试成功后更新。

不收录 Swap2、15 手及以内的胜负局、20 手及以内的和棋。每次落子计一手。可用 category、group、originalEvent、eventUrl 保存赛事类别、组别、原名和赛事资料链接。year 表示赛事归属年，可与对局日期跨年。

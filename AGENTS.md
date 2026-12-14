# Codex 项目约定

- 这是中超 MVP 海报编辑工作台。主要入口为 `index.html`、`app.js`、`styles.css`，本地 HTTP 服务与懂球帝接口代理在 `server.py`。
- 修改后优先用 `python3 server.py 4173` 启动，并验证 `http://127.0.0.1:4173/mvp-template/`；改动 API 时也检查 `/mvp-template/api/csl/competition`。
- `assets/` 是正式模板、清理底图、队徽和数据资源。不要覆盖原始模板，不要在没有明确要求时裁切、缩放或重新绘制模板；要新增清理素材时保留原件供恢复。
- 幻灯尺寸为 1080×432，缩略图为 360×270，投票比例图为 1000×1000。导出必须保持对应原始尺寸和比例。
- 队徽应保持完整显示，不得裁切；长球员/球队名称需要居中并适当缩小，不能溢出。
- 公网隧道是可选运行方式，不要把临时 `trycloudflare.com` 地址写死到源码中。
- 不要把 `.image-cache/`、`tmp/thumbnail-clean-variants/` 或运行日志作为正式模板素材；这些是缓存或过程文件。

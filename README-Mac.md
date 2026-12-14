# 中超 MVP 工作台（Mac / Codex）

这是可直接在另一台 Mac（包括 Apple 芯片 M5）上打开和修改的完整项目，包含工作台源代码、模板原图与清理图、队徽、球员/球队数据、生成脚本及部署配置。

## 在 Codex 中打开

1. 解压 `中超MVP完整程序-Mac版.zip`。
2. 在 Codex 里打开解压出的 `中超MVP完整程序-Mac版` 文件夹。
3. 需要预览时，在终端运行：

   ```bash
   python3 server.py 4173
   ```

4. 在浏览器访问 <http://127.0.0.1:4173/mvp-template/>。

也可以双击 `启动工作台.command`，由脚本启动服务并自动打开浏览器。关闭启动脚本对应的终端窗口会停止本地服务。

## 让其他设备访问（可选）

安装 Cloudflare Tunnel 客户端后，双击 `启动公网访问.command`。脚本会在独立的 4174 端口启动公开工作台入口，同时启动临时公网隧道，并显示可分享的网址。公网入口无需登录，只提供工作台页面、`assets/` 素材和中超数据 API，不提供项目源码或启动脚本。安装客户端的方式：

```bash
brew install cloudflared
```

公网临时地址只在这台 Mac、工作台服务和隧道均保持运行时有效；关闭脚本后隧道停止，下次启动会生成新地址。长期固定网址需要配置 Cloudflare 账户下的命名隧道和域名。

如果已经安装了项目附带的 macOS 后台服务，当前公网网址可在 `~/.mvp-template-runtime/.runtime/public-access.txt` 查看。后台服务会自动维持工作台和隧道进程；Mac 重启或服务重新启动后，临时域名仍可能变化。后台运行副本放在 `~/.mvp-template-runtime`，用于绕过 macOS 对后台进程读取 `Documents` 的隐私限制；项目源文件仍以当前中超 MVP 文件夹为准。

## 依赖和说明

- 本地工作台只需要 Python 3，不需要 Node.js、npm 或额外 Python 包。
- 如果 `python3` 不存在，可从 <https://www.python.org/downloads/macos/> 安装。
- 中超球队/球员数据可从懂球帝接口同步；项目也带有本地 JSON 数据与队徽，网络接口不可用时可作为回退。
- `deploy/` 中的 systemd/nginx 配置用于 Linux 服务器，不用于 macOS 本地启动。
- `scripts/` 中的底图重建脚本是素材维护工具，需要额外安装 OpenCV 和 NumPy；日常使用工作台不需要它们。
- 不要删除 `assets/` 下的文件：页面和导出功能会按文件名读取这些模板、底图、头像和队徽。

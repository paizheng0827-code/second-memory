## Second Memory 1.17.2 · 修复 GitHub 登录后仍显示访客

- 修复了浏览器显示授权成功后，桌面端仍显示旧验证码和“本机访客”，再次点击授权按钮提示“无效的账号页面”的问题。
- 登录完成后自动收起验证码，显示已登录的账号。退出登录后应用会切回原来的访客词库。
- 发布前新增正式主窗口测试，覆盖授权等待、登录、退出和词库隔离。

请关闭旧版再打开新版，点击右上角头像 → 使用 GitHub 登录。请在 [GitHub 设备授权页](https://github.com/login/device) 输入本次新生成的验证码，核对应用 [Second Memory SAT](https://github.com/apps/second-memory-sat) 和发布者 `paizheng0827-code`。完成后等待应用显示 GitHub 用户名即可，无需重复点击授权。

首次登录会打开独立的本机词库，访客记录会保留。

### 安装

适用于 Windows 10 / 11 x64。从 Assets 下载 `Second-Memory-Setup-1.17.2.exe` 安装，或完整解压 `Second-Memory-1.17.2-win-x64.zip` 后打开 Second Memory.exe。程序暂未使用代码签名证书，系统可能提示未知开发者。可用 `SHA256SUMS.txt` 校验下载文件。

[使用说明](https://github.com/paizheng0827-code/second-memory#readme) · [历史版本](https://github.com/paizheng0827-code/second-memory/releases)

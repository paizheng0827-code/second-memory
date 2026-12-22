## Second Memory · 多平台版

在「大词典」找到想学的词，加入「我的词库」，再到「计划」设置每天的目标。手机上可以连续轻点英文选项，在同义词、反义词和未选之间切换。

| 设备 | 在 Assets 选择 | 使用方法 |
| --- | --- | --- |
| Windows 10 / 11 x64 | `Setup` 安装程序或 `win-x64.zip` | 运行安装程序，或完整解压后打开 Second Memory.exe |
| Apple 芯片 Mac | `mac-arm64.zip` | 解压并将应用拖到“应用程序” |
| Intel Mac | `mac-x64.zip` | 解压并将应用拖到“应用程序” |
| Android 9+ | `android.apk` | 核对来源后通过系统安装程序安装 |
| iPhone / iPad，iOS 16+ | `iOS-Xcode.zip` | 在 Mac 上用 Xcode 打开已含词典的工程，选择签名团队和设备后运行 |
| Apple 芯片 Mac 的 iOS 模拟器 | `iOS-Simulator-arm64.zip` | 解压并将 .app 拖入已启动的模拟器 |

iPhone 暂无面向公众的 TestFlight 或 App Store 安装链接。Xcode 工程和模拟器包均不能从 Safari 直接安装到 iPhone。Windows 版尚未使用代码签名证书，macOS 版仅有本地签名，未由 Apple 公证。系统可能提示未知开发者。Android 使用项目专用密钥签名。可用 SHA-256 对照每个版本的 `SHA256SUMS.txt`。

无需注册就能离线学习。Google 登录需发布者先配置应用的 OAuth 客户端 ID，尚未配置的平台会显示“Google 登录待配置”。词库和学习进度只保存在各自设备。系统级截图和选中取词目前仅支持 Windows。

[查看使用说明](https://github.com/paizheng0827-code/second-memory#readme)

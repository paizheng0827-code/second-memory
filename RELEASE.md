## Second Memory 1.18.0 · GitHub 私有云同步

Windows 版新增「设置 → 账号 → GitHub 私有云同步」。可在已有词库的电脑上开启自动备份，在新电脑上登录同一个 GitHub 账号恢复词库、星级、计划、复习记录和每日大考。访客和 Google 词库仍只在本机保存。

### 首次设置

1. 登录 GitHub，在自己的个人账号下[创建私有仓库](https://github.com/new?name=second-memory-data&visibility=private) `second-memory-data`，确认已选 **Private** 并添加 README。
2. [安装 Second Memory SAT](https://github.com/apps/second-memory-sat/installations/new)，选择 **Only select repositories**，仅授权这个私有仓库。同步需要 **Contents** 读写权限。若授权页暂未提供该权限，可继续使用本机学习功能。
3. 回到应用，在账号页点「开启同步」。换电脑前先确认显示「已同步」及正确词数。

发生冲突时可以查看两边的词数，确认保留哪一份。系统会保留替换前的本机备份。两份记录不会自动合并。备份文件经过压缩，未做端到端加密，请勿将仓库公开或共享。

### 安装

Windows 10 / 11 x64 用户请先关闭旧版。下载安装包 `Second-Memory-Setup-1.18.0.exe`，或完整解压 `Second-Memory-1.18.0-win-x64.zip` 后打开 Second Memory.exe。安装包未使用代码签名证书。可使用 `SHA256SUMS.txt` 核对下载文件。

[详细使用说明](https://github.com/paizheng0827-code/second-memory#readme) · [历史版本](https://github.com/paizheng0827-code/second-memory/releases)

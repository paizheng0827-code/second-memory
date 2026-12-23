# Second Memory

Second Memory 是一款面向 Windows、macOS、Android 和 iOS 的英语学习应用。用离线大词典建立自己的词库，再按每日计划翻卡、听美式发音、复习和测试。界面可在“设置 → 风格”中切换梦核风、汽水风、科技风和星月夜。

## 下载与运行

当前版本只发布 Windows x64。前往 [GitHub Releases](https://github.com/paizheng0827-code/second-memory/releases/latest) 下载安装包或免安装压缩包。[历史版本](https://github.com/paizheng0827-code/second-memory/releases)保留其他平台已有的文件。

| 设备 | 在 Assets 选择 | 使用方法 |
| --- | --- | --- |
| Windows 10 / 11 x64 | `Setup` 安装程序或 `win-x64.zip` | 运行安装程序，或完整解压后打开 Second Memory.exe |
| Apple 芯片 Mac | `mac-arm64.zip` | 解压并将应用拖到“应用程序” |
| Intel Mac | `mac-x64.zip` | 解压并将应用拖到“应用程序” |
| Android 9+ | `android.apk` | 核对来源后通过系统安装程序安装 |
| iPhone / iPad，iOS 16+ | `iOS-Xcode.zip` | 在 Mac 上用 Xcode 打开已含词典的工程，选择签名团队和设备后运行 |
| Apple 芯片 Mac 的 iOS 模拟器 | `iOS-Simulator-arm64.zip` | 解压并将 .app 拖入已启动的模拟器 |

iPhone 暂无面向公众的 TestFlight 或 App Store 安装链接。Xcode 工程和模拟器包均不能从 Safari 直接安装到 iPhone。Windows 版尚未使用代码签名证书，macOS 版仅有本地签名，未由 Apple 公证。系统可能提示未知开发者。Android 使用项目专用密钥签名。可用 SHA-256 对照每个版本的 `SHA256SUMS.txt`。

访客可使用离线词典、手动添加、每日计划和测试。Android 首次打开词典会在应用私有目录中准备数据库，请预留至少 250 MB 额外空间。手机提醒需要通知权限，Android 可能根据省电策略延后提醒。电脑端提醒在应用运行时生效。系统级截图取词和选中取词目前仅支持 Windows。

## 星月夜和星咕

选择“设置 → 风格 → 星月夜”开启夜间配色。切换后立即保存，词卡、测试、词典和取词弹窗会一起切换。以前选择的风格会保留到你主动更换。

左上角和 Windows 图标里的小怪兽叫星咕。四种风格里都可以在侧栏和它互动。靠近它时眼睛会跟着鼠标移动，点一下可以摸头，点“喂星星”可以投喂。答题时它会给出表情反馈。点“睡一会”可以让它保持安静，点“叫醒它”或小怪兽即可恢复。互动不改变学习星级和进度。

[查看星咕图标和夜景素材](assets/ARTWORK.md)

## 账号和隐私

Windows 版打开「设置 → 账号」或点击右上角头像。官方安装包和免安装版已预设 GitHub 客户端 ID，直接点击“使用 GitHub 登录”即可开始授权。Google 登录需要单独配置。默认使用本机访客，可离线学习。

如果旧版在浏览器授权成功后仍显示“本机访客”，请升级到 1.17.2 或更新版本，再用新生成的验证码登录。应用确认授权后会收起验证码，切换到独立词库并显示登录账号。点击右上角头像可以核对用户名。

- GitHub 登录会显示一组一次性验证码。点击“打开 GitHub 授权页”，确认浏览器地址为 [github.com/login/device](https://github.com/login/device)，输入本次登录生成的验证码。官方版本的授权应用是 [Second Memory SAT](https://github.com/apps/second-memory-sat)，发布者为 `paizheng0827-code`。请勿向他人提供验证码。登录本身无需安装 GitHub App。私有云同步需要单独授权专用仓库。
- Google 登录会打开系统浏览器，选择账号并同意提供基本身份、邮箱和个人资料。账号邮箱需已验证。两种登录都可以在应用中取消。
- 每个账号和访客分别保存本机词库、星级、计划和每日大考。退出或关闭应用后回到访客。GitHub 用户名变更不影响已有记录。GitHub 登录令牌仅用于本次会话，保留在桌面主进程内存中。授权过期后请重新登录。

### 从访客导入到空账号（Windows 1.19.0 起）

在保存访客记录的那台电脑上，点击右上角头像，登录目标 GitHub 或 Google 账号。回到「设置 → 账号」，在「导入本机访客数据」下核对词数，点击 **从访客导入**。确认目标用户名后，应用会刷新并打开导入后的词库。

只允许导入到没有单词和学习记录的账号。系统会复制访客词条、星级、添加时间、复习安排、学习历史、每日计划和考试记录。账号已经设置的主题、目标、提醒和吉祥物偏好会保留。访客原件仍可使用，以后两份数据分别更新。

GitHub 账号会在导入前检查云端。云端已有记录时，请先同步，应用不会把两份词库合并。若已开启云同步，导入后会自动备份。未开启或已暂停同步时，只导入到本机。其他账号数据和密钥不参与复制。

### GitHub 私有云同步（Windows 1.18.0 起）

Windows 1.21.0 起，点击右上角头像，选择 **登录 GitHub 并开启云同步**，完成设备验证。已登录时直接点「开启同步」或「恢复同步」。如果个人账号还没安装 Second Memory SAT，应用会自动打开 [GitHub 安装页](https://github.com/apps/second-memory-sat/installations/new)。核对个人账号和应用名，在 GitHub 确认安装。

- **首次使用**。个人账号的安装获得建库和内容读写权限后，应用会自动创建私有仓库 `second-memory-data`，核对账号和可见性，再连接和备份。普通登录、访客导入和后台同步不会新建仓库。
- **已经有这个仓库**。应用会复用已授权的私有仓库。若需要选择仓库，请选 **Only select repositories**，只勾选 `second-memory-data`，再点 **Install** 或 **Save**。无需授权其他仓库。已有读写权限的用户可以继续同步，无需为现有仓库新增建库权限。
- **GitHub 要求先选仓库，但列表中还没有它**。点悬浮窗的「手动创建」，在预填页面核对个人账号、名称和 **Private** 后点 **Create repository**。通过悬浮窗回到安装页，只勾选新建的私有仓库。

应用会自动检查授权，五分钟后可点「检查连接」继续。若安装过旧版且需要自动建库，可从「配置 Second Memory SAT」进入[管理已有授权](https://github.com/settings/installations)，批准新增的 Repository creation 权限。GitHub 拒绝自动建库时，也可以在账号页展开「GitHub 要求先选择仓库？」手动创建并授权。若检测到同名公开仓库，应用会停止连接，不会上传学习记录或修改仓库的可见性。

访客和 Google 的数据仍保留在原设备。如需迁移本机访客词库，请在连接后选择「从访客导入」。换电脑前建议点一次「立即同步」，确认状态显示「已同步」并核对词数。

新电脑上首次登录同一账号时，会检查是否有云端记录。若这台电脑没有该账号的学习数据，应用会自动恢复并继续备份。已有记录时可以手动开启同步。学习时变更会先存在本机，再集中上传。离线或关闭得太快时，尚未上传的变化保留在本机，下次登录并连网后重试。暂停只影响本机。其他设备更新时，正在学习的窗口会提示你在账号页确认载入。

若两边同时有修改，应用会暂停自动替换并列出两边的词数和熟记数。选择「使用云端版本」或「使用本机版本」会用所选版本整份替换另一份，**不会合并两边的修改**。覆盖有记录的本机版本或手动覆盖云端版本前，会在 `%APPDATA%\second-memory\sync-backups\github-账号数字ID` 保存被替换的数据，保留最近 5 份。请妥善保管本机备份。

同步文件为私有仓库中的 `study-v1.json.gz`，包含词条、星级、添加时间、复习、学习活动、每日计划、考试、主题、提醒和吉祥物状态。应用不会上传访客数据、登录令牌、AI 密钥或取词截图。数据采用 gzip 压缩，未做端到端加密。Git 提交历史保留旧版本，删除单词或暂停同步不会清除历史。请保持仓库私有并避免共享访问权。本机文件仍可被拥有本机文件权限的人读取。

## 美式发音

点击英文右边的喇叭，可朗读单词或词组。学习卡、今日单词表、我的词库、大词典、测试、AI 预览和取词弹窗均支持。点击测试选项的喇叭只播放读音，不会提交答案。隐藏单词表的英文时，相应的喇叭也会隐藏。

发音使用本机的英语（美国）语音，不上传词条。如果无法朗读，请检查输出设备和音量，在设备的系统语音设置中安装英语（美国）语音包后重启应用。

## 计划与今日学习

在“大词典”搜索并选中词条，点击“加入我的词库”。也可以手动添加、用 AI 添加，或在取词弹窗保存。今日学习和测试只从“我的词库”选择要学的词。

在“计划”里拖动滑块，每天可学 1～100 个新词，默认 12 个。所有到期复习另计。每组最多 20 个词。例如计划 45 个新词，当天还要复习 10 个词，今日学习会列出 20、20、5 三组新词和一组 10 词的复习。可用新词不足时按实际数量安排。调低计划时保留今天练过的词。

在“今日学习”上方切换分组，词卡、单词表和测试会一起切换。每组独立显示达标进度，当天重新打开会恢复上次选择的组。按空格或点击展开词卡。“还不熟”会在一分钟后提醒重看，“下一张”只切换词卡。点击英文可以回到对应单词卡，列表可隐藏任意一列、打乱或按字典序排列。

新词在测试中达到 2 星才算学会。复习要比本轮开始时至少多 1 星，答错后目标保持不变。例如 3 星词答错降到 2 星，仍需达到 4 星。已达 5 星的词需答对并保持 5 星。完成后按本地日历安排复习。

| 达标时的星级 | 下次复习 |
| --- | --- |
| 2 星 | 1 天后 |
| 3 星 | 2 天后 |
| 4 星 | 4 天后 |
| 5 星 | 7 天后 |

## 记忆星级和添加时间

“我的词库”保留“全部”，并按星级分为“熟记”（5 星）、“正在记”（3–4 星）和“没记住”（0–2 星）。星星从红色逐级变为绿色。每道题只调整题目单词的星级，答对加 1 星，答错减 1 星，范围为 0–5 星。重练错题也计分。翻卡、自评、跳过和未作答不影响星级。每题反馈和本轮总结都会显示星级变化。

点击“我的词库”每行右侧的“删除”，确认后会清除该词在当前账号下的个人词条、添加记录、星级和复习安排。内置词典原始词条不受影响。

新词默认 0 星，按首次加入时间从新到旧显示。重复收藏不会清空星级或重置时间。旧版没有记录每个词的测试得分，升级后从 0 星开始，原有复习安排保留。旧词可从词条编号推算的创建时间标有“约”，时间缺失或只有估计值时可点“补填”录入原添加时间。

## 今日测试

- 在“测试范围”中选择“本组未达标”，词义和同反义词测试都只会从当前组未达标的词里出题。全部达标后，可以切回“本组全部”继续练习。
- 词义测试每题有 3–8 个中文选项。题干隐藏词性，选项去掉词性和词形变化说明。只有“某词的过去式”等说明时，会尝试从离线词典补入原形的中文释义。仍缺少可用释义的词会跳过。本组不足以提供干扰项时，会补入其他词的中文释义。
- 同 / 反义词测试中，左键标记同义词，右键标记反义词，再按同一键取消。手机上轻点同一选项依次切换同义词、反义词和未选。每题会随机混入既非同义词也非反义词的选项，这些选项应留空。按“确认答案”后查看题目和所有选项的中文、正确分类及自己的判断。所有选项都判断正确才得一分。词形变化可按提示用原形作答。资料来自词条及本地词典，关系可能分属不同义项。没有可用关系或缺少中文翻译时会略过相关题目或选项。
- 两种测试都能选择题数或测试本组全部可出题的词。答完或提前结束可看总结、展开每题记录、重练错词，或点击“只练未达标词”做一轮词义测试。达标后可继续下一组。

## 每日大考

在左侧打开“每日大考”。考题覆盖“我的词库”里当天所有分组的新词和到期复习词，包括已经达标的词。可以用一种玩法考完全部词，也可以选择“混合闯关”，将打乱后的词表分给三种玩法。少于 3 个词时只显示有题的关卡。大考沿用设置中的风格。

- **极速消消乐**。从左右两边各点一张卡片，配对英文和中文。每次最多显示五对，消除后自动补题。遇到意思重叠的词会分开出题，单独一词会配上干扰项。
- **单词修复师**。看中文、听美式发音，用鼠标或键盘填入缺少的字母。退格键撤销，回车键确认。长词和高星词通常会多缺几个字母。点“看答案”会记作答错。
- **怪兽 BOSS 战**。选对中文释义扣除怪兽 1 点体力。答错会触发护盾，重新答对才能继续。每三连击有一次特殊攻击和 50 分奖励。

首次答对得 100 分，订正成功得 30 分。答错后需订正才能通关。大考中每词每天只按第一次作答调整记忆星级，答对升 1 星、答错降 1 星，上下限为 5 星和 0 星。订正、重玩、切换模式均不会对同一个词重复计星。“今日学习”的分组测试仍可照常提升星级。大考通关后，未达到当日星级目标的词仍需继续学习。

离开大考或暂停后，可在当天继续。计划中的词发生增减时会重新组卷，已经计星的词保留记录。通关后可查看首次正确率、用时、最高连击、星级变化和错词列表，单独重练错词。各模式的今日最佳按首次答对的词数排名，答对数量相同则取较短用时。

## 取词设置

在“设置 → 取词设置”中分别开关截图取词和选中取词，或修改截图快捷键，点击保存后生效。两种方式都需要在 Windows 上保持应用运行，可以最小化。

### 截图取词

1. 确认已安装 Windows 英语 OCR 语言包。把鼠标移到目标屏幕，按默认快捷键 `Ctrl+Shift+X`，拖动框选英文。按 `Esc` 可取消框选或关闭取词窗口。
2. 每次按阅读顺序标出 1～1000 个英文词。点原图上的词或下方编号可以跳转，也能用左右方向键切换。文字太小时可放大原图。识别出超过 1000 个词时，应用只处理前 1000 个，并提示另行框选剩余部分。
3. 应用先从个人词库、SAT 词表和大词典匹配短语。例如识别到 `college of pharmacy`，会优先显示整条短语。选中它并确认，会把短语存为一项并标记这三个位置。选择 `college` 就可以逐词处理。
4. 若识别有误，选择相近拼写，或编辑英文后点“查询”。原图对应位置上方会预览所选拼写和释义。没有查到释义时可以手动补充。
5. 点击确认按钮或按 `Ctrl+Enter` 加入词库并前往下一处。点“跳过此词”只跳过当前位置，完成后可以回看。重复的单词在图中各有标记，词库只保存一份。

截图只在本机识别，处理后删除临时文件。若识别不到英文，可在弹窗中手动查询。

### 选中取词

选中取词默认关闭。开启后，用鼠标选中其他应用里的英文单词或词组，应用会通过 Windows 无障碍接口读取所选英文并自动查询。此功能不会修改剪贴板或上传选中文字，密码字段也会被排除。部分应用无法提供所选文本，可改用截图取词。识别有误时可选择相近拼写，未收录的内容也可以手动填写中文释义后保存。

应用内置 4,000 多个去重后的 SAT 学习词表词条，可离线使用。数据来自 KyleBing/english-vocabulary 的第三方 SAT 学习词表，并非官方 SAT 考纲；原始数据并非每个单词都包含音标、例句、词根等所有字段，缺失处显示待补充。许可和来源见 `THIRD_PARTY_NOTICES.txt`。

## 离线大词典

左侧“大词典”提供 772,486 条参考词目，并可在“我的单词”中查询你添加或收藏的词。原有 SAT 学习词条也可在大词典查到；个人词条与参考词典内容合并显示，原有数据、收藏及复习计划不会删除。可按英文单词或前缀、中文释义及标签查询，点击词条查看信息并加入个人词库；几十万参考词目不会自动进入复习。屏幕取词在原有词库未命中时也会查询大词典。

常用、少见和罕见按 ECDICT 提供的 BNC、FRQ 词频排名中较靠前者划分：1–5,000、5,001–20,000、20,001 以后。SAT 是可重叠的第三方学习词表标签，并非官方考纲。“绝无仅有*”仅表示两份词频排名都没有记录，不能证明这些词真正罕见；该组占多数。WordNet 提供的同反义词按义项展示；其例句可能使用同义词。ECDICT 词根是例词关联，不保证完整词源拆分。多源数据都缺失的内容不会编造。数据和许可见 `THIRD_PARTY_NOTICES.txt`。

## AI 问答

选择左侧“添加单词”，可以使用“手动填写”离线输入完整词条，并添加多组词性与含义；也可以使用“AI 自动填写”，输入英文单词和自己的 OpenAI API 密钥，生成并核对词条后确认保存。密钥与“问问 AI”共用，仅在当前运行期间保留在输入框内，关闭应用后需重新输入。单词或提问会发送至 OpenAI；API 需要网络，使用费用与 ChatGPT 订阅分开。模型是否可用取决于 API 账户权限。AI 生成内容可能出错，请核对。

## 开发环境

在 Windows x64 上使用 Node.js 24 或更新版本，在项目目录运行以下命令。PowerShell 如无法执行 `npm`，可使用 `npm.cmd`。

```powershell
npm ci
npm test
npm start
```

首次运行测试、启动或打包时，会从 `data/` 中的压缩数据和项目自带词表重建本地 SQLite 词典，无需另外下载词典。也可以使用 `npm run dictionary` 单独生成。已有数据库会保留。词典来源和使用条件见 [第三方声明](THIRD_PARTY_NOTICES.txt)。

- `npm run test:desktop` 使用临时用户目录运行 Electron 界面测试，需先准备词典并安装英语（美国）语音。
- `npm run test:night` 在临时词库中检查四种外观、夜间模式保存、吉祥物交互与小窗口布局。
- `npm run test:exam` 使用临时词库检查每日大考、跨组覆盖、暂停续考、错词重练、计星和主题切换。
- `npm run test:account` 使用临时目录和模拟授权响应检查配置、取消、切换账号、词库和大考记录隔离。用 `npm run test:account -- --packaged` 检查打包版。
- `npm run test:login-flow -- --packaged` 在正式主窗口中模拟 GitHub 接口，验证首次连接向导、悬浮安装入口、访客导入、账号切换、自动备份、暂停、换机恢复、冲突处理和导航限制。
- `npm run test:capture` 使用合成图片和 Windows 英语 OCR 测试原图标记、短语匹配、拼写纠错和 1000 次依次确认。请先运行 `npm test` 准备词典。
- `npm run build` 生成 Windows x64 应用和 NSIS 安装程序，输出在 `release-1.21.0/`。首次安装依赖和下载打包组件需要联网。
- 打包后可双击 `启动 Second Memory.cmd` 启动本地构建。


## 多平台构建和发布

- 桌面版使用 Electron。Windows 运行 `npm run build`，Mac 运行 `npm run build:mac`。打包前运行 `node scripts/configure-google.js` 写入可公开的 Google 和 GitHub 桌面客户端 ID。
- Android 使用 JDK 17、Gradle 8.11.1 和 Android SDK 36。运行 `npm run mobile -- android`，然后运行 `gradle -p mobile/android :app:assembleDebug`。`npm run test:mobile` 可以在桌面版 Electron 中测试手机布局、切换账号和触屏交互。
- iOS 使用 Mac、Xcode 和 XcodeGen。运行 `npm run mobile -- ios`，进入 `mobile/ios` 运行 `xcodegen generate` 并打开 SecondMemory.xcodeproj。选择 Signing & Capabilities 中的团队，必要时更换包名并匹配 Google 的 iOS 配置。个人设备签名请参考 [Apple 开发者账号说明](https://developer.apple.com/help/account/basics/about-your-developer-account/)。
- 新版本先更新 `package.json`、锁文件、界面版本号和 `RELEASE.md`。推送与应用版本相符的 `v主版本.次版本.修订号` 标签后，工作流测试并发布 Windows 安装包、免安装版、源码和 SHA-256 清单。历史版本保留。手动运行 Build Second Memory 时可选 `all_platforms` 试构建其他平台，不会自动发布。

### 给维护者的登录配置

要支持私有同步，GitHub App 维护者需在 [Permissions & events](https://docs.github.com/en/apps/maintaining-github-apps/modifying-a-github-app-registration#changing-the-permissions-of-a-github-app) 将 Repository permissions 中的 **Contents** 设为 **Read and write**。自动建库还需要 [Repository creation 写入权限](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app)。应用使用当前会话的用户令牌[为本人创建私有仓库](https://docs.github.com/en/rest/repos/repos#create-a-repository-for-the-authenticated-user)，并通过[文件读写接口](https://docs.github.com/en/rest/repos/contents)同步。无需 Administration、Workflows 或 Webhook。单独的 OAuth App 登录不请求仓库权限。

在 Windows 版「设置 → 账号 → 登录配置」里可单独启用任一平台。只填写自己为本应用注册的公开 **Client ID**。保存到本机后立即生效，无需重新打包。清空输入框并保存可停用本机配置。发行包中已配置的 ID 优先，用户不能在设置中覆盖。请勿填写或提交 Client Secret、API 密钥、令牌或签名文件。

1. 自行构建时可注册 [GitHub App](https://github.com/settings/apps/new) 或 [OAuth App](https://github.com/settings/applications/new)，启用 **Enable Device Flow**，复制公开的 Client ID。使用 GitHub App 时，仅登录身份无需额外仓库权限或 Webhook。对外发布前，请确认应用[允许其他账号授权](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/making-a-github-app-public-or-private)。参见 [GitHub 设备授权流程](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app#using-the-device-flow-to-generate-a-user-access-token)。
2. 在 [Google Cloud 客户端页面](https://console.cloud.google.com/auth/clients) 为本项目设置 OAuth 同意屏幕、受众和客户端。Windows 选择“桌面应用”，仅使用基本身份、邮箱和个人资料权限。公开发布前应确认应用受众与发布状态。
3. 本机测试成功后，将对应的公开 ID 保存到 [GitHub Actions Variables](https://github.com/paizheng0827-code/second-memory/settings/variables/actions)，构建新版本即可让安装用户直接登录。本机填写的 ID 不会上传到 GitHub。

| 平台 | 仓库变量 | 登录客户端配置 |
| --- | --- | --- |
| Windows / GitHub | `SM_GITHUB_CLIENT_ID` | GitHub App 或 OAuth App，启用 Device Flow |
| Windows / GitHub | `SM_GITHUB_APP_NAME` | 可选，GitHub 注册的应用名称，供用户授权时核对 |
| Windows / Mac / Google | `GOOGLE_DESKTOP_CLIENT_ID` | [桌面应用](https://developers.google.com/identity/protocols/oauth2/native-app)客户端，使用浏览器、PKCE 和 127.0.0.1 动态端口回调 |
| Android | `GOOGLE_ANDROID_WEB_CLIENT_ID` | 在同一项目创建 Android 客户端并绑定下方包名和发布证书，再将 Web 客户端的公开 ID 填入该变量。[凭据管理器说明](https://developer.android.com/identity/sign-in/credential-manager-siwg) |
| iPhone / iPad | `GOOGLE_IOS_CLIENT_ID` | 使用 Bundle ID `com.secondmemory.mobile` 创建 [iOS 客户端](https://developers.google.com/identity/sign-in/ios/start-integrating)，构建时自动生成反向 ID 回调 |

Android 包名为 `com.secondmemory.mobile`，发布证书 SHA-1 为 `5D:8F:AB:6C:1F:94:E9:A2:C4:82:DE:D8:D4:A6:36:AC:57:82:D7:A4`。调试签名不同，需要单独登记。发布使用加密 Secrets 中的 `ANDROID_KEYSTORE_BASE64` 和 `ANDROID_KEY_PASSWORD`。更换签名会影响已安装用户的覆盖升级。

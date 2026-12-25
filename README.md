# Atlas · 知域

[![下载 Atlas Windows x64 安装包](docs/assets/download-windows.svg)](https://github.com/flycodefish/Atlas/releases/latest/download/Atlas-Setup-x64.exe)

[直接下载安装包（.exe）](https://github.com/flycodefish/Atlas/releases/latest/download/Atlas-Setup-x64.exe) · [查看更新说明与历史版本](https://github.com/flycodefish/Atlas/releases)

Atlas 是一款本地运行的科研地图桌面应用。你可以从已读论文出发，梳理一个方向的代表性工作、合作团队和仍待解决的问题。

## Windows 安装（普通用户）

1. 点击上方绿色按钮下载 `Atlas-Setup-x64.exe`，无需安装 Git 或 Node.js。
2. 如果已在使用 Atlas，请先从系统托盘退出稳定版。
3. 双击安装包，选择「立即安装」或「自定义安装」。安装完成后点击「立即体验」。

支持 64 位 Windows 10/11，需要 .NET Framework 4.8 和 Microsoft Edge WebView2 运行时。卸载时保留个人数据。

## 从论文开始

1. 在「导入」中选择 Zotero 导出的 CSV、CSL JSON、BibTeX 或 RIS 文件。
2. 在「探索」中按研究方向浏览论文，选择时间区间，查看研究问题和技术路线。
3. 在「学者与团队」中查看共同署名和合作变化。重复合作可以提供团队线索，成员身份还需核实。
4. 用「文献」检索新论文，或从「今日」将感兴趣的论文加入待审核列表。

## Windows 本地构建

准备 Node.js 22.13 或更新版本、.NET Framework、WebView2 Runtime 和 x64 WebView2 SDK。将 Microsoft.Web.WebView2.Core.dll、Microsoft.Web.WebView2.WinForms.dll 和 x64 WebView2Loader.dll 放到同一目录。

在项目根目录打开 PowerShell，将示例路径改成 DLL 所在目录。

```powershell
npm install
$env:ATLAS_WEBVIEW_SDK = 'C:\WebView2'
./scripts/build.ps1
./bin/Atlas.Desktop.exe
```

运行时请保持 bin 与 dist 目录相邻。首次启动可以跳过模型配置。Windows 预览版将工作空间保存在本机 %LOCALAPPDATA%\AtlasResearch。联网检索、新闻订阅和 AI 分析会向相应服务发送请求。

## 开发与测试

```powershell
npm run build
npm test
./scripts/storage-test.ps1
```

| 目录 | 内容 |
| --- | --- |
| src | 前端逻辑、React 组件与 styles 样式 |
| desktop | Windows 桌面宿主 |
| src-tauri | Tauri 宿主与共用图标资源 |
| database | SQLite 表结构 |
| themes | 主题配置 |
| scripts | 构建和存储测试脚本 |
| tests | 前端、宿主及数据库测试 |
| docs | 使用说明和开发路线 |

参阅[详细说明](docs/guide.md)和[开发路线](docs/ROADMAP.md)。

## GitHub 手动同步（Windows 桌面版）

1. 在 GitHub 新建专用私有仓库，例如 Atlas-Data。仅授权此仓库的细粒度令牌需要 Contents 读写权限。仓库协作者可读历史快照。
2. 打开设置，在 GitHub 手动同步中输入 用户名/Atlas-Data、令牌和设备名。连接后点击立即同步。令牌仅在当前 Windows 用户下加密保存。
3. 另一台电脑完成初始引导后连接同一私有仓库，点击立即同步。若已填写个人资料或选择方向，请核对后选择云端版。离开设备前同步一次，换设备后再同步一次。
4. 数据以明文 workspace.atlas 保存到默认分支。同步范围与导出工作空间一致。API 配置、日志、新闻缓存、附件留在本机。双端冲突时可选择一个完整版本，无法逐条合并。下载前保留一次本地回退。
5. 历史版本列出最近 30 次文件提交。恢复只修改本机，再次同步才会更新云端。断开连接会删除本机同步令牌，仓库历史仍会保留。

## 同机开发（Windows）

日常使用稳定目录中的 bin/Atlas.Desktop.exe。在稳定仓库第一次创建独立开发目录时运行以下命令，已有 develop 分支时去掉 -b。

```powershell
git worktree add -b develop ../Atlas-Dev
cd ../Atlas-Dev
npm install
./scripts/build.ps1 -Dev
./scripts/dev-shortcut.ps1
```

开发目录使用独立的 bin 和 dist。开发构建中的所有入口都固定使用 %LOCALAPPDATA%/AtlasResearch-Dev。普通 Windows 程序也支持 --dev 参数。稳定版使用 %LOCALAPPDATA%/AtlasResearch。开发版禁用 GitHub 同步，可在设置中从稳定版只读复制科研数据。复制后在开发版内的后续修改互相独立。合并代码后需在稳定目录重新构建才会更新稳定程序。

新电脑首次启动时，可直接选择「从 GitHub 恢复」，输入私有仓库名及令牌。恢复仅下载工作空间，成功后跳过引导。AI 和搜索密钥仍需在新设备单独设置。


## Windows 稳定版更新

桌面版启动进入主界面后检查 flycodefish/Atlas 的最新正式 Release，之后每 6 小时检查一次。设置中的「软件更新」可随时手动检查。「稍后」仅隐藏该版本的主动提醒。请先保存编辑内容，关闭其他 Atlas 稳定版窗口，再点「更新并重启」。更新仅替换 bin 和 dist 内的程序文件，源码目录和个人数据库保持独立。源码构建用户如需重新编译，请先更新源码以免降级。

维护者在稳定分支更新 package.json 的三段版本号，提交并推送对应的 v主版本.次版本.修订号 标签。GitHub Actions 在 Windows 上构建、测试并发布 Atlas-Setup-x64.exe 和用于软件内更新的 Atlas-Windows-x64.zip。普通提交及开发版不会触发客户端更新。当前客户端需要 GitHub 提供的 SHA-256 摘要，缺少摘要时不安装。

# Atlas · 知域

Atlas 是一款本地运行的科研地图桌面应用。你可以从已读论文出发，梳理一个方向的代表性工作、合作团队和仍待解决的问题。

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

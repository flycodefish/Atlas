using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Threading.Tasks;
using System.Text;
using System.Windows.Forms;
using System.Security.Cryptography;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
using System.Web.Script.Serialization;

class Atlas : Form {
    bool syncingReload;
    static bool test=Environment.GetCommandLineArgs().Length>1 && Environment.GetCommandLineArgs()[1]=="--test";
#if ATLAS_DEV
    static readonly bool development=true;
#else
    static readonly bool development=Array.IndexOf(Environment.GetCommandLineArgs(),"--dev")>=0;
#endif
    static readonly string stableHome=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AtlasResearch");
    static string home=test?Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"test"):development?stableHome+"-Dev":stableHome;
    static string page=new Uri(Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"../dist/index.html"))).AbsoluteUri;
    static JavaScriptSerializer json=new JavaScriptSerializer {MaxJsonLength=16000000};
    FormWindowState previous;
    System.Drawing.Rectangle savedBounds;
    Workspace storage;
    WebView2 view=new WebView2();
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    bool full;
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ReleaseCapture();
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int msg,int w,int l);
    protected override void WndProc(ref Message m){
        base.WndProc(ref m);
        if(m.Msg==0x84&&!full&&WindowState==FormWindowState.Normal){
            var p=PointToClient(Cursor.Position);
            bool left=p.X<6,right=p.X>Width-7;
            int code=p.Y<6?(left?13:right?14:12):p.Y>Height-7?(left?16:right?17:15):left?10:right?11:0;
            if(code!=0)m.Result=(IntPtr)code;
        }
    }
    FormWindowState? reportedWindowState;
    async void ReportWindowState(bool initial){
        if(full || IsDisposed || Disposing || view==null || view.CoreWebView2==null)return;
        var current=WindowState;
        if(!initial && reportedWindowState==current)return;
        reportedWindowState=current;
        try{
            await view.CoreWebView2.ExecuteScriptAsync("window.atlasMaximized="+(current==FormWindowState.Maximized?"true":"false")+
                ";window.atlasMinimized="+(current==FormWindowState.Minimized?"true":"false")+
                ";window.dispatchEvent(new Event('atlas-window-state'));");
        }catch(InvalidOperationException){}catch(System.Runtime.InteropServices.COMException){}
    }
    protected override void OnResize(EventArgs e){
        base.OnResize(e);
        Padding=WindowState==FormWindowState.Normal&&!full?new Padding(6):Padding.Empty;
        if(!full)MaximizedBounds=Screen.FromControl(this).WorkingArea;
        ReportWindowState(false);
    }
    static string dataDir,moveTo;
    static string DataDir(string profile){
        var pointer=Path.Combine(profile,"workspace-path.txt");
        if(!File.Exists(pointer))return profile;
        var dir=File.ReadAllText(pointer);
        if(!Path.IsPathRooted(dir)||!File.Exists(Path.Combine(dir,"atlas.db")))
            throw new IOException("无法访问科研数据库，请检查磁盘或恢复原目录："+dir);
        return dir;
    }
    static void Migrate(string profile,string source,string destination){
        string db=Path.Combine(source,"atlas.db");
        string file=Path.Combine(destination,"atlas.db");
        string pointer=Path.Combine(profile,"workspace-path.txt");
        string temp=pointer+"."+Guid.NewGuid().ToString("N");
        Directory.CreateDirectory(destination);
        using(var input=File.Open(db,FileMode.Open,FileAccess.Read,FileShare.None)){
            if(File.Exists(db+"-wal")||File.Exists(db+"-journal"))throw new IOException("数据库仍在使用");
            using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                input.CopyTo(output);output.Flush(true);
            }
            using(var check=new Workspace(destination)){
                if(check.Query("PRAGMA quick_check")!="ok")throw new IOException("数据库校验失败");
            }
            File.WriteAllText(temp,destination);
            if(File.Exists(pointer))File.Replace(temp,pointer,null);
            else File.Move(temp,pointer);
        }
    }
    static long ProfileSize(string dir){
        long total=0;
        try{
            foreach(var entry in new DirectoryInfo(dir).EnumerateFileSystemInfos()){
                if((entry.Attributes&FileAttributes.ReparsePoint)!=0)continue;
                if(entry is DirectoryInfo)total+=ProfileSize(entry.FullName);
                else total+=((FileInfo)entry).Length;
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
        return total;
    }
    static bool restart;
    bool exiting;
    NotifyIcon tray;
    bool englishUI;
    void SetLanguage(string locale){
        englishUI=locale=="en";
        if(!development)Text=englishUI?"Atlas / Research Explorer":"Atlas   /   知域";
        if(tray==null)return;
        tray.Text=Text;
        var items=tray.ContextMenuStrip.Items;
        items[0].Text=englishUI?"Open Atlas":"打开 Atlas";
        items[1].Text=englishUI?"Restart Atlas":"重启 Atlas";
        items[3].Text=englishUI?"Quit Atlas":"退出 Atlas";
    }
    [System.Runtime.InteropServices.DllImport("shell32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
    static extern uint ExtractIconEx(string path,int index,out IntPtr large,out IntPtr small,uint count);
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool DestroyIcon(IntPtr handle);
    static System.Drawing.Icon ReadAppIcon(){
        IntPtr large,small;
        ExtractIconEx(Application.ExecutablePath,0,out large,out small,1);
        try{
            var handle=large!=IntPtr.Zero?large:small;
            return handle==IntPtr.Zero?System.Drawing.SystemIcons.Application:
                (System.Drawing.Icon)System.Drawing.Icon.FromHandle(handle).Clone();
        }finally{
            if(large!=IntPtr.Zero)DestroyIcon(large);
            if(small!=IntPtr.Zero&&small!=large)DestroyIcon(small);
        }
    }
    readonly string trayFile=Path.Combine(home,"close-to-tray.flag");
    void RestoreWindow(){
        Show();
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        Activate();
    }
    void SetupTray(){
        var menu=new ContextMenuStrip();
        menu.Items.Add("打开 Atlas",null,(s,e)=>RestoreWindow());
        menu.Items.Add("重启 Atlas",null,(s,e)=>{restart=true;exiting=true;Close();});
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出 Atlas",null,(s,e)=>{exiting=true;Close();});
        tray=new NotifyIcon{Icon=Icon,Text=Text,ContextMenuStrip=menu,Visible=!File.Exists(trayFile)||File.ReadAllText(trayFile).Trim()!="0"};
        tray.MouseClick+=(s,e)=>{if(e.Button==MouseButtons.Left)RestoreWindow();};
        FormClosing+=(s,e)=>{
            if(!exiting&&tray.Visible&&e.CloseReason==CloseReason.UserClosing){
                e.Cancel=true;
                Hide();
            }
        };
        FormClosed+=(s,e)=>{tray.Visible=false;tray.Dispose();menu.Dispose();};
    }
    static bool ClaimInstance(System.Threading.Mutex gate,System.Threading.EventWaitHandle wake){
        try{if(gate.WaitOne(0))return true;}
        catch(System.Threading.AbandonedMutexException){return true;}
        wake.Set();
        return false;
    }
    static void RunWindow(System.Threading.EventWaitHandle wake){
        Directory.CreateDirectory(home);
        dataDir=DataDir(home);
        using(var workspace=new Workspace(dataDir))
        using(var window=new Atlas(workspace)){
            System.Threading.RegisteredWaitHandle listener=null;
            if(!test)window.Shown+=(s,e)=>{
                listener=System.Threading.ThreadPool.RegisterWaitForSingleObject(wake,(state,timeout)=>{
                    try{
                        window.BeginInvoke((Action)(()=>{
                            if(!window.IsDisposed&&!window.exiting)window.RestoreWindow();
                        }));
                    }catch(InvalidOperationException){ /* Window closed while activation was queued. */ }
                },null,System.Threading.Timeout.Infinite,false);
            };
            try{Application.Run(window);}
            finally{if(listener!=null)listener.Unregister(null);}
        }
        if(moveTo!=null){
            try{Migrate(home,dataDir,moveTo);}
            catch(Exception error){MessageBox.Show("迁移失败，继续使用原数据库。"+error.Message,"Atlas");}
        }
    }
    [STAThread] static void Main(){
        SetProcessDPIAware();
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        Application.EnableVisualStyles();
        try{
            if(test){RunWindow(null);return;}
            string id=@"Local\AtlasResearch."+System.Security.Principal.WindowsIdentity.GetCurrent().User.Value+(development?".Dev":".Stable");
            using(var wake=new System.Threading.EventWaitHandle(false,System.Threading.EventResetMode.AutoReset,id+".Show"))
            using(var gate=new System.Threading.Mutex(false,id+".Lock")){
                if(!ClaimInstance(gate,wake))return;
                try{RunWindow(wake);}
                finally{gate.ReleaseMutex();}
            }
            if(restart)System.Diagnostics.Process.Start(Application.ExecutablePath,development?"--dev":"");
        }catch(Exception ex){
            if(test)File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"error.log"),ex.ToString());
            else MessageBox.Show(ex.ToString());
        }
    }
    Atlas(Workspace workspace){
        storage=workspace;
        // Read only the settings column before the first native paint.
        var theme=storage.Query("SELECT json_extract(settings,'$.appearance.theme') FROM workspace");
        BackColor=System.Drawing.ColorTranslator.FromHtml(theme=="paper"?"#f6f8f6":"#050c1a");
        FormBorderStyle=FormBorderStyle.None;
        Icon=ReadAppIcon();
        Text=development?"Atlas DEV":"Atlas   /   知域"; Width=1200; Height=810;
        MinimumSize=new System.Drawing.Size(780,580);
        if(!test)WindowState=FormWindowState.Maximized;else Size=new System.Drawing.Size(1780,1120);
        if(test){Opacity=0;ShowInTaskbar=false;}
        view.BackColor=BackColor;view.DefaultBackgroundColor=BackColor;view.Dock=DockStyle.Fill; Controls.Add(view);
        if(!test)SetupTray();
        Shown+=Init;
    }
    const int ChatSeconds=180;
    static readonly string zoteroSetting=Path.Combine(home,"zotero-directory.txt");
    static string ZoteroDirectory(){
        return File.Exists(zoteroSetting)?File.ReadAllText(zoteroSetting):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"Zotero");
    }
    static string ZoteroVersion(){
        return File.Exists(zoteroSetting)?File.GetLastWriteTimeUtc(zoteroSetting).Ticks.ToString():"default";
    }
    MemoryStream intakePdf;
    string transferId;
    async Task<string> ReceivePdf(string input){
        var data=json.Deserialize<string[]>(input);
        if(data[0]=="start"){
            if(intakePdf!=null)intakePdf.Dispose();
            intakePdf=new MemoryStream();
            return transferId=Guid.NewGuid().ToString("N");
        }
        if(intakePdf==null||data[0]!=transferId)throw new Exception("PDF 传输中断，请重新选择");
        if(data[1]!="end"){
            var chunk=Convert.FromBase64String(data[1]);
            if(intakePdf.Length+chunk.Length>67108864)throw new Exception("PDF 超出 64 MB");
            intakePdf.Write(chunk,0,chunk.Length);
            return "";
        }
        var buffer=intakePdf;
        intakePdf=null;
        using(buffer){
            if(buffer.Length<5||Encoding.ASCII.GetString(buffer.GetBuffer(),0,5)!="%PDF-")throw new Exception("无效的 PDF");
            return await Task.Run(()=>{
                var file=Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString("N")+".pdf");
                try{
                    using(var dest=new FileStream(file,FileMode.CreateNew,FileAccess.Write))buffer.WriteTo(dest);
                    return PdfText(file);
                }finally{if(File.Exists(file))File.Delete(file);}
            });
        }
    }
    static string PdfText(string path){
        if(String.IsNullOrEmpty(path))return "";
        if(!path.EndsWith(".pdf",StringComparison.OrdinalIgnoreCase)||new FileInfo(path).Length>67108864)throw new Exception("请选择 64 MB 以内的 PDF");
        string tool=null;
        foreach(var dir in (Environment.GetEnvironmentVariable("PATH")??"").Split(';')){
            if(!Path.IsPathRooted(dir)||dir.StartsWith(@"\\")||dir.Length<4)continue;
            var candidate=Path.Combine(dir,"pdftotext.exe");
            if(File.Exists(candidate)){tool=candidate;break;}
        }
        if(tool==null)throw new Exception("本机需要安装 pdftotext 并加入 PATH");
        using(var proc=new System.Diagnostics.Process()){
            proc.StartInfo=new System.Diagnostics.ProcessStartInfo(tool,"-enc UTF-8 -nopgbrk -f 1 -l 120 \""+path+"\" -"){
                UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,StandardOutputEncoding=Encoding.UTF8,
                WorkingDirectory=Path.GetDirectoryName(tool)};
            proc.Start();
            var output=proc.StandardOutput.ReadToEndAsync();
            if(!proc.WaitForExit(20000)){proc.Kill();throw new Exception("PDF 解析超时");}
            if(proc.ExitCode!=0)throw new Exception("无法读取 PDF，请检查文件是否加密");
            string text=output.GetAwaiter().GetResult();
            return text.Substring(0,Math.Min(600000,text.Length));
        }
    }
    static readonly HttpClient http=CreateClient(60), chatHttp=CreateClient(ChatSeconds);
    static HttpClient CreateClient(int seconds){
        return new HttpClient(new HttpClientHandler{
        AllowAutoRedirect=false,UseCookies=false,AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate
    }){Timeout=TimeSpan.FromSeconds(seconds),MaxResponseContentBufferSize=4194304};
    }
    internal static async Task<string> ScholarRequest(string[] args,string token,HttpClient client=null){
        if(string.IsNullOrWhiteSpace(token)||token.Length>256)throw new Exception("请先配置 SerpApi 密钥");
        bool account=args==null;
        string url="https://serpapi.com/account.json?";
        if(!account){
            int start;
            if(args.Length!=4||String.IsNullOrWhiteSpace(args[0])||args[0].Length>600||
               !int.TryParse(args[1],out start)||start<0)throw new Exception("检索参数无效");
            url="https://serpapi.com/search.json?engine=google_scholar&num=20&start="+start+"&q="+Uri.EscapeDataString(args[0])+"&";
            if(args[2]!="")url+="as_ylo="+Uri.EscapeDataString(args[2])+"&";
            if(args[3]!="")url+="as_yhi="+Uri.EscapeDataString(args[3])+"&";
        }
        try{
            using(var res=await (client??http).GetAsync(url+"api_key="+Uri.EscapeDataString(token))){
                if(!res.IsSuccessStatusCode)return json.Serialize(new{error="SerpApi HTTP "+(int)res.StatusCode+"，请检查密钥和额度"});
                var obj=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(await res.Content.ReadAsStringAsync());
                object value;
                if(obj.ContainsKey("error"))return json.Serialize(new{error="SerpApi 未完成请求，请检查参数、额度与密钥"});
                if(account){
                    int left;
                    if(!obj.TryGetValue("total_searches_left",out value)||!int.TryParse(Convert.ToString(value),out left))throw new Exception();
                    return json.Serialize(new{left=left});
                }
                obj.TryGetValue("organic_results",out value);
                return json.Serialize(new{rows=value??new object[0]}).Replace(token,"");
            }
        }catch{throw new Exception("SerpApi 连接失败或响应异常");}
    }
    internal static async Task<string> ModelRequest(string input,HttpClient client=null,Action<string> chunk=null,System.Threading.CancellationToken cancel=default(System.Threading.CancellationToken)){
        var args=json.Deserialize<string[]>(input);
        var url=new Uri(args[0],UriKind.Absolute);
        if(!(url.Scheme=="https" || (url.Scheme=="http" && (url.Host=="localhost"||url.Host=="127.0.0.1")))||
           url.UserInfo!=""||url.Query!=""||url.Fragment!="")throw new Exception("请检查 API 地址");
        if(args[1]=="assistant-search"){
            if(args[0]!="https://api.deepseek.com" && args[0]!="https://api.deepseek.com/v1")
                throw new Exception("联网搜索仅支持 DeepSeek 官方地址");
            return await DeepSeekTool("search",args[3],args[2],client);
        }
        bool list=args[1]=="models";
        var target=new Uri(url.AbsoluteUri.TrimEnd('/')+(list?"/models":"/chat/completions"));
        using(var req=new HttpRequestMessage(list?HttpMethod.Get:HttpMethod.Post,target)){
            req.Headers.UserAgent.ParseAdd("Atlas/0.2");
            if(args[2].Length>0)req.Headers.Authorization=new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer",args[2]);
            if(!list)req.Content=new StringContent(args[3],Encoding.UTF8,"application/json");
            try{
                var mode=chunk==null?HttpCompletionOption.ResponseContentRead:HttpCompletionOption.ResponseHeadersRead;
                using(var res=await (client??(list||chunk!=null?http:chatHttp)).SendAsync(req,mode,cancel))
                using(cancel.Register(()=>res.Dispose())){
                    if(chunk!=null && res.IsSuccessStatusCode && res.Content.Headers.ContentType!=null &&
                       res.Content.Headers.ContentType.MediaType=="text/event-stream"){
                        using(var reader=new StreamReader(await res.Content.ReadAsStreamAsync(),Encoding.UTF8)){
                            int total=0;
                            var timeout=Task.Delay(120000);
                            while(true){
                                var next=reader.ReadLineAsync();
                                if(await Task.WhenAny(next,timeout)!=next)throw new Exception("流式回答超时，请重试");
                                var line=await next;
                                if(line==null)break;
                                total+=line.Length;
                                if(total>8000000)throw new Exception("回答过长，请缩小问题范围");
                                if(!line.StartsWith("data:"))continue;
                                var data=line.Substring(5).Trim();
                                if(data=="[DONE]")break;
                                if(data.Length>0)chunk(data);
                            }
                        }
                        return json.Serialize(new {status=200,streamed=true});
                    }
                    string body=await res.Content.ReadAsStringAsync().ConfigureAwait(false);
                    return json.Serialize(new {status=(int)res.StatusCode,body=body});
                }
            }catch(TaskCanceledException){cancel.ThrowIfCancellationRequested();throw new Exception("连接超时（"+(list||chunk!=null?60:ChatSeconds)+" 秒），请检查网络、代理或模型响应时间");}
            catch(HttpRequestException ex){
                var w=ex.InnerException as WebException;
                string reason="网络连接失败，请检查系统代理或中转站是否可达";
                if(w!=null){
                    switch(w.Status){
                        case WebExceptionStatus.NameResolutionFailure: reason="DNS 无法解析中转站域名";break;
                        case WebExceptionStatus.ProxyNameResolutionFailure: reason="无法解析系统代理地址";break;
                        case WebExceptionStatus.TrustFailure:
                        case WebExceptionStatus.SecureChannelFailure: reason="TLS 或证书验证失败";break;
                        default: reason+=" ("+w.Status+")";break;
                    }
                }
                throw new Exception(reason);
            }
        }
    }
    internal static async Task<string> DeepSeekTool(string op,string value,string token,HttpClient client=null){
        if(op!="search" && op!="fetch")throw new Exception("未知工具");
        if(String.IsNullOrWhiteSpace(token))throw new Exception("请填写 DeepSeek 官方密钥");
        if(op=="fetch"){
            Uri uri;
            if(!Uri.TryCreate(value,UriKind.Absolute,out uri)||uri.Scheme!="https"||!uri.IsDefaultPort||
               uri.UserInfo!=""||uri.HostNameType!=UriHostNameType.Dns||!uri.Host.Contains("."))
                throw new Exception("仅支持公开 HTTPS 原文");
        }else if(String.IsNullOrWhiteSpace(value)||value.Length>500)throw new Exception("请输入有效的搜索词");
        var body=op=="search"?json.Serialize(new{query=value,count=5,need_content=false}):json.Serialize(new{url=value});
        using(var req=new HttpRequestMessage(HttpMethod.Post,"https://api.deepseek.com/v1/tools/"+op)){
            req.Headers.Authorization=new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer",token);
            req.Content=new StringContent(body,Encoding.UTF8,"application/json");
            using(var res=await (client??http).SendAsync(req)){
                if(!res.IsSuccessStatusCode)return json.Serialize(new{status=(int)res.StatusCode,body=""});
                return json.Serialize(new{status=(int)res.StatusCode,body=await res.Content.ReadAsStringAsync()});
            }
        }
    }
    // Subscription requests never carry credentials or follow redirects.
    static async Task<string> Feed(string input){
        Uri uri;
        if(!Uri.TryCreate(input,UriKind.Absolute,out uri)||uri.Scheme!="https"||!uri.IsDefaultPort||
           uri.UserInfo!=""||uri.HostNameType!=UriHostNameType.Dns||!uri.Host.Contains("."))
            throw new Exception("订阅需要公开 HTTPS 域名");
        foreach(var address in await Dns.GetHostAddressesAsync(uri.DnsSafeHost)){
            var b=address.GetAddressBytes();
            if(b.Length==4 ? b[0]==0||b[0]==10||b[0]==127||b[0]>=224||
                (b[0]==169&&b[1]==254)||(b[0]==172&&b[1]>=16&&b[1]<=31)||
                (b[0]==192&&b[1]==168)||(b[0]==100&&b[1]>=64&&b[1]<=127) :
                (b[0]&224)!=32)throw new Exception("订阅地址需要公网域名");
        }
        using(var req=new HttpRequestMessage(HttpMethod.Get,uri))
        using(var timeout=new System.Threading.CancellationTokenSource(20000)){
            req.Headers.UserAgent.ParseAdd("AtlasResearch/1.0");
            using(var res=await http.SendAsync(req,timeout.Token)){
                if(res.StatusCode!=HttpStatusCode.OK)throw new Exception("HTTP "+(int)res.StatusCode);
                return await res.Content.ReadAsStringAsync();
            }
        }
    }
    async void Init(object sender,EventArgs e){
        try{

            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(home,"view"));
            await view.EnsureCoreWebView2Async(env);
            var core=view.CoreWebView2;
            if(!test)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.atlasZoteroVersion="+json.Serialize(ZoteroVersion()));
            if(!test)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.atlasTray="+(tray.Visible?"true":"false"));
            if(!development&&!test)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.atlasVersion='"+ReleaseUpdate.Current()+"'");
            string chatFolder=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\..\Atlas-Chat-Logs"));
            bool logChats=development&&!test&&Directory.Exists(chatFolder)&&File.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\.atlas-dev"));
            if(logChats)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.atlasChatLog=true");
            if(development)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.atlasDev=true");
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.NavigationStarting+=(s,a)=>{a.Cancel=a.Uri!=page;};
            core.NewWindowRequested+=(s,a)=>{a.Handled=true;};
            var assistantRequests=new System.Collections.Generic.Dictionary<string,System.Threading.CancellationTokenSource>();
            core.WebMessageReceived+=async (s,a)=>{
                if(a.Source!=page)return;
                string op="",requestId="";
                try{
                    var m=json.Deserialize<string[]>(a.WebMessageAsJson);
                    op=m[0]; requestId=m[2];
                    if(op=="ui-language"){SetLanguage(m[1]);return;}
                    string k=Path.Combine(home,"key.dat"),result="";
                    if(op=="chat-log"){
                        if(!logChats)throw new Exception("未启用会话日志");
                        var parts=json.Deserialize<string[]>(m[1]);
                        Guid chatId;
                        if(parts.Length!=2||!Guid.TryParseExact(parts[0],"D",out chatId))throw new Exception("无效的会话编号");
                        string pathLog=Path.Combine(chatFolder,chatId.ToString("D")+".md");
                        if(parts[1]==null)File.Delete(pathLog);
                        else{
                            string temp=pathLog+"."+Guid.NewGuid().ToString("N")+".tmp";
                            try{
                                File.WriteAllText(temp,parts[1],new UTF8Encoding(true));
                                if(File.Exists(pathLog))File.Replace(temp,pathLog,null);
                                else File.Move(temp,pathLog);
                            }finally{if(File.Exists(temp))File.Delete(temp);}
                        }
                        result="ok";
                    }
                    if(op=="zotero-directory"&&!test){
                        using(var picker=new FolderBrowserDialog{Description=englishUI?"Choose the Zotero folder containing zotero.sqlite":"选择包含 zotero.sqlite 的 Zotero 数据目录",SelectedPath=ZoteroDirectory(),ShowNewFolderButton=false}){
                            if(picker.ShowDialog(this)==DialogResult.OK){
                                var folder=picker.SelectedPath;
                                if(!File.Exists(Path.Combine(folder,"zotero.sqlite")))throw new IOException("目录中未找到 zotero.sqlite，请选择 Zotero 数据目录，而非 storage 子目录。");
                                File.WriteAllText(zoteroSetting,folder);
                            }
                        }
                    }
                    if(op=="zotero-default"&&!test)File.Delete(zoteroSetting);
                    if(op=="data-info"&&!test){
                        var size=await Task.Run(()=>ProfileSize(Path.Combine(home,"view")));
                        result=json.Serialize(new{zotero=ZoteroDirectory(),customZotero=File.Exists(zoteroSetting),zoteroVersion=ZoteroVersion(),path=dataDir,bytes=new FileInfo(Path.Combine(dataDir,"atlas.db")).Length,viewBytes=size});
                    }
                    if(op=="data-open"&&!test)System.Diagnostics.Process.Start("explorer.exe","\""+dataDir+"\"");
                    if(op=="data-cache"&&!test)await core.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.DiskCache);
                    if(op=="data-move"&&!test){
                        using(var picker=new FolderBrowserDialog{Description=englishUI?"Choose a parent folder. Atlas will create a data folder, migrate and restart, keeping the original database as a backup.":"选择父目录，将创建独立的 Atlas 数据文件夹。迁移后自动重启，原数据库保留为备份。"}){
                            if(picker.ShowDialog(this)==DialogResult.OK){
                                var dest=Path.Combine(picker.SelectedPath,development?"AtlasData-Dev":"AtlasData");
                                if(Directory.Exists(dest)||File.Exists(dest))throw new IOException("目标文件夹已存在，请另选位置以免覆盖。");
                                var drive=new DriveInfo(Path.GetPathRoot(dest));
                                if(drive.DriveType!=DriveType.Fixed)throw new IOException("请选择本机固定磁盘。");
                                if(dest.StartsWith(Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".."))+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||
                                    dest.StartsWith(stableHome+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||
                                    dest.StartsWith(stableHome+"-Dev"+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                                    throw new IOException("请选择程序和个人配置目录之外的位置。");
                                moveTo=dest;restart=true;exiting=true;Close();return;
                            }
                        }
                    }
                    if(op=="tray"&&!test){
                        if(m[1]=="on")File.WriteAllText(trayFile,"1");
                        else if(m[1]=="off")File.WriteAllText(trayFile,"0");
                        else throw new Exception("未知托盘设置");
                        tray.Visible=m[1]=="on";
                    }
                    if(op=="news-open"){
                        var target=new Uri(m[1],UriKind.Absolute);
                        if(target.Scheme!="https"||target.UserInfo!=""||!target.IsDefaultPort||target.HostNameType!=UriHostNameType.Dns)
                            throw new Exception("仅允许 HTTPS 原文链接");
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(target.AbsoluteUri){UseShellExecute=true});
                    }
                    if(op=="feed"){
                        try{result=json.Serialize(new{body=await Feed(m[1])});}
                        catch(Exception ex){result=json.Serialize(new{error=ex.Message});}
                    }
                    if(op=="intake-pdf")result=await ReceivePdf(m[1]);
                    if(op=="intake-zotero")result=await Task.Run(()=>Workspace.ZoteroRecords(ZoteroDirectory()));
                    if(op=="paper-pdf"){
                        using(var picker=new OpenFileDialog{Filter="PDF (*.pdf)|*.pdf",RestoreDirectory=true,CheckFileExists=true}){
                            if(picker.ShowDialog(this)==DialogResult.OK){
                                var path=picker.FileName;
                                result=await Task.Run(()=>PdfText(path));
                            }else result="";
                        }
                    }
                    if(op=="paper-zotero"){
                        var argsPdf=json.Deserialize<string[]>(m[1]);
                        result=await Task.Run(()=>PdfText(Workspace.ZoteroPdf(ZoteroDirectory(),argsPdf[0],argsPdf[1])));
                    }
                    if(op=="paper-open"){
                        // Construct the address locally. Never follow links supplied by metadata.
                        string id=m[1];
                        string address;
                        if(System.Text.RegularExpressions.Regex.IsMatch(id,@"\A\d{4}\.\d{4,5}(v\d+)?\z"))
                            address="https://arxiv.org/html/"+id;
                        else if(System.Text.RegularExpressions.Regex.IsMatch(id,@"\Aabs:\d{4}\.\d{4,5}(v\d+)?\z"))
                            address="https://arxiv.org/abs/"+id.Substring(4);
                        else if(System.Text.RegularExpressions.Regex.IsMatch(id,@"\APMC[0-9]{1,12}\z"))
                            address="https://www.ebi.ac.uk/europepmc/webservices/rest/"+id+"/fullTextXML";
                        else throw new Exception("无效的论文编号");
                        using(var stop=new System.Threading.CancellationTokenSource(15000)){
                            try{
                                using(var res=await http.GetAsync(address,stop.Token)){
                                    if(res.IsSuccessStatusCode)result=await res.Content.ReadAsStringAsync();
                                }
                            }catch(HttpRequestException){}catch(TaskCanceledException){}
                        }
                    }
                    if(op=="academic"){
                        var uri=new Uri(m[1],UriKind.Absolute);
                        if(uri.Scheme!="https"||!uri.IsDefaultPort||uri.UserInfo!=""||
                            !(uri.Host=="api.semanticscholar.org"&&uri.AbsolutePath=="/graph/v1/paper/search")&&((uri.Host!="api.openalex.org"&&uri.Host!="api.crossref.org")||
                            !(uri.AbsolutePath=="/works"||uri.AbsolutePath.StartsWith("/works/")||
                              (uri.Host=="api.openalex.org"&&System.Text.RegularExpressions.Regex.IsMatch(uri.AbsolutePath,@"^/authors/A[0-9]+$")))))throw new Exception("不支持的数据源");
                        using(var req=new HttpRequestMessage(HttpMethod.Get,uri)){
                            req.Headers.UserAgent.ParseAdd("AtlasResearch/0.4");
                            using(var res=await http.SendAsync(req)){
                                string content=await res.Content.ReadAsStringAsync();
                                result=json.Serialize(new{status=(int)res.StatusCode,body=content});
                            }
                        }
                    }
                    if(op=="serp-status"||op=="serp-clear"||op=="serp-account"||op=="serp-search"){
                        string file=Path.Combine(home,"scholar-search.dat");
                        if(op=="serp-status")result=File.Exists(file)?"saved":"empty";
                        else if(op=="serp-clear"){File.Delete(file);result="cleared";}
                        else{
                            bool replace=op=="serp-account"&&!String.IsNullOrWhiteSpace(m[1]);
                            string token=replace?m[1].Trim():File.Exists(file)?Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(file),null,DataProtectionScope.CurrentUser)):"";
                            result=await ScholarRequest(op=="serp-search"?json.Deserialize<string[]>(m[1]):null,token);
                            if(replace&&result.StartsWith("{\"left\":"))
                                File.WriteAllBytes(file,ProtectedData.Protect(Encoding.UTF8.GetBytes(token),null,DataProtectionScope.CurrentUser));
                        }
                    }
                    if(op=="ds-status"||op=="ds-clear"||op=="ds-search"||op=="ds-fetch"){
                        string file=Path.Combine(home,"deepseek-search.dat");
                        if(op=="ds-status")result=File.Exists(file)?"saved":"empty";
                        else if(op=="ds-clear"){File.Delete(file);result="cleared";}
                        else{
                            var input=json.Deserialize<string[]>(m[1]);
                            string token=input[1].Trim();
                            bool replace=token.Length>0&&op=="ds-search";
                            if(!replace)token=File.Exists(file)?Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(file),null,DataProtectionScope.CurrentUser)):"";
                            result=await DeepSeekTool(op=="ds-search"?"search":"fetch",input[0],token);
                            if(replace){
                                var reply=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(result);
                                if((int)reply["status"]==200&&json.Deserialize<System.Collections.Generic.Dictionary<string,object>>((string)reply["body"]).ContainsKey("results"))
                                    File.WriteAllBytes(file,ProtectedData.Protect(Encoding.UTF8.GetBytes(token),null,DataProtectionScope.CurrentUser));
                            }
                        }
                    }
                    if(op=="chat-export"){
                        using(var picker=new SaveFileDialog{Filter="Markdown|*.md",FileName="Atlas-"+DateTime.Now.ToString("yyyyMMdd-HHmm")+".md",DefaultExt="md"}){
                            if(picker.ShowDialog(this)==DialogResult.OK){
                                File.WriteAllText(picker.FileName,m[1],new UTF8Encoding(true));
                                result="ok";
                            }
                        }
                    }
                    if(op=="model-cancel"){
                        System.Threading.CancellationTokenSource target;
                        if(assistantRequests.TryGetValue(m[1],out target))target.Cancel();
                    }
                    if(op=="model-http"||op=="model-stream"){
                        using(var stop=new System.Threading.CancellationTokenSource()){
                            assistantRequests[requestId]=stop;
                            try{
                                Action<string> emit=part=>{
                                    if(!stop.IsCancellationRequested&&!IsDisposed&&!Disposing)core.PostWebMessageAsJson(json.Serialize(new[]{requestId,part,"","chunk"}));
                                };
                                result=await ModelRequest(m[1],null,op=="model-stream"?emit:null,stop.Token);
                            }finally{assistantRequests.Remove(requestId);}
                        }
                    }
                    if(IsDisposed||Disposing)return;
                    if(op=="min")SendMessage(Handle,0x112,0xF020,0);
                    if(op=="max" && !full)SendMessage(Handle,0x112,WindowState==FormWindowState.Maximized?0xF120:0xF030,0);
                    if(op=="close"){Close();return;}
                    if(op=="drag"){ReleaseCapture();SendMessage(Handle,0xA1,2,0);}
                    if(op=="fullscreen"){
                        if(m[1]=="on" && !full){
                            full=true;previous=WindowState;
                            savedBounds=previous==FormWindowState.Normal?Bounds:RestoreBounds;
                            var screen=Screen.FromControl(this);
                            WindowState=FormWindowState.Normal;
                            FormBorderStyle=FormBorderStyle.None;
                            Bounds=screen.Bounds;
                        }else if(m[1]=="off" && full){
                            full=false;
                            Bounds=savedBounds;WindowState=previous;
                        }
                    }
                    if(op=="release"&&!development&&!test){
                        result=await ReleaseUpdate.Run(m[1]);
                        if(result=="ready"){exiting=true;Close();return;}
                    }
                    if(op=="github-sync"){
                        if(development)throw new Exception("GitHub sync disabled in DEV");
                        result=await GithubSync.Run(home,m[1]);
                    }
                    if(op=="stable-copy"){
                        if(!development||test)throw new Exception("DEV only");
                        result=Workspace.ReadSnapshot(DataDir(stableHome));
                    }
                    if(op=="load"){result=storage.Load(); syncingReload=false;}
                    if(syncingReload&&(op=="save"||op=="restore"||op=="undo"||op=="sync-restore"))throw new Exception("Reloading workspace");
                    if(op=="sync-restore"){storage.Save(m[1],true);syncingReload=true;}
                    if(op=="save")storage.Save(m[1],false);
                    if(op=="restore")storage.Save(m[1],true);
                    if(op=="undo")storage.Undo();
                    if(op=="backup-available")result=storage.Query("SELECT count(*) FROM rollback_import");
                    if(op=="export"){
                        using(var d=new SaveFileDialog{Filter="Atlas workspace|*.atlas",FileName="Atlas-"+DateTime.Now.ToString("yyyyMMdd")+".atlas",DefaultExt="atlas"}){
                            if(d.ShowDialog(this)==DialogResult.OK){
                                if(!d.FileName.EndsWith(".atlas",StringComparison.OrdinalIgnoreCase))throw new Exception("请选择 .atlas 文件");
                                string tmp=d.FileName+"."+Guid.NewGuid().ToString("N")+".tmp";
                                try{
                                    File.WriteAllText(tmp,m[1],new UTF8Encoding(false));
                                    if(File.Exists(d.FileName))File.Replace(tmp,d.FileName,null);else File.Move(tmp,d.FileName);
                                    result="ok";
                                }finally{if(File.Exists(tmp))File.Delete(tmp);}
                            }
                        }
                    }
                    if(op=="store"){
                        if(m[1]=="")File.Delete(k);
                        else File.WriteAllBytes(k,ProtectedData.Protect(Encoding.UTF8.GetBytes(m[1]),null,DataProtectionScope.CurrentUser));
                    }
                    if(op=="key" && File.Exists(k))result=Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(k),null,DataProtectionScope.CurrentUser));
                    if(op=="bib"){
                        using(var d=new SaveFileDialog{Filter="BibTeX|*.bib",FileName="Atlas.bib"}){
                            if(d.ShowDialog(this)==DialogResult.OK)File.WriteAllText(d.FileName,m[1]);
                        }
                    }
                    core.PostWebMessageAsJson(json.Serialize(new[]{m[2],result,""}));
                }catch(Exception ex){if(IsDisposed||Disposing)return;core.PostWebMessageAsJson(json.Serialize(new[]{requestId,"",ex.Message}));}
            };
            if(test)core.NavigationCompleted+=async (sender2,args)=>{
                if(FormBorderStyle!=FormBorderStyle.None) throw new Exception("Unexpected title bar");
                await System.Threading.Tasks.Task.Delay(750);
                var args2=Environment.GetCommandLineArgs();
                if(args2.Length>2){
                    int idx=int.Parse(args2[2]);
                    if(idx==2)await core.ExecuteScriptAsync("s.papers=[2019,2021,2023,2025].map((year,i)=>({_id:String(i+1).padStart(32,'0'),doi:'10.1/'+i,title:'Sample '+i,authors:['Chen Lin','Robin Lewis',i===3?'Jo Kim':'Yu Wang'],year,rank:'核心',paths:[s.path]}))");
                    await core.ExecuteScriptAsync("document.querySelector('#splash button')?.click();document.querySelectorAll('.pages button')["+idx+"]?.click()");
                    await System.Threading.Tasks.Task.Delay(650);
                }
                using(var output=File.Create(Path.Combine(home,"window.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
                string result=await core.ExecuteScriptAsync(File.ReadAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"../tests/test.js")));
                File.WriteAllText(Path.Combine(home,"result.txt"),result);
                Close();
            };
            core.NavigationCompleted+=(sender2,args)=>ReportWindowState(true);
            core.Navigate(page);
        }catch(Exception ex){if(test)File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"error.log"),ex.ToString());else MessageBox.Show(ex.ToString());exiting=true;Close();}
    }
}














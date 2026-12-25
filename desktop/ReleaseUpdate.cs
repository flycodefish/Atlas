using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Diagnostics;
using System.IO.Compression;
using Obj=System.Collections.Generic.Dictionary<string,object>;

static class ReleaseUpdate {
    const string Repo="flycodefish/Atlas";
    const string Asset="Atlas-Windows-x64.zip";
    static readonly HttpClient client=new HttpClient {Timeout=TimeSpan.FromSeconds(90),MaxResponseContentBufferSize=50000000};
    static ReleaseUpdate(){client.DefaultRequestHeaders.UserAgent.ParseAdd("Atlas-Desktop");}
    static bool busy;
    internal static string Current(){
        return typeof(ReleaseUpdate).Assembly.GetName().Version.ToString(3);
    }
    internal static string VersionOf(string tag){
        if(!Regex.IsMatch(tag,@"\Av(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\z"))return null;
        Version v;
        return Version.TryParse(tag.Substring(1),out v)&&v>new Version(Current())?v.ToString():null;
    }
    internal static async Task<string> Run(string expected){
        if(busy)throw new Exception("更新任务正在进行");
        busy=true;
        try{
            var json=new JavaScriptSerializer();
            using(var r=await client.GetAsync("https://api.github.com/repos/"+Repo+"/releases/latest")){
                if(r.StatusCode==HttpStatusCode.NotFound)return json.Serialize(new{current=Current()});
                r.EnsureSuccessStatusCode();
                var release=json.Deserialize<Obj>(await r.Content.ReadAsStringAsync());
                var version=VersionOf((string)release["tag_name"]);
                if(version==null||(bool)release["draft"]||(bool)release["prerelease"])return json.Serialize(new{current=Current()});
                string hash=null;
                foreach(Obj asset in (System.Collections.IEnumerable)release["assets"])
                    if((string)asset["name"]==Asset&&asset.ContainsKey("digest"))hash=asset["digest"] as string;
                if(hash==null||!Regex.IsMatch(hash,"^sha256:[0-9a-f]{64}$"))throw new Exception("新版安装包暂不可用");
                if(expected=="")return json.Serialize(new{current=Current(),version,notes=release["body"]});
                if(expected!=version)throw new Exception("版本已变化，请重新检查");
                var bytes=await client.GetByteArrayAsync("https://github.com/"+Repo+"/releases/download/v"+version+"/"+Asset);
                using(var sha=SHA256.Create())
                    if(hash!="sha256:"+BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant())throw new Exception("安装包校验失败");
                var root=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".."));
                var stage=Path.Combine(root,".atlas-update-"+Guid.NewGuid().ToString("N"));
                Directory.CreateDirectory(stage);
                try{
                    using(var zip=new ZipArchive(new MemoryStream(bytes),ZipArchiveMode.Read)){
                        long size=0;
                        foreach(var entry in zip.Entries){
                            var name=entry.FullName.Replace('\\','/');
                            if(name=="bin/"||name=="dist/")continue;
                            if(!Regex.IsMatch(name,@"\A(bin|dist)/[A-Za-z0-9_-][A-Za-z0-9_.-]*\z")||(size+=entry.Length)>150000000)throw new Exception("安装包结构无效");
                            var dest=Path.Combine(stage,name);
                            Directory.CreateDirectory(Path.GetDirectoryName(dest));
                            using(var output=new FileStream(dest,FileMode.CreateNew))
                            using(var input=entry.Open())input.CopyTo(output);
                        }
                    }
                    foreach(var f in new[]{"bin/Atlas.Desktop.exe","bin/Atlas.exe","bin/Atlas.Preview.exe","bin/WebView2Loader.dll","bin/Microsoft.Web.WebView2.Core.dll","bin/Microsoft.Web.WebView2.WinForms.dll","bin/apply-update.ps1","dist/index.html","dist/shell.js","dist/app.js"})
                        if(!File.Exists(Path.Combine(stage,f)))throw new Exception("安装包不完整");
                    if(System.Reflection.AssemblyName.GetAssemblyName(Path.Combine(stage,"bin/Atlas.Desktop.exe")).Version.ToString(3)!=version)throw new Exception("安装包版本不匹配");
                    File.Copy(Path.Combine(root,"bin","apply-update.ps1"),Path.Combine(stage,"apply-update.ps1"));
                    Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe"),
                        "-NoProfile -ExecutionPolicy Bypass -File \""+Path.Combine(stage,"apply-update.ps1")+"\" -ParentId "+Process.GetCurrentProcess().Id){UseShellExecute=false,CreateNoWindow=true});
                }catch{Directory.Delete(stage,true);throw;}
                return "ready";
            }
        }finally{busy=false;}
    }
}

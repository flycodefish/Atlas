using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

class Setup {
    static readonly string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","AtlasResearch");
    static readonly string exe=Path.Combine(root,@"bin\Atlas.Desktop.exe");
    static readonly string uninstall=Path.Combine(root,"Atlas.Setup.exe");
    const string key=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\AtlasResearch";
    static readonly string[] shortcuts={
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"Atlas.lnk"),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"Atlas.lnk")
    };
    static void Link(string path,bool remove,bool fallback=true){
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link=shell.CreateShortcut(path);
        if(File.Exists(path)&&!String.Equals((string)link.TargetPath,exe,StringComparison.OrdinalIgnoreCase)){
            if(fallback)Link(Path.Combine(Path.GetDirectoryName(path),"Atlas 知域.lnk"),remove,false);
            return;
        }
        if(remove){File.Delete(path);return;}
        link.TargetPath=exe;
        link.WorkingDirectory=Path.GetDirectoryName(exe);
        link.IconLocation=exe+",0";
        link.Save();
    }
    static void Extract(string target){
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("stable.zip"))
        using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
            foreach(var entry in zip.Entries){
                var name=entry.FullName.Replace('\\','/');
                if(name=="bin/"||name=="dist/")continue;
                if(!System.Text.RegularExpressions.Regex.IsMatch(name,@"\A(bin|dist)/[A-Za-z0-9_-][A-Za-z0-9_.-]*\z"))throw new InvalidDataException(name);
                string dest=Path.Combine(target,name);
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                using(var input=entry.Open())
                using(var output=File.Open(dest,FileMode.CreateNew))input.CopyTo(output);
            }
        }
        File.Copy(Assembly.GetExecutingAssembly().Location,Path.Combine(target,"Atlas.Setup.exe"));
    }
    static void CheckClosed(){
        if(File.Exists(exe)){
            try{using(File.Open(exe,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){}}
            catch(IOException){throw new Exception("请先退出 Atlas，包括系统托盘中的 Atlas，再重试。");}
        }
    }
    static void Install(){
        CheckClosed();
        if(Directory.Exists(root)&&((File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0||
            (!File.Exists(uninstall)&&Directory.GetFileSystemEntries(root).Length>0)))throw new Exception("安装目录已被其他文件占用。");
        string stage=root+"-"+Guid.NewGuid().ToString("N"),old=stage+".old";
        Directory.CreateDirectory(stage);
        try{
            Extract(stage);
            if(Directory.Exists(root))Directory.Move(root,old);
            try{
                Directory.Move(stage,root);
                using(var reg=Registry.CurrentUser.CreateSubKey(key)){
                    reg.SetValue("DisplayName","Atlas 知域");
                    reg.SetValue("DisplayIcon",exe);
                    reg.SetValue("InstallLocation",root);
                    reg.SetValue("UninstallString","\""+uninstall+"\" /remove");
                    reg.SetValue("NoModify",1);
                    reg.SetValue("NoRepair",1);
                }
            }catch{
                if(Directory.Exists(root)&&!Directory.Exists(stage))Directory.Move(root,stage);
                if(Directory.Exists(old))Directory.Move(old,root);
                throw;
            }
            if(Directory.Exists(old))Clean(old);
            foreach(string path in shortcuts)Link(path,false);
        }finally{if(Directory.Exists(stage))Clean(stage);}
    }
    static void Clean(string folder){
        if(!Directory.Exists(folder)||(File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0)return;
        var files=new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("stable.zip"))
        using(var zip=new ZipArchive(stream,ZipArchiveMode.Read))
            foreach(var entry in zip.Entries)files.Add(entry.FullName.Replace('\\','/'));
        foreach(string sub in new[]{"bin","dist"}){
            string dir=Path.Combine(folder,sub);
            if(!Directory.Exists(dir)||(File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)continue;
            foreach(string f in Directory.GetFiles(dir)){
                if(files.Contains(sub+"/"+Path.GetFileName(f)))File.Delete(f);
            }
            if(Directory.GetFileSystemEntries(dir).Length==0)Directory.Delete(dir);
        }
        File.Delete(Path.Combine(folder,"Atlas.Setup.exe"));
        if(Directory.GetFileSystemEntries(folder).Length==0)Directory.Delete(folder);
    }
    [STAThread] static void Main(string[] args){
        Application.EnableVisualStyles();
        try{
            Environment.CurrentDirectory=Path.GetTempPath();
            if(args.Length==1&&args[0]=="/remove"){
                if(MessageBox.Show("卸载 Atlas？文献、设置和个人数据将保留。","Atlas",MessageBoxButtons.OKCancel)!=DialogResult.OK)return;
                CheckClosed();
                var temp=Path.Combine(Path.GetTempPath(),"Atlas-"+Guid.NewGuid().ToString("N")+".exe");
                File.Copy(uninstall,temp);
                Process.Start(new ProcessStartInfo(temp,"/finish "+Process.GetCurrentProcess().Id){WorkingDirectory=Path.GetTempPath()});
                return;
            }
            if(args.Length==2&&args[0]=="/finish"){
                try{using(var p=Process.GetProcessById(int.Parse(args[1])))p.WaitForExit(5000);}catch(ArgumentException){}
                CheckClosed();
                foreach(var path in shortcuts)Link(path,true);
                if(File.Exists(uninstall))Clean(root);
                Registry.CurrentUser.DeleteSubKey(key,false);
                MessageBox.Show("Atlas 已卸载，个人数据已保留。","Atlas");
                return;
            }
            if(MessageBox.Show("为当前用户安装 Atlas 知域？\n\n"+root+"\n\n请先退出正在使用的稳定版。开发版与个人数据不会被替换。","Atlas 安装",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return;
            Install();
            var core=Assembly.LoadFrom(Path.Combine(root,@"bin\Microsoft.Web.WebView2.Core.dll"));
            try{
                core.GetType("Microsoft.Web.WebView2.Core.CoreWebView2Environment")
                    .GetMethod("GetAvailableBrowserVersionString",new[]{typeof(string)}).Invoke(null,new object[]{null});
            }catch(TargetInvocationException){
                if(MessageBox.Show("Atlas 已安装。未检测到可用的 WebView2 运行时，是否打开微软官方下载页？安装运行时后可从桌面打开 Atlas。","Atlas",MessageBoxButtons.YesNo)==DialogResult.Yes)
                    Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
                return;
            }
            Process.Start(new ProcessStartInfo(exe){WorkingDirectory=Path.GetDirectoryName(exe)});
        }catch(Exception e){MessageBox.Show(e.Message,"Atlas 安装与卸载",MessageBoxButtons.OK,MessageBoxIcon.Error);}
    }
}

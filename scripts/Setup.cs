using System;
using System.Diagnostics;
using System.Drawing;
using System.Threading.Tasks;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

class Setup {
    static readonly string defaultRoot=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","AtlasResearch");
    static string Installed(){
        using(var k=Registry.CurrentUser.OpenSubKey(key)){
            string path=k==null?null:k.GetValue("InstallLocation") as string;
            return !String.IsNullOrEmpty(path)&&File.Exists(Path.Combine(path,"Atlas.Setup.exe"))?path:null;
        }
    }
    static string root=Installed()??defaultRoot;
    static string exe {get{return Path.Combine(root,@"bin\Atlas.Desktop.exe");}}
    static string uninstall {get{return Path.Combine(root,"Atlas.Setup.exe");}}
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
    static void Extract(string target,Action<int> progress){
        int count=0;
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
                progress(10+65*(++count)/zip.Entries.Count);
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
    static void Install(string destination,bool desktop,Action<int> progress){
        string original=Installed();
        root=original??defaultRoot;
        CheckClosed();
        bool moving=original!=null&&!String.Equals(original,destination,StringComparison.OrdinalIgnoreCase);
        if(moving&&(destination.StartsWith(original+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||original.StartsWith(destination+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)))
            throw new Exception("请选择与旧安装目录互不包含的位置。");
        root=destination;
        progress(5);
        if(Directory.Exists(root)&&((File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0||
            ((original==null||moving||!File.Exists(uninstall))&&Directory.GetFileSystemEntries(root).Length>0)))throw new Exception("安装目录已被其他文件占用。");
        string stage=root+"-"+Guid.NewGuid().ToString("N"),old=stage+".old";
        Directory.CreateDirectory(stage);
        try{
            Extract(stage,progress);
            progress(80);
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
            progress(90);
            if(Directory.Exists(old))Clean(old);
            if(moving){
                root=original;
                try{foreach(string path in shortcuts)Link(path,true);Clean(original);}
                finally{root=destination;}
            }
            Link(shortcuts[0],false);
            Link(shortcuts[1],!desktop);
            progress(100);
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
            if(args.Length>0&&Installed()==null)return;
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
            Application.Run(new Wizard());
        }catch(Exception e){MessageBox.Show(e.Message,"Atlas 安装与卸载",MessageBoxButtons.OK,MessageBoxIcon.Error);}
    }
    static void Launch(){
        try{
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
    sealed class Wizard:Form {
        readonly Color green=Color.FromArgb(0,113,97);
        readonly TextBox path=new TextBox();
        readonly CheckBox desktop=new CheckBox();
        readonly Button main=new Button(),browse=new Button(),custom=new Button();
        readonly ProgressBar bar=new ProgressBar();
        readonly Label status=new Label(),hint=new Label();
        bool busy,done;
        void Place(Control c,string text,int x,int y,int w,int h){
            c.Text=text;c.SetBounds(x,y,w,h);Controls.Add(c);
        }
        void ButtonStyle(Button b){
            b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;
            b.ForeColor=green;b.Cursor=Cursors.Hand;
        }
        public Wizard(){
            AutoScaleMode=AutoScaleMode.Dpi;
            AutoScaleDimensions=new SizeF(96,96);
            Text="安装 Atlas 知域";StartPosition=FormStartPosition.CenterScreen;
            FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;MinimizeBox=false;
            Font=new Font("Microsoft YaHei UI",10);BackColor=Color.FromArgb(246,250,249);
            ForeColor=Color.FromArgb(15,47,57);ClientSize=new Size(564,348);
            Icon=System.Drawing.Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
            var logo=new PictureBox{Image=Icon.ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom};
            Place(logo,"",32,30,44,44);
            var title=new Label{Font=new Font("Microsoft YaHei UI",19,FontStyle.Bold)};
            Place(title,"Atlas  知域",88,30,245,48);
            var version=new Label{ForeColor=green,TextAlign=ContentAlignment.MiddleRight};
            Place(version,"稳定版   v"+Assembly.GetExecutingAssembly().GetName().Version.ToString(3),340,30,190,44);
            Place(status,Installed()==null?"安装到当前用户账户":"已检测到稳定版，请先从系统托盘退出 Atlas。",32,96,502,26);
            Place(path,root,34,132,400,32);path.ReadOnly=true;
            Place(browse,"浏览…",444,129,86,34);ButtonStyle(browse);browse.Visible=false;
            Place(desktop,"创建桌面快捷方式",34,171,260,30);desktop.Checked=true;
            Place(hint,"文献和设置保留在原数据目录，开发版不受影响。",32,213,502,45);
            hint.ForeColor=Color.FromArgb(78,104,114);
            Place(bar,"",34,172,496,12);bar.Visible=false;
            Place(custom,"自定义安装",32,270,124,46);ButtonStyle(custom);
            Place(main,"立即安装",334,270,196,46);ButtonStyle(main);
            main.BackColor=green;main.ForeColor=Color.White;
            AcceptButton=main;ActiveControl=main;
            custom.Click+=delegate{
                if(done){Close();return;}
                path.ReadOnly=!path.ReadOnly;browse.Visible=!path.ReadOnly;
                custom.Text=path.ReadOnly?"自定义安装":"恢复默认位置";
                if(path.ReadOnly){path.Text=defaultRoot;hint.Text="文献和设置保留在原数据目录，开发版不受影响。";}
                else{path.Focus();path.SelectAll();hint.Text="可直接输入完整路径，或选择上级文件夹。浏览时自动添加 AtlasResearch 子目录。";}
            };
            browse.Click+=delegate{
                using(var d=new FolderBrowserDialog{Description="选择上级文件夹，程序将安装在 AtlasResearch 子目录中"}){
                    if(d.ShowDialog(this)==DialogResult.OK)
                        path.Text=String.Equals(Path.GetFileName(d.SelectedPath),"AtlasResearch",StringComparison.OrdinalIgnoreCase)?d.SelectedPath:Path.Combine(d.SelectedPath,"AtlasResearch");
                }
            };
            FormClosing+=(s,e)=>{if(busy&&e.CloseReason==CloseReason.UserClosing)e.Cancel=true;};
            main.Click+=StartInstall;
        }
        async void StartInstall(object sender,EventArgs args){
            if(busy)return;
            if(done){Launch();Close();return;}
            try{
                var raw=path.Text.Trim();
                if(!System.Text.RegularExpressions.Regex.IsMatch(raw,@"^[A-Za-z]:[\\/]"))throw new Exception("请输入完整的本地安装路径。");
                string dest=Path.GetFullPath(raw).TrimEnd('\\');
                if(dest.Length<4||dest.Length>175||dest.EndsWith(".")||dest.EndsWith(" "))throw new Exception("请选择有效的安装子目录，路径不超过 175 个字符。");
                path.Text=dest;
                bool shortcut=desktop.Checked;
                busy=true;custom.Visible=browse.Visible=desktop.Visible=main.Enabled=path.Enabled=false;
                bar.Value=0;bar.Visible=true;status.Text="正在安装 Atlas…";main.Text="安装中";
                hint.Text="正在解压稳定版程序文件…";
                var progress=new Progress<int>(v=>{bar.Value=v;if(v>=80)hint.Text="正在配置程序和快捷方式…";});
                await Task.Run(()=>Install(dest,shortcut,((IProgress<int>)progress).Report));
                done=true;bar.Value=100;status.Text="安装完成";hint.Text="可从开始菜单打开 Atlas。";
                main.Text="立即体验";custom.Text="完成";
            }catch(Exception e){
                status.Text="安装未完成";hint.Text=e.Message;
                bar.Visible=false;desktop.Visible=path.Enabled=true;browse.Visible=!path.ReadOnly;
                main.Text="重新安装";
            }finally{busy=false;main.Enabled=custom.Visible=true;}
        }
    }
}

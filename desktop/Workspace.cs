using System;
using System.Text;
using System.IO;
using System.Runtime.InteropServices;

internal sealed class Workspace : IDisposable {
    const string Lib="winsqlite3.dll";
    [DllImport(Lib)] static extern int sqlite3_open16([MarshalAs(UnmanagedType.LPWStr)]string file,out IntPtr db);
    [DllImport(Lib)] static extern int sqlite3_close(IntPtr db);
    [DllImport(Lib)] static extern IntPtr sqlite3_errmsg16(IntPtr db);
    [DllImport(Lib)] static extern int sqlite3_exec(IntPtr db,byte[] sql,IntPtr callback,IntPtr arg,IntPtr error);
    [DllImport(Lib)] static extern int sqlite3_prepare16_v2(IntPtr db,[MarshalAs(UnmanagedType.LPWStr)]string sql,int size,out IntPtr statement,IntPtr tail);
    [DllImport(Lib)] static extern int sqlite3_bind_text16(IntPtr statement,int index,[MarshalAs(UnmanagedType.LPWStr)]string value,int length,IntPtr destructor);
    [DllImport(Lib)] static extern int sqlite3_step(IntPtr statement);
    [DllImport(Lib)] static extern IntPtr sqlite3_column_text16(IntPtr statement,int column);
    [DllImport(Lib)] static extern int sqlite3_finalize(IntPtr statement);
    IntPtr db;
    int revision;
    readonly string legacy;
    [DllImport(Lib)] static extern int sqlite3_open_v2(byte[] file,out IntPtr handle,int flags,IntPtr vfs);
    private Workspace(){legacy=null;}
    internal static string ReadSnapshot(string directory){
        using(var source=new Workspace()){
            // SQLITE_OPEN_READONLY: never initialize, migrate or save the stable database.
            var file=Encoding.UTF8.GetBytes(Path.Combine(directory,"atlas.db")+"\0");
            source.Check(sqlite3_open_v2(file,out source.db,1,IntPtr.Zero));
            return source.Query("SELECT payload FROM current_workspace");
        }
    }
    internal Workspace(string home){
        legacy=Path.Combine(home,"workspace.json");
        try{
            Check(sqlite3_open16(Path.Combine(home,"atlas.db"),out db));
            Exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;");
            string version=Query("PRAGMA user_version");
            if(version=="0"||version=="1"||version=="2"){
                using(var sr=new StreamReader(typeof(Workspace).Assembly.GetManifestResourceStream("schema.sql")))
                    Exec("BEGIN IMMEDIATE;"+sr.ReadToEnd()+";COMMIT;");
            }else if(version!="3")throw new Exception("不支持此数据库版本，请更新 Atlas");
        }catch{Dispose();throw;}
    }
    void Check(int code){
        if(code!=0)throw new IOException(db==IntPtr.Zero?"无法打开数据库":Marshal.PtrToStringUni(sqlite3_errmsg16(db)));
    }
    void Exec(string sql){Check(sqlite3_exec(db,Encoding.UTF8.GetBytes(sql+"\0"),IntPtr.Zero,IntPtr.Zero,IntPtr.Zero));}
    internal string Query(string sql,string value=null){
        IntPtr st;
        Check(sqlite3_prepare16_v2(db,sql,-1,out st,IntPtr.Zero));
        try{
            if(value!=null)Check(sqlite3_bind_text16(st,1,value,value.Length*2,new IntPtr(-1)));
            int code=sqlite3_step(st);
            if(code==100)return Marshal.PtrToStringUni(sqlite3_column_text16(st,0));
            if(code!=101)Check(code);
            return "";
        }finally{sqlite3_finalize(st);}
    }
    internal string Load(){
        Exec("BEGIN");
        try{
            revision=int.Parse(Query("SELECT coalesce((SELECT revision FROM workspace),0)"));
            string data=Query("SELECT payload FROM current_workspace");
            Exec("COMMIT");
            if(revision==0&&File.Exists(legacy)){
                data=File.ReadAllText(legacy);
                Save(data,false);
                return Query("SELECT payload FROM current_workspace");
            }
            return data;
        }catch{try{Exec("ROLLBACK");}catch{}throw;}
    }
    internal void Save(string data,bool backup){
        Query("INSERT INTO incoming VALUES("+revision+",?1,"+(backup?1:0)+")",data);
        revision++;
    }
    internal void Undo(){
        var old=Query("SELECT payload FROM rollback_import");
        if(String.IsNullOrEmpty(old))throw new Exception("暂无可恢复的导入前记录");
        Save(old,true);
    }
    public void Dispose(){if(db!=IntPtr.Zero){sqlite3_close(db);db=IntPtr.Zero;}}
}

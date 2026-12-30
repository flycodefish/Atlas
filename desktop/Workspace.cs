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
    string zoteroTemp;
    // Zotero may hold an exclusive SQLite lock. Never attach SQLite to its live files.
    static string Stamp(string file){
        var info=new FileInfo(file);
        return info.Exists?info.Length+"-"+info.LastWriteTimeUtc.Ticks:"absent";
    }
    static Workspace OpenZotero(string file){
        for(int attempt=0;attempt<3;attempt++){
            var copy=new Workspace();
            try{
                copy.zoteroTemp=Path.Combine(Path.GetTempPath(),"Atlas-Zotero-"+Guid.NewGuid().ToString("N"));
                Directory.CreateDirectory(copy.zoteroTemp);
                string target=Path.Combine(copy.zoteroTemp,"snapshot.sqlite");
                string before=Stamp(file),wal=Stamp(file+"-wal");
                if(File.Exists(file+"-journal")&&new FileInfo(file+"-journal").Length>0)
                    throw new IOException("Zotero is writing. Retry in a moment.");
                File.Copy(file,target);
                if(wal!="absent")File.Copy(file+"-wal",target+"-wal");
                if(before!=Stamp(file)||wal!=Stamp(file+"-wal")||File.Exists(file+"-journal")&&new FileInfo(file+"-journal").Length>0)
                    throw new IOException("Zotero is writing. Retry in a moment.");
                copy.Check(sqlite3_open_v2(Encoding.UTF8.GetBytes(target+"\0"),out copy.db,2,IntPtr.Zero));
                copy.Exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;");
                if(copy.Query("PRAGMA quick_check(1)")!="ok")throw new IOException("Invalid Zotero snapshot");
                return copy;
            }catch(IOException){
                copy.Dispose();
                if(attempt==2)throw;
                System.Threading.Thread.Sleep(150);
            }catch{copy.Dispose();throw;}
        }
        throw new IOException("Zotero unavailable");
    }
    // Read only stored PDF attachments. Linked files and caller-supplied paths are never followed.
    internal static string ZoteroRecords(string home){
        var file=Path.Combine(home,"zotero.sqlite");
        if(!File.Exists(file))throw new Exception("未找到 Zotero 数据库，请检查设置中的位置，可选择导出的书目文件");
        using(var source=OpenZotero(file)){
            return source.Query(@"SELECT json_group_array(json_object('title',title,'DOI',doi,'date',yr,'abstractNote',abstractText,'journal',venue,'author',names,'zoteroKey',itemKey,'tags',json(tagList))) FROM (
              SELECT i.itemID,i.key itemKey,(SELECT json_group_array(tg.name) FROM itemTags it JOIN tags tg USING(tagID) WHERE it.itemID=i.itemID) tagList,MAX(CASE f.fieldName WHEN 'title' THEN v.value END) title,
              MAX(CASE f.fieldName WHEN 'DOI' THEN v.value END) doi,
              MAX(CASE f.fieldName WHEN 'date' THEN v.value END) yr,
              MAX(CASE f.fieldName WHEN 'abstractNote' THEN v.value END) abstractText,
              MAX(CASE f.fieldName WHEN 'publicationTitle' THEN v.value WHEN 'proceedingsTitle' THEN v.value END) venue,
              (SELECT group_concat(name,'; ') FROM (SELECT trim(coalesce(c.firstName,'')||' '||c.lastName) name FROM itemCreators ic JOIN creators c USING(creatorID) JOIN creatorTypes ct USING(creatorTypeID) WHERE ic.itemID=i.itemID AND ct.creatorType='author' ORDER BY ic.orderIndex)) names
              FROM items i JOIN itemTypes t USING(itemTypeID) JOIN itemData d USING(itemID) JOIN fields f USING(fieldID) JOIN itemDataValues v USING(valueID)
              WHERE t.typeName NOT IN ('attachment','annotation','note') AND NOT EXISTS(SELECT 1 FROM deletedItems x WHERE x.itemID=i.itemID)
              GROUP BY i.itemID HAVING title IS NOT NULL ORDER BY i.dateAdded DESC LIMIT 5000)");
        }
    }
    internal static string ZoteroPdf(string home,string doi,string title){
        var file=Path.Combine(home,"zotero.sqlite");
        if(!File.Exists(file)||String.IsNullOrWhiteSpace(title))return null;
        using(var source=OpenZotero(file)){
            foreach(var field in new[]{"DOI","title"}){
                var value=field=="DOI"?doi:title;
                if(String.IsNullOrWhiteSpace(value)||value.Length>1500)continue;
                string row=source.Query(@"SELECT i.key||'/'||substr(a.path,9)
                  FROM itemAttachments a JOIN items i ON a.itemID=i.itemID
                  JOIN itemData d ON d.itemID=a.parentItemID JOIN fields f ON f.fieldID=d.fieldID
                  JOIN itemDataValues v ON v.valueID=d.valueID
                  WHERE f.fieldName='"+field+@"' AND v.value=?1 COLLATE NOCASE
                  AND a.path LIKE 'storage:%.pdf' AND NOT EXISTS
                  (SELECT 1 FROM deletedItems t WHERE t.itemID IN (a.itemID,a.parentItemID))
                  ORDER BY i.itemID DESC LIMIT 1",value);
                if(String.IsNullOrEmpty(row)||!System.Text.RegularExpressions.Regex.IsMatch(row,@"\A[A-Z0-9]{8}/[^\\/:*?""<>|\x00-\x1f]+\.pdf\z",System.Text.RegularExpressions.RegexOptions.IgnoreCase))continue;
                var path=Path.Combine(home,"storage",row.Replace('/','\\'));
                if(File.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)==0&&(File.GetAttributes(Path.GetDirectoryName(path))&FileAttributes.ReparsePoint)==0)return path;
            }
        }
        return null;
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
    public void Dispose(){
        if(db!=IntPtr.Zero){sqlite3_close(db);db=IntPtr.Zero;}
        if(zoteroTemp!=null){
            try{
                foreach(string suffix in new[]{"","-wal","-shm","-journal"})
                    File.Delete(Path.Combine(zoteroTemp,"snapshot.sqlite"+suffix));
                Directory.Delete(zoteroTemp);
            }catch(IOException){}
            zoteroTemp=null;
        }
    }
}

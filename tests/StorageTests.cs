using System;
using System.IO;
class StorageTests {
 static void Assert(bool ok,string message){if(!ok)throw new Exception(message);}
 static void Main(){
    var dir=Directory.CreateDirectory(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"test",Guid.NewGuid().ToString("N"))).FullName;
    string old=Path.Combine(dir,"workspace.json");
    var raw=@"{""path"":[""方向""],""topics"":[],""papers"":[{""title"":""中文 🧪"",""authors"":[""Chen"",""Wu""],""paths"":[[""A""],[""B""]]}]}";
    File.WriteAllText(old,raw);
    using(var db=new Workspace(dir)){
        var data=db.Load();
        Console.WriteLine(data);
        Assert(data.Contains("_id")&&data.Contains("中文 🧪"),"migration");
        Assert(db.Query("select count(*) from paper_paths")=="2"&&db.Query("select count(*) from authorships")=="2","links");
        using(var other=new Workspace(dir)){
            other.Load();
            db.Save(data.Replace("Chen","Li"),false);
            bool stale=false;
            try{other.Save(data,false);}catch(IOException){stale=true;}
            Assert(stale,"conflict");
        }
        var before=db.Load();
        Assert(db.Query("PRAGMA foreign_key_check")=="","foreign keys");
        var bad=@"{""path"":[],""topics"":[],""papers"":[{""title"":""A"",""doi"":""10.1/Test""},{""title"":""B"",""doi"":""https://doi.org/10.1/test""}]}";
        foreach(var invalid in new[]{bad,bad.Replace("https://doi.org/10.1/test","10.1/Test").Replace("doi","uid")}){
            bool failed=false;
            try{db.Save(invalid,true);}catch(IOException){failed=true;}
            Assert(failed&&db.Load()==before&&db.Query("select count(*) from rollback_import")=="0","duplicate must roll back");
        }
        var graph=@"{""path"":[],""topics"":[],""papers"":[{""_id"":""p"",""title"":""A""}],""entityIndex"":[{""id"":""a"",""kind"":""person"",""key"":""A1""}],""entityEdges"":[[""a"",""p"",""authored""]]}";
        foreach(var invalid in new[]{graph.Replace("authored","filed"),graph.Replace("authored","bogus"),graph.Replace("A1","A2").Replace(@"""id"":""a""",@"""id"":""b""")}){
            bool failed=false;
            try{db.Save(invalid,true);}catch(IOException){failed=true;}
            Assert(failed&&db.Load()==before,"invalid edge rollback");
        }
        db.Save(graph,true);
        Assert(db.Query("select count(*) from entity_links")=="1","valid edge");
        db.Undo();
        Assert(db.Load()==before&&db.Query("select count(*) from entity_links")=="0","restore links");
        bool rejected=false;
        try{db.Save("{}",true);}catch(IOException){rejected=true;}
        Assert(rejected&&db.Load()==before,"rollback");
        db.Save(@"{""papers"":[],""topics"":[],""path"":[""新""]}",true);
        Assert(db.Query("select count(*) from authorships")=="0","cascade");
        db.Undo();
        Assert(db.Load()==before,"undo");
        db.Query("PRAGMA user_version=1");
    }
    using(var db=new Workspace(dir)){
        Assert(db.Query("PRAGMA user_version")=="3","v1 migration");
        Assert(db.Load().Contains("Li")&&File.ReadAllText(old)==raw,"reopen");
        Assert(db.Query("PRAGMA integrity_check")=="ok","integrity");
        db.Query("PRAGMA user_version=2");
    }
    using(var db=new Workspace(dir)){
        Assert(db.Query("PRAGMA user_version")=="3"&&db.Load().Contains("Li"),"v2 migration");
    }
    using(var source=new Workspace(dir)){
        var before=source.Load();
        var revision=source.Query("SELECT revision FROM workspace");
        var devDir=Directory.CreateDirectory(Path.Combine(dir,"dev")).FullName;
        using(var dev=new Workspace(devDir)){
            dev.Save(Workspace.ReadSnapshot(dir),true);
            Assert(dev.Load()==before,"read-only snapshot");
            dev.Save(before.Replace("Li","DevOnly"),false);
            Assert(dev.Load()!=before&&source.Load()==before,"isolated workspaces");
            Assert(source.Query("SELECT revision FROM workspace")==revision,"stable untouched");
        }
        File.Delete(Path.Combine(devDir,"atlas.db"));Directory.Delete(devDir);
    }
    Console.WriteLine("PASS SQLite");
    File.Delete(old);File.Delete(Path.Combine(dir,"atlas.db"));Directory.Delete(dir);
 }
}

using System;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using Obj=System.Collections.Generic.Dictionary<string,object>;

static class GithubSync {
    static readonly HttpClient client=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false}) {
        Timeout=TimeSpan.FromSeconds(50),MaxResponseContentBufferSize=32000000
    };
    static async Task<string> Request(string path,string token,string body=null,bool raw=false) {
        using(var q=new HttpRequestMessage(body==null?HttpMethod.Get:HttpMethod.Put,"https://api.github.com/"+path)){
            q.Headers.UserAgent.ParseAdd("AtlasResearch/1.0");
            q.Headers.Authorization=new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer",token);
            q.Headers.Accept.ParseAdd(raw?"application/vnd.github.raw+json":"application/vnd.github+json");
            if(body!=null)q.Content=new StringContent(body,Encoding.UTF8,"application/json");
            using(var r=await client.SendAsync(q)){
                if(!r.IsSuccessStatusCode){
                    int code=(int)r.StatusCode;
                    throw new Exception("GitHub "+code+" · "+(code==409||code==422?"版本已变化或写入被拒绝，请重新同步":code==404?"找不到仓库或文件，请检查仓库名和令牌授权":"请检查网络、令牌权限及请求限额"));
                }
                return await r.Content.ReadAsStringAsync();
            }
        }
    }
    public static async Task<string> Run(string home,string data){
        var json=new JavaScriptSerializer{MaxJsonLength=32000000};
        var p=json.Deserialize<Dictionary<string,string>>(data);
        string file=Path.Combine(home,"github-sync.dat"),action=p["action"];
        if(action=="disconnect"){File.Delete(file);return "";}
        if(action=="status")return File.Exists(file)?"1":"";
        bool connect=action=="connect";
        var cfg=connect?p:json.Deserialize<Dictionary<string,string>>(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(file),null,DataProtectionScope.CurrentUser)));
        string repo=cfg["repo"],token=cfg["token"];
        if(!Regex.IsMatch(repo,@"\A[a-zA-Z0-9-]+/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\z")||!Regex.IsMatch(token,@"\A[A-Za-z0-9_]+\z"))throw new Exception("请填写 owner/仓库名 和 GitHub 令牌");
        string root="repos/"+repo;
        var meta=json.Deserialize<Obj>(await Request(root,token));
        if(!true.Equals(meta["private"])||!repo.Equals((string)meta["full_name"],StringComparison.OrdinalIgnoreCase))throw new Exception("仅可连接指定的私有仓库");
        string id=meta["id"].ToString();
        if(connect){
            var user=json.Deserialize<Obj>(await Request("user",token));
            var packed=Encoding.UTF8.GetBytes(json.Serialize(new{repo,token,id}));
            File.WriteAllBytes(file,ProtectedData.Protect(packed,null,DataProtectionScope.CurrentUser));
            return json.Serialize(new{repo,id,login=user["login"]});
        }
        if(id!=cfg["id"]||id!=p["id"])throw new Exception("仓库已变化，请重新连接");
        string path=root+"/contents/workspace.atlas";
        if(action=="upload"){
            var body=new Obj{{"message","Atlas snapshot · "+p["device"]},{"content",Convert.ToBase64String(Encoding.UTF8.GetBytes(p["raw"]))}};
            if(p["sha"]!="")body.Add("sha",p["sha"]);
            var result=json.Deserialize<Obj>(await Request(path,token,json.Serialize(body)));
            return (string)((Obj)result["content"])["sha"];
        }
        if(action=="history"){
            var rows=json.Deserialize<Obj[]>(await Request(root+"/commits?path=workspace.atlas&per_page=30",token));
            var list=new List<object>();
            foreach(var row in rows){
                var c=(Obj)row["commit"];
                list.Add(new{sha=row["sha"],date=((Obj)c["committer"])["date"],message=c["message"]});
            }
            return json.Serialize(list);
        }
        if(action=="version"){
            if(!Regex.IsMatch(p["ref"],@"\A[0-9a-f]{40,64}\z"))throw new Exception("版本号无效");
            return await Request(path+"?ref="+p["ref"],token,null,true);
        }
        if(action!="read")throw new Exception("未知操作");
        // An absent file can only be created without a SHA. GitHub rejects concurrent creates.
        string content;
        try{content=await Request(path,token);}
        catch(Exception e){if(e.Message.StartsWith("GitHub 404 "))return "null";throw;}
        var info=json.Deserialize<Obj>(content);
        if((string)info["type"]!="file")throw new Exception("无效的工作空间文件");
        string raw=(string)info["encoding"]=="base64"?Encoding.UTF8.GetString(Convert.FromBase64String((string)info["content"])):await Request(root+"/git/blobs/"+(string)info["sha"],token,null,true);
        return json.Serialize(new{sha=info["sha"],raw});
    }
}

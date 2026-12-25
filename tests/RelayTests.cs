
using System;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
public class RelayStub : HttpMessageHandler {
 protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken ct){
  if(req.Headers.Authorization.ToString()!="Bearer demo-only")throw new Exception("auth");
  string path=req.RequestUri.AbsolutePath;
  if(path.StartsWith("/v1/tools/")){
   if(req.RequestUri.Host!="api.deepseek.com"||req.Method!=HttpMethod.Post)throw new Exception("endpoint");
   string payload=req.Content.ReadAsStringAsync().Result;
   if(path=="/v1/tools/search"&&payload.Contains("query")&&payload.Contains("count"))return Task.FromResult(new HttpResponseMessage(){Content=new StringContent("search")});
   if(path=="/v1/tools/fetch"&&payload.Contains("https://example.org/paper"))return Task.FromResult(new HttpResponseMessage(){Content=new StringContent("fetch")});
   throw new Exception("payload");
  }
  if(path=="/v1/models" && req.Method==HttpMethod.Get)return Task.FromResult(new HttpResponseMessage(){Content=new StringContent("models")});
  if(path=="/v1/chat/completions" && req.Method==HttpMethod.Post && req.Content.ReadAsStringAsync().Result.Contains("demo"))return Task.FromResult(new HttpResponseMessage(){Content=new StringContent("chat")});
  return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.Unauthorized){Content=new StringContent("bad")});
 }
}
class Tests{
 static void Main(){
  var client=new HttpClient(new RelayStub());
  foreach(var op in new[]{"search","fetch"}){
   var reply=Atlas.DeepSeekTool(op,op=="search"?"robot":"https://example.org/paper","demo-only",client).GetAwaiter().GetResult();
   if(!reply.Contains(op)||!reply.Contains("200"))throw new Exception("tools");
  }
  var serializer=new System.Web.Script.Serialization.JavaScriptSerializer();
  foreach(var op in new[]{"models","chat","bad"}){
   var payload=serializer.Serialize(new[]{"https://example.invalid/"+(op=="bad"?"bad":"v1"),op,"demo-only","demo"});
   var raw=Atlas.ModelRequest(payload,client).GetAwaiter().GetResult();
   Console.WriteLine(raw);
   if(!raw.Contains(op)||!raw.Contains(op=="bad"?"401":"200"))throw new Exception(raw);
  }
 }
}

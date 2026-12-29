/* Benefix — zero-dependency Node.js server.
   Serves the app from ./public. All user data stays in the browser's
   localStorage; this server holds no data and talks to no database.

   ETag revalidation: unchanged pages answer 304, so navigation is as fast
   as possible while the browser still always re-checks for updates.

   Run:  node server.js      (or: npm start)
   Then open http://localhost:3000                                        */
"use strict";
var http=require("http"),fs=require("fs"),path=require("path");

var ROOT=path.join(__dirname,"public");
var PORT=process.env.PORT||3000;

var MIME={
  ".html":"text/html; charset=utf-8",
  ".css":"text/css; charset=utf-8",
  ".js":"text/javascript; charset=utf-8",
  ".json":"application/json; charset=utf-8",
  ".png":"image/png",
  ".jpg":"image/jpeg",
  ".svg":"image/svg+xml",
  ".ico":"image/x-icon",
  ".txt":"text/plain; charset=utf-8",
  ".webmanifest":"application/manifest+json"
};

/* pretty routes → files (the pages also work directly as /index.html etc.) */
var ROUTES={
  "/":"index.html",
  "/home":"index.html",
  "/expenses":"expenses.html",
  "/wallet":"wallet.html",
  "/dues":"dues.html",
  "/settings":"settings.html"
};

http.createServer(function(req,res){
  var urlPath;
  try{urlPath=decodeURIComponent(req.url.split("?")[0])}catch(e){urlPath="/"}

  var rel=ROUTES[urlPath]||urlPath.replace(/^\/+/,"");
  var file=path.normalize(path.join(ROOT,rel));

  /* block anything outside ./public */
  if(file.indexOf(ROOT)!==0){
    res.writeHead(403);res.end("Forbidden");return;
  }

  fs.stat(file,function(err,st){
    if(err||!st.isFile()){
      /* unknown page → back home; missing asset → plain 404 */
      if(path.extname(file)){
        res.writeHead(404,{"Content-Type":"text/plain"});res.end("Not found");return;
      }
      res.writeHead(302,{Location:"/"});res.end();return;
    }

    /* revalidation: unchanged files answer 304 instantly */
    var etag='W/"'+st.size+'-'+Number(st.mtimeMs)+'"';
    if(req.headers["if-none-match"]===etag){
      res.writeHead(304,{"ETag":etag});res.end();return;
    }

    fs.readFile(file,function(err2,buf){
      if(err2){
        res.writeHead(404,{"Content-Type":"text/plain"});res.end("Not found");return;
      }
      res.writeHead(200,{
        "Content-Type":MIME[path.extname(file).toLowerCase()]||"application/octet-stream",
        "Cache-Control":"no-cache",
        "ETag":etag
      });
      res.end(buf);
    });
  });
}).listen(PORT,function(){
  console.log("Benefix running at http://localhost:"+PORT);
});

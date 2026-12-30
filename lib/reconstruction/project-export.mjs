import { exportLicense } from "./export-license.mjs";
// Editable export contains only the controlled renderer, validated data, a
// bounded local static server, and instructions. It never includes source
// HTML/JS/CSS, raw assets, provider configuration or credentials.
const serverSource=`import {createServer} from "node:http";
import {readFile} from "node:fs/promises";

const port=Number(process.argv[2]||4173);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error("Use a port from 1024 to 65535.");
const types=new Map([
  ["/",["index.html","text/html; charset=utf-8"]],
  ["/index.html",["index.html","text/html; charset=utf-8"]],
  ["/styles.css",["styles.css","text/css; charset=utf-8"]],
  ["/data.js",["data.js","text/javascript; charset=utf-8"]],
  ["/app.js",["app.js","text/javascript; charset=utf-8"]]
]);
const server=createServer(async(req,res)=>{
  if(!["127.0.0.1:"+port,"localhost:"+port].includes(req.headers.host||"")){
    res.writeHead(403).end();return;
  }
  if(!["GET","HEAD"].includes(req.method)){res.writeHead(405).end();return;}
  const file=types.get(req.url);
  if(!file){res.writeHead(404).end();return;}
  try{
    const contents=await readFile(new URL(file[0],import.meta.url));
    res.writeHead(200,{"Content-Type":file[1],"X-Content-Type-Options":"nosniff","Cache-Control":"no-store"});
    res.end(req.method==="HEAD"?undefined:contents);
  }catch{res.writeHead(500).end("Local file unavailable.");}
});
server.on("error",()=>{console.error("Could not start local server. Try another port: node server.mjs 4174");process.exitCode=1;});
server.listen(port,"127.0.0.1",()=>console.log("Open http://127.0.0.1:"+port));
`;
const readme=`# Independent reconstructed prototype

This is editable generated source, not the original website or its backend.
No dependencies, internet connection, model endpoint or API key are required.

1. Extract the ZIP into a folder.
2. Open a terminal in that folder with Node.js installed.
3. Run \`node server.mjs\` and open http://127.0.0.1:4173.
   If the port is occupied use \`node server.mjs 4174\`.
4. Stop the server with Ctrl+C when finished.

## License

The original generated renderer and local server are provided under MIT.
Keep the accompanying LICENSE when sharing substantial portions of this code.
This grant does not cover third-party website content, assets, or branding.

## Edit

- \`index.html\`: page shell.
- \`styles.css\`: generated layout, color and responsive design.
- \`data.js\`: validated example data and capability plan. Keep it valid JavaScript.
- \`app.js\`: independent local interaction logic. Your editor can format it.
- \`server.mjs\`: tiny loopback-only static development server.

The server serves only the four application files, not arbitrary files in
the extraction folder. Local storage is tied to the browser origin and
can differ from the single-file export. Use only permitted content. Source
accounts, payments, unlicensed media, original source scripts/styles and
private services are not recovered. Explicitly permissioned raster images may be embedded in data.js; the MIT license does not grant rights to these images. The source package is for development,
not production hosting. Do not disable the security policy to add external
services; review any changes before sharing.
`;
export function editableProjectFiles({data,styles,script}){
  const html=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; media-src blob:; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Reconstruction lab</title>
<link rel="stylesheet" href="./styles.css">
</head>
<body>
<div id="app"></div><div role="status" id="notice"></div>
<script src="./data.js"></script>
<script src="./app.js"></script>
</body>
</html>
`;
  return {"LICENSE":exportLicense,"index.html":html,"styles.css":styles+"\n","data.js":"globalThis.RECON_SPEC = "+data+";\n","app.js":script+"\n","server.mjs":serverSource,"README.md":readme};
}

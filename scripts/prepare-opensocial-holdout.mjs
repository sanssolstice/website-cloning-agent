// Only changes an explicitly supplied clean checkout of the reviewed MIT
// demo, not the agent. No cloud accounts, remote fonts or media are needed.
import assert from "node:assert/strict";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {videoSamples} from "../lib/reconstruction/video-samples.mjs";
const path=process.argv[2];assert(path,"Supply a clean pinned OpenSocial checkout");
const dir=resolve(path),git=(...a)=>execFileSync("git",a,{cwd:dir,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"8f15d09554be96a9f779c72ea394243233c7c852");
assert.equal(git("status","--porcelain"),"","Do not overwrite changes in source checkout");
const read=p=>readFile(resolve(dir,p),"utf8"),write=(p,s)=>writeFile(resolve(dir,p),s);
assert.match(await read("LICENSE"),/^MIT License/);
let layout=await read("app/layout.tsx");layout=layout.replace("import { Inter, JetBrains_Mono } from 'next/font/google';","");
const a=layout.indexOf("const inter ="),b=layout.indexOf("export const metadata");assert(a>=0&&b>a);
layout=layout.slice(0,a)+layout.slice(b);
layout=layout.replace('className={`${inter.variable} ${mono.variable}`}',"style={{'--font-inter': 'Arial', '--font-mono-face': 'monospace'} as React.CSSProperties}");
await write("app/layout.tsx",layout);
let data=await read("lib/demo/dataset.ts");const c=data.indexOf("const VIDEO_BASE:"),d=data.indexOf("// -----------------------------------------------------------------------------",c);assert(c>=0&&d>c);
data=data.slice(0,c)+"const video = (_file: string): string => '/silent-demo.webm';\nconst image = (_slug: string): string => '/placeholder.svg';\n\n"+data.slice(d);await write("lib/demo/dataset.ts",data);
let config=await read("next.config.ts");const e=config.indexOf("const supabaseHost"),f=config.indexOf("const nextConfig");assert(e>=0&&f>e);config=config.slice(0,e)+config.slice(f);
const g=config.indexOf("remotePatterns:"),h=config.indexOf("\n    ],",g);assert(g>=0&&h>g);config=config.slice(0,g)+"remotePatterns: []"+config.slice(h+7);await write("next.config.ts",config);
await mkdir(resolve(dir,"public"),{recursive:true});await write("public/placeholder.svg",'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="#22252b"/><circle cx="540" cy="675" r="180" fill="#64748b"/></svg>');
await write("public/silent-demo.webm",Buffer.from(videoSamples[0],"base64"));
console.log("Prepared pinned no-key demo. Do not configure Supabase or run seed. Start loopback only with NEXT_TELEMETRY_DISABLED=1.");

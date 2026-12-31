// Read only exact reviewed MIT source files. Build a private disposable
// passenger screen fixture with external dependencies deliberately replaced.
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {createHash} from "node:crypto";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const [src,out]=process.argv.slice(2);if(!src||!out)throw Error("Supply pinned source checkout and NEW build directory");
const hashes={
"LICENSE":"142cd34db05d45946184f937bc27bafc7bb8e0a06c33db121f4bf7904dae9905",
"Frontend/package.json":"ecf69d1e4446c560f43685b7dd7d6e6be05edc37ec53f393ba29e667d25ca16f",
"Frontend/package-lock.json":"4564d8804c44802f738c6d74ad770e812892976f61e26bb2d4d46213684aaf73",
"Frontend/postcss.config.js":"190c877db466995bf1482f4a16abd06e04a89ede3119341e2a86ff96e1737b27",
"Frontend/tailwind.config.js":"1b680285edb90900758fbe8cef6fd1cb134d369a5b7023d9217cb7faa7282858",
"Frontend/src/index.css":"65a72ef86a914e42e0b20515f8083eaaed68c3de336cd58d9443cc73587c4032",
"Frontend/src/screens/UserHomeScreen.jsx":"cf895a28269cfa0d337ded88979c1e676df44b462d2a53dac8ca4e1b71f33fab",
"Frontend/src/components/Button.jsx":"a5d02739432b80eccd2e883d98185d3347fcad916aa84e1eac55b109f4bcea92",
"Frontend/src/components/LocationSuggestions.jsx":"5eb1670205da9800440b5fe2f8aa5b57195fc0d18781e05484f5840e1f8d2d2d",
"Frontend/src/components/SelectVehicle.jsx":"c7f5051989d59b2ccf3184ab638b2924f41563732f4c5d8dd6bf56923d9e7f66",
"Frontend/src/components/RideDetails.jsx":"755f5242cab7ed522cb93ecb11b374b7afb3e24880a85b326a9bb28d73bc0dcb",
"Frontend/src/utils/console.js":"0a0ec69bba4146f335325ac8b463d053f84a51015b1d883f89ac73e5c9aa9d55",
"Backend/services/ride.service.js":"e3af17d7ea5dd9558f11d3d0a15fc1ffb9a7329efbf04297ef63094d67d7f1cd"};
const files={};for(const [name,sha] of Object.entries(hashes)){const b=await readFile(resolve(src,name));assert.equal(createHash("sha256").update(b).digest("hex"),sha,name);files[name]=b.toString();}
assert.match(files.LICENSE,/MIT License/);
// Run only the reviewed exact fare calculation with a fixed synthetic
// distance/time stub. No database, map API, network, crypto or source server.
const sourceModule={exports:{}};
runInNewContext(files["Backend/services/ride.service.js"],{module:sourceModule,require:name=>{
 if(name==="./map.service")return {getDistanceTime:async()=>({distance:{value:6000},duration:{value:1200}})};
 if(["../models/captain.model","../models/ride.model","crypto"].includes(name))return {};
 throw Error("Unexpected dependency");
}},{timeout:1000});
const {fare}=await sourceModule.exports.getFare("North Station","Cedar Library");
assert.deepEqual(JSON.parse(JSON.stringify(fare)),{auto:130,car:200,bike:98});
await mkdir(out,{recursive:false});
async function put(path,body){const dest=resolve(out,path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,body);}
await put("LICENSE",files.LICENSE);
for(const [name,body] of Object.entries(files))if(name.startsWith("Frontend/")){
 let data=body;
 if(name.endsWith("/index.css"))data=data.replace(/^@import url\([^\n]+\);\n/m,"");
 if(name.endsWith("UserHomeScreen.jsx"))data=data.replace('import axios from "axios";','import axios from "../fixture-api";').replace('import map from "/map.png";','import map from "/map.svg";').replaceAll("https://www.google.com/maps?q=","/mock-map.html?q=").replaceAll("navigator.geolocation","globalThis.__disabledGeolocation");
 await put(name.slice("Frontend/".length),data);
}
await put("vite.config.js",'import {defineConfig} from "vite"; export default defineConfig({esbuild:{jsx:"automatic"},build:{minify:false}});');
await put("index.html",'<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Find a trip</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>');
await put("src/main.jsx",'import {createRoot} from "react-dom/client";import UserHomeScreen from "./screens/UserHomeScreen";import "./index.css";createRoot(document.getElementById("root")).render(<UserHomeScreen/>);');
await put("src/components/index.js",['Button','LocationSuggestions','SelectVehicle','RideDetails','Sidebar'].map(n=>'export {default as '+n+'} from "./'+n+'";').join("\n"));
await put("src/components/Sidebar.jsx","export default function Sidebar(){return null;}");
await put("src/components/Spinner.jsx",'export default function Spinner(){return <span aria-label="Loading">…</span>;}');
await put("src/contexts/UserContext.jsx","export const useUser=()=>({user:{}});");
await put("src/contexts/SocketContext.jsx",`import {createContext} from "react";const listeners=new Map();const socket={emit(){},on(k,f){listeners.set(k,f);},off(k){listeners.delete(k);}};globalThis.syntheticRideEvent=k=>listeners.get(k)?.({});export const SocketDataContext=createContext({socket});`);
await put("src/fixture-api.js",`const places=["North Station","Cedar Library","West Market","Riverside Park"];const fare=${JSON.stringify(fare)};const calls=[];globalThis.fixtureCalls=calls;export default {async get(url){const u=new URL(url,"https://fixture.invalid");if(u.pathname.endsWith("/map/get-suggestions"))return {data:places.filter(p=>p.toLowerCase().includes((u.searchParams.get("input")||"").toLowerCase()))};if(u.pathname.endsWith("/ride/get-fare")){calls.push("quote");return {data:{fare}};}if(u.pathname.endsWith("/ride/cancel")){calls.push("cancel");return {data:{}};}throw Error("Unknown fixture request");},async post(url,body){if(url.endsWith("/ride/create")&&places.includes(body.pickup)&&places.includes(body.destination)){calls.push("create:"+body.vehicleType);return {data:{_id:"synthetic-id"}};}throw Error("Unknown fixture request");}};`);
await put("public/map.svg",'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800" fill="#e8ece9"/><path d="M0 300H800 M250 0V800 M550 0V800 M0 600H800" stroke="white" stroke-width="20"/></svg>');
await put("public/mock-map.html",'<html><body style="margin:0;background:#e8ece9"><p>Local schematic map only</p></body></html>');
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR5sAAAAASUVORK5CYII=","base64");
for(const n of ["car.png","auto.webp","bike.webp"])await put("public/"+n,png);
await put(".env.production","VITE_ENVIRONMENT=production\nVITE_SERVER_URL=/fixture\nVITE_RIDE_TIMEOUT=600000\n");
console.log("Pinned QuickRide source prepared; only synthetic map, assets and local dependency stubs.");

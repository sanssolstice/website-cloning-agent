/**
 * Evidence-driven reconstruction planner. The selected profile is a local
 * implementation proposal, not a claim that a private backend was recovered.
 * All source strings are untrusted data.
 */
export const profiles = {
  music: { pattern: /\b(music|playlist|tracks?|albums?|artists?|podcasts?|spotify|audio player)\b/i, capabilities: [
    ["search", "Search tracks", /search/i], ["play", "Audio playback", /play|music|audio/i],
    ["queue", "Next and previous tracks", /next|queue|previous/i], ["playlist", "Create and edit playlists", /playlist/i],
    ["favorite", "Save favorites", /save|like|favorite/i]
  ] },
  commerce: { pattern: /\b(cart|basket|checkout|shop|products?|add to bag|ecommerce|store)\b/i, capabilities: [
    ["search", "Search catalog", /search/i], ["cart", "Cart and quantity controls", /cart|bag|basket/i],
    ["filter", "Filter products", /filter|category/i], ["checkout", "Simulated checkout", /checkout/i]
  ] },
  workspace: { pattern: /\b(kanban|tasks?|projects?|boards?|workspace|to.do|issue tracker)\b/i, capabilities: [
    ["tasks", "Create, edit and delete tasks", /task|issue/i], ["board", "Change task status", /board|kanban|status/i],
    ["search", "Search tasks", /search/i]
  ] },
  content: { pattern: /$^/, capabilities: [
    ["search", "Search captured headings", /search/i], ["browse", "Browse local sections", /navigation|section|article/i],
    ["bookmark", "Save reading list", /bookmark|save/i]
  ] }
};
const bounded = (value, limit = 200) => typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, limit) : "";
const safeColor = (value, fallback) => typeof value === "string" && /^(#[0-9a-f]{3}(?:[0-9a-f]{3})?|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i.test(value) ? value : fallback;
const strings = (values, limit) => Array.isArray(values) ? values.slice(0, limit).map(x => bounded(typeof x === "object" && x !== null ? x.text ?? x.label : x)).filter(Boolean) : [];
/** @param {any} e @param {{profile:string,layout:string}|null} decision */
export function inferSpec(e, decision = null) {
  const url = new URL(e.finalUrl || e.url);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error("Public HTTP(S) URL required");
  const headings = strings(e.headings, 40), controls = strings(e.controls ?? e.buttons, 70);
  const signals = [bounded(e.title), bounded(e.description ?? e.meta?.description), ...headings, ...controls, ...strings(e.navigation ?? e.links, 40), ...strings(e.landmarks,40)];
  const scores = Object.entries(profiles).filter(([k]) => k !== "content").map(([k, p]) => ({profile:k,score:signals.filter(s => p.pattern.test(s)).length})).sort((a,b) => b.score - a.score);
  const profile = decision && Object.hasOwn(profiles,decision.profile) ? decision.profile : scores[0].score ? scores[0].profile : "content";
  const capabilities = profiles[profile].capabilities.map(([id,label,pattern]) => {
    const hits = signals.filter(s => pattern.test(s)).slice(0,4);
    return {id,label,basis:hits.length ? "observed-signal" : "inferred",evidence:hits,implementation:"planned-local"};
  });
  capabilities.push({id:"external",label:"Private APIs, accounts, licensed catalogs and live transactions",basis:"inferred",evidence:[],implementation:"unavailable"});
  const routes=Array.isArray(e.routes)?e.routes.slice(0,2).filter(r=>r.status==="observed").map((r,index)=>({id:"route-"+index,label:bounded(r.label,120)||"Section "+(index+1),title:bounded(r.title)||bounded(r.label)||"Section",headings:strings(r.headings,20)})):[];
  if(routes.length)capabilities.push({id:"route-navigation",label:"Local navigation between observed pages",basis:"observed-signal",evidence:routes.map(r=>r.label),implementation:"planned-local"});
  const dark = profile === "music" || profile === "workspace";
  return {version:1,source:url.origin+url.pathname,sourceTitle:bounded(e.title)||url.hostname,profile,layout:decision?.layout==="list"||(!decision&&profile==="content"&&!e.layout?.grid)?"list":"grid",theme:{
    background:safeColor(e.colors?.background ?? e.theme?.backgroundColor,dark?"#101312":"#f6f5f1"),
    text:safeColor(e.colors?.text ?? e.theme?.textColor,dark?"#f5f5f5":"#151922"),
    accent:safeColor(e.colors?.accent,profile==="music"?"#4cda91":"#5b6cf0")
  },capabilities,routes,content:{title:bounded(e.title)||url.hostname,description:bounded(e.description ?? e.meta?.description,500),headings}};
}

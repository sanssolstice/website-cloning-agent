// Local user-provided files never leave this browser. No external catalog.
// No persistent file handles or data, no source scripts or media.
export function localAudioWorkspace(spec){
 const make=(tag,text="")=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const btn=(label,fn)=>{const n=make("button",label);n.type="button";n.onclick=fn;return n;};
 const root=document.querySelector("#app"),main=make("main"),header=make("header"),section=make("section"),panel=make("div"),playlist=make("div");
 root.className="focused-local-audio";header.append(make("h1","Local audio player"),make("p","Independent player. Choose audio you have permission to use."));
 section.dataset.workflow="local-audio";section.setAttribute("aria-label","Local audio player");section.className="local-audio-workspace";panel.className="local-audio-panel";playlist.className="local-audio-playlist";
 for(const [name,b] of Object.entries(spec.audioGeometry||{})){if(!b)continue;section.style.setProperty("--audio-"+name+"-width",b.width+"px");section.style.setProperty("--audio-"+name+"-gutter",Math.min(name==="desktop"?10:100,b.left)+"px");root.style.setProperty("--audio-"+name+"-top",b.top+"px");if(b.background){section.style.setProperty("--audio-bg",b.background);section.style.setProperty("--audio-fg",b.text);}}
 const files=make("input");files.type="file";files.multiple=true;files.accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus";files.setAttribute("aria-label","Local audio files");
 const audio=make("audio");audio.preload="metadata";audio.volume=.5;
 const title=make("h2","No track selected"),status=make("p");status.setAttribute("role","status");
 const time=make("span","0:00 / 0:00"),seek=make("input"),volume=make("input");seek.type=volume.type="range";seek.min="0";seek.max="1000";seek.value="0";volume.min="0";volume.max="100";volume.value="50";seek.setAttribute("aria-label","Seek");volume.setAttribute("aria-label","Volume");
 const list=make("div"),search=make("input");search.type="search";search.placeholder="Search local tracks";search.setAttribute("aria-label","Search local tracks");
 let tracks=[],current=null,sequence=0,shuffle=false;
 const play=()=>{if(current)audio.play().catch(()=>status.textContent="This audio could not be played.");};
 const select=(track,autoplay=false)=>{if(!track)return;current=track;audio.src=track.url;title.textContent=track.name;status.textContent="";update();draw();if(autoplay)play();};
 function next(delta){if(!tracks.length)return;const i=tracks.indexOf(current),others=tracks.filter(t=>t!==current);const target=shuffle&&delta===1&&others.length?others[Math.floor(Math.random()*others.length)]:tracks[(i+delta+tracks.length)%tracks.length];select(target,!audio.paused);}
 const toggle=btn("Play",()=>{if(!current&&tracks.length){select(tracks[0],true);return;}if(audio.paused)play();else audio.pause();});
 const repeat=btn("Repeat",()=>{audio.loop=!audio.loop;repeat.setAttribute("aria-pressed",String(audio.loop));});repeat.setAttribute("aria-pressed","false");
 const random=btn("Shuffle",()=>{shuffle=!shuffle;random.setAttribute("aria-pressed",String(shuffle));});random.setAttribute("aria-pressed","false");
 const controls=make("div");controls.className="local-audio-controls";
 controls.append(btn("Previous",()=>next(-1)),btn("Back 15s",()=>{audio.currentTime=Math.max(0,audio.currentTime-15);}),toggle,btn("Forward 15s",()=>{if(Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,audio.currentTime+15);}),btn("Next",()=>next(1)),repeat,random);
 function update(){toggle.textContent=audio.paused?"Play":"Pause";const d=audio.duration,t=audio.currentTime;seek.disabled=!Number.isFinite(d)||d<=0;seek.value=seek.disabled?"0":String(Math.round(t/d*1000));const fmt=v=>Number.isFinite(v)?Math.floor(v/60)+":"+String(Math.floor(v%60)).padStart(2,"0"):"0:00";time.textContent=fmt(t)+" / "+fmt(d);}
 seek.oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(seek.value)/1000*audio.duration;};
 volume.oninput=()=>{audio.volume=Number(volume.value)/100;};
 audio.onplay=audio.onpause=audio.ontimeupdate=audio.onloadedmetadata=update;
 audio.onerror=()=>{if(current)status.textContent="Unsupported or damaged audio file.";update();};
 audio.onended=()=>{if(!audio.loop&&tracks.length){next(1);play();}};
 function remove(track){
  const i=tracks.indexOf(track);if(i<0)return;const wasPlaying=!audio.paused;tracks.splice(i,1);
  if(current===track){audio.pause();audio.removeAttribute("src");audio.load();current=null;title.textContent="No track selected";if(tracks.length)select(tracks[Math.min(i,tracks.length-1)],wasPlaying);}
  URL.revokeObjectURL(track.url);update();draw();
 }
 function clear(){audio.pause();audio.removeAttribute("src");audio.load();for(const t of tracks)URL.revokeObjectURL(t.url);tracks=[];current=null;title.textContent="No track selected";update();draw();}
 function draw(){list.replaceChildren();const shown=tracks.filter(t=>t.name.toLowerCase().includes(search.value.trim().toLowerCase()));if(!shown.length)list.append(make("p",tracks.length?"No matching tracks":"Your playlist is empty."));
  for(const t of shown){const row=make("div");row.className="local-audio-track";const pick=btn(t.name,()=>select(t,!audio.paused));pick.setAttribute("aria-current",String(current===t));row.append(pick,btn("Remove track "+t.id,()=>remove(t)));list.append(row);}}
 function add(fileList){let rejected=0;for(const f of fileList){if(tracks.length>=100||f.size>100*1024*1024||!f.size||!/^audio\//i.test(f.type)&&! /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(f.name)){rejected++;continue;}tracks.push({id:++sequence,name:f.name.slice(0,160),url:URL.createObjectURL(f)});}if(!current&&tracks.length)select(tracks[0]);draw();status.textContent=rejected?"Some files were not supported or exceeded local limits.":"";}
 files.onchange=()=>{add(files.files);files.value="";};
 const upload=make("div");upload.className="local-audio-upload";const confirmation=make("div");confirmation.hidden=true;confirmation.append(make("p","Clear this local playlist?"),btn("Confirm clear",()=>{clear();confirmation.hidden=true;}),btn("Cancel clear",()=>{confirmation.hidden=true;}));upload.append(make("p","Drop local audio files or browse"),files,btn("Clear tracks",()=>{confirmation.hidden=false;}),confirmation);
 upload.ondragover=e=>e.preventDefault();upload.ondrop=e=>{e.preventDefault();add(e.dataTransfer.files);};
 search.oninput=draw;
 panel.append(upload,title,controls,seek,time,volume,status,audio);playlist.append(make("h2","Playlist"),search,list);section.append(panel,playlist);main.append(header,section);root.replaceChildren(main);update();draw();
}

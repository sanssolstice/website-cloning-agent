// Non-musical stationary sine-wave test signal (no melody, no source audio).
export function testAudioFile(name="Signal.wav",frequency=220){
  const rate=8000,length=rate*12,b=Buffer.alloc(44+2*length);
  b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
  b.write("data",36);b.writeUInt32LE(length*2,40);
  for(let i=0;i<length;i++)b.writeInt16LE(Math.round(1000*Math.sin(2*Math.PI*frequency*i/rate)),44+2*i);
  return {name,mimeType:"audio/wav",buffer:b};
}

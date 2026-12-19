// A conservative near-image comparison, not a model-number classifier.
// Compare downsampled luminance and RGB after fitting each image to a white square.
const size = 40
async function describe(src) {
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = size
  const ctx = canvas.getContext("2d")
  ctx.fillStyle = "#fff"
  ctx.fillRect(0,0,size,size)
  const scale = size / Math.max(img.naturalWidth,img.naturalHeight)
  const w = img.naturalWidth*scale, h = img.naturalHeight*scale
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(img,(size-w)/2,(size-h)/2,w,h)
  const pixels = ctx.getImageData(0,0,size,size).data
  const gray = new Float32Array(size*size)
  for(let i=0;i<gray.length;i++){
    gray[i]=(pixels[4*i]+2*pixels[4*i+1]+pixels[4*i+2])/4
  }
  const mean = gray.reduce((sum,v)=>sum+v,0)/gray.length
  const centered = gray.map(v=>v-mean)
  const norm = Math.sqrt(centered.reduce((sum,v)=>sum+v*v,0))
  return {pixels,centered,norm}
}
function similarity(a,b) {
  if(Math.min(a.norm,b.norm) < size*8) return 0
  const correlation = a.centered.reduce((sum,v,i)=>sum+v*b.centered[i],0)/(a.norm*b.norm)
  const error = a.pixels.reduce((sum,v,i)=>sum+Math.abs(v-b.pixels[i]),0)/(size*size*3*255)
  return correlation - error
}
export async function comparePhoto(src,samples) {
  const photo = await describe(src)
  const ranked = await Promise.allSettled(samples.map(async sample=>({
    sample, score:similarity(photo,await describe(sample.url))
  })))
  const matches = ranked.filter(r=>r.status==="fulfilled").map(r=>r.value).sort((a,b)=>b.score-a.score)
  if (!matches.length) throw Error("Reference images unavailable. Try label search.")
  const [best,next] = matches
  return best.score>=0.84 && best.score-(next?.score || 0)>0.06 ? best.sample : null
}

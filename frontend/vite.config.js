import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Load only the OCR runtime selected by Tesseract for this browser, on demand.
const files = new Map([
  ['worker.min.js','tesseract.js/dist/worker.min.js'],
  ['eng.traineddata.gz','@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'],
  ...['','-simd','-relaxedsimd'].map(variant=>{
    const file='tesseract-core'+variant+'-lstm.wasm.js'
    return [file,'tesseract.js-core/'+file]
  })
])
function readAsset(file) {
  return readFileSync(fileURLToPath(new URL('./node_modules/'+files.get(file),import.meta.url)))
}
const ocrAssets = {
  name:'local-ocr-assets',
  configureServer(server) {
    server.middlewares.use('/ocr',(req,res,next)=>{
      const file=req.url.slice(1).split('?')[0]
      if(!files.has(file)) return next()
      res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':'application/gzip')
      res.end(readAsset(file))
    })
  },
  generateBundle() {
    for(const file of files.keys()) this.emitFile({type:'asset',fileName:'ocr/'+file,source:readAsset(file)})
  }
}
export default defineConfig({
  server: { proxy: { '/api': 'http://127.0.0.1:5000', '/uploads': 'http://127.0.0.1:5000' } },
  plugins: [react(), tailwindcss(), ocrAssets],
})

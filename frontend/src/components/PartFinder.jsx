import { useEffect, useState } from "react"
import { Camera, Search, X, UploadCloud } from "lucide-react"
import { createWorker } from "tesseract.js"
import { api } from "../services/api"
import { comparePhoto } from "../utils/photoMatch"

export default function PartFinder({parts, onClose, onSelect, onSOS}) {
  const [uploadedImage, setUploadedImage] = useState(null);
  const [imageError, setImageError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [scanDone, setScanDone] = useState(false);

  const normalizeLabel = value => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const labelText = normalizeLabel(extractedText);
  const labelMatches = parts.filter(part => {
    const model = normalizeLabel(part.partNumber);
    return model.length >= 4 && labelText.includes(model);
  });

  const [samples,setSamples] = useState([])
  const [sampleError,setSampleError] = useState(false)
  const [remote,setRemote] = useState(false)
  const [file,setFile] = useState(null)
  const [result,setResult] = useState(null)
  const [mode,setMode] = useState("")
  useEffect(()=>{
    let live=true
    api("/ai/samples").then(data=>{if(live)setSamples(data.samples)})
      .catch(()=>{if(live)setSampleError(true)})
    api("/ai/status").then(data=>{if(live)setRemote(data.ai.configured)}).catch(()=>{})
    return ()=>{live=false}
  },[])
  function choose(src,upload=null) {
    setUploadedImage(src)
    setFile(upload)
    setImageError("")
    setResult(null)
    setExtractedText("")
    setScanDone(false)
  }
  const candidates = result?.term ? parts.filter(p=>{
    const words=p.name.toLowerCase().split(/[^a-z0-9]+/)
    return result.term.toLowerCase().split(/\s+/).every(word=>words.includes(word))
  }) : []
  async function identify(useRemote=false){
    setScanning(true)
    setMode("photo")
    setImageError("")
    setResult(null)
    setScanDone(false)
    try {
      if(!useRemote) {
        const match=await comparePhoto(uploadedImage,samples)
        setResult(match ? {...match,source:"Similar sample"} : {label:"No close sample found"})
        return
      }
      const form=new FormData()
      if(file) form.append("image",file)
      else {
        const response=await fetch(uploadedImage)
        if(!response.ok) throw Error("Sample unavailable")
        const blob=await response.blob()
        form.append("image",blob,blob.type==="image/png"?"sample.png":"sample.webp")
      }
      const {extraction}=await api("/ai/identify",form)
      if(extraction.partNumber){
        setExtractedText(extraction.partNumber)
        setScanDone(true)
      }
      const label=extraction.identifiedPart || extraction.partName || extraction.category
      if(label) setResult({source:"AI suggestion",label,term:extraction.inventoryTerm || label})
      else if(!extraction.partNumber) setImageError("No label returned. Try a model number.")
    } catch(e){setImageError(useRemote?e.message:"Could not compare the image. Try a clear photo or enter the model.")}
    finally{setScanning(false)}
  }
  async function scanImage() {
    if (!uploadedImage || scanning) return;
    setScanning(true);
    setImageError("");
    setExtractedText("");
    setScanDone(false);
    setResult(null);
    setMode("ocr");
    setScanProgress("Loading OCR engine...");
    let worker;
    try {
      worker = await createWorker("eng", 1, {
        workerPath: location.origin+"/ocr/worker.min.js",
        workerBlobURL: false,
        corePath: location.origin+"/ocr",
        langPath: location.origin+"/ocr",
        logger: message => {
          if (message.status === "recognizing text") {
            setScanProgress(`Reading label... ${Math.round(message.progress * 100)}%`);
          }
        }
      });
      const { data } = await worker.recognize(uploadedImage);
      setExtractedText(data.text.trim());
      setScanDone(true);
      if (!data.text.trim()) setImageError("No readable text found. Try a clearer label photo or enter the model manually.");
    } catch {
      setImageError("OCR could not complete. Check your internet connection and try again, or enter the model manually.");
      setScanDone(true);
    } finally {
      try { if (worker) await worker.terminate(); } finally { setScanning(false); }
    }
  }


  function handleImageUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (scanning) return;

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageError("Please select a JPEG, PNG or WEBP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setImageError("Image must be smaller than 5 MB.");
      return;
    }

    choose(null)
    setScanning(true)
    setMode("loading")
    const reader = new FileReader()
    reader.onload = () => choose(reader.result,file)
    reader.onerror = () => setImageError("Unable to read the image.")
    reader.onloadend = () => setScanning(false)
    reader.readAsDataURL(file)
  }

  return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="AI image search"
          className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-4 sm:p-7 shadow-2xl">

            <div className="flex items-center justify-between">

              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                  <Camera />
                </div>

                <h2 className="text-2xl font-extrabold">
                  AI Part Finder
                </h2>
              </div>

              <button
                aria-label="Close image search"
                disabled={scanning}
                onClick={onClose}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X />
              </button>

            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Compare a photo with the sample library, scan a printed label or enter a model number.
            </p>

            {sampleError && <p className="text-sm text-amber-800">Samples unavailable. Label search still works.</p>}
            {samples.length>0 && <section aria-label="Example photos" className="mt-4">
              <h3 className="text-sm font-bold">Try a sample</h3>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {samples.map(sample=><button key={sample.id} disabled={scanning}
                  aria-label={"Select "+sample.label} aria-pressed={uploadedImage===sample.url}
                  onClick={()=>choose(sample.url)}
                  className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-slate-200 p-1 text-xs leading-tight hover:border-blue-500 aria-pressed:border-blue-600 aria-pressed:bg-blue-50">
                  <img src={sample.url} alt="" className="h-11 w-full rounded-lg object-contain"/>
                  {sample.label}
                </button>)}
              </div>
            </section>}
            <label className="mt-4 flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-4 text-center hover:bg-blue-50">

              {uploadedImage ? (
                <img
                  src={uploadedImage}
                  alt="Uploaded spare part preview"
                  className="max-h-32 rounded-lg object-contain"
                />
              ) : (
                <>
                  <UploadCloud
                    size={45}
                    className="text-blue-500"
                  />

                  <p className="mt-4 font-semibold">
                    Click to upload a photograph
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    JPEG, PNG or WEBP · Maximum 5 MB
                  </p>
                </>
              )}

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={scanning}
                onChange={handleImageUpload}
                className="sr-only"
              />

            </label>

            {imageError && (
              <p className="mt-3 text-sm text-red-600">
                {imageError}
              </p>
            )}

            {uploadedImage && <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                {samples.length>0 && <button disabled={scanning} onClick={()=>identify()}
                  className="rounded-xl bg-blue-50 px-3 py-3 text-sm font-bold text-blue-700">
                  {scanning && mode==="photo" ? "Comparing..." : "Compare with samples"}
                </button>}
                <button disabled={scanning} onClick={()=>choose(null)} className="p-2 text-sm font-medium text-red-600">Remove image</button>
              </div>
              {remote && sessionStorage.token && <button disabled={scanning} onClick={()=>identify(true)}
                className="p-2 text-sm font-semibold text-blue-700">Send to AI classifier</button>}
              {result && <section aria-live="polite" className="rounded-xl bg-slate-50 p-3 text-sm">
                <h3 className="font-bold">{result.source && result.source+" · "}{result.label}</h3>
                {result.term && <p>{candidates.length ? "Related listings. Verify the model before reserving." : "No related listings in current inventory."}</p>}
                {!result.term && <p>Try a label scan or model number.</p>}
                {candidates.map(part=><button key={part.id} onClick={()=>onSelect(part)}
                  className="mt-2 block w-full rounded-lg border border-slate-200 bg-white p-3 text-left">
                  <strong className="text-blue-700">{part.name}</strong>
                  <span className="block">{part.partNumber} · ₹{part.price} · {part.quantity} available</span>
                </button>)}
              </section>}
            </div>}

            <button
              disabled={!uploadedImage || scanning}
              onClick={scanImage}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Search size={19} />
              {scanning && mode==="ocr" ? scanProgress : "Scan Label & Find Parts"}
            </button>

            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Extracted text / manual model entry
              <textarea
                value={extractedText}
                disabled={scanning}
                onChange={event => { setResult(null); setExtractedText(event.target.value); setScanDone(true); }}
                placeholder="Enter or correct the model number here"
                rows={3}
                className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"
              />
            </label>

            {scanDone && !scanning && (
              <section className="mt-5 space-y-3" aria-live="polite">
                <h3 className="font-bold">Potential model matches ({labelMatches.length})</h3>
                {labelMatches.map(part => (
                  <div key={part.id} className="rounded-xl border border-slate-200 p-4">
                    <p className="font-bold">{part.name}</p>
                    <p className="text-sm text-slate-500">{part.brand} · {part.partNumber}</p>
                    <p className="mt-2 text-sm">₹{part.price.toLocaleString("en-IN")} · {part.quantity} units listed</p>
                    <button onClick={() => { onSelect(part); }} className="mt-3 rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-600">View Details</button>
                  </div>
                ))}
                {!labelMatches.length && (
                  <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                    No matching model found. Correct the text, search manually, or raise an emergency request.
                    <button onClick={() => { onSOS(extractedText.trim()); }} className="mt-3 block rounded-lg bg-red-600 px-4 py-2 font-semibold text-white">Raise Emergency SOS</button>
                  </div>
                )}
              </section>
            )}
            <p className="mt-3 text-center text-xs text-slate-500">
              Photo comparison checks visual similarity to these samples, not exact model identity. OCR reads printed labels on your device.
            </p>

          </div>
        </div>
  )
}

import { useState } from "react"
import PartForm from "../components/PartForm"
import categories from "../data/categories"
import {api} from "../services/api"

const transitions={Pending:["Confirmed"],Confirmed:["Preparing"],Preparing:["Dispatched"],Dispatched:["Delivered"]}

export default function Dashboard({seller,data,refresh,sos}){
  const [editing,edit]=useState(null)
  const [busy,lock]=useState(false)
  const [message,report]=useState("")
  const [quotes,setQuotes]=useState({})
  const [preview,review]=useState(null)
  const {stock=[],holds=[],orders=[],sos:requests=[]}=data
  async function run(task){
    if(busy)return
    lock(true);report("")
    try{
      const result=await task()
      report(result?.message || "")
    }catch(e){report(e.message)}
    finally{lock(false);refresh()}
  }
  async function save(p){
    const {name,brand,partNumber,price,quantity,location,image,specifications}=p
    const category=categories.find(c=>c.slug===p.category).name
    const industrialArea=["Hingna MIDC","Butibori MIDC","MIHAN","Kalmeshwar MIDC"].find(a=>location.startsWith(a))
    await api(editing.id?"/parts/"+editing.id:"/parts",
      {name,brand,partNumber,price,quantity,location,image,specifications,category,industrialArea},
      editing.id?"PUT":"POST")
    edit(null);refresh()
  }
  async function upload(file,mode){
    const form=new FormData()
    form.append("file",file)
    const result=await api("/parts/bulk-upload?mode="+mode,form)
    review({file,mode,...result})
    return result
  }
  return <main className="live">
    <h1 className="text-2xl font-bold">{seller?"Seller inventory":"Buyer dashboard"}</h1>
    <p role="status" className="sticky top-20 bg-white text-blue-800">{busy?"Working?":message}</p>
    <fieldset disabled={busy}>
    {seller && <>
      <button onClick={()=>edit({})}>List a part</button>
      <a href="/api/parts/bulk-template?format=xlsx">Excel template</a>
      <label>Preview CSV or XLSX <input type="file" accept=".csv,.xlsx" onChange={e=>{
        const file=e.target.files[0]
        review(null)
        if(file)run(()=>upload(file,"preview"))
      }}/></label>
      {preview && <article>{preview.file.name} ? {JSON.stringify(preview.summary)}
        {preview.mode==="preview" && preview.summary.validRows>0 &&
          <button onClick={()=>run(()=>upload(preview.file,"commit"))}>Import valid rows</button>}
        <p>{JSON.stringify(preview.errors?.slice(0,10))}</p>
      </article>}
      {stock.map(p=><article key={p.id}>
        <strong>{p.name} ? {p.partNumber}</strong> ? ?{p.price} ? Physical {p.physical} ? Held {p.reservedQuantity} ? Available {p.quantity}
        {p.isActive?<><button onClick={()=>edit(p)}>Edit physical stock</button>
          <button onClick={()=>run(()=>api("/parts/"+p.id,undefined,"DELETE"))}>Deactivate</button></>:
          <button onClick={()=>run(()=>api("/parts/"+p.id+"/reactivate",{}))}>Reactivate</button>}
      </article>)}
    </>}
    <h2>Reservations</h2>
    {holds.map(r=><article key={r._id}>
      {r.sparePartId?.name} ? {r.quantity} ? {r.status}
      {r.status==="Active" && <> ? Expires {new Date(r.expiresAt).toLocaleString()}
        <button onClick={()=>run(()=>api("/reservations/"+r._id+"/release",{}))}>Release</button>
        {!seller && <button onClick={()=>run(()=>api("/orders",{reservationId:r._id}))}>Place order</button>}
      </>}
    </article>)}
    <h2>Orders</h2>
    {orders.map(o=><article key={o._id}>
      {o.sparePartId?.name} ? {o.quantity} ? {o.status}
      {[...(seller?transitions[o.status]||[]:[]),...(["Pending","Confirmed","Preparing"].includes(o.status)?["Cancelled"]:[])].map(status=>
        <button key={status} onClick={()=>run(()=>api("/orders/"+o._id+"/status",{status},"PATCH"))}>{status==="Cancelled"?"Cancel order":"Mark "+status}</button>)}
    </article>)}
    <h2>Emergency SOS</h2>
    {!seller && <button onClick={()=>sos("")}>Raise SOS</button>}
    {requests.map(r=>{
      const path="/sos/"+r._id
      const open=["Open","Responded"].includes(r.status)
      return <article key={r._id}>
        <strong>{r.partName} ? {r.quantityNeeded}</strong> ? {r.industrialArea} ? {r.status} ? {r.urgency}
        <p>{r.description}</p>
        {seller && open && <form onSubmit={e=>{
          e.preventDefault()
          const values=Object.fromEntries(new FormData(e.currentTarget))
          run(()=>api(path+"/responses",{...values,quotedPrice:+values.quotedPrice,
            availableQuantity:+values.availableQuantity,estimatedEtaMinutes:+values.estimatedEtaMinutes,
            physicalStockConfirmed:true}))
        }}>
          <select name="sparePartId" required><option value="">Link inventory</option>
            {stock.filter(p=>p.isActive && p.quantity>=r.quantityNeeded).map(p=>
              <option key={p.id} value={p.id}>{p.name} ? {p.partNumber}</option>)}</select>
          <input name="quotedPrice" type="number" min="0" step=".01" placeholder="Unit price" required/>
          <input name="availableQuantity" type="number" min={r.quantityNeeded} placeholder="Available units" required/>
          <input name="estimatedEtaMinutes" type="number" min="1" placeholder="ETA minutes" required/>
          <label><input type="checkbox" required/>Physical stock checked</label>
          <button>Send quote</button>
        </form>}
        {!seller && open && <button onClick={()=>run(()=>api(path+"/cancel",{}))}>Cancel SOS</button>}
        <button onClick={()=>run(async()=>{
          const result=await api(path)
          setQuotes({...quotes,[r._id]:result.responses})
        })}>Check quotes</button>
        {quotes[r._id]?.map(q=><p key={q._id}>?{q.quotedPrice} ? {q.availableQuantity} ? {q.estimatedEtaMinutes} min ? {q.status}
          {!seller && open && q.status==="Pending" && <button onClick={()=>run(()=>api(path+"/responses/"+q._id+"/accept",{}))}>Accept quote</button>}
        </p>)}
        {quotes[r._id]?.length===0 && "No quotes yet"}
      </article>
    })}
    </fieldset>
    {editing && <PartForm part={editing.id?{...editing,quantity:editing.physical,image:editing.originalImage}:null}
      onSave={save} onClose={()=>edit(null)}/>}
  </main>
}

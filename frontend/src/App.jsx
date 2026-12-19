import {useState,useEffect,useRef} from "react"
import Navbar from "./components/Navbar"
import Home from "./pages/Home"
import Footer from "./components/Footer"
import Dashboard from "./pages/Dashboard"
import categories from "./data/categories"
import {api,normalize} from "./services/api"
import "./live.css"

export default function App(){
  const [user,setUser]=useState(null)
  const [page,setPage]=useState("home")
  const [modal,show]=useState(null)
  const [error,fail]=useState("")
  const [network,warn]=useState("")
  const [busy,setBusy]=useState(false)
  const [data,setData]=useState({parts:[]})
  const [version,update]=useState(0)
  const refresh=()=>update(n=>n+1)
  const identity=useRef(0)
  function logout(){
    identity.current++
    sessionStorage.removeItem("token")
    setUser(null)
    setData({parts:[]})
    setPage("home")
    show(null)
    refresh()
  }
  useEffect(()=>{
    const expired=()=>{logout();fail("Session expired. Please sign in again.")}
    window.addEventListener("expired",expired)
    let active=true
    const id=identity.current
    if(sessionStorage.token) api("/auth/me").then(r=>{
      if(active && identity.current===id) setUser(r.user)
    }).catch(e=>fail(e.message))
    return ()=>{active=false;window.removeEventListener("expired",expired)}
  },[])
  useEffect(()=>{
    let active=true,loading=false
    async function load(){
      if(loading || document.hidden) return
      loading=true
      try{
        const [market,stock,holds,orders,sos]=await Promise.all([
          api("/parts"), page==="seller" && api("/parts/mine"),
          page!=="home" && api("/reservations"),page!=="home" && api("/orders"),
          page!=="home" && api("/sos?limit=100")
        ])
        if(active){
          setData({parts:market.spareParts.map(normalize),stock:stock?.spareParts?.map(normalize),
            holds:holds?.reservations,orders:orders?.orders,sos:sos?.sosRequests})
          warn("")
        }
      }catch(e){if(active) warn("Refresh failed. Data may be stale. "+e.message)}
      finally{loading=false}
    }
    load()
    const timer=setInterval(load,15000)
    window.addEventListener("focus",load)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("focus",load)}
  },[page,user,version])
  function open(kind,part=""){fail("");show({kind,part})}
  function access(role,action){
    if(!user) return open("Login",role)
    if(user.role!==role) return fail("Please sign in as a "+role+".")
    fail("");action()
  }
  const sos=part=>access("Buyer",()=>open("SOS",part))
  async function submit(event){
    event.preventDefault()
    const values=Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true);fail("")
    try{
      if(modal.kind==="SOS"){
        await api("/sos",{...values,title:values.partName,quantityNeeded:Number(values.quantityNeeded)})
        setPage("buyer")
      }else{
        const result=await api("/auth/"+modal.kind.toLowerCase(),values)
        identity.current++
        sessionStorage.token=result.token
        setUser(result.user)
        setPage(result.user.role==="Seller"?"seller":"home")
      }
      refresh();show(null)
    }catch(e){fail(e.message)}finally{setBusy(false)}
  }
  const register=modal?.kind==="Register"
  return <>
    <Navbar account={user?.fullName} onLogin={()=>user?logout():open("Login","Buyer")}
      onListPart={()=>access("Seller",()=>setPage("seller"))}
      onBuyerDashboard={()=>access("Buyer",()=>setPage("buyer"))} onSOS={()=>sos("")}/>
    <div className="live flex gap-3 items-center flex-wrap">
      <button onClick={()=>{setPage("home");fail("");refresh()}}>Marketplace</button>
      {user && <button onClick={()=>setPage(user.role.toLowerCase())}>{user.role} dashboard</button>}
      <button onClick={refresh}>Refresh</button>

      <span role="alert" className="text-red-700">{network} {!modal && error}</span>
    </div>
    {page==="home"?<Home parts={data.parts} refresh={refresh} canReserve={user?.role==="Buyer"}
      login={()=>access("Buyer",()=>{})} onSOS={sos}/>:
      <Dashboard key={page} seller={page==="seller"} data={data} refresh={refresh} sos={sos}/>}
    <Footer/>
    {modal && <div className="fixed inset-0 z-[500] bg-black/50 grid place-items-center">
      <form className="live bg-white rounded-xl grid gap-3 max-h-[92vh] overflow-auto" onSubmit={submit}>
        <h2>{modal.kind}</h2>
        {modal.kind==="SOS"?<>
          <input name="partName" placeholder="Part name" defaultValue={modal.part} required/>
          <select name="category">{categories.map(c=><option key={c.slug}>{c.name}</option>)}</select>
          <select name="industrialArea">{["Hingna MIDC","Butibori MIDC","MIHAN","Kalmeshwar MIDC"].map(a=><option key={a}>{a}</option>)}</select>
          <label>Quantity <input type="number" min="1" name="quantityNeeded" defaultValue="1" required/></label>
          <select name="urgency"><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select>
          <input name="description" placeholder="Specifications or notes"/>
        </>:<>
          {register && <>
            <input name="fullName" placeholder="Full name" required/>
            <input type="tel" name="phone" placeholder="Phone" required/>
            <select name="role" defaultValue={modal.part}><option>Buyer</option><option>Seller</option></select>
          </>}
          <input type="email" name="email" placeholder="Email" required/>
          <input type="password" name="password" placeholder="Password" required minLength={8}/>
          <button type="button" onClick={()=>open(register?"Login":"Register",modal.part)}>{register?"Existing account":"Create account"}</button>
        </>}
        <p role="alert">{error}</p>
        <button disabled={busy}>{modal.kind==="SOS"?"Send SOS":modal.kind}</button>
        <button type="button" disabled={busy} onClick={()=>{show(null);fail("")}}>Close</button>
      </form>
    </div>}
  </>
}

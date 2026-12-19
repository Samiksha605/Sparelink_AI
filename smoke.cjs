const assert=require("node:assert/strict")
const {MongoMemoryReplSet}=require("mongodb-memory-server-core")
const mongoose=require("mongoose")
const {randomUUID}=require("node:crypto")
async function main(){
 const db=await MongoMemoryReplSet.create({replSet:{count:1}})
 let server
 try {
  process.env.JWT_SECRET=randomUUID()
  process.env.MONGO_URI=db.getUri()
  process.env.NODE_ENV="production"
  const app=require("./app")
  await mongoose.connect(process.env.MONGO_URI)
  server=app.listen(0,"127.0.0.1")
  await new Promise(resolve=>server.once("listening",resolve))
  const origin="http://127.0.0.1:"+server.address().port
  process.env.CORS_ORIGIN=origin
  async function call(path,token,body,method=body?"POST":"GET"){
   const form=body instanceof FormData
   const res=await fetch(origin+"/api/"+path,{method,headers:{Origin:origin,...token&&{Authorization:"Bearer "+token},...!form&&{"Content-Type":"application/json"}},body:form?body:JSON.stringify(body)})
   const result=await res.json()
   if(!res.ok)throw Error(path+" "+res.status+" "+result.message)
   return result
  }
  assert.match(await (await fetch(origin)).text(),/id="root"/)
  assert.equal((await call("health")).database,"connected")
  const password=randomUUID()
  for(const role of ["Buyer","Seller"]){
   await call("auth/register",null,{role,email:role+"@example.com",fullName:"Test "+role,phone:role==="Buyer"?"9876543210":"9876543211",password})
  }
  const login=async role=>(await call("auth/login",null,{email:role+"@example.com",password})).token
  const buyer=await login("Buyer"),seller=await login("Seller")
  assert.equal((await call("auth/me",buyer)).user.role,"Buyer")
  console.log("Production HTML, health, registration, login, session OK")
  const category="Bearings",industrialArea="Hingna MIDC"
  const part=(await call("parts",seller,{category,industrialArea,name:"Ball bearing",brand:"SKF",partNumber:"BR6203",quantity:10,price:300,location:"Hingna MIDC, Nagpur",specifications:{type:"ball"}})).sparePart
  async function check(physical,available){
   for(const [path,token] of [["parts/mine",seller],["parts",buyer]]){
    const p=(await call(path,token)).spareParts.find(p=>p._id===part._id)
    assert.deepEqual([p.quantity,p.availableQuantity],[physical,available],path)
   }
   console.log("Buyer and seller physical/available",physical,available)
  }
  await check(10,10)
  const hold={sparePartId:part._id,quantity:3,idempotencyKey:randomUUID()}
  const reservationId=(await call("reservations",buyer,hold)).reservation._id
  assert.equal((await call("reservations",buyer,hold)).reservation._id,reservationId)
  await check(10,7)
  const order=(await call("orders",buyer,{reservationId})).order
  await check(10,7)
  for(const status of ["Confirmed","Preparing","Dispatched","Delivered"]){
   await call("orders/"+order._id+"/status",seller,{status},"PATCH")
   await check(["Dispatched","Delivered"].includes(status)?7:10,7)
  }
  const sos=(await call("sos",buyer,{title:"Need bearing",partName:"Ball bearing",category,industrialArea,quantityNeeded:2})).sosRequest
  const path="sos/"+sos._id
  assert.ok((await call("sos?limit=100",seller)).sosRequests.some(s=>s._id===sos._id))
  await call(path+"/responses",seller,{quotedPrice:300,availableQuantity:7,estimatedEtaMinutes:30,physicalStockConfirmed:true,sparePartId:part._id})
  const quote=(await call(path,buyer)).responses[0]
  await call(path+"/responses/"+quote._id+"/accept",buyer,{})
  await check(7,5)
  const active=(await call("reservations",buyer)).reservations.find(r=>r.status==="Active")
  await call("reservations/"+active._id+"/release",buyer,{})
  await check(7,7)
  console.log("SOS response, acceptance, release OK")
  for(const mode of ["preview","commit"]){
   const body=new FormData()
   body.append("file",new Blob(["name,brand,partNumber,category,price,quantity,location,industrialArea\nSeal,SKF,SEAL234,Seals & Gaskets,100,9,MIHAN,MIHAN"],{type:"text/csv"}),"parts.csv")
   const result=await call("parts/bulk-upload?mode="+mode,seller,body)
   assert.equal(result.summary.insertedCount,mode==="preview"?0:1)
  }
  console.log("Bulk preview and commit OK")
  await call("parts",seller,{category:"Industrial Sensors",industrialArea,name:"Second sensor",brand:"Test",partNumber:"SEN420",quantity:4,price:500,location:industrialArea,specifications:{type:"Inductive"}})
  if(process.argv.includes("--classifier")){
   assert.ok(process.env.AI_SERVICE_URL && ["127.0.0.1","localhost"].includes(new URL(process.env.AI_SERVICE_URL).hostname))
   const {samples}=await call("ai/samples")
   for(const sample of samples){
    const response=await fetch(origin+sample.url)
    assert.ok(response.ok)
    const image=await response.blob()
    const form=new FormData()
    form.append("image",image,image.type==="image/png"?"sample.png":"sample.webp")
    const {extraction}=await call("ai/identify",buyer,form)
    assert.ok(extraction.identifiedPart && extraction.inventoryTerm)
    assert.ok(Number.isFinite(extraction.confidence) && extraction.confidence>=0 && extraction.confidence<=1)
    console.log(sample.label,"=>",extraction.identifiedPart,"=>",extraction.inventoryTerm)
   }
  }
  if(process.argv.includes("--finder")) await require("./finder-check.cjs")(origin,password)
  if(process.argv.includes("--browser")) await require("./browser-check.cjs")(origin,password)
 }finally{
  server?.close()
  await mongoose.disconnect()
  await db.stop()
 }
}
main().catch(err=>{console.error(err);process.exitCode=1})

const {chromium}=require("playwright-core")
module.exports=async function checkUI(origin,password){
 const browser=await chromium.launch({channel:"msedge",headless:true})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(8000)
  page.on("pageerror",e=>console.error(e.message))
  const click=name=>page.getByRole("button",{name,exact:true}).first().click()
  const login=async role=>{
   await page.goto(origin)
   await click("Login")
   await page.locator('input[name=email]').fill(role+"@example.com")
   await page.locator('input[name=password]').fill(password)
   await page.locator('form.live button[type=submit], form.live button:not([type])').click()
   await page.getByText(role+" dashboard",{exact:true}).first().waitFor()
  }
  await login("Seller")
  await click("List a part")
  for(const [key,value] of Object.entries({name:"Test proximity",brand:"Test",partNumber:"SEN890",price:"450",quantity:"6"})){
   await page.locator('[name='+key+']').fill(value)
  }
  await page.locator("textarea[name=specifications]").fill("type: Inductive")
  await click("Add to Inventory")
  await page.getByText(/Test proximity/).first().waitFor()
  await click("Sign out")
  await login("Buyer")
  await page.locator("article").filter({hasText:"Test proximity"}).getByText("View details").click()
  await page.getByText("Smart Compatibility Matching").waitFor()
  await page.getByText("Verification Required",{exact:true}).first().waitFor()
  await page.getByLabel(/Production loss per hour/).fill("1200")
  await page.getByText("Estimated net savings").waitFor()
  console.log("Sensor comparison and downtime calculator displayed")
  await click("Request This Part")
  await click("Submit Part Request")
  await click("Done")
  await click("My Requests")
  await page.getByText(/Test proximity/).first().waitFor()
  await click("Release")
  await page.getByText(/Test proximity.*Released/).first().waitFor()
  console.log("Edge seller listing, buyer marketplace, reservation and release OK")
 }finally{await browser.close()}
}

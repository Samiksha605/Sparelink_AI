// Run against the temporary replica set created by smoke.cjs only.
const assert = require("node:assert/strict");
const {chromium} = require("playwright-core");
const {samples} = require("./services/partSamples");

async function fixture(page,kind) {
  const data=await page.evaluate(async type=>{
    const canvas=document.createElement("canvas");
    canvas.width=800;
    canvas.height=200;
    const ctx=canvas.getContext("2d");
    if(type==="photo"){
      const img=document.querySelector('[aria-label="Select Proximity sensor"] img');
      await img.decode();
      canvas.width=260;
      canvas.height=Math.round(img.naturalHeight*260/img.naturalWidth);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
    }else{
      ctx.fillStyle="white";
      ctx.fillRect(0,0,800,200);
      if(type==="label"){
        ctx.fillStyle="black";
        ctx.font="bold 90px Arial";
        ctx.fillText("SEN420",80,130);
      }
    }
    return canvas.toDataURL("image/jpeg",0.91).split(",")[1];
  },kind);
  return {name:"upload.jpg",mimeType:"image/jpeg",buffer:Buffer.from(data,"base64")};
}

module.exports=async function check(origin,password){
  const browser=await chromium.launch({channel:"msedge",headless:true});
  try{
    assert.equal((await fetch(origin+"/api/ai/samples/unknown")).status,404);
    for(const width of [1366,390]){
      const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390});
      page.setDefaultTimeout(45000);
      const errors=[];
      page.on("pageerror",e=>{console.error(e.message); errors.push(e.message)});
      page.on("response",res=>{if(res.status()>=400)errors.push(new URL(res.url()).pathname+" "+res.status())});
      await page.goto(origin);
      console.log(width,"loaded finder page");
      const click=name=>page.getByRole("button",{name,exact:true}).click();
      if(process.argv.includes("--classifier")){
        const auth=await page.request.post(origin+"/api/auth/login",{data:{email:"Buyer@example.com",password}});
        assert.ok(auth.ok());
        await page.evaluate(token=>{sessionStorage.token=token},(await auth.json()).token);
        await page.reload();
        await page.getByRole("button",{name:"Buyer dashboard",exact:true}).waitFor();
        const status=page.waitForResponse(r=>r.url()===origin+"/api/ai/status");
        const modal=page.getByRole("dialog",{name:"AI image search"});
        await page.locator('button[aria-label="Search by image"]').click();
        assert.equal((await (await status).json()).ai.configured,true);
        await click("Select Ball bearing");
        await modal.getByAltText("Uploaded spare part preview").waitFor();
        await modal.getByRole("button",{name:"Send to AI classifier"}).click();
        await modal.getByText(/AI suggestion/).waitFor({timeout:35000});
        console.log(width,await modal.getByText(/AI suggestion/).innerText());
        await modal.getByText(/BR6203/).waitFor();
        assert.deepEqual(errors,[]);
        await page.close();
        continue;
      }
      await page.locator('button[aria-label="Search by image"]').click();
      const modal=page.getByRole("dialog",{name:"AI image search"});
      const upload=modal.locator('input[type=file]');
      for(const sample of samples){
        await click("Select "+sample.label);
        await click("Compare with samples");
        await modal.getByText("Similar sample · "+sample.label,{exact:true}).waitFor();
        if(sample.id==="sensor")await modal.getByText(/SEN420/).waitFor();
        if(sample.id==="gear")await modal.getByText(/No related listings/).waitFor();
      }
      assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth && el.firstElementChild.scrollWidth<=el.firstElementChild.clientWidth+1));
      console.log(width,"all eight references, inventory and empty results passed");
      await upload.setInputFiles(await fixture(page,"photo"));
      await click("Compare with samples");
      await modal.getByText("Similar sample · Proximity sensor").waitFor();
      await upload.setInputFiles(await fixture(page,"blank"));
      await click("Compare with samples");
      await modal.getByText("No close sample found").waitFor();
      await upload.setInputFiles(await fixture(page,"label"));
      await click("Scan Label & Find Parts");
      const entry=modal.locator("textarea");
      await modal.getByText("Potential model matches (1)").waitFor({timeout:35000});
      assert.match(await entry.inputValue(),/SEN420/);
      await entry.fill("br-6203");
      await modal.getByText(/BR6203/).first().waitFor();
      await click("View Details");
      await page.getByRole("dialog",{name:"Product details"}).getByText(/BR6203/).first().waitFor();
      assert.deepEqual(errors,[]);
      console.log(width,"resized JPEG, blank rejection, OCR, manual lookup and detail navigation passed");
      await page.close();
    }
  }finally{await browser.close()}
};

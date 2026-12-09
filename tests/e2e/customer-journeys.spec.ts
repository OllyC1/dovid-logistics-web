import { expect, test } from "@playwright/test";

const publicRoutes=["/","/services","/how-it-works","/pricing","/business","/about","/contact","/faq","/locations/ibadan","/privacy","/terms","/cookies","/track","/login","/register","/forgot-password","/book","/pay/callback"];

test("public routes render metadata and a clear page heading",async({page})=>{
  test.setTimeout(240000);
  for(const path of publicRoutes){
    const response=await page.goto(path);
    expect(response?.status(),`${path} should load`).toBeLessThan(400);
    await expect(page).toHaveTitle(/Dovid Logistics/);
    await expect(page.getByRole("heading",{level:1})).toHaveCount(1);
    const dimensions=await page.evaluate(()=>({viewport:window.innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth}));
    expect(dimensions.document,`${path} document overflow`).toBeLessThanOrEqual(dimensions.viewport);
    expect(dimensions.body,`${path} body overflow`).toBeLessThanOrEqual(dimensions.viewport);
  }
  expect(await page.locator('script[type="application/ld+json"]').textContent()).toContain("Organization");
});

test("customer can choose suggested addresses, see maps and complete booking",async({page},testInfo)=>{
  test.skip(!testInfo.project.name.startsWith("mobile"),"The customer route review is mobile-first");
  const quoteRequests:Array<{payer:string;paymentMethod:string}>=[];
  let createdOrder:{payer:string;quoteId:string}|null=null;
  await page.route("https://maps.googleapis.com/maps/api/js**",route=>route.abort());
  await page.route("**/api/maps/places**",route=>{
    const url=new URL(route.request().url());
    if(url.pathname==="/api/maps/places"){
      const pickup=url.searchParams.get("input")?.toLowerCase().includes("bodija");
      return route.fulfill({contentType:"application/json",body:JSON.stringify({suggestions:[{placeId:pickup?"pickup-place":"delivery-place",description:pickup?"Bodija, Ibadan":"Ring Road, Ibadan",mainText:pickup?"Bodija":"Ring Road",secondaryText:"Ibadan, Oyo, Nigeria"}]})});
    }
    const pickup=url.pathname.endsWith("pickup-place");
    return route.fulfill({contentType:"application/json",body:JSON.stringify({address:pickup?"Bodija, Ibadan, Nigeria":"Ring Road, Ibadan, Nigeria",coordinates:pickup?{latitude:7.435,longitude:3.91}:{latitude:7.36,longitude:3.875}})});
  });
  await page.route("**/api/delivery/quotes",route=>{
    const request=route.request().postDataJSON() as {payer:string;paymentMethod:string};
    quoteRequests.push(request);
    return route.fulfill({contentType:"application/json",body:JSON.stringify({quoteId:`quote-${quoteRequests.length}`,guestQuoteToken:`token-${quoteRequests.length}`,distanceMeters:5200,routePolyline:"_p~iF~ps|U_ulLnnqC_mqNvxq`@",customerTotalKobo:230000,currency:"NGN",includedCharges:[{label:"Standard delivery",amountKobo:230000}],expiresAt:new Date(Date.now()+600000).toISOString()})});
  });
  await page.route("**/api/delivery/quotes/quote-1/confirm",route=>route.fulfill({contentType:"application/json",body:JSON.stringify({confirmed:true})}));
  await page.route("**/api/orders",route=>{
    createdOrder=route.request().postDataJSON() as {payer:string;quoteId:string};
    return route.fulfill({contentType:"application/json",body:JSON.stringify({order_id:"order-1",order_reference:"DOV-E2E",guest_order_url:"/mock-guest-order"})});
  });
  await page.route("**/mock-guest-order",route=>route.fulfill({contentType:"text/html",body:"<h1>Receiver-paid delivery created</h1>"}));

  await page.goto("/book");
  await page.getByLabel("Where should we collect the parcel?").fill("Bodija");
  await page.getByRole("button",{name:/Bodija/}).click();
  await page.getByLabel("Where should we deliver it?").fill("Ring Road");
  await page.getByRole("button",{name:/Ring Road/}).click();
  await expect(page.getByRole("link",{name:/Location confirmed/})).toHaveCount(2);
  await expect(page.getByTitle(/map/)).toHaveCount(0);
  await page.getByRole("button",{name:"Continue"}).click();
  await page.getByRole("button",{name:"Continue"}).click();
  await page.getByLabel("Your name").fill("Sender Test");
  await page.getByLabel("Your phone number").fill("08000000000");
  await page.getByLabel("Receiver's name").fill("Receiver Test");
  await page.getByLabel("Receiver's phone number").fill("08000000001");
  await page.getByRole("button",{name:"See my price"}).click();
  await expect(page.getByRole("heading",{name:"Your road route"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Open full route in Google Maps"})).toHaveAttribute("href",/google\.com\/maps\/dir/);
  await expect(page.getByText(/2,300/).first()).toBeVisible();
  const width=await page.evaluate(()=>({viewport:window.innerWidth,document:document.documentElement.scrollWidth}));
  expect(width.document).toBeLessThanOrEqual(width.viewport);
  await page.getByRole("button",{name:"Continue to payment"}).click();
  await page.getByLabel("Who will pay?").selectOption("receiver_before_delivery");
  await expect.poll(()=>quoteRequests.at(-1)?.payer).toBe("receiver_before_delivery");
  await expect(page.getByText("assign a rider only after payment is verified",{exact:false})).toBeVisible();
  await expect(page.getByRole("button",{name:"Confirm delivery"})).toBeEnabled();
  await page.getByLabel("Who will pay?").selectOption("receiver_at_delivery");
  await expect.poll(()=>quoteRequests.at(-1)?.payer).toBe("receiver_at_delivery");
  await expect(page.getByText("A rider may be assigned before payment",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Confirm delivery"}).click();
  await expect(page).toHaveURL(/\/mock-guest-order/);
  expect(createdOrder).toMatchObject({payer:"receiver_at_delivery",quoteId:"quote-3"});
  expect(quoteRequests).toHaveLength(3);
});

test("tracking form resolves a public status without exposing private details",async({page},testInfo)=>{
  test.skip(testInfo.project.name.startsWith("mobile"),"Covered once in desktop Chrome");
  await page.route("**/track/TRK-E2E",route=>route.fulfill({contentType:"text/html",body:'<main><h1>DOV-E2E</h1><p>Delivery updates</p><p>On the way</p></main>'}));
  await page.goto("/track");
  await page.getByLabel("Tracking reference").fill("TRK-E2E");
  await page.getByRole("button",{name:"Check delivery status"}).click();
  await expect(page).toHaveURL(/\/track\/TRK-E2E/);
  await expect(page.getByText("On the way")).toBeVisible();
  await expect(page.getByText(/phone|address/i)).toHaveCount(0);
});

test("manual routes show email, call and WhatsApp dispatch options on mobile",async({page},testInfo)=>{
  test.skip(!testInfo.project.name.startsWith("mobile"),"Manual approval assistance is mobile-first");
  await page.route("**/api/maps/places**",route=>{
    const url=new URL(route.request().url());
    if(url.pathname==="/api/maps/places"){
      const pickup=url.searchParams.get("input")?.toLowerCase().includes("bodija");
      return route.fulfill({contentType:"application/json",body:JSON.stringify({suggestions:[{placeId:pickup?"manual-pickup":"manual-delivery",description:pickup?"Bodija, Ibadan":"Ajadi Crescent, Ibadan",mainText:pickup?"Bodija":"Ajadi Crescent",secondaryText:"Ibadan, Oyo, Nigeria"}]})});
    }
    const pickup=url.pathname.endsWith("manual-pickup");
    return route.fulfill({contentType:"application/json",body:JSON.stringify({address:pickup?"Bodija, Ibadan, Nigeria":"Ajadi Crescent, Ibadan, Nigeria",coordinates:pickup?{latitude:7.435,longitude:3.91}:{latitude:7.4314,longitude:3.9359}})});
  });
  let approvalChecks=0;
  await page.route("**/api/delivery/quotes",route=>{
    const payload=route.request().postDataJSON() as { approvalReference?: string };
    if(payload.approvalReference==="DOV-APR-261120-00000001") {
      approvalChecks+=1;
      return route.fulfill({contentType:"application/json",body:JSON.stringify({quoteId:"approved-quote",distanceMeters:12100,customerTotalKobo:150000,currency:"NGN",includedCharges:[{label:"Approved delivery",amountKobo:150000}],expiresAt:new Date(Date.now()+600000).toISOString(),eligibility:"standard_eligible"})});
    }
    return route.fulfill({status:202,contentType:"application/json",body:JSON.stringify({message:"This route needs confirmation from our dispatch team.",eligibility:"manual_approval",approvalState:"pending",availabilityRequestId:"request-1",manualAssistance:{reference:"DOV-APR-261120-00000001",email:"hello@dovidlogistics.com",phone:"+2347072232323",emailUrl:"mailto:hello@dovidlogistics.com?subject=DOV-APR-261120-00000001",phoneUrl:"tel:+2347072232323",whatsappUrl:"https://wa.me/2347072232323?text=DOV-APR-261120-00000001"}})});
  });
  await page.goto("/book");
  await page.getByLabel("Where should we collect the parcel?").fill("Bodija");
  await page.getByRole("button",{name:/Bodija/}).click();
  await page.getByLabel("Where should we deliver it?").fill("Ajadi");
  await page.getByRole("button",{name:/Ajadi/}).click();
  await page.getByRole("button",{name:"Continue"}).click();
  await page.getByRole("button",{name:"Continue"}).click();
  await page.getByLabel("Your name").fill("Manual Sender");
  await page.getByLabel("Your phone number").fill("08000000000");
  await page.getByLabel("Receiver's name").fill("Manual Receiver");
  await page.getByLabel("Receiver's phone number").fill("08000000001");
  await page.getByRole("button",{name:"See my price"}).click();
  await expect(page.getByText("Dispatch is checking this route")).toBeVisible();
  await expect(page.getByRole("link",{name:"Email dispatch"})).toHaveAttribute("href",/mailto:hello@dovidlogistics\.com/);
  await expect(page.getByRole("link",{name:/Call \+2347072232323/})).toHaveAttribute("href","tel:+2347072232323");
  await expect(page.getByRole("link",{name:"WhatsApp dispatch"})).toHaveAttribute("href",/wa\.me\/2347072232323/);
  await page.getByRole("button",{name:"Check approval and continue"}).click();
  await expect(page.getByText(/1,500/).first()).toBeVisible();
  expect(approvalChecks).toBe(1);
});

test("receiver payment opens only the checkout returned by the server",async({page},testInfo)=>{
  test.skip(testInfo.project.name.startsWith("mobile"),"Covered once in desktop Chrome");
  await page.route("**/api/payments/receiver",route=>route.fulfill({contentType:"application/json",body:JSON.stringify({checkoutUrl:"http://127.0.0.1:3000/mock-checkout"})}));
  await page.route("**/mock-checkout",route=>route.fulfill({contentType:"text/html",body:"<h1>Dovid checkout</h1>"}));
  await page.goto("/pay/receiver/test-token");
  await page.getByLabel("Where should we send the receipt?").fill("receiver@example.com");
  await page.getByRole("button",{name:"Continue to payment"}).click();
  await expect(page).toHaveURL(/\/mock-checkout/);
});

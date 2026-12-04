const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const origin = 'https://aquathanhxuan.io.vn';
const root = new URL(origin);
if (root.hostname !== 'aquathanhxuan.io.vn') throw new Error('Wrong frontend target');
const evidence = 'artifacts/aqua-header-commerce';
fs.mkdirSync(evidence, { recursive: true });

async function verifyCart(page, scope) {
  const links = page.locator('.js-cart-navigation');
  await links.first().waitFor({state:'attached'});
  const count = await links.count();
  assert(count >= 2, 'Expected shared header and mobile menu cart controls');
  await page.evaluate(() => {
    localStorage.setItem('esc-cart-storage', JSON.stringify({
      state: { cartKey: 'qa-nonexistent-local-cart', items: [{quantity:2}, {quantity:{value:3}}] },
      version: 0
    }));
    window.dispatchEvent(new CustomEvent('cart:updated'));
  });
  await page.waitForFunction(() => {
    const links = [...document.querySelectorAll('.js-cart-navigation')];
    return links.length >= 2 && links.every(link =>
      new URL(link.href).searchParams.get('cart_key') === 'qa-nonexistent-local-cart'
      && link.querySelector('.js-cart-badge')?.textContent === '5'
    );
  });
  const result = await page.locator('.js-cart-navigation').evaluateAll(els =>
    els.map(el=>({ href:new URL(el.href).pathname, hasLabel:el.textContent.includes('Giỏ hàng') }))
  );
  assert(result.some(x => x.hasLabel), 'A visible cart text must be inside the live cart link');
  await page.evaluate(() => {
    localStorage.removeItem('esc-cart-storage');
    window.dispatchEvent(new CustomEvent('cart:updated'));
  });
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.js-cart-navigation')].every(link =>
      !new URL(link.href).searchParams.has('cart_key')
      && link.querySelector('.js-cart-badge')?.classList.contains('hidden')
    )
  );
  console.log('CART_HEADER_SYNC_PASS ' + scope + ' controls=' + count);
}

async function main() {
  const browser = await chromium.launch({headless:true,args:['--no-sandbox']});
  try {
    const desktop = await browser.newContext({ viewport: {width:1440,height:900} });
    const page = await desktop.newPage();
    const response = await page.goto(origin+'/', {waitUntil:'domcontentloaded',timeout:45000});
    assert(response && response.ok(), 'Home page must load');
    await page.locator('#main-header').waitFor();
    await verifyCart(page, 'desktop');
    assert.equal(await page.locator('#header-brandbar .js-user-account-container').count(),0,
      'Desktop account button must not be rendered');
    assert(await page.locator('#header-brandbar .js-cart-navigation:visible').count()>0,
      'Desktop cart must remain visible');
    await page.screenshot({path:evidence+'/desktop-home.png',fullPage:false});
    console.log('DESKTOP_ACCOUNT_HIDDEN_CART_VISIBLE_PASS');

    const checkout = await page.goto(origin+'/checkout',{waitUntil:'domcontentloaded',timeout:45000});
    assert(checkout && checkout.ok(),'Checkout route must remain available');
    await page.locator('#checkout-form').waitFor({state:'visible',timeout:15000});
    assert.equal(await page.locator('#login-form').count(),0,'Checkout login form must be absent');
    assert.equal(await page.locator('input[name="createaccount"]').count(),0,
      'Checkout create account checkbox must be absent');
    assert.equal(await page.locator('#create-account-fields').count(),0,
      'Checkout registration fields must be absent');
    assert.equal(await page.locator('input[name="account_password"]').count(),0,
      'Checkout account password must be absent');
    assert(await page.locator('#checkout-form input[name="billing_email"]').count()>0,
      'Guest billing form must remain available');
    assert(await page.locator('#submit-checkout-btn').count()>0,
      'Checkout submit button must remain available; DO NOT submit in QA');
    await page.screenshot({path:evidence+'/desktop-checkout.png',fullPage:false});
    console.log('CHECKOUT_GUEST_ONLY_UI_PASS');
    await desktop.close();

    const mobile = await browser.newContext({
      viewport:{width:390,height:844}, isMobile:true, hasTouch:true,
    });
    const mobilePage = await mobile.newPage();
    const mobileResponse=await mobilePage.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:45000});
    assert(mobileResponse && mobileResponse.ok(),'Mobile homepage must load');
    await verifyCart(mobilePage,'mobile');
    assert.equal(await mobilePage.locator('#header-brandbar .js-user-account-container').count(),0,
      'Mobile header account control must be absent');
    assert.equal(await mobilePage.locator('#mobile-menu-container a').filter({hasText:'Tài khoản'}).count(),0,
      'Mobile drawer account entry must be absent');
    assert(await mobilePage.locator('#header-brandbar .js-cart-navigation:visible').count()>0,
      'Mobile cart must remain visible');
    await mobilePage.screenshot({path:evidence+'/mobile-home.png',fullPage:false});
    console.log('MOBILE_ACCOUNT_HIDDEN_CART_VISIBLE_PASS');
    await mobile.close();
    console.log('AQUA_HEADER_COMMERCE_PRODUCTION_QA_PASS - NO ORDERS NO PAYMENTS NO CMS WRITES');
  } finally {
    await browser.close();
  }
}
main().catch(error=>{console.error('AQUA_HEADER_COMMERCE_PRODUCTION_QA_FAIL',error.message);process.exitCode=1;});

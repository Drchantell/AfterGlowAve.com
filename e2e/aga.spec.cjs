const { test, expect } = require('@playwright/test');

test('homepage navigation and calls to action open working destinations', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Meet Me on the Ave' })).toBeVisible();
  await page.getByRole('link', { name: 'Explore Cities' }).click();
  await expect(page).toHaveURL(/cities\.html/);
  await page.getByRole('link', { name: /AfterGlowAve Home/ }).click();
  await page.getByRole('link', { name: 'Play Games' }).click();
  await expect(page).toHaveURL(/arcade\.html/);
  await page.getByRole('link', { name: 'Back to Home' }).click();
  await page.getByRole('link', { name: 'My Account' }).click();
  await expect(page.getByRole('heading', { name: 'My AfterGlowAve' })).toBeVisible();
});

test('city filtering and search update live results', async ({ page }) => {
  await page.goto('/cities.html');
  await page.getByLabel('Country').selectOption('United States');
  await page.locator('#region').selectOption('North Carolina');
  await page.getByPlaceholder('Search by city or state').fill('Charlotte');
  await expect(page.getByText('1 of 1 locations shown.')).toBeVisible();
  await expect(page.locator('#results li')).toHaveCount(1);
  await expect(page.locator('#results li')).toContainText('Charlotte');
  await page.getByPlaceholder('Search by city or state').fill('nowhere-fake');
  await expect(page.locator('#count')).toHaveText('No matching locations.');
  await expect(page.locator('#results li')).toHaveCount(0);
});

test('arcade buttons support two player wins, reset and dice', async ({ page }) => {
  await page.goto('/arcade.html');
  const cells = page.locator('#board button');
  await expect(cells).toHaveCount(9);
  for (const index of [0, 3, 1, 4, 2]) await cells.nth(index).click();
  await expect(page.locator('#game-status')).toHaveText('X wins!');
  await expect(cells.nth(5)).toBeDisabled();
  await page.getByRole('button', { name: 'New Game' }).click();
  await expect(page.locator('#game-status')).toHaveText('X goes first.');
  await expect(cells.nth(0)).toBeEnabled();
  await page.getByRole('button', { name: 'Roll Dice' }).click();
  await expect(page.locator('#dice-status')).toContainText('You rolled');
});

test('member registration, saved cities, reports and sign-out work through UI', async ({ page }) => {
  const email = 'browser-' + Math.random().toString(36).slice(2) + '@example.test';
  await page.goto('/account.html');
  await page.getByLabel('Display name').fill('Browser Test');
  await page.locator('#reg-email').fill(email);
  await page.locator('#reg-password').fill('BrowserTestPassword123!');
  await page.locator('#reg-country').selectOption('United States');
  await page.locator('#reg-region').selectOption('North Carolina');
  await page.locator('#reg-interest-city').selectOption('Charlotte');
  await page.locator('#reg-add-interest').click();
  await page.getByLabel(/I confirm I am 18/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Browser Test' })).toBeVisible();
  const welcome = page.locator('#community-welcome');
  await expect(welcome.getByRole('heading', { name: 'Welcome to the community!' })).toBeVisible();
  await expect(welcome).toContainText('Browser Test, you’re officially part of AfterGlowAve!');
  await expect(welcome.getByRole('link', { name: 'Explore the Ave' })).toHaveAttribute('href', 'play/index.html#home');
  await welcome.getByRole('button', { name: 'Continue to my account' }).click();
  await expect(welcome).toBeHidden();
  await page.getByLabel('Choose a city').selectOption('Charlotte');
  await page.getByRole('button', { name: 'Save city', exact: true }).click();
  await expect(page.locator('#saved-list')).toContainText('Charlotte');
  await page.getByLabel('Category').selectOption('spam');
  await page.getByLabel('Details').fill('Automated test report for UI verification');
  await page.getByRole('button', { name: 'Submit report' }).click();
  await expect(page.locator('#status')).toContainText('Report recorded for review');
  await page.getByRole('button', { name: 'Remove Charlotte' }).click();
  await expect(page.locator('#saved-list')).toContainText('No saved cities yet.');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill('WrongTestPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('#login-result')).toContainText('Invalid email or password');
  await page.locator('#login-password').fill('BrowserTestPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Browser Test' })).toBeVisible();
  await expect(page.locator('#community-welcome')).toBeHidden();
});

test('responsive layouts fit narrow phones, tablets and wide desktop screens', async ({ page }) => {
  test.setTimeout(90_000);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 600 ? 780 : 900 });
    for (const route of ['/', '/cities.html', '/arcade.html', '/account.html', '/play/index.html#explore', '/play/arcade.html', '/rooms.html']) {
      await page.goto(route);
      await expect(page.locator('body')).toBeVisible();
      const size = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth
      }));
      expect(Math.max(size.document, size.body), `Horizontal scrolling at ${route} on ${width}px`).toBeLessThanOrEqual(size.viewport + 2);
    }
    await page.goto('/play/index.html');
    const logoWidth = await page.locator('.hero-logo').evaluate(el => el.getBoundingClientRect().width);
    expect(logoWidth, 'The AGA homepage logo should be prominent').toBeGreaterThan(width < 600 ? 170 : 250);
  }
});

test('verified subscription pricing and straight community have working links and correct limits',async({page})=>{
  await page.goto('/play/index.html#plus');
  await expect(page.getByText('$5.99 / month')).toBeVisible();
  await expect(page.getByText('$14.99 / month')).toBeVisible();
  await expect(page.getByText('10 likes', {exact:false})).toBeVisible();
  await expect(page.getByText('Likes for all available outfits', {exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Yearly'}).click();
  await expect(page.getByText('$59.99 / year')).toBeVisible();
  await expect(page.getByText('Save $11.89', {exact:false})).toBeVisible();
  await expect(page.getByText('Available monthly only.')).toBeVisible();
  await expect(page.getByText('PayPal setup is pending.',{exact:false})).toBeVisible();
  await expect(page.getByRole('link',{name:'Log in to subscribe'})).toHaveCount(2);
  await page.evaluate(()=>localStorage.setItem('afterglow-tier','vip'));
  await page.reload();
  await expect(page.getByText('PayPal setup is pending.',{exact:false})).toBeVisible();
  await page.getByRole('link',{name:'Straight Connections',exact:true}).click();
  await expect(page.getByRole('heading',{name:/Straight Connections · Heterosexual Dating/})).toBeVisible();
  await expect(page.getByRole('link',{name:/Straight Connections room queue/})).toBeVisible();
});
test('login and join links are present, and room reservation works for a signed-in test member',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('link',{name:'Log In'})).toBeVisible();
  await page.getByRole('link',{name:'Join Now'}).click();
  await expect(page).toHaveURL(/account\.html#register/);
  const email='room-ui-'+Math.random().toString(36).slice(2)+'@example.test';
  await page.getByLabel('Display name').fill('Room UI Tester');
  await page.locator('#reg-email').fill(email);
  await page.locator('#reg-password').fill('RoomUITestPassword1234!');
  await page.locator('#reg-country').selectOption('United States');
  await page.locator('#reg-region').selectOption('North Carolina');
  await page.locator('#reg-interest-city').selectOption('Charlotte');
  await page.locator('#reg-add-interest').click();
  await page.getByLabel(/I confirm I am 18/).check();
  await page.getByRole('button',{name:'Create account'}).click();
  await expect(page.getByRole('heading',{name:'Welcome, Room UI Tester'})).toBeVisible();
  await page.goto('/rooms.html?city=Charlotte&community=straight');
  await expect(page.locator('#community')).toHaveValue('straight');
  await page.getByRole('button',{name:'Join an available lounge'}).click();
  await expect(page.locator('#queue-status')).toContainText('You have been placed in Lounge');
  await expect(page.locator('.room.is-yours')).toHaveCount(1);
  await page.getByRole('button',{name:'Leave room / queue'}).click();
  await expect(page.locator('#queue-status')).toBeEmpty();
});
test('homepage offers usable opt-in music instead of browser-blocked autoplay',async({page})=>{
  await page.goto('/');
  await expect(page.locator('#music audio')).toHaveCount(1);
  await expect(page.locator('#music source')).toHaveAttribute('src','play/assets/kingston-dub.mp3');
  await page.goto('/play/index.html');
  await expect(page.getByRole('button',{name:/Turn on the DJ/i})).toBeVisible();
  await expect(page.getByRole('button',{name:/Mute/i})).toBeVisible();
  await expect(page.locator('[data-sound-volume]')).toHaveCount(1);
});

test('interactive club buttons change their intended page state', async ({page}) => {
  await page.goto('/play/index.html#home');
  await expect(page.locator('#theme-switch')).toBeVisible();
  const beforeTheme=await page.locator('html').getAttribute('data-theme');
  await page.locator('#theme-switch').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme',beforeTheme);
  const beforeMotion=await page.locator('html').getAttribute('data-motion');
  await page.locator('[data-action="toggle-motion"]').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-motion',beforeMotion);

  await page.goto('/play/index.html#city/charlotte');
  const choice=page.locator('[data-action="plan"]').first();
  await choice.click();
  await expect(page.locator('#plan-status')).toContainText('Saved for your date:');
  await choice.click();
  await expect(page.locator('#plan-status')).toHaveText('Date plan cleared.');
  await page.locator('[data-action="save-city"]').click();
  await expect(page.locator('#city-save-status')).toContainText(/City saved/);

  await page.goto('/play/index.html#club/charlotte/4');
  await page.locator('[data-action="club-pour"]').first().click();
  await expect(page.getByText('On your table:',{exact:false})).toBeVisible();
  await page.goto('/play/index.html#club/charlotte/5');
  await page.locator('[data-action="club-perform"]').click();
  await expect(page.locator('[data-action="club-clap"]')).toBeVisible();
  await page.locator('[data-action="club-clap"]').click();
  await expect(page.locator('[data-action="club-clap"]')).toContainText('1');
  await page.locator('[data-action="club-finish"]').click();
  await expect(page.locator('[data-action="club-perform"]')).toBeVisible();

  await page.goto('/play/index.html#video/charlotte');
  await page.locator('[data-action="start-call"]').click();
  await expect(page.locator('[data-action="next-prompt"]')).toBeVisible();
  await page.locator('[data-action="next-prompt"]').click();
  await page.locator('[data-action="end-call"]').click();
  await expect(page.locator('[data-action="back-lobby"]')).toBeVisible();
});

test('signed-in city favorites persist into the account dashboard', async ({page}) => {
  await page.goto('/account.html#register');
  const email='favorite-'+Date.now()+'-'+Math.random().toString(36).slice(2)+'@example.test';
  await page.locator('#reg-name').fill('Saved City QA');
  await page.locator('#reg-email').fill(email);
  await page.locator('#reg-password').fill('SecureSavedCityPassword123!');
  await page.locator('#reg-country').selectOption('United States');
  await page.locator('#reg-region').selectOption('North Carolina');
  await page.locator('#reg-interest-city').selectOption('Charlotte');
  await page.locator('#reg-add-interest').click();
  await page.getByLabel(/I confirm I am 18/).check();
  await page.getByRole('button',{name:'Create account'}).click();
  await expect(page.locator('#welcome')).toContainText('Saved City QA');
  await page.goto('/play/index.html#city/charlotte');
  await expect(page.locator('[data-action="save-city"]')).toBeVisible();
  await page.locator('[data-action="save-city"]').click();
  await expect(page.locator('#city-save-status')).toContainText('your account');
  await page.goto('/account.html');
  await expect(page.locator('#saved-list')).toContainText('Charlotte');
  await page.goto('/play/index.html#city/charlotte');
  await page.locator('[data-action="save-city"]').click();
  await expect(page.locator('#city-save-status')).toContainText('removed from your account');
  await page.goto('/account.html');
  await expect(page.locator('#saved-list')).toContainText('No saved cities yet');
  await page.getByRole('button',{name:'Verify PayPal status'}).click();
  await expect(page.locator('#billing-status')).toContainText('Verified tier: Free');
});

test('all eight standalone arcade game selector buttons open a playable board without script errors',async({page})=>{
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/play/arcade.html');
 const names=['Spades','Tunk','Backgammon','Chess','Word Rush','Golf Solitaire','Mini Sudoku','City Word Search'];
 for(let i=0;i<names.length;i++){
   const button=page.locator('#menu [data-act="open-'+i+'"]');
   await expect(button).toBeVisible();
   await button.click();
   await expect(page.locator('#table h2')).toHaveText(names[i]);
   await expect(page.locator('#table [data-act="reset"]')).toBeEnabled();
   if(i===0)await page.locator('#table [data-act^="bid-"]').first().click();
   if(i===1)await page.locator('#table [data-act="stock"]').click();
   if(i===2)await page.locator('#table [data-act="roll"]').click();
   if(i===3)await page.locator('#table [data-act^="cell-"]').first().click();
   if(i===4)await page.locator('#table [data-act="rush-0"]').click();
   await page.locator('#table [data-act="reset"]').click();
   await expect(page.locator('#table h2')).toHaveText(names[i]);
 }
 expect(errors).toEqual([]);
});


test('two authenticated adults mutually accept and connect a real private WebRTC video date',async({browser})=>{
 test.setTimeout(90_000);
 const origin='http://127.0.0.1:3107';
 const hostContext=await browser.newContext({baseURL:origin,permissions:['camera','microphone']});
 const guestContext=await browser.newContext({baseURL:origin,permissions:['camera','microphone']});
 try{
  const unique=Date.now()+'-'+Math.random().toString(36).slice(2);
  const register=async(context,name,email)=>{
   const r=await context.request.post(origin+'/api/register',{data:{displayName:name,email,password:'ThisIsAnExtraLongTestPassword123!',adultConfirmed:true,interests:[{country:'United States',region:'North Carolina',city:'Charlotte'}]}});
   expect(r.status()).toBe(201);
  };
  await register(hostContext,'Video Host','video-host-'+unique+'@example.test');
  await register(guestContext,'Video Guest','video-guest-'+unique+'@example.test');
  const host=await hostContext.newPage(),guest=await guestContext.newPage();
  const errors=[];
  host.on('pageerror',e=>errors.push('host: '+e.message));
  guest.on('pageerror',e=>errors.push('guest: '+e.message));
  await host.goto('/video.html');
  await expect(host.locator('#create-invite')).toBeEnabled();
  await host.locator('#create-invite').click();
  await expect(host.locator('#invite-link')).toHaveValue(/\/video\.html\?invite=/);
  const url=await host.locator('#invite-link').inputValue();
  await guest.goto(url);
  await expect(guest.locator('#join-invite')).toBeEnabled();
  await guest.locator('#join-invite').click();
  await expect(host.locator('#guest-approval')).toBeVisible({timeout:15000});
  await expect(host.locator('#guest-request-name')).toHaveText('Video Guest');
  await expect(guest.locator('#start-media')).toBeDisabled();
  await host.locator('#accept-guest').click();
  await expect(host.locator('#start-media')).toBeEnabled();
  await expect(guest.locator('#start-media')).toBeEnabled({timeout:15000});
  await host.locator('#start-media').click();
  await guest.locator('#start-media').click();
  await expect(host.locator('#local-placeholder')).toBeHidden({timeout:20000});
  await expect(guest.locator('#local-placeholder')).toBeHidden({timeout:20000});
  await expect(host.locator('#remote-placeholder')).toBeHidden({timeout:25000});
  await expect(guest.locator('#remote-placeholder')).toBeHidden({timeout:25000});
  await expect(host.locator('#call-state')).toContainText('Connected!',{timeout:25000});
  await host.locator('#toggle-mic').click();
  await expect(host.locator('#toggle-mic')).toHaveText('Unmute microphone');
  await host.locator('#toggle-camera').click();
  await expect(host.locator('#local-placeholder')).toBeVisible();
  await host.locator('#toggle-camera').click();
  await expect(host.locator('#local-placeholder')).toBeHidden();
  await host.locator('#toggle-games').click();
  await expect(host.locator('#game-during-call')).toBeVisible();
  await host.locator('#end-call').click();
  await expect(guest.locator('#call-state')).toContainText('ended',{timeout:12000});
  expect(errors).toEqual([]);
 }finally{await Promise.all([hostContext.close(),guestContext.close()]);}
});

test('video date requires login and does not expose camera controls to anonymous visitors',async({page})=>{
 await page.goto('/video.html');
 await expect(page.locator('#account-status')).toContainText('Please log in');
 await expect(page.locator('#create-invite')).toBeDisabled();
 await expect(page.locator('#join-invite')).toBeDisabled();
 await expect(page.locator('#local-video')).toHaveJSProperty('srcObject',null);
});

test('AGA logo, Cha’Rue attribution and app icons load throughout the web app',async({page})=>{
  const pages=['/','/cities.html','/arcade.html','/account.html','/rooms.html','/video.html','/play/index.html','/play/arcade.html'];
  for(const route of pages){
    await page.goto(route);
    const brand=page.locator('header img[src*="aga-neon.webp"]').first();
    await expect(brand).toBeVisible();
    await expect.poll(()=>brand.evaluate(image=>image.complete&&image.naturalWidth>0)).toBe(true);
    await expect(page.locator('head link[rel="icon"]')).toHaveAttribute('href',/aga-icon\.png/);
    await expect(page.locator('footer')).toContainText('Created by Cha’Rue LLC');
  }
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Meet Me on the Ave'})).toBeVisible();
});

test('members can cancel deletion or permanently close their own account',async({page})=>{
 const password='ForTestingOnly123!';
 const r=await page.request.post('/api/register',{data:{displayName:'Deletion test',email:'remove-'+Date.now()+Math.random()+'@example.test',password,adultConfirmed:true,interests:[{country:'United States',region:'North Carolina',city:'Charlotte'}]}});
 expect(r.status()).toBe(201);
 await page.goto('/account.html');
 await page.locator('#privacy summary').click();
 await page.locator('#keep-account').click();
 await expect(page.locator('#erase-account')).toBeHidden();
 await page.locator('#privacy summary').click();
 await page.locator('#erase-password').fill(password);
 await page.locator('#erase-confirm').fill('DELETE');
 await page.locator('#erase-account button[type=submit]').click();
 await expect(page).toHaveURL(/#deleted$/);
 await expect(page.locator('#status')).toContainText('Account deleted');
 expect((await page.request.get('/api/me')).status()).toBe(401);
});

from playwright.sync_api import sync_playwright
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading, os
root = Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
http=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
threading.Thread(target=http.serve_forever,daemon=True).start()
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ.get('TEST_CHROMIUM'), args=['--disable-gpu'])
 page=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True)
 errors=[]
 page.on('pageerror',lambda err:errors.append(str(err)))
 page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','blob:')) else r.abort())
 url='http://127.0.0.1:%d/'%http.server_port
 page.goto(url+'demo.html')
 assert page.locator('#status').inner_text()=='Normal scenario'
 for button, status, level in [
  ('Low flow','Low flow alone is inconclusive','18 cm'),
  ('High water','High water level','43 cm'),
  ('Restriction','Possible restriction','45 cm'),
  ('Normal flow','Normal scenario','18 cm')]:
  page.get_by_role('button',name=button,exact=True).click()
  assert page.locator('#status').inner_text()==status
  assert page.locator('#depth').inner_text()==level
 page.set_viewport_size({'width':390,'height':844})
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.set_viewport_size({'width':1440,'height':960})
 page.get_by_role('link',name='Open dashboard').click()
 page.wait_for_url('**/DrainWatch/index.html')
 page.goto(url)
 page.wait_for_url('**/DrainWatch/')
 page.wait_for_selector('h1')
 assert page.title().casefold() == (root/'README.md').read_text(encoding='utf8').splitlines()[0][2:].casefold()
 page.evaluate('document.fonts.ready')
 def shot(name):
  page.wait_for_timeout(550)
  if os.getenv('SAVE_SCREENSHOTS')=='1':
   page.screenshot(path=str(root/'screenshots'/('Smart-City-Drainage-'+name+'.jpg')),quality=92)
  print(name,page.locator('h1').inner_text(),flush=True)
 def click(k):
  page.locator('[data-act="'+k+'"]:visible').first.click(timeout=4500)
 shot('Overview')
 page.locator('#auto').uncheck()
 click('block')
 page.wait_for_timeout(2150)
 click('Map')
 shot('Map')
 click('Overview')
 page.locator('#toast').filter(has_text='Possible blockage').wait_for(timeout=30000)
 shot('Blockage')
 print(page.locator('#toast').inner_text())
 click('Analytics')
 shot('Analytics')
 click('ai')
 page.locator('#chat input').fill('Compare DN-04 and DN-07')
 page.locator('#chat input').press('Enter')
 page.locator('#thread .reply').last.wait_for(timeout=3000)
 print(page.locator('#thread .reply').last.inner_text()[:300])
 assert 'DN-07' in page.locator('#thread .reply').last.inner_text()
 click('close')
 click('report')
 for ext in ['pdf','csv']:
  with page.expect_download(timeout=5000) as down:page.locator('dialog [data-act='+ext+']').click()
  data=Path(down.value.path()).read_bytes()
  assert (data.startswith(b'%PDF') if ext=='pdf' else b'Koramangala' in data)
  print('PASS',ext,len(data))
  if not page.locator('dialog').is_visible():click('report')
 click('close')
 click('Forecast')
 print('Outlook',page.locator('h1').inner_text())
 click('Incidents')
 print('Incidents',page.locator('#cases').inner_text()[:210])
 click('Overview')
 click('clear')
 page.locator('[data-act=block]').first.wait_for(state='visible')
 page.set_viewport_size({'width':390,'height':844})
 page.wait_for_timeout(500)
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.goto(url+'DrainWatch/device.html')
 assert page.locator('h1').is_visible()
 print('PASS mobile width and USB page',errors)
 assert not errors
 b.close()
http.shutdown()

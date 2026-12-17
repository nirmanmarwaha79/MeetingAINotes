from playwright.sync_api import sync_playwright
import threading,http.server
from functools import partial
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(http.server.SimpleHTTPRequestHandler,directory='public'))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch()
 page=b.new_page()
 page.add_init_script("navigator.share=async data=>window.sent=data")
 row=dict(id='x',title='Sample',created_at='2026-12-20',notes='Approved notes',parts={'0':'Secret transcript'})
 page.route('**/api/meeting',lambda r:r.fulfill(json=[row] if r.request.post_data_json['op']=='list' else row))
 page.goto('http://127.0.0.1:'+str(server.server_port))
 page.click('#enter');page.select_option('#list','x');page.click('#share')
 assert not page.evaluate('window.sent')
 page.check('#review');page.click('#share')
 assert page.evaluate('window.sent')==dict(title='Class notes',text='Approved notes')
 page.fill('#notes','changed');assert not page.is_checked('#review')
 print('Sharing passed')
 b.close()

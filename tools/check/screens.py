"""Two new accounts open the main screens. Fails on a page error or sideways scrolling."""
import os
import sqlite3
import sys

from playwright.sync_api import sync_playwright

BASE = 'http://localhost:5173'
PASSWORD = 'Passw0rd!long'  # for the throwaway database only


def send(page, url, body):
    return page.evaluate(
        "async([u,b])=>(await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})).status",
        [url, body])


problems = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    pages = {}
    for name in ('alpha', 'beta'):
        page = browser.new_page(viewport={'width': 360, 'height': 780})
        page.on('pageerror', lambda error, who=name: problems.append(f'{who}: {error}'))
        page.goto(BASE + '/welcome')
        status = send(page, '/api/auth/register', {'email': f'{name}@example.com', 'password': PASSWORD, 'username': name, 'displayName': name.title()})
        if status >= 300:
            sys.exit(f'Could not make a test account (HTTP {status}). Is another server already running on port 4000 or 5173?')
        pages[name] = page
    db = sqlite3.connect(os.environ['DB'], timeout=10)
    db.execute('update users set email_verified_at=1')
    db.commit()
    for name, page in pages.items():
        send(page, '/api/auth/login', {'identifier': name, 'password': PASSWORD})
    ids = dict(db.execute('select username, id from users'))
    a, b = pages['alpha'], pages['beta']
    send(a, '/api/posts', {'kind': 'text', 'destination': 'home', 'text': 'Hello from the check script.'})
    send(b, '/api/relay/' + ids['alpha'], {'text': 'Hi'})

    screens = {'home': '/', 'snips': '/snips', 'search': '/search', 'relay': '/relay', 'chat': '/relay/' + ids['beta'],
               'signature': '/signature', 'settings': '/signature/settings'}
    for label, path in screens.items():
        a.goto(BASE + path)
        a.wait_for_timeout(1800)
        if a.evaluate('document.documentElement.scrollWidth > window.innerWidth'):
            problems.append(f'{label}: scrolls sideways')
        a.screenshot(path=f"{os.environ['SHOTS']}/{label}.png")
    browser.close()

print('\n'.join(problems) if problems else f"All screens opened without errors. Screenshots: {os.environ['SHOTS']}")
sys.exit(1 if problems else 0)

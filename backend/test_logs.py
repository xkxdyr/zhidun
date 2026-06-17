import urllib.request, json

# 1. Login as admin
data = json.dumps({'username': 'admin', 'password': 'admin'}).encode()
req = urllib.request.Request('http://127.0.0.1:2350/api/auth/login', data=data, headers={'Content-Type': 'application/json'})
try:
    r = urllib.request.urlopen(req)
    resp = json.loads(r.read())
    token = resp.get('data', {}).get('token') or resp.get('access_token', '')
    print('Admin login OK, token:', token[:30] + '...')
except Exception as e:
    print('Login error:', e)
    if hasattr(e, 'read'): print(e.read().decode()[:300])
    exit()

# 2. Get operation logs
req2 = urllib.request.Request('http://127.0.0.1:2350/api/admin/logs?page=1&page_size=5')
req2.add_header('Authorization', 'Bearer ' + token)
r2 = urllib.request.urlopen(req2)
logs = json.loads(r2.read())
data = logs.get('data', {})
total = data.get('total', 0)
items = data.get('list', data.get('items', []))
print(f'Total logs: {total}')
print(f'Items in page: {len(items)}')
for item in items:
    print(f"  [{item.get('action','')}] {item.get('detail','')[:80]}")

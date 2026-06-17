"""测试操作日志中间件：执行一个 POST 操作后检查是否记录了日志"""
import urllib.request, json

# 1. Login
data = json.dumps({'username': 'admin', 'password': 'admin'}).encode()
req = urllib.request.Request('http://127.0.0.1:2350/api/auth/login', data=data, headers={'Content-Type': 'application/json'})
r = urllib.request.urlopen(req)
resp = json.loads(r.read())
token = resp.get('access_token', resp.get('data', {}).get('token', ''))
print('Login OK')

# 2. GET logs before
req_before = urllib.request.Request('http://127.0.0.1:2350/api/admin/logs?page=1&page_size=1')
req_before.add_header('Authorization', 'Bearer ' + token)
r_before = urllib.request.urlopen(req_before)
before_total = json.loads(r_before.read())['data']['total']
print(f'Before POST: total={before_total}')

# 3. POST a blacklist entry to trigger middleware
data2 = json.dumps({'type': 'url', 'value': 'https://test-middleware-log.com', 'reason': '中间件测试', 'source': '测试'}).encode()
req2 = urllib.request.Request('http://127.0.0.1:2350/api/admin/blacklists', data=data2, headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token})
req2.method = 'POST'
r2 = urllib.request.urlopen(req2)
print('POST blacklist: ' + json.loads(r2.read()).get('message', 'ok'))

# 4. GET logs after
req_after = urllib.request.Request('http://127.0.0.1:2350/api/admin/logs?page=1&page_size=2')
req_after.add_header('Authorization', 'Bearer ' + token)
r_after = urllib.request.urlopen(req_after)
logs = json.loads(r_after.read())
after_total = logs['data']['total']
print(f'After POST: total={after_total}')

if after_total > before_total:
    print('Middleware works! New log entries created.')
    for item in logs['data']['list']:
        print(f"  [{item['action']}] {item['detail'][:60]}")
else:
    print('Middleware may NOT be working (no new log entries).')
